import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { PageNav } from './PageNav'
import { Card } from './TodayCards'
import { dayKey } from './tasks'
import { preferences, weekDates } from './todayData'
import {
  readReview, reviewFields, reviewHistory, reviewRange, saveReviewDraft, saveWeeklyReview,
  type ReviewAnswers, type ReviewStats, type WeeklyReview,
} from './review'

const keys = Object.keys(reviewFields) as (keyof typeof reviewFields)[]
const empty: ReviewAnswers = { a: '', b: '', c: '', d: '' }
const savedTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' })

export function ReviewPage() {
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [offset, setOffset] = useState(0)
  const dates = weekDates(day, offset)
  const week = dates[0]
  const currentWeek = weekDates(day)[0]
  const result = useLiveQuery(() => readReview(week, currentWeek), [week, currentWeek])
  const selected = result?.stats.wk === week ? result : undefined
  const history = useLiveQuery(reviewHistory)
  const saved = useLiveQuery(() => preferences.get('preferences'))

  useEffect(() => {
    const refresh = () => setDay(dayKey(new Date()))
    const interval = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  return <div className="app" data-theme={saved?.theme ?? 'dark'} data-calm={saved?.calm ?? false}>
    <main className="wrap">
      <header className="today-header"><div><h1>复盘</h1><p>记录这一周做了什么，以及接下来想调整什么。</p></div></header>
      <PageNav page="review" />
      <div className="plan-toolbar">
        <div className="plan-week-nav" aria-label="复盘周期">
          <button className="pill" onClick={() => setOffset(value => value - 1)}>上一周</button>
          <strong>{reviewRange(week, dates[6])}</strong>
          <button className="pill" disabled={offset === 0} onClick={() => setOffset(value => Math.min(0, value + 1))}>下一周</button>
          {offset !== 0 && <button className="pill" onClick={() => setOffset(0)}>回到本周</button>}
        </div>
      </div>

      {selected ? <>
        <section aria-label="实时周统计" className="review-live" key={'stats:' + week}><ReviewMetrics stats={selected.stats} /></section>
        <ReviewEditor key={'draft:' + week} week={week} draft={selected.draft} />
      </> : <p className="muted">读取周记录…</p>}

      <section aria-label="历史复盘" className="review-history">
        <h2>历史复盘</h2>
        {history?.length === 0 && <p className="muted">还没有保存过复盘。</p>}
        {history?.map(snapshot => <ReviewHistory key={snapshot.id} snapshot={snapshot} />)}
      </section>
    </main>
  </div>
}

function ReviewMetrics({ stats }: { stats: ReviewStats }) {
  const totalEvents = stats.ev.pause + stats.ev.restart + stats.ev.complete + stats.ev.start
  return <>
    {stats.theme && <p className="muted review-theme">本周主题 {stats.theme}</p>}
    <div className="review-grid">
      <Card label="任务完成" className="review-metric">
        <h2>任务完成</h2><p className="review-number">{stats.done} / {stats.planned}</p>
        <div className="focus-track" aria-hidden="true"><i style={{ width: (stats.planned ? stats.done / stats.planned * 100 : 0) + '%' }} /></div>
        <p className="muted">{stats.planned ? '按这一周安排的任务统计' : '这一周没有安排任务'}</p>
      </Card>
      <Card label="习惯达成" className="teal review-metric">
        <h2>习惯达成</h2><p className="review-number">{stats.achieved} / {stats.tracked}</p>
        <ul className="review-habits">{stats.habits.map((habit, index) => <li key={index}>
          <span>{habit.n}</span><strong>{habit.k === null ? '无记录' : habit.k + ' / ' + habit.t + ' ' + habit.u}
            {habit.src === 'hist' && <small> 周汇总</small>}</strong>
        </li>)}</ul>
      </Card>
      <Card label="实际记录时长" className="review-metric">
        <h2>实际记录时长</h2><p className="review-number">{stats.focus + stats.habMin} 分钟</p>
        <p className="muted">专注计时 {stats.focus} 分钟 · {stats.sessions} 个番茄</p>
        <p className="muted">分钟型习惯 {stats.habMin} 分钟</p>
        <p className="muted review-estimate">已完成任务的计划估算 {stats.est} 分钟</p>
        {stats.sessions === 0 && stats.habMin === 0 && <p className="muted">这一周没有计入实际投入的记录。</p>}
      </Card>
      <Card label="项目变化" className="teal review-metric">
        <h2>项目变化</h2><p className="review-number">{totalEvents} 次</p>
        <p className="muted">开始 {stats.ev.start} · 暂停 {stats.ev.pause} · 重新启动 {stats.ev.restart} · 完成 {stats.ev.complete}</p>
      </Card>
    </div>
    {stats.habits.some(habit => habit.src === 'none') && <p className="muted review-coverage">部分习惯在这一周缺少打卡或导入周汇总。</p>}
  </>
}

function ReviewEditor({ week, draft }: { week: string; draft: Partial<ReviewAnswers> }) {
  const [answers, setAnswers] = useState<ReviewAnswers>(() => ({ ...empty, ...draft }))
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const revision = useRef(0)

  async function update(key: keyof ReviewAnswers, value: string) {
    const write = ++revision.current
    setAnswers(previous => ({ ...previous, [key]: value }))
    setStatus('正在保存草稿')
    try {
      await saveReviewDraft(week, key, value)
      if (revision.current === write) setStatus('草稿已保存')
    } catch {
      if (revision.current === write) setStatus('草稿保存失败，请重试。')
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    revision.current++
    setBusy(true)
    setStatus('正在保存复盘')
    try {
      await saveWeeklyReview(week, answers)
      setAnswers(empty)
      setStatus('已保存周复盘快照')
    } catch { setStatus('复盘保存失败，请重试。') }
    finally { setBusy(false) }
  }

  return <Card label="填写周复盘" className="review-editor">
    <h2>填写周复盘</h2>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="review-questions">
        {keys.map(key => <label key={key}>{reviewFields[key]}
          <textarea rows={3} value={answers[key]} onChange={e => void update(key, e.target.value)} />
        </label>)}
      </fieldset>
      <div className="tools"><button className="primary" disabled={busy}>保存周复盘</button>
        <span className="muted" role="status">{status}</span></div>
    </form>
  </Card>
}

function ReviewHistory({ snapshot }: { snapshot: WeeklyReview }) {
  return <details className="card teal review-snapshot">
    <summary>{snapshot.range ?? snapshot.wk} · 保存于 <time dateTime={snapshot.savedAt}>{savedTime.format(new Date(snapshot.savedAt))}</time></summary>
    <p className="muted review-coverage">以下数据来自保存时的快照。</p>
    <ReviewMetrics stats={snapshot.stats} />
    <dl className="review-answers">{keys.map(key => <div key={key}>
      <dt>{reviewFields[key]}</dt><dd>{snapshot.answers[key] || '—'}</dd>
    </div>)}</dl>
  </details>
}
