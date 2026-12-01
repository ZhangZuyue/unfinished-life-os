import { useState } from 'react'
import { convertInbox, saveInboxEntry, setInboxArchived } from '../../application/actions'
import { Card, Dialog, Field, Fields, string } from '../../components/ui'
import { inboxDestination, inboxTargetKinds, inboxTargetLabels, sameInboxContent, type InboxContent } from '../../domain/inbox'
import type { State } from '../../domain/model'
import './inbox.css'

type Entry = State['entries'][number]
type View = 'pending' | 'converted' | 'archived'
const views = { pending: '待分类', converted: '转换记录', archived: '归档记录' }

function InboxBody({ content }: { content: InboxContent }) {
  return <>
    {content.description && <p className="preserve">{content.description}</p>}
    {content.url && <a className="text-button inbox-link" href={content.url} target="_blank" rel="noreferrer">打开链接</a>}
  </>
}

function OriginalCapture({ entry, shown }: { entry: Entry; shown: InboxContent }) {
  const original = entry.inboxOriginal
  if (!original || sameInboxContent(original, shown)) return null
  return <details className="inbox-original"><summary>首次记录</summary><b>{original.title}</b><InboxBody content={original} /></details>
}

function ConversionRecord({ entry, state }: { entry: Entry; state: State }) {
  const destination = inboxDestination(state, entry.convertedEntityId)
  const saved = entry.inboxConversion
  const kind = saved?.kind ?? destination?.kind
  const stamp = saved?.convertedAt ?? entry.archivedAt
  const source = saved?.source ?? entry
  const formatted = stamp ? new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'short', timeStyle: 'short', timeZone: state.settings.timezone,
  }).format(new Date(stamp)) : ''
  return <li className="inbox-row">
    <div className="inbox-entry">
      <p className="muted inbox-conversion-meta">
        {kind ? '转为' + inboxTargetLabels[kind] : '已转换'}
        {stamp && <> · <time dateTime={stamp}>{formatted}</time></>}
      </p>
      <b>{source.title}</b><InboxBody content={source} /><OriginalCapture entry={entry} shown={source} />
      {destination && <p className="muted">目标 · {destination.title}</p>}
    </div>
    {destination && <a className="text-button" href={destination.href}>{destination.action}</a>}
  </li>
}

export function EntriesPage({ state, report, notify, add = false }: {
  state: State; report: (error: unknown) => void; notify: (message: string) => void; add?: boolean;
}) {
  const [edit, setEdit] = useState<{ entry?: Entry } | undefined>(add ? {} : undefined)
  const [view, setView] = useState<View>('pending')
  const entries = state.entries.filter(e => e.kind === 'inbox')
  const lists = {
    pending: entries.filter(entry => !entry.archivedAt && !entry.convertedEntityId).reverse(),
    converted: entries.filter(entry => entry.convertedEntityId).reverse().sort((a, b) =>
      (b.inboxConversion?.convertedAt ?? b.archivedAt ?? '').localeCompare(a.inboxConversion?.convertedAt ?? a.archivedAt ?? '')),
    archived: entries.filter(entry => entry.archivedAt && !entry.convertedEntityId).reverse(),
  }
  function close() {
    setEdit(undefined)
    if (add) location.hash = '#inbox'
  }
  return <main className="wrap secondary inbox-page">
    <header className="page-heading"><h1>收件箱</h1><button className="pill primary" onClick={() => setEdit({})}>添加记录</button></header>
    <div className="segmented" role="group" aria-label="收件箱视图">
      {(Object.keys(views) as View[]).map(key => <button key={key} className="pill" aria-pressed={view === key}
        onClick={() => setView(key)}>{views[key]} <span aria-hidden="true">{lists[key].length}</span></button>)}
    </div>
    <Card title={views[view]} className="c5">
      {lists[view].length ? <ul className="clean-list inbox-list">
        {view === 'converted' ? lists.converted.map(entry => <ConversionRecord key={entry.id} entry={entry} state={state} />) :
          lists[view].map(entry => <li className="inbox-row" key={entry.id}>
            <div className="inbox-entry"><b>{entry.title}</b><InboxBody content={entry} /><OriginalCapture entry={entry} shown={entry} /></div>
            <div className="inbox-actions">
              {view === 'pending' ? <>
                <button className="text-button" onClick={() => setEdit({ entry })}>编辑</button>
                {inboxTargetKinds.map(kind => <button key={kind} className="text-button" onClick={() => {
                  void convertInbox(entry.id, kind).then(target => notify(target ? '已转为' + inboxTargetLabels[kind] : '条目已被处理')).catch(report)
                }}>转为{inboxTargetLabels[kind]}</button>)}
                <button className="text-button" onClick={() => { void setInboxArchived(entry.id, true).catch(report) }}>归档</button>
              </> : <button className="text-button" onClick={() => { void setInboxArchived(entry.id, false).catch(report) }}>恢复</button>}
            </div>
          </li>)}
      </ul> : <p className="muted">{view === 'pending' ? '暂无待分类的记录。' : '暂无' + views[view] + '。'}</p>}
    </Card>
    {edit && <Dialog title={edit.entry ? '编辑记录' : '添加记录'} close={close}><Fields submit={async f => {
      await saveInboxEntry({ title: string(f, 'title'), description: string(f, 'description'), url: string(f, 'url') }, edit.entry?.id)
      close()
    }}>
      <Field label="名称"><input name="title" placeholder="输入想法或粘贴链接" maxLength={400} defaultValue={edit.entry?.title} autoFocus /></Field>
      <Field label="链接"><input type="url" name="url" defaultValue={edit.entry?.url} /></Field>
      <Field label="内容"><textarea name="description" defaultValue={edit.entry?.description} /></Field>
    </Fields></Dialog>}
  </main>
}
