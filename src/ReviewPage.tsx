import { useEffect, useRef, useState, type FormEvent } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useEditUndo } from './EditUndoContext'
import { saveWithUndo, type EditReceipt } from './editUndo'
import { useReducedMotion } from './todayMotion'
import { PageNav } from './PageNav'
import { ReviewCharts } from './ReviewCharts'
import { Card } from './TodayCards'
import { dayKey, db } from './tasks'
import { readPreferences } from './todayData'
import {
  readPeriodReview, reviewFields, longerReviewFields, reviewHistory, reviewRange, saveReviewDraft, savePeriodReview,
  type ReviewAnswers, type ReviewStats, type WeeklyReview,
} from './review'
import { reviewKey, reviewKinds, reviewNames, reviewPeriod, type ReviewKind, type ReviewPeriod } from './reviewPeriods'

function fieldsFor(kind: ReviewKind) {
  if (kind === 'week') return reviewFields
  return kind === 'year' ? { ...longerReviewFields, f: '价值观回顾' } : longerReviewFields
}
function questions(kind: ReviewKind) {
  return Object.entries(fieldsFor(kind)) as [keyof ReviewAnswers, string][]
}
const empty: ReviewAnswers = { a: '', b: '', c: '', d: '' }
const savedTime = new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Tokyo' })

export function ReviewPage() {
  const [day, setDay] = useState(() => dayKey(new Date()))
  const [kind, setKind] = useState<ReviewKind>('week')
  const [offset, setOffset] = useState(0)
  const period = reviewPeriod(day, kind, offset)
  const key = reviewKey(period)
  const currentWeek = reviewPeriod(day, 'week').start
  const name = reviewNames[kind]
  const result = useLiveQuery(() => readPeriodReview(period, currentWeek), [key, currentWeek])
  const selected = result && reviewKey(result.period) === key ? result : undefined
  const history = useLiveQuery(reviewHistory)
  const saved = useLiveQuery(() => readPreferences())
  const reduced = useReducedMotion() || Boolean(saved?.calm)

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
      <PageNav page="review" />
      <header className="section-header"><div><h1>复盘</h1></div></header>
      <div className="prototype-tabs plan-view-tabs" role="group" aria-label="复盘类型">{reviewKinds.map(option =>
        <button key={option} className="prototype-button" aria-pressed={option === kind}
          onClick={() => { setKind(option); setOffset(0) }}>{reviewNames[option]}复盘</button>
      )}</div>
      <div className="plan-toolbar">
        <div className="plan-week-nav" aria-label="复盘周期">
          <button className="pill period-arrow" aria-label={'上一' + name} onClick={() => setOffset(value => value - 1)}>‹</button>
          <strong>{reviewRange(period.start, period.end)}</strong>
          <button className="pill period-arrow" aria-label={'下一' + name} disabled={offset === 0} onClick={() => setOffset(value => Math.min(0, value + 1))}>›</button>
          {offset !== 0 && <button className="pill" onClick={() => setOffset(0)}>回到本{name}</button>}
        </div>
      </div>

      {selected ? <>
        <section aria-label={kind === 'week' ? '实时周统计' : '实时' + name + '统计'} className="review-live" key={'stats:' + key}><ReviewMetrics stats={selected.stats} kind={kind} animate={kind === 'week' && !reduced} /></section>
        <ReviewEditor key={'draft:' + key} period={period} draft={selected.draft} />
      </> : <p className="muted">读取复盘记录…</p>}

      <section aria-label="历史复盘" className="review-history">
        <h2>已保存的复盘</h2>
        {history?.length === 0 && <p className="muted">还没有保存过复盘。</p>}
        {history?.map(snapshot => <ReviewHistory key={snapshot.id} snapshot={snapshot} />)}
      </section>
    </main>
  </div>
}

function ReviewNumber({ value, suffix, animate }: { value: number; suffix: string; animate: boolean }) {
  const [shown, setShown] = useState(animate ? 0 : value)
  useEffect(() => {
    if (!animate) return
    const start = performance.now()
    let frame = requestAnimationFrame(function update(now) {
      const fraction = Math.min(1, (now - start) / 550)
      setShown(Math.round(value * fraction))
      if (fraction < 1) frame = requestAnimationFrame(update)
    })
    return () => cancelAnimationFrame(frame)
  }, [value, animate])
  return <p className="review-number" aria-label={value + suffix}>{(animate ? shown : value) + suffix}</p>
}

