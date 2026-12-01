import { useMemo, useState } from 'react'
import { saveLibraryItem, setLibraryArchived } from '../../application/actions'
import { Card, Dialog, Field, Fields, displayMinutes, number, option, string } from '../../components/ui'
import { libraryCategories, libraryCategory, libraryPractice, MAX_LIBRARY_ACTIONS, orderedLibraryActions } from '../../domain/library'
import type { State, Task } from '../../domain/model'
import type { TaskEdit } from '../tasks/TaskEditor'
import './library.css'

type Entry = State['entries'][number]

export function LibraryPage({ state, today, report, editTask, add = false }: {
  state: State; today: string; report: (error: unknown) => void; editTask: (edit: TaskEdit) => void; add?: boolean;
}) {
  const [editor, setEditor] = useState<{ item?: Entry } | undefined>(add ? {} : undefined)
  const [category, setCategory] = useState('全部')
  const library = state.entries.filter(entry => entry.kind === 'library')
  const active = library.filter(entry => !entry.archivedAt && (category === '全部' || category === libraryCategory(entry.category)))
  const archived = library.filter(entry => entry.archivedAt)
  const tasks = useMemo(() => new Map(state.tasks.map(task => [task.id, task])), [state.tasks])
  const practice = useMemo(() => libraryPractice(state, today), [state, today])
  function openTask(task: Task) {
    const items = state.items.filter(item => item.taskId === task.id && item.status !== 'removed')
    const item = items.find(row => row.localDate === today) ?? items.filter(row => row.status === 'planned')
      .sort((a, b) => a.localDate.localeCompare(b.localDate))[0]
    editTask({ task, item })
  }
  return <main className="wrap secondary library-page">
    <header className="page-heading"><h1>资料库</h1><button className="pill primary" onClick={() => setEditor({})}>添加资料</button></header>
    <div className="segmented" role="group" aria-label="资料类型">
      {['全部', ...libraryCategories].map(value => <button className="pill" key={value} aria-pressed={category === value}
        onClick={() => setCategory(value)}>{value}</button>)}
    </div>
    {!active.length && <Card title="资料" className="c5"><p className="muted">此分类暂无资料。</p></Card>}
    <div className="library-grid">{active.map(item => {
      const ids = orderedLibraryActions(item.taskIds)
      const completed = ids.filter(id => tasks.get(id)?.status === 'done').length
      const minutes = ids.reduce((sum, id) => sum + (practice.minutes.get(id) ?? 0), 0)
      return <Card key={item.id} title={item.title} className="c5 library-item"
        action={<button className="text-button" onClick={() => setEditor({ item })}>编辑资料</button>}>
        <p className="muted library-meta">{[libraryCategory(item.category), item.author,
          item.resourceDate, item.rating ? item.rating + ' / 5' : ''].filter(Boolean).join(' · ')}</p>
        {item.description && <p className="preserve">{item.description}</p>}
        {item.url && <a className="text-button" href={item.url} target="_blank" rel="noreferrer">打开原资料</a>}
        <div className="library-practice-heading"><h3>优先实践行动</h3>
          {ids.length < MAX_LIBRARY_ACTIONS && <button className="text-button" onClick={() => editTask({ libraryId: item.id })}>新建实践行动</button>}
        </div>
        {ids.length ? <>
          <dl className="library-summary">
            <div><dt>任务完成</dt><dd>{completed} / {ids.length} 项</dd></div>
            <div><dt>实际投入</dt><dd>{minutes > 0 ? displayMinutes(minutes) + ' 分钟' : '无时长记录'}</dd></div>
          </dl>
          <ol className="library-priorities" aria-label="优先实践行动">{ids.map(id => {
            const task = tasks.get(id)
            const actual = practice.minutes.get(id)
            const minimum = practice.minimum.get(id)
            return <li key={id}><div className="library-action-row">
              <div>
                <b>{task?.title ?? '任务已不存在'}</b>
                <p className="muted">{task?.status === 'done' ? '已完成' : minimum ? '最小行动已完成' : '待完成'}
                  {task?.archivedAt && ' · 已归档'}</p>
                <p>{actual === undefined ? '无时长记录' : '实际投入 ' + displayMinutes(actual) + ' 分钟'}</p>
              </div>
              {task && !task.archivedAt && <button className="text-button" aria-label={'打开任务：' + task.title}
                onClick={() => openTask(task)}>打开任务</button>}
            </div></li>
          })}</ol>
        </> : <p className="muted">暂无实践行动。</p>}
      </Card>
    })}</div>
    {archived.length > 0 && <Card title="归档资料" className="c5"><ul className="clean-list">
      {archived.map(item => <li className="list-row" key={item.id}><b>{item.title}</b>
        <button className="text-button" onClick={() => { void setLibraryArchived(item.id, false).catch(report) }}>恢复资料</button>
      </li>)}
    </ul></Card>}
    {editor && <LibraryEditor item={editor.item} tasks={state.tasks} close={() => setEditor(undefined)} report={report} />}
  </main>
}

