import { useEffect, useRef, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { HabitEditor } from './HabitEditor'
import { PlanEditor } from './PlanEditor'
import { ProjectEditor } from './ProjectEditor'
import { dayKey, db } from './tasks'
import type { Project } from './projects'

export type QuickKind = 'task' | 'project' | 'habit'
const labels = { task: '任务', project: '项目', habit: '习惯' } as const

export function QuickTabs({ selected, onSelect }: { selected: QuickKind; onSelect: (kind: QuickKind) => void }) {
  return <div className="prototype-tabs quick-tabs" role="group" aria-label="快速添加类型">
    {Object.entries(labels).map(([kind, label]) => <button key={kind} type="button" className="prototype-button"
      aria-pressed={selected === kind} onClick={() => onSelect(kind as QuickKind)}>{label}</button>)}
  </div>
}

export function QuickEditor({ kind, select, close }: { kind: QuickKind; select: (kind: QuickKind) => void; close: () => void }) {
  const projects = useLiveQuery(() => db.table<Project>('projects').toArray()) ?? []
  const tabs = <QuickTabs selected={kind} onSelect={select} />
  if (kind === 'project') return <ProjectEditor tabs={tabs} close={close} />
  if (kind === 'habit') return <HabitEditor tabs={tabs} projects={projects} close={close} />
  return <PlanEditor tabs={tabs} edit={{ kind: 'task', date: dayKey(new Date()) }} parents={[]} close={close} />
}

export function QuickButton({ open }: { open: () => void }) {
  const ref = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.key.toLowerCase() !== 'n' || event.repeat || event.altKey || event.ctrlKey || event.metaKey ||
          event.defaultPrevented || !ref.current?.getClientRects().length || document.querySelector('dialog[open]') ||
          (event.target instanceof Element && event.target.closest('input, textarea, select, [contenteditable]'))) return
      event.preventDefault()
      open()
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [open])
  return <button ref={ref} type="button" className="quick-add" aria-label="快速添加" title="快速添加（N）" onClick={open}>+</button>
}

export function QuickEntry({ initial, shortcut }: { initial: QuickKind; shortcut?: () => void }) {
  const [kind, setKind] = useState<QuickKind>()
  return <>
    <QuickButton open={shortcut ?? (() => setKind(initial))} />
    {kind && <QuickEditor kind={kind} select={setKind} close={() => setKind(undefined)} />}
  </>
}
