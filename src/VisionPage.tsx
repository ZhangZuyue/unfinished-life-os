import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEditUndo } from './EditUndoContext'
import { roleEditTables, roleEditTargets, saveWithUndo } from './editUndo'
import { PageNav } from './PageNav'
import { Card } from './TodayCards'
import { dayKey, db } from './tasks'
import { readPreferences } from './todayData'
import { activateResourceProject, convertDream, deleteVisionEntry, moveRole, readVision, saveRole, saveVisionEntry, type VisionTable } from './visionData'
import { horizons, type Dream, type LifeRole, type LifeValue, type Resource, type Vision } from './visionSchema'

const views = { roles: '角色', values: '价值观', dreams: '梦想', vision: '十年愿景', resources: '资源' } as const
const kinds = { own: '想拥有', be: '想成为', do: '想做' }
const states = { idea: '想法', explore: '探索', project: '已转化项目', paused: '暂停', done: '实现' }
const types = { time: '时间', space: '空间', equipment: '设备', people: '人脉', knowledge: '知识', money: '资金', other: '其他' }
const availability = { ok: '可用', limited: '有限', none: '暂无' }
const addLabels = { roles: '添加角色', values: '添加价值观', dreams: '添加梦想', vision: '', resources: '添加资源' }
const empty = { roles: '还没有角色。角色是你生活里的不同身份，比如“学习者”“创作者”。不设角色也能用。', values: '还没有价值观。写下你做决定时想坚持的原则，再加一句解释。', resources: '还没有资源。记下你有什么、缺什么、有什么限制；不需要填金额。' }

type Edit =
  | { table: 'roles'; row?: LifeRole }
  | { table: 'values'; row?: LifeValue }
  | { table: 'dreams'; row?: Dream }
  | { table: 'vision'; row?: Vision; roleId: string | null; role: string; year: Vision['yr'] }
  | { table: 'resources'; row?: Resource }
type Undo = () => Promise<unknown>