function LibraryEditor({ item, tasks, close, report }: {
  item?: Entry; tasks: State['tasks']; close: () => void; report: (error: unknown) => void;
}) {
  const [ordered, setOrdered] = useState(() => orderedLibraryActions(item?.taskIds ?? []))
  const [candidate, setCandidate] = useState('')
  const available = tasks.filter(task => !task.archivedAt && !ordered.includes(task.id))
  const titleFor = (id: string) => tasks.find(task => task.id === id)?.title ?? '任务已不存在'
  function move(index: number, offset: number) {
    setOrdered(current => {
      const next = [...current]
      const [action] = next.splice(index, 1)
      next.splice(index + offset, 0, action)
      return next
    })
  }
  return <Dialog title={item ? '编辑资料' : '添加资料'} close={close}>
    <Fields submit={async form => {
      await saveLibraryItem({
        title: string(form, 'title'), category: libraryCategory(string(form, 'category')), author: string(form, 'author'),
        url: string(form, 'url'), rating: number(form, 'rating'), resourceDate: option(form, 'date'),
        description: string(form, 'description'), taskIds: ordered,
      }, item?.id)
      close()
    }}>
      <Field label="资料名称"><input name="title" required maxLength={400} defaultValue={item?.title} autoFocus /></Field>
      <div className="form-grid">
        <Field label="资料类型"><select name="category" defaultValue={item ? libraryCategory(item.category) : '书籍'}>
          {libraryCategories.map(value => <option key={value}>{value}</option>)}
        </select></Field>
        <Field label="资料日期"><input name="date" type="date" defaultValue={item?.resourceDate} /></Field>
        <Field label="作者"><input name="author" defaultValue={item?.author} /></Field>
        <Field label="评分"><input name="rating" type="number" min="0" max="5" step=".5" defaultValue={item?.rating} /></Field>
      </div>
      <Field label="链接"><input name="url" type="url" defaultValue={item?.url} /></Field>
      <Field label="摘要与笔记"><textarea name="description" defaultValue={item?.description} /></Field>
      <fieldset className="library-action-picker">
        <legend>优先实践行动</legend>
        <p className="muted" aria-live="polite">已关联 {ordered.length} / {MAX_LIBRARY_ACTIONS} 项。</p>
        {ordered.length > 0 && <ol className="library-priorities" aria-label="已选优先实践行动">
          {ordered.map((id, index) => <li key={id}>
            <b>{titleFor(id)}</b>
            <div className="inline-actions">
              <button type="button" className="text-button" aria-label={'上移' + titleFor(id)} disabled={index === 0} onClick={() => move(index, -1)}>上移</button>
              <button type="button" className="text-button" aria-label={'下移' + titleFor(id)} disabled={index === ordered.length - 1} onClick={() => move(index, 1)}>下移</button>
              <button type="button" className="text-button" aria-label={'解除关联' + titleFor(id)}
                onClick={() => setOrdered(current => current.filter(taskId => taskId !== id))}>解除关联</button>
            </div>
          </li>)}
        </ol>}
        {ordered.length < MAX_LIBRARY_ACTIONS && available.length > 0 && <div className="library-picker-row">
          <Field label="可关联的任务"><select value={candidate} onChange={event => setCandidate(event.target.value)}>
            <option value="">选择已有任务</option>
            {available.map(task => <option key={task.id} value={task.id}>{task.title}</option>)}
          </select></Field>
          <button type="button" className="pill" disabled={!candidate} onClick={() => {
            if (candidate) setOrdered(current => orderedLibraryActions([...current, candidate]).slice(0, MAX_LIBRARY_ACTIONS))
            setCandidate('')
          }}>加入实践行动</button>
        </div>}
        {ordered.length < MAX_LIBRARY_ACTIONS && !available.length && <p className="muted">暂无可关联的任务。</p>}
      </fieldset>
    </Fields>
    {item && <button className="text-button" onClick={() => { void setLibraryArchived(item.id, true).then(close).catch(report) }}>归档资料</button>}
  </Dialog>
}
