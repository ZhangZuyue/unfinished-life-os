import { useState } from 'react'
import { convertInbox, saveRecord } from '../../application/actions'
import { Card, Dialog, Field, Fields, string } from '../../components/ui'
import type { State } from '../../domain/model'

type Entry = State['entries'][number]
const conversions = { task: '任务', project: '项目', dream: '梦想', library: '资料' }
export function EntriesPage({ state, report, add = false }: { state: State; report: (error: unknown) => void; add?: boolean }) {
  const [edit, setEdit] = useState<{ entry?: Entry } | undefined>(add ? {} : undefined)
  const entries = state.entries.filter(e => e.kind === 'inbox')
  return <main className="wrap secondary"><header className="page-heading"><h1>收件箱</h1><button className="pill primary" onClick={() => setEdit({})}>添加记录</button></header>
    <Card title="收件箱记录" className="c5"><ul className="clean-list">{entries.filter(e => !e.archivedAt).map(e => <li className="list-row" key={e.id}>
      <div><b>{e.title}</b>{e.description && <p className="preserve">{e.description}</p>}{e.url && <a className="text-button" href={e.url} target="_blank" rel="noreferrer">打开链接</a>}</div>
      <div className="inline-actions"><button className="text-button" onClick={() => setEdit({ entry: e })}>编辑</button>
        {(Object.keys(conversions) as (keyof typeof conversions)[]).map(to => <button key={to} className="text-button" onClick={() => { void convertInbox(e.id, to).catch(report) }}>转为{conversions[to]}</button>)}
        <button className="text-button" onClick={() => { void saveRecord('entries', { ...e, archivedAt: new Date().toISOString() }, e.id).catch(report) }}>归档</button>
      </div>
    </li>)}</ul>{!entries.some(e => !e.archivedAt) && <p className="muted">暂无记录。</p>}</Card>
    {entries.some(e => e.archivedAt) && <Card title="归档记录" className="c5">{entries.filter(e => e.archivedAt).map(e => <div className="list-row" key={e.id}><b>{e.title}</b>
      {e.convertedEntityId ? <span>已分类</span> : <button className="text-button" onClick={() => { void saveRecord('entries', { ...e, archivedAt: undefined }, e.id).catch(report) }}>恢复</button>}</div>)}</Card>}
    {edit && <Dialog title={edit.entry ? '编辑记录' : '添加记录'} close={() => setEdit(undefined)}><Fields submit={async f => {
      await saveRecord('entries', { kind: 'inbox', category: '', author: '', rating: 0, metric: 0, taskIds: [], ...edit.entry,
        title: string(f, 'title'), description: string(f, 'description'), url: string(f, 'url') }, edit.entry?.id)
      setEdit(undefined)
    }}>
      <Field label="名称"><input name="title" defaultValue={edit.entry?.title} required autoFocus /></Field>
      <Field label="链接"><input type="url" name="url" defaultValue={edit.entry?.url} /></Field>
      <Field label="内容"><textarea name="description" defaultValue={edit.entry?.description} /></Field>
    </Fields></Dialog>}
  </main>
}