export function VisionPage() {
  const [tab, setTab] = useState<VisionTable>('roles')
  const [edit, setEdit] = useState<Edit>()
  const [notice, setNotice] = useState<{ message: string; undo?: Undo }>()
  const data = useLiveQuery(() => readVision(db))
  const prefs = useLiveQuery(() => readPreferences())
  const year = Number(dayKey(new Date()).slice(0, 4))

  async function action(run: () => Promise<unknown>, message: string) {
    try {
      const undo = await run()
      setNotice({ message, undo: typeof undo === 'function' ? undo as Undo : undefined })
    } catch (error) { setNotice({ message: error instanceof Error ? error.message : '操作失败，请重试。' }) }
  }

  function editButton(label: string, target: Edit) {
    return <button className="prototype-button" aria-label={'编辑' + label} onClick={() => setEdit(target)}>编辑</button>
  }

  return <div className="app" data-theme={prefs?.theme ?? 'dark'} data-calm={prefs?.calm ?? false}>
    <main className="wrap">
      <PageNav page="vision" quickAdd={() => setEdit(tab === 'vision' ? { table: 'vision', roleId: null, role: '', year: 1 } : { table: tab })} />
      <header className="section-header"><div><h1>愿景与资源</h1><p>不填也能正常使用。想到什么再写，随时可以改。</p></div></header>
      <div className="prototype-tabs vision-tabs" role="group" aria-label="愿景视图">
          {Object.entries(views).map(([key, label]) => <button key={key} className="prototype-button" aria-pressed={tab === key}
            onClick={() => setTab(key as VisionTable)}>{label}</button>)}
      </div>
      {tab !== 'vision' && <div className="vision-add"><button className="prototype-button primary" onClick={() => setEdit({ table: tab })}>{addLabels[tab]}</button></div>}
      {data && <>
        {tab === 'roles' && (data.roles.length ? <div className="vision-grid">{data.roles.map((role, index) => <Card key={role.id} label={role.n} className={'teal vision-card' + (role.on ? '' : ' vision-paused')}>
          <div className="vision-heading"><div><h3><i style={{ backgroundColor: role.c }} />{role.n}{role.on ? '' : '（已停用）'}</h3>
            <small>{role.d || '没有描述'}</small></div>
            <div className="vision-actions">
              <button className="prototype-button" aria-label={'上移' + role.n} disabled={index === 0} onClick={() => void action(() => moveRole(db, role.id, -1), '顺序已更新')}>↑</button>
              <button className="prototype-button" aria-label={'下移' + role.n} disabled={index === data.roles.length - 1} onClick={() => void action(() => moveRole(db, role.id, 1), '顺序已更新')}>↓</button>
              {editButton(role.n, { table: 'roles', row: role })}
            </div></div>
          <small className="vision-counts">项目 {data.projects.filter(item => item.roleId === role.id).length} · 习惯 {data.habits.filter(item => item.roleId === role.id).length} · 目标 {data.goals.filter(item => item.roleId === role.id).length}</small>
        </Card>)}</div> : <p className="vision-muted">{empty.roles}</p>)}
        {tab === 'values' && (data.values.length ? <div className="vision-grid">{data.values.map(row => <Card key={row.id} label={row.n} className="teal vision-card">
          <div className="vision-heading"><div><h3>{row.n}</h3><small>{row.d || '没有解释'}</small></div>{editButton(row.n, { table: 'values', row })}</div>
        </Card>)}</div> : <p className="vision-muted">{empty.values}</p>)}
        {tab === 'dreams' && <div className="vision-columns">{Object.entries(kinds).map(([kind, label]) => <section key={kind}>
          <h2>{label}</h2>{data.dreams.filter(row => row.k === kind).map(row => <Card key={row.id} label={row.t} className="vision-card">
            <b>{row.t}</b><small className="vision-dream-status">状态：{states[row.st]}{row.projectId && ' · 项目「' + data.projects.find(item => item.id === row.projectId)?.n + '」'}{row.note && ' · ' + row.note}</small>
            <div className="vision-actions">
              {!row.projectId && (row.st === 'idea' || row.st === 'explore') && <button className="prototype-button primary" onClick={() => void action(() => convertDream(db, row.id), '已转成项目草稿')}>转化为项目</button>}
              {row.st !== 'done' && <button className="prototype-button" onClick={() => void action(async () => {
                const database = db
                await saveVisionEntry(database, 'dreams', { st: 'done' }, row.id)
                return () => database.transaction('rw', 'dreams', async () => {
                  const table = database.table<Dream>('dreams')
                  const current = await table.get(row.id)
                  if (current?.st !== 'done') throw Error('梦想已有后续修改')
                  await table.update(row.id, { st: row.st })
                })
              }, '实现了「' + row.t + '」')}>标记实现</button>}
              {editButton(row.t, { table: 'dreams', row })}
            </div>
          </Card>)}
          {!data.dreams.some(row => row.k === kind) && <p className="vision-muted">还没有。</p>}
        </section>)}</div>}
        {tab === 'vision' && <VisionMatrix roles={data.roles} entries={data.vision} year={year} show={setEdit} />}
        {tab === 'resources' && (data.resources.length ? Object.entries(types).map(([kind, label]) => {
          const rows = data.resources.filter(item => item.type === kind)
          return rows.length > 0 && <section className="vision-resource" key={kind}><h2>{label}</h2>
            <div className="vision-grid">{rows.map(row => {
              const project = data.projects.find(item => item.id === row.projectId)
              return <Card key={row.id} label={row.n} className="teal vision-card"><div className="vision-heading"><div><h3>{row.n}</h3>
                <small>可用性：{availability[row.av]}{row.lim && ' · 限制：' + row.lim}{row.note && ' · ' + row.note}{project && ' · 项目「' + project.n + '」'}</small></div>
                {editButton(row.n, { table: 'resources', row })}</div>
                {row.av === 'ok' && project?.st === 'blocked' && <button className="prototype-button primary"
                  onClick={() => void action(() => activateResourceProject(db, row.id), '「' + project.n + '」已启动')}>资源已就绪，启动「{project.n}」</button>}
              </Card>
            })}</div></section>
        }) : <p className="vision-muted">{empty.resources}</p>)}
      </>}
      {edit && <VisionEditor edit={edit} roles={data?.roles ?? []} projects={data?.projects ?? []} close={() => setEdit(undefined)}
        onDelete={async () => { await action(() => deleteVisionEntry(db, edit.table, edit.row!.id), '记录已删除'); setEdit(undefined) }} />}
      {notice && <div className="undo-toast"><span role="status">{notice.message}</span>
        {notice.undo && <button className="prototype-button" onClick={() => void action(notice.undo!, '已撤销')}>撤销</button>}
        <button className="prototype-button" aria-label="关闭提示" onClick={() => setNotice(undefined)}>×</button>
      </div>}
    </main>
  </div>
}

