import { useState } from 'react'
import { convertInbox, saveRecord } from '../../application/actions'
import { Card, Dialog, Field, Fields, number, option, string } from '../../components/ui'
import type { State } from '../../domain/model'

type Entry = State['entries'][number]
export const entryLabels = { inbox: '收件箱', library: '资料库', growth: '成长' }
const conversions = { task: '任务', project: '项目', dream: '梦想', library: '资料' }
export function EntriesPage({ kind, state, report, add = false }: { kind: Entry['kind']; state: State; report: (error: unknown) => void; add?: boolean }) {
  const [edit, setEdit] = useState<{ entry?: Entry } | undefined>(add ? {} : undefined)
  const entries = state.entries.filter(e => e.kind === kind)
  return <main className="wrap secondary"><header className="page-heading"><h1>{entryLabels[kind]}</h1><button className="pill primary" onClick={() => setEdit({})}>添加记录</button></header>
    <Card title={entryLabels[kind] + '记录'} className="c5"><ul className="clean-list">{entries.filter(e => !e.archivedAt).map(e => <li className="list-row" key={e.id}>
      <div><b>{e.title}</b>{e.category && <p className="muted">{e.category}{e.author && ' · ' + e.author}{e.rating > 0 && ' · ' + e.rating + ' / 5'}</p>}
        {e.description && <p className="preserve">{e.description}</p>}{e.url && <a className="text-button" href={e.url} target="_blank" rel="noreferrer">打开链接</a>}
        {kind === 'growth' && <p>累计练习 · {e.metric} 分钟{e.roleId && ' · ' + state.roles.find(r => r.id === e.roleId)?.title}</p>}
        {!!e.taskIds.length && <ul>{e.taskIds.map(id => <li key={id}>{state.tasks.find(t => t.id === id)?.title}</li>)}</ul>}</div>
      <div className="inline-actions"><button className="text-button" onClick={() => setEdit({ entry: e })}>编辑</button>
        {kind === 'inbox' && (Object.keys(conversions) as (keyof typeof conversions)[]).map(to => <button key={to} className="text-button" onClick={() => { void convertInbox(e.id, to).catch(report) }}>转为{conversions[to]}</button>)}
        <button className="text-button" onClick={() => { void saveRecord('entries', { ...e, archivedAt: new Date().toISOString() }, e.id).catch(report) }}>归档</button>
      </div>
    </li>)}</ul>{!entries.some(e => !e.archivedAt) && <p className="muted">暂无记录。</p>}</Card>
    {entries.some(e => e.archivedAt) && <Card title="归档记录" className="c5">{entries.filter(e => e.archivedAt).map(e => <div className="list-row" key={e.id}><b>{e.title}</b>
      {e.convertedEntityId ? <span>已分类</span> : <button className="text-button" onClick={() => { void saveRecord('entries', { ...e, archivedAt: undefined }, e.id).catch(report) }}>恢复</button>}</div>)}</Card>}
    {edit && <Dialog title={edit.entry ? '编辑记录' : '添加记录'} close={() => setEdit(undefined)}><Fields submit={async f => {
      const taskIds = f.getAll('tasks').map(String)
      if (kind === 'library' && taskIds.length > 3) throw new Error('一份资料最多关联三项优先实践行动')
      await saveRecord('entries', { kind, title: string(f, 'title'), category: string(f, 'category'),
        description: string(f, 'description'), url: string(f, 'url'), author: string(f, 'author'), rating: number(f, 'rating'),
        roleId: option(f, 'role'), metric: number(f, 'metric'), taskIds }, edit.entry?.id)
      setEdit(undefined)
    }}>
      <Field label="名称"><input name="title" defaultValue={edit.entry?.title} required autoFocus /></Field>
      {kind !== 'growth' && <Field label="链接"><input type="url" name="url" defaultValue={edit.entry?.url} /></Field>}
      {kind === 'library' && <>
        <Field label="类别"><select name="category" defaultValue={edit.entry?.category}>{['书籍', '文章', '课程', '链接'].map(c => <option key={c}>{c}</option>)}</select></Field>
        <Field label="作者"><input name="author" defaultValue={edit.entry?.author} /></Field>
        <Field label="评分"><input name="rating" type="number" min="0" max="5" step=".5" defaultValue={edit.entry?.rating} /></Field>
      </>}
      {kind === 'growth' && <>
        <Field label="角色"><select name="role" defaultValue={edit.entry?.roleId}><option value="">无</option>{state.roles.map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>
        <Field label="累计练习分钟"><input name="metric" type="number" min="0" step=".01" defaultValue={edit.entry?.metric} /></Field>
      </>}
      <Field label={kind === 'library' ? '摘要与笔记' : kind === 'growth' ? '成果与里程碑' : '内容'}><textarea name="description" defaultValue={edit.entry?.description} /></Field>
      {kind !== 'inbox' && <Field label={kind === 'library' ? '实践行动（最多三项）' : '关联任务'}><select name="tasks" multiple defaultValue={edit.entry?.taskIds}>{state.tasks.filter(t => !t.archivedAt).map(t => <option key={t.id} value={t.id}>{t.title}</option>)}</select></Field>}
    </Fields></Dialog>}
  </main>
}

