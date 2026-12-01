import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { completeTask, orderTask, pinTask, scheduleTask, setEnergy, setSettings, undoCompletion } from '../../application/actions'
import { Card, displayMinutes } from '../../components/ui'
import type { Energy, State } from '../../domain/model'
import { progress, session, todayActions } from '../../domain/selectors'
import { addDays, dateLabel } from '../../lib/calendar'
import { CelebrationLayer } from '../../motion/CelebrationLayer'
import { useAnimatedNumber, useSparks } from '../../motion/effects'
import { HabitMatrix } from '../habits/HabitMatrix'
import { projectLabel } from '../projects/ProjectsPage'
import type { TaskEdit } from '../tasks/TaskEditor'
import { FocusTimer } from './FocusTimer'
import { DailyReflection } from './DailyReflection'

type Props = {
  state: State; today: string; light: boolean; reduced: boolean; edit: (value: TaskEdit) => void;
  notify: (text: string, undo?: () => Promise<unknown>) => void; report: (error: unknown) => void;
}
const energyNames: Record<Energy, string> = { low: '低', normal: '普通', high: '充沛' }
const greetings = { low: '低精力：只做最小的一步就算数。', normal: '先做一件小事，剩下的会跟上来。', high: '状态不错，先从重要的大任务开始。' }
export function TodayPage({ state, today, light, reduced, edit, notify, report }: Props) {
  const energySetting = state.energy.find(e => e.localDate === today)?.level
  const energy = energySetting ?? 'normal'
  const [view, setView] = useState<'actions' | 'all' | 'timeline'>('actions')
  const [signal, setSignal] = useState(0)
  const [pop, setPop] = useState<string>()
  const [menu, setMenu] = useState<string>()
  const taskList = useRef<HTMLUListElement>(null)
  const rows = useRef(new Map<string, { top: number; left: number }>())
  const focusBack = useRef<HTMLElement | null>(null)
  const busy = useRef(new Set<string>())
  const ring = useRef<HTMLDivElement>(null)
  const burst = useSparks(reduced, light)
  const p = progress(state, today)
  const full = p.total > 0 && p.done === p.total
  const fireworks = full && state.settings.celebrationEnabled && !reduced
  const celebrationBurst = useSparks(!fireworks, light)
  const drawn = useRef(0)
  const pulse = useRef<Animation>(null)
  useEffect(() => {
    if (!fireworks) { pulse.current?.cancel(); return }
    if (!signal || drawn.current === signal) return
    drawn.current = signal
    celebrationBurst(ring.current, 30)
    if (!light && ring.current) {
      pulse.current?.cancel()
      pulse.current = ring.current.animate([{ filter: 'none' }, { filter: 'drop-shadow(0 0 40px #ff6a1fe6)', offset: .4 }, { filter: 'none' }], { duration: 1200, easing: 'ease-out' })
    }
  }, [celebrationBurst, fireworks, light, signal])
  useEffect(() => () => pulse.current?.cancel(), [])
  const percent = useAnimatedNumber(full ? 100 : p.percent === 100 ? 99 : p.percent, reduced)
  const recommended = todayActions(state, today, energy).filter(r => r.item.status === 'planned').slice(0, 3)
  const selected = todayActions(state, today, energy, view === 'all')
  const items = view === 'timeline' ? selected.slice().sort((a, b) => (a.task.scheduledStart ?? '99').localeCompare(b.task.scheduledStart ?? '99')) : selected
  const layoutOrder = items.map(row => row.item.id).join(',')
  const focus = session(state)
  const announceFocus = useCallback((anchor: Element | null) => {
    burst(anchor, 34)
    notify('完成一个番茄，休息 5 分钟吧')
  }, [burst, notify])
  useLayoutEffect(() => {
    const list = taskList.current
    if (!list) return
    if (focusBack.current?.isConnected && document.activeElement === document.body) focusBack.current.focus({ preventScroll: true })
    focusBack.current = null
    const positions = new Map<string, { top: number; left: number }>()
    const animations: Animation[] = []
    for (const node of list.querySelectorAll<HTMLElement>('.task-slot')) {
      const top = node.offsetTop, left = node.offsetLeft
      const key = node.dataset.id!
      positions.set(key, { top, left })
      const old = rows.current.get(key)
      if (!reduced && old && (old.top !== top || old.left !== left)) {
        animations.push(node.animate([{ transform: 'translate(' + (old.left - left) + 'px,' + (old.top - top) + 'px)' }, { transform: 'translate(0,0)' }], { duration: 250, easing: 'cubic-bezier(.2,.8,.25,1)' }))
      }
    }
    rows.current = positions
    return () => { for (const animation of animations) animation.cancel() }
  }, [layoutOrder, reduced]) // Track layout order, not timer or particle updates.
  function run(action: Promise<unknown>) { void action.catch(report) }
  function celebrate() {
    if (!reduced && state.settings.celebrationEnabled) {
      setSignal(n => n + 1)
    }
  }
  return <div className={'wrap today' + (focus?.status === 'running' && state.settings.focusDimmingEnabled ? ' focusing' : '') + (fireworks ? ' party' : '')}>
    <header className="top">
      <div><h1>{dateLabel(today)}</h1><p className="energy-greeting" key={energy}>{greetings[energy]}</p></div>
      <div className="tools">
        <a href="#plan" className="pill header-week">周计划</a><a href="#inbox/new" className="pill">快速记录</a><button className="pill" onClick={() => edit({ date: today })}>快速添加</button>
        <button className="pill" onClick={() => run(setSettings({ theme: light ? 'dark' : 'light' }))}>{light ? '深色版' : '浅色版'}</button>
        <button className="pill" aria-pressed={state.settings.motionLevel === 'reduced'} onClick={() => run(setSettings({ motionLevel: state.settings.motionLevel === 'reduced' ? 'full' : 'reduced' }))}>减少动效</button>
      </div>
    </header>
    <main className="dashboard"><div className="grid">
      <Card className="hero c1" title="今日进度">
        <div className="ring" ref={ring}>
          <svg viewBox="0 0 120 120" aria-hidden="true"><circle className="t" cx="60" cy="60" r="54" /><circle className="p" cx="60" cy="60" r="54" style={{ strokeDashoffset: 339.3 * (1 - (p.total ? p.done / p.total : 0)) }} /></svg>
          <b><span aria-hidden="true">{percent}</span><small aria-live="polite">{p.total ? p.done + ' / ' + p.total + ' 完成' : '尚未安排'}</small></b>
        </div>
        <div className="msg">{!p.total ? '点“快速添加”开始' : full ? '今天安排的行动都完成了' : !p.done ? '从最上面那一件开始。' : '动起来了，再来一件？'}</div>
        {(p.hasTime || p.extra > 0) && <div className="muted progress-meta">{p.hasTime && '实际投入 ' + displayMinutes(p.minutes) + ' 分钟'}{p.hasTime && p.extra > 0 && ' · '}{p.extra > 0 && '额外完成 ' + p.extra + ' 项'}</div>}
        <div className="energy" role="group" aria-label="今天的精力">
          {(Object.keys(energyNames) as Energy[]).map(level => <button key={level} aria-pressed={energySetting === level} onClick={() => run(setEnergy(level))}>{energyNames[level]}</button>)}
        </div>
        {fireworks && <button className="text-button" onClick={celebrate}>再放一次烟花</button>}
      </Card>
      <div className="col"><Card className="c2 fill" title="今日行动" action={<div className="card-actions">
        <button className="text-button" aria-pressed={view === 'all'} onClick={() => { setMenu(undefined); setView(view === 'all' ? 'actions' : 'all') }}>全部任务</button>
        <button className="text-button" aria-pressed={view === 'timeline'} onClick={() => { setMenu(undefined); setView(view === 'timeline' ? 'actions' : 'timeline') }}>时间轴</button>
      </div>}>
        {!items.length && <div className="empty"><p>{p.total ? '当前没有可推荐的行动。' : '尚未安排'}</p><button className="pill primary" onClick={() => edit({ date: today })}>添加一项行动</button></div>}
        <ul className="tasks" ref={taskList}>{items.map(({ task, item }, index) => {
          const done = item.status === 'completed'
          const mini = done ? item.variant === 'minimum' : !!task.minimumAction && energy === 'low'
          const completion = done ? state.events.find(event => event.id === item.eventId) : undefined
          const name = typeof completion?.payload.actionTitle === 'string' ? completion.payload.actionTitle : mini ? task.minimumAction || task.title : task.title
          const estimate = completion && 'estimateMinutes' in completion.payload
            ? typeof completion.payload.estimateMinutes === 'number' ? completion.payload.estimateMinutes : undefined
            : mini ? task.minimumEstimateMinutes : task.estimateMinutes
          const project = state.projects.find(p => p.id === task.projectId)
          const priority = !done && task.id === recommended[0]?.task.id && view !== 'timeline'
          const previous = items[index - 1]
          const divider = view === 'timeline' && (!index || (!task.scheduledStart && !!previous?.task.scheduledStart))
          return <li className="task-slot" data-id={item.id} key={item.id}>
            {divider && <p className="timeline-label">{task.scheduledStart ? '已安排时间' : '未安排时间'}</p>}
            <div className={'task' + (priority ? ' focus' : '') + (done ? ' done' : '') + (pop === item.id && done ? ' pop' : '')} onAnimationEnd={() => setPop(current => current === item.id ? undefined : current)} style={{ '--c': project?.color ?? '#60A5FA' } as CSSProperties}>
              <span className="dot" aria-hidden="true" />
              <div className="tx"><div className="nm">{name}</div>
                <div className="meta">{mini && <span className="tag">最小行动</span>}{view === 'timeline' && task.scheduledStart && task.scheduledStart + (task.scheduledEnd ? '–' + task.scheduledEnd : '') + ' · '}
                  {project?.title && project.title + ' · '}{estimate !== undefined ? '计划 ' + estimate + ' 分钟' : '未设估时'}
                  {task.priority > 0 && ' · ' + (task.priority === 2 ? '紧急' : '高优先级')}{!done && energy === 'low' && !mini && ' · 可定义最小行动'}</div>
              </div>
              <button className="task-menu" aria-expanded={menu === item.id} aria-label={'操作：' + task.title} onClick={() => setMenu(menu === item.id ? undefined : item.id)}>⋯</button>
              <button className="chk" aria-pressed={done} aria-label={(done ? '撤销完成：' : '完成：') + task.title} onClick={async event => {
                if (busy.current.has(item.id)) return
                const target = event.currentTarget
                busy.current.add(item.id)
                if (target === document.activeElement) focusBack.current = target
                try {
                  if (done && item.eventId) await undoCompletion(item.eventId)
                  else if (!done) {
                    const result = await completeTask(task.id, item.id, mini ? 'minimum' : 'full')
                    if (result) {
                      setPop(item.id); burst(target, 16)
                      if (result.celebrate) celebrate()
                      notify('完成了「' + (mini ? task.minimumAction : task.title) + '」', () => undoCompletion(result.eventId))
                    }
                  }
                } catch (e) { report(e) } finally { busy.current.delete(item.id) }
              }}><svg viewBox="0 0 28 28" aria-hidden="true"><path d="M5 15 L12 22 L23 6" /></svg></button>
            </div>
            {menu === item.id && <div className="row-actions">
              <button className="pill" onClick={() => { setMenu(undefined); edit({ task, item }) }}>编辑任务</button>
              {!done && <>
                <button className="pill" onClick={() => { setMenu(undefined); run(pinTask(item.id)) }}>{item.pinned ? '取消设为重点' : '设为重点'}</button>
                <button className="pill" onClick={() => { setMenu(undefined); run(scheduleTask(task.id, addDays(today, 1), item.id)) }}>延期到明天</button>
                <button className="pill" onClick={() => { setMenu(undefined); run(scheduleTask(task.id, undefined, item.id)) }}>移除今日安排</button>
                {index > 0 && previous?.item.status === 'planned' && view !== 'timeline' && <button className="pill" onClick={() => {
                  const ids = items.map(r => r.item.id)
                  ;[ids[index - 1], ids[index]] = [ids[index], ids[index - 1]]
                  run(orderTask(item.id, ids))
                }}>上移</button>}
              </>}
            </div>}
          </li>
        })}</ul>
        <DailyReflection records={state.dailyReflections} today={today} notify={notify} />
      </Card>
      <FocusTimer state={state} today={today} suggested={recommended[0]?.task}
        tasks={state.tasks.filter(t => !t.archivedAt && t.status !== 'done')} success={announceFocus} error={report} announce={notify} />
      </div>
      <div className="col"><Card className="c4 fill" title="本周习惯" action={<a className="text-button" href="#habits">管理习惯</a>}>
        <HabitMatrix state={state} today={today} burst={burst} error={report} />
      </Card><Card className="c5" title="项目" action={<a className="text-button" href="#projects">查看项目</a>}>
        <div className="proj">{state.projects.filter(p => ['active', 'dormant', 'blocked'].includes(p.status)).slice(0, 6).map(project =>
          <a key={project.id} className={'pj' + (project.status === 'dormant' ? ' sleep' : '')} href={'#projects/' + project.id} style={{ '--c': project.color } as CSSProperties}>
            <i aria-hidden="true" /><div><b>{project.title}</b><span>{projectLabel[project.status]}{project.nextAction && ' · ' + project.nextAction}</span></div>
          </a>)}
          {!state.projects.some(p => ['active', 'dormant', 'blocked'].includes(p.status)) && <p className="muted">还没有活动、休眠或等待中的项目。</p>}
        </div>
      </Card></div>
    </div></main>
    <CelebrationLayer enabled={fireworks} signal={signal} light={light} />
  </div>
}

