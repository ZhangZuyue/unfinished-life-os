import { useState } from 'react'
import { saveRecord } from '../../application/actions'
import { Card, Dialog, Field, Fields, number, option, string } from '../../components/ui'
import type { State } from '../../domain/model'

const labels = { value: '价值观', dream: '梦想花园', vision: '愿景时间轴', resource: '资源' }
type Entry = State['vision'][number]
type Role = State['roles'][number]
const categories = {
  value: [],
  dream: ['想拥有', '想成为', '想做'],
  vision: [],
  resource: ['经验', '技能', '资格', '金钱', '人脉', '设备', '资料', '时间'],
}
export function VisionPage({ state, today }: { state: State; today: string }) {
  const [roleEdit, setRoleEdit] = useState<{ role?: Role }>()
  const [entryEdit, setEntryEdit] = useState<{ kind: Entry['kind']; entry?: Entry; year?: number }>()
  const year = Number(today.slice(0, 4))
  return <main className="wrap secondary"><header className="page-heading"><h1>人生规划</h1></header>
    <div className="secondary-grid">
      <Card title="人生角色" className="c5" action={<button className="text-button" onClick={() => setRoleEdit({})}>添加角色</button>}>
        <ul className="clean-list">{state.roles.slice().sort((a, b) => a.order - b.order).map(role => <li key={role.id} className="list-row"><div><b><span className="role-dot" style={{ background: role.color }} />{role.title}</b><p className="preserve muted">{role.description}{role.archivedAt && ' · 已归档'}</p></div><button className="text-button" onClick={() => setRoleEdit({ role })}>编辑</button></li>)}</ul>
        {!state.roles.length && <p className="muted">按你现在想关注的生活角色开始。</p>}
      </Card>
      {(Object.keys(labels) as Entry['kind'][]).map(kind => {
        const records = state.vision.filter(entry => entry.kind === kind).sort((a, b) => kind === 'vision' ? (a.year ?? 0) - (b.year ?? 0) : a.order - b.order)
        return <Card key={kind} title={labels[kind]} className="c5" action={<button className="text-button" onClick={() => setEntryEdit({ kind })}>添加{labels[kind] === '愿景时间轴' ? '愿景' : labels[kind]}</button>}>
          {kind === 'vision' && <div className="inline-actions">{[1, 3, 5, 10].map(offset => <button className="pill" key={offset} onClick={() => setEntryEdit({ kind, year: year + offset })}>{offset} 年后</button>)}</div>}
          {!records.length && <p className="muted">暂无记录。</p>}
          <ul className="clean-list">{records.map(entry => <li key={entry.id} className="list-row"><div><b>{entry.year && entry.year + ' · '}{entry.title}</b>
            <p className="muted">{[entry.category, entry.status, state.roles.find(r => r.id === entry.roleId)?.title].filter(Boolean).join(' · ')}</p>
            {entry.kind === 'vision' && state.goals.some(g => g.visionId === entry.id) && <p>关联目标 · {state.goals.filter(g => g.visionId === entry.id).map(g => g.title).join('、')} <a className="text-button" href="#plan">查看计划</a></p>}
            {entry.projectId && <a className="text-button" href={'#projects/' + entry.projectId}>{state.projects.find(p => p.id === entry.projectId)?.title}</a>}
            {entry.description && <p className="preserve">{entry.description}</p>}{entry.availability && <p>可用性 · {entry.availability}</p>}{entry.constraints && <p>限制 · {entry.constraints}</p>}
          </div><button className="text-button" onClick={() => setEntryEdit({ kind, entry })}>编辑</button></li>)}</ul>
        </Card>
      })}
    </div>
    {roleEdit && <Dialog title={roleEdit.role ? '编辑角色' : '添加角色'} close={() => setRoleEdit(undefined)}><Fields submit={async f => {
      await saveRecord('roles', { title: string(f, 'title'), color: string(f, 'color'), description: string(f, 'description'),
        order: number(f, 'order'), archivedAt: f.has('archived') ? roleEdit.role?.archivedAt ?? new Date().toISOString() : undefined }, roleEdit.role?.id)
      setRoleEdit(undefined)
    }}>
      <Field label="角色名称"><input name="title" defaultValue={roleEdit.role?.title} autoFocus required /></Field>
      <Field label="理想状态与描述"><textarea name="description" defaultValue={roleEdit.role?.description} /></Field>
      <Field label="颜色"><input name="color" type="color" defaultValue={roleEdit.role?.color ?? '#A78BFA'} /></Field>
      <Field label="排序"><input name="order" type="number" defaultValue={roleEdit.role?.order ?? state.roles.length} /></Field>
      {roleEdit.role && <Field label="归档角色"><input name="archived" type="checkbox" defaultChecked={!!roleEdit.role.archivedAt} /></Field>}
    </Fields></Dialog>}
    {entryEdit && <Dialog title={(entryEdit.entry ? '编辑' : '添加') + labels[entryEdit.kind]} close={() => setEntryEdit(undefined)}>
      <Fields submit={async f => {
        await saveRecord('vision', {
          kind: entryEdit.kind, title: string(f, 'title'), description: string(f, 'description'), category: string(f, 'category'),
          status: string(f, 'status'), roleId: option(f, 'role'), projectId: option(f, 'project'), year: entryEdit.kind === 'vision' ? number(f, 'year') : undefined,
          availability: string(f, 'availability'), constraints: string(f, 'constraints'), order: number(f, 'order'),
        }, entryEdit.entry?.id)
        setEntryEdit(undefined)
      }}>
        <Field label="名称"><input name="title" defaultValue={entryEdit.entry?.title} required autoFocus /></Field>
        <Field label="描述"><textarea name="description" defaultValue={entryEdit.entry?.description} /></Field>
        {!!categories[entryEdit.kind].length && <Field label="类别"><select name="category" defaultValue={entryEdit.entry?.category}>{categories[entryEdit.kind].map(category => <option key={category}>{category}</option>)}</select></Field>}
        {entryEdit.kind === 'dream' && <>
          <Field label="状态"><select name="status" defaultValue={entryEdit.entry?.status}>{['想法', '探索', '已转化项目', '暂停', '实现'].map(status => <option key={status}>{status}</option>)}</select></Field>
          <Field label="关联项目"><select name="project" defaultValue={entryEdit.entry?.projectId}><option value="">无</option>{state.projects.map(p => <option key={p.id} value={p.id}>{p.title}</option>)}</select></Field>
        </>}
        {entryEdit.kind === 'vision' && <Field label="目标年份"><input name="year" type="number" min="1900" max="9999" required defaultValue={entryEdit.entry?.year ?? entryEdit.year ?? year + 1} /></Field>}
        {(entryEdit.kind === 'vision' || entryEdit.kind === 'dream') && <Field label="角色"><select name="role" defaultValue={entryEdit.entry?.roleId}><option value="">无</option>{state.roles.filter(r => !r.archivedAt || r.id === entryEdit.entry?.roleId).map(r => <option key={r.id} value={r.id}>{r.title}</option>)}</select></Field>}
        {entryEdit.kind === 'resource' && <><Field label="可用性"><input name="availability" defaultValue={entryEdit.entry?.availability} /></Field><Field label="限制"><input name="constraints" defaultValue={entryEdit.entry?.constraints} /></Field></>}
        <Field label="排序"><input name="order" type="number" defaultValue={entryEdit.entry?.order ?? state.vision.length} /></Field>
      </Fields>
    </Dialog>}
  </main>
}