function VisionMatrix({ roles, entries, year, show }: { roles: LifeRole[]; entries: Vision[]; year: number; show: (edit: Edit) => void }) {
  const groups = new Map(roles.filter(role => role.on).map(role => [role.id, { roleId: role.id as string | null, role: role.n }]))
  for (const item of entries) {
    const key = item.roleId ?? 'legacy:' + item.role
    if (!groups.has(key)) groups.set(key, { roleId: item.roleId, role: item.role })
  }
  if (!groups.size) return <p className="vision-muted">先在“角色”里添加角色，再回来写十年愿景。</p>
  return <div className="vision-matrix-scroll" tabIndex={0} aria-label="十年愿景矩阵">
    <div className="vision-matrix" role="table" aria-label="十年愿景">
      <div role="row">
        <b role="columnheader" aria-label="角色" />
        {horizons.map(horizon => <b role="columnheader" key={horizon}>{horizon} 年后<small>{year + horizon} 年</small></b>)}
      </div>
      {[...groups].map(([key, group]) => <div role="row" key={key}>
        <b role="rowheader">{group.role || '未指定角色'}</b>
        {horizons.map(horizon => {
          const row = entries.find(item => item.yr === horizon && item.roleId === group.roleId && (group.roleId || item.role === group.role))
          return <div className="vision-matrix-slot" role="cell" key={horizon}>
            <button className="vision-cell" data-filled={Boolean(row)}
              aria-label={(group.role || '未指定角色') + ' ' + horizon + ' 年后'}
              aria-description={row?.t ?? '还没写'}
              onClick={() => show({ table: 'vision', row, ...group, year: horizon })}>{row?.t ?? '+'}</button>
          </div>
        })}
      </div>)}
    </div>
  </div>
}

