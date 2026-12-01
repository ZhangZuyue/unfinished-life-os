import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import '@fontsource-variable/bricolage-grotesque'
import { finishFocus, generateRoutines } from './application/actions'
import { Toast, type Notice } from './components/ui'
import { readState } from './data/repository'
import { day, periodType } from './domain/model'
import { dueRoutines, session } from './domain/selectors'
import { EntriesPage } from './features/entries/EntriesPage'
import { GrowthPage } from './features/growth/GrowthPage'
import { LibraryPage } from './features/library/LibraryPage'
import { HabitsPage } from './features/habits/HabitsPage'
import { PlanPage } from './features/plan/PlanPage'
import { ProjectsPage } from './features/projects/ProjectsPage'
import { ReviewPage } from './features/review/ReviewPage'
import { SettingsPage } from './features/settings/SettingsPage'
import { TaskEditor, type TaskEdit } from './features/tasks/TaskEditor'
import { TodayPage } from './features/today/TodayPage'
import { VisionPage } from './features/vision/VisionPage'
import { localDate } from './lib/calendar'
import { useMedia } from './motion/effects'
import './styles.css'

const mainLinks = { today: '今天', plan: '计划', projects: '项目', review: '复盘' }
const otherLinks = { habits: '习惯', vision: '人生规划', inbox: '收件箱', library: '资料库', growth: '成长', settings: '设置' }
const getHash = () => location.hash.slice(1) || 'today'
function App() {
  const [hash, setHash] = useState(getHash)
  const [more, setMore] = useState(false)
  const [edit, setEdit] = useState<TaskEdit>()
  const [notice, setNotice] = useState<Notice>()
  const [page, arg, date] = hash.split('/')
  const darkSystem = useMedia('(prefers-color-scheme: dark)')
  const reducedSystem = useMedia('(prefers-reduced-motion: reduce)')
  const seq = useRef(0)
  const notify = useCallback((text: string, undo?: () => Promise<unknown>) => setNotice({ text, undo, key: ++seq.current }), [])
  const report = useCallback((error: unknown) => notify(error instanceof Error && !error.message.startsWith('[') ? error.message : '本地写入失败，请重试。'), [notify])
  const result = useLiveQuery(() => readState().then(state => ({ state, error: '' })).catch(() => ({ state: undefined, error: '无法打开本地数据库。请检查浏览器存储设置后重试。' })))
  const state = result?.state
  const zone = state?.settings.timezone ?? 'Asia/Tokyo'
  const [, setDayKey] = useState(() => localDate(Date.now(), zone))
  const today = localDate(Date.now(), zone)
  const light = state?.settings.theme === 'light' || (state?.settings.theme === 'system' && !darkSystem)
  const reduced = reducedSystem || state?.settings.motionLevel === 'reduced'
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = light ? 'light' : 'dark'
    document.documentElement.classList.toggle('calm', reduced)
    document.querySelector('meta[name=theme-color]')?.setAttribute('content', light ? '#F1F2F4' : '#0C0C0F')
  }, [light, reduced])
  useEffect(() => {
    const update = () => { setHash(getHash()); setMore(false); setEdit(undefined); setNotice(undefined); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  useEffect(() => {
    const tick = () => setDayKey(localDate(Date.now(), zone))
    const timer = window.setInterval(tick, 1000)
    tick()
    document.addEventListener('visibilitychange', tick)
    return () => { clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [zone])
  const needsRoutines = state && dueRoutines(state, today).length > 0
  useEffect(() => {
    if (needsRoutines) void generateRoutines(today).catch(report)
  }, [needsRoutines, report, today])
  const running = state && session(state)
  const runningId = running?.status === 'running' ? running.id : undefined
  const deadline = running?.deadlineAt
  useEffect(() => {
    if ((!page || page === 'today') || !runningId || deadline === undefined) return
    const finish = () => {
      if (Date.now() >= deadline) void finishFocus(runningId).then(done => {
        if (done) notify('完成一个番茄，休息 5 分钟吧')
      }).catch(report)
    }
    const timer = window.setTimeout(finish, Math.max(0, deadline - Date.now()))
    finish()
    document.addEventListener('visibilitychange', finish)
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange', finish) }
  }, [deadline, page, runningId, notify, report])
  const reviewPeriod = periodType.safeParse(arg).data
  const reviewDate = day.safeParse(date).data
  function link(name: string, label: string) {
    return <a key={name} href={'#' + name} aria-current={page === name ? 'page' : undefined}>{label}</a>
  }
  let content
  if (state) {
    switch (page) {
      case 'plan': content = <PlanPage state={state} today={today} edit={setEdit} report={report} />; break
      case 'projects': content = <ProjectsPage key={arg ?? 'list'} id={arg} state={state} edit={setEdit} report={report} notify={notify} />; break
      case 'review': content = <ReviewPage key={hash} state={state} today={today} initialPeriod={reviewPeriod} initialDate={reviewDate} notify={notify} />; break
      case 'habits': content = <HabitsPage state={state} today={today} report={report} />; break
      case 'vision': content = <VisionPage state={state} today={today} />; break
      case 'settings': content = <SettingsPage state={state} today={today} notify={notify} report={report} />; break
      case 'inbox': content = <EntriesPage key={hash} add={arg === 'new'} state={state} report={report} notify={notify} />; break
      case 'library': content = <LibraryPage key={hash} add={arg === 'new'} state={state} today={today} report={report} editTask={setEdit} />; break
      case 'growth': content = <GrowthPage key={hash} state={state} today={today} report={report} notify={notify} light={light} reduced={reduced} add={arg === 'new'} />; break
      default: content = <TodayPage state={state} today={today} light={light} reduced={reduced} edit={setEdit} notify={notify} report={report} />
    }
  }
  return <>
    <nav className="navigation" aria-label="主导航"><a className="brand" href="#today"><i aria-hidden="true" />Unfinished</a>
      <div className="nav-links">{Object.entries(mainLinks).map(([key, label]) => link(key, label))}
        <button aria-expanded={more} aria-controls="other-nav" onClick={() => setMore(!more)}>更多</button>
      </div>
      <div id="other-nav" className="more-menu" hidden={!more}>{Object.entries(otherLinks).map(([key, label]) => link(key, label))}</div>
      {running?.status === 'running' && page !== 'today' && <a className="running-link" href="#today">专注进行中</a>}
    </nav>
    {content ?? <main className="wrap"><p role={result?.error ? 'alert' : 'status'}>{result?.error || '正在读取本地记录…'}</p></main>}
    {state && edit && <TaskEditor state={state} edit={edit} close={() => setEdit(undefined)} saved={() => {
      setEdit(undefined); notify(edit.task ? '已保存任务' : edit.libraryId ? '已添加实践行动' : '已添加任务')
    }} />}
    <Toast notice={notice} close={() => setNotice(undefined)} />
  </>
}
createRoot(document.getElementById('root')!).render(<App />)
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  void navigator.serviceWorker.register(import.meta.env.BASE_URL + 'sw.js').catch(error => console.error('PWA registration failed', error))
}