function ReviewMetrics({ stats, kind, animate = false }: { stats: ReviewStats; kind: ReviewKind; animate?: boolean }) {
  const totalEvents = stats.ev.pause + stats.ev.restart + stats.ev.complete + stats.ev.start
  return <>
    {stats.theme && <p className="muted review-theme">{kind === 'week' ? '本周' : '本月'}主题：{stats.theme}</p>}
    <div className="review-grid">
      <Card label="任务完成" className="review-metric">
        <h2>任务完成</h2><ReviewNumber value={stats.done} suffix={' / ' + stats.planned} animate={animate} />
        <div className="focus-track" aria-hidden="true"><i style={{ width: (stats.planned ? stats.done / stats.planned * 100 : 0) + '%' }} /></div>
        <p className="muted review-caption">{kind === 'week' ? (stats.planned ? '这一周安排了 ' + stats.planned + ' 项' : '这一周没有安排任务') : (stats.planned ? '按本周期安排的任务统计' : '本周期没有安排任务')}</p>
      </Card>
      <Card label="习惯达成" className="teal review-metric">
        <h2>习惯达成</h2><ReviewNumber value={stats.achieved} suffix={' / ' + stats.tracked} animate={animate} />
        {kind !== 'week' && <p className="muted">按有记录的习惯周统计</p>}
        <ul className="review-habits">{stats.habits.map((habit, index) => <li key={index} data-achieved={habit.ok} data-unrecorded={habit.src === 'none'}>
          <span>{habit.n}</span><strong>{habit.k === null ? '无记录' : habit.k + ' / ' + habit.t + ' ' + habit.u}
            {habit.src === 'hist' && <small> 周汇总</small>}</strong>
        </li>)}</ul>
      </Card>
      <Card label="实际记录时长" className="review-metric">
        <h2>实际记录时长</h2><ReviewNumber value={stats.focus + stats.habMin} suffix=" 分钟" animate={animate} />
        <p className="muted review-caption">专注计时 {stats.focus} 分钟（{stats.sessions} 个番茄）· 分钟型习惯 {stats.habMin} 分钟</p>
        <p className="muted review-caption review-estimate">估算 {stats.est} 分钟，仅供参考，未计入实际</p>
        {stats.sessions === 0 && stats.habMin === 0 && <p className="muted">本周期没有计入实际投入的记录。</p>}
      </Card>
      <Card label="项目变化" className="teal review-metric">
        <h2>项目变化</h2><ReviewNumber value={totalEvents} suffix=" 次" animate={animate} />
        <p className="muted review-caption">开始 {stats.ev.start} · 暂停 {stats.ev.pause} · 重新启动 {stats.ev.restart} · 完成 {stats.ev.complete}</p>
      </Card>
    </div>
    {stats.milestones && <p className="muted review-coverage">月度里程碑 {stats.milestones.done} / {stats.milestones.total} 已完成</p>}
    {Boolean(stats.excludedSummaries) && <p className="muted review-coverage">周期边界的部分旧周汇总缺少逐日明细，相关天数按已有逐日记录统计。</p>}
    {stats.series && <ReviewCharts series={stats.series} kind={kind} />}
    {stats.habits.some(habit => habit.src === 'none') && <p className="muted review-coverage">部分习惯在本周期缺少打卡或导入周汇总。</p>}
  </>
}

function ReviewEditor({ period, draft }: { period: ReviewPeriod; draft: Partial<ReviewAnswers> }) {
  const undo = useEditUndo()
  const edits = useRef<{ chain: Promise<EditReceipt | undefined> }>({ chain: Promise.resolve(undefined) })
  const [answers, setAnswers] = useState<ReviewAnswers>(() => ({ ...empty, ...draft }))
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)
  const revision = useRef(0)
  const name = reviewNames[period.kind]

  async function update(key: keyof ReviewAnswers, value: string) {
    const write = ++revision.current
    setAnswers(previous => ({ ...previous, [key]: value }))
    setStatus('正在保存草稿')
    try {
      const database = db
      const id = reviewKey(period)
      const target = edits.current
      const pending = target.chain.catch(() => undefined).then(previous =>
        saveWithUndo(database, ['drafts'], [{ table: 'drafts', id }], () => saveReviewDraft(id, key, value, database), previous))
      target.chain = pending
      const receipt = await pending
      if (revision.current !== write) return
      if (receipt?.changes?.length) undo.offer('复盘草稿', { restore: async () => {
        await receipt.restore()
        const restored = await database.table<{ value: Partial<ReviewAnswers> }>('drafts').get(id)
        setAnswers({ ...empty, ...restored?.value })
        setStatus('草稿已撤销保存')
        edits.current = { chain: Promise.resolve(undefined) }
      } })
      setStatus('草稿已保存')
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
      await edits.current.chain
      await savePeriodReview(period, answers)
      undo.clear()
      setAnswers(empty)
      setStatus('已保存' + name + '复盘快照')
    } catch { setStatus('复盘保存失败，请重试。') }
    finally { setBusy(false) }
  }

  return <Card label={'填写' + name + '复盘'} className="review-editor">
    <h2>{period.kind === 'week' ? '写下这一周' : '填写' + name + '复盘'}</h2>
    <form onSubmit={submit}>
      <fieldset disabled={busy} className="review-questions">
        {questions(period.kind).map(([key, label]) => <label key={key}>{label}
          <textarea rows={3} onFocus={() => { edits.current = { chain: Promise.resolve(undefined) } }} value={answers[key] ?? ''} onChange={e => void update(key, e.target.value)} />
        </label>)}
      </fieldset>
      <div className="tools"><button className="prototype-button primary" aria-label={'保存' + name + '复盘'} disabled={busy}>保存为快照</button>
        <small className="muted">保存后会生成带时间的快照，以后改任务或打卡不会改动它。</small>
        <span className="muted" role="status">{status}</span></div>
    </form>
  </Card>
}

function ReviewHistory({ snapshot }: { snapshot: WeeklyReview }) {
  const kind = snapshot.period?.kind ?? 'week'
  return <details className="card teal review-snapshot">
    <summary>{snapshot.period && reviewNames[kind] + '复盘 · '}{snapshot.range ?? snapshot.wk} · 保存于 <time dateTime={snapshot.savedAt}>{savedTime.format(new Date(snapshot.savedAt))}</time></summary>
    <p className="muted review-coverage">这是保存时的快照，之后修改任务或打卡不会改变它。</p>
    <ReviewMetrics stats={snapshot.stats} kind={kind} />
    <dl className="review-answers">{questions(kind).map(([key, label]) => <div key={key}>
      <dt>{label}</dt><dd>{snapshot.answers[key] || '—'}</dd>
    </div>)}</dl>
  </details>
}