function VisionEditor({ edit, roles, projects, close, onDelete }: {
  edit: Edit; roles: LifeRole[]; projects: { id: string; n: string }[]; close: () => void; onDelete: () => Promise<void>
}) {
  const undo = useEditUndo()
  const dialog = useRef<HTMLDialogElement>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => { dialog.current?.showModal() }, [])

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (busy) return
    const data = new FormData(event.currentTarget)
    const fields = Object.fromEntries([...data].map(([key, value]) => [key, String(value).trim()]))
    setBusy(true)
    try {
      const database = db
      if (edit.table === 'roles') {
        const save = () => saveRole(database, { n: fields.n, d: fields.d, c: fields.c, on: fields.on === 'yes' }, edit.row?.id)
        const id = edit.row?.id
        if (id) undo.offer(fields.n, await saveWithUndo(database, roleEditTables, () => roleEditTargets(database, id), save))
        else await save()
      } else {
        const patch = edit.table === 'vision' ? { t: fields.t, roleId: fields.roleId || null, role: fields.roleId ? '' : edit.roleId ? '' : edit.role, yr: Number(fields.yr) }
          : edit.table === 'resources' ? { ...fields, projectId: fields.projectId || null }
          : edit.table === 'dreams' ? { ...fields, projectId: edit.row?.projectId ?? null } : fields
        const { table, row } = edit
        const save = () => saveVisionEntry(database, table, patch, row?.id)
        if (row) undo.offer(fields.n ?? fields.t, await saveWithUndo(database, [table, 'roles', 'projects'], [{ table, id: row.id }], save))
        else await save()
      }
      close()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试。')
      setBusy(false)
    }
  }

  function select(name: string, label: string, options: Record<string, string>, value?: string) {
    return <label>{label}<select name={name} defaultValue={value}>{Object.entries(options).map(([id, text]) =>
      <option key={id} value={id}>{text}</option>)}</select></label>
  }

  const title = (edit.row ? '编辑' : '添加') + views[edit.table]
  return <dialog ref={dialog} className="quick-dialog vision-editor" aria-label={title} onCancel={close}>
    <h2>{edit.row ? '编辑' : title}</h2>
    <form onSubmit={submit}>
      {edit.table === 'roles' && <>
        <label>名称<input name="n" required defaultValue={edit.row?.n} /></label>
        <label>描述（可选）<input name="d" defaultValue={edit.row?.d} /></label>
        <label>颜色<input name="c" type="color" defaultValue={edit.row?.c ?? '#A78BFA'} /></label>
        {select('on', '状态', { yes: '启用', no: '停用' }, edit.row?.on === false ? 'no' : 'yes')}
      </>}
      {edit.table === 'values' && <>
        <label>原则<input name="n" required defaultValue={edit.row?.n} /></label>
        <label>解释（可选）<input name="d" defaultValue={edit.row?.d} /></label>
      </>}
      {edit.table === 'dreams' && <>
        <label>梦想<input name="t" required defaultValue={edit.row?.t} /></label>
        {select('k', '类型', kinds, edit.row?.k ?? 'do')}{select('st', '状态', states, edit.row?.st)}
        <label>备注（可选）<input name="note" defaultValue={edit.row?.note} /></label>
      </>}
      {edit.table === 'vision' && <>
        {select('roleId', '角色', { '': !edit.roleId && edit.role ? edit.role : '不指定',
          ...Object.fromEntries(roles.filter(role => role.on || role.id === edit.roleId).map(role => [role.id, role.n])) }, edit.roleId ?? '')}
        {select('yr', '年限', Object.fromEntries(horizons.map(yr => [yr, yr + ' 年后'])), String(edit.year))}
        <label>愿景<input name="t" required defaultValue={edit.row?.t} /></label>
      </>}
      {edit.table === 'resources' && <>
        {select('type', '类型', types, edit.row?.type)}
        <label>名称<input name="n" required defaultValue={edit.row?.n} /></label>
        {select('av', '可用性', availability, edit.row?.av)}
        <label>限制（可选）<input name="lim" defaultValue={edit.row?.lim} /></label>
        {select('projectId', '关联项目（可选）', { '': '不关联', ...Object.fromEntries(projects.map(project => [project.id, project.n])) }, edit.row?.projectId ?? '')}
        <label>备注（可选）<input name="note" defaultValue={edit.row?.note} /></label>
      </>}
      {error && <p role="alert">{error}</p>}
      <div className="vision-actions">
        <button className="prototype-button primary" disabled={busy}>保存</button>
        <button type="button" className="prototype-button" onClick={close}>取消</button>
        {edit.row && !deleting && <button type="button" className="prototype-button" onClick={() => setDeleting(true)}>删除</button>}
        {deleting && <button type="button" className="prototype-button" disabled={busy} onClick={() => { setBusy(true); void onDelete() }}>确认删除</button>}
      </div>
    </form>
  </dialog>
}
