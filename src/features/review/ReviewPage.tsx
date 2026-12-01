import { useMemo, useRef, useState } from 'react'
import { saveReview } from '../../application/actions'
import { Card, Field, Fields, displayMinutes, string } from '../../components/ui'
import type { Period, State } from '../../domain/model'
import { reviewSnapshot } from '../../domain/review'
import { addDays, periodBounds } from '../../lib/calendar'
import { PeriodSelect, periodLabels } from '../plan/PlanPage'
import { ReviewCharts } from './ReviewCharts'

const weekly = ['做了什么', '哪些做得好', '遇到了什么阻碍', '下一周重点']
const long = ['实际成果', '计划偏差', '需要调整的目标', '愿景推进', '下一阶段重点']
type Review = State['reviews'][number]

export function ReviewPage({ state, today, initialPeriod = 'week', initialDate = today, notify }: {
  state: State; today: string; initialPeriod?: Period; initialDate?: string; notify: (message: string) => void;
}) {
  const summaryRef = useRef<HTMLDivElement>(null)
  const editorRef = useRef<HTMLDivElement>(null)
  const historyRef = useRef<HTMLDivElement>(null)
  const [anchor, setAnchor] = useState(initialDate)
  const [period, setPeriod] = useState<Period>(initialPeriod)
  const [view, setView] = useState<{ mode: 'latest' | 'live' } | { mode: 'history'; id: string }>({ mode: 'latest' })
  const { start, end } = periodBounds(anchor, period, state.settings.weekStart)
  const history = state.reviews.filter(r => r.period === period && r.startDate <= end && r.endDate >= start).slice().reverse()
    .sort((a, b) => b.savedAt.localeCompare(a.savedAt))
  const latest = history.find(r => r.startDate === start && r.endDate === end)
  const selected = view.mode === 'latest' ? latest : view.mode === 'history' ? history.find(r => r.id === view.id) : undefined
  const summary = useMemo(() => selected?.snapshot ?? reviewSnapshot(state, period, start, end, today),
    [selected, state, period, start, end, today])
  const chartStart = selected?.startDate ?? start
  const chartEnd = selected?.endDate ?? end
  const questions = period === 'week' ? weekly : period === 'year' ? [...long, '回顾价值观'] : long
  const dateTime = useMemo(() => new Intl.DateTimeFormat('zh-CN', {
    dateStyle: 'medium', timeStyle: 'medium', timeZone: state.settings.timezone,
  }), [state.settings.timezone])
  const readableStamp = (review: Review) => dateTime.format(new Date(review.savedAt))
  const changeDate = (date: string) => { setAnchor(date); setView({ mode: 'latest' }) }
  const showLive = () => setView(selected ? { mode: 'live' } : { mode: 'history', id: (latest ?? history[0]).id })
  const chartId = selected?.id ?? period + start
  return <main className="wrap secondary review-page">
    <header className="page-heading"><h1>复盘</h1><PeriodSelect period={period} change={p => { setPeriod(p); setView({ mode: 'latest' }) }} /></header>
    <div className="inline-actions">
      <button className="pill" onClick={() => changeDate(addDays(start, -1))}>上一周期</button>
      <button className="pill" onClick={() => changeDate(today)}>回到当前</button>
      <button className="pill" onClick={() => changeDate(addDays(end, 1))}>下一周期</button>
      <span className="review-period">{start} — {end}</span>
      <button className="text-button" onClick={() => editorRef.current?.focus()}>写复盘</button>
      {history.length > 0 && <button className="text-button" onClick={() => historyRef.current?.focus()}>查看历史版本</button>}
    </div>
    <div ref={summaryRef} role="group" tabIndex={-1} aria-label="复盘统计区">
    <Card title={selected ? '已保存快照' : '实时统计'} className="review c5" action={(history.length > 0) &&
      <button className="text-button" onClick={showLive}>{selected ? '查看实时统计' : '查看已保存快照'}</button>}>
      {selected && <p className="muted">保存于 <time dateTime={selected.savedAt}>{readableStamp(selected)}</time> · {chartStart} — {chartEnd}</p>}
      {summary.trends && summary.trends.asOf < chartEnd && <p className="muted">
        {summary.trends.asOf < chartStart ? '这个周期尚未开始。' : '统计截至 ' + summary.trends.asOf + '，后续日期标为未到。'}
      </p>}
      <dl className="stats review-summary">
        <div><dt>完成行动</dt><dd>{summary.completed} 项</dd></div><div><dt>其中最小行动</dt><dd>{summary.minimum} 项</dd></div>
        <div><dt>实际投入</dt><dd>{summary.minutes > 0 ? displayMinutes(summary.minutes) + ' 分钟' : '无时长记录'}</dd></div>
        <div><dt>完成任务的时长覆盖</dt><dd>{summary.trends ? summary.trends.completedTasks > 0
          ? summary.timed + ' / ' + summary.trends.completedTasks + ' 项'
          : '无已完成任务' : summary.timed + ' 项有记录'}</dd></div>
        <div><dt>项目状态变化</dt><dd>{summary.projectChanges} 次</dd></div>
        <div><dt>重新启动</dt><dd>{summary.restarted} 次</dd></div>
        <div><dt>里程碑</dt><dd>{summary.milestones} 个</dd></div>
      </dl>
      {summary.trends && <p className="muted">覆盖按本周期内完成的不同任务计算。实际投入来自 {summary.trends.timeLogCount} 条本地时长记录。</p>}
    </Card>
    </div>
    <ReviewCharts key={chartId} snapshot={summary} period={period} />
    {!!summary.dailyNotes?.length && <Card title="每日回顾" className="c5">
      <details key={chartId} open={summary.dailyNotes.length <= 7}>
        <summary>{summary.dailyNotes.length} 条一句话回顾</summary>
        <ul className="clean-list">{summary.dailyNotes.map(note => <li key={note.localDate} className="list-row">
          <time className="muted" dateTime={note.localDate}>{note.localDate}</time><p className="preserve">{note.text}</p>
        </li>)}</ul>
      </details>
    </Card>}
    <div className={history.length ? 'secondary-grid' : undefined}>
      <div ref={editorRef} role="group" tabIndex={-1} aria-label="复盘填写区">
      <Card title={periodLabels[period] + '复盘记录'} className="c2">
        {selected && selected.id !== latest?.id && <p className="muted">正在查看历史快照。此表单编辑当前所选周期 {start} — {end} 的新版本。</p>}
        <Fields key={period + start + latest?.id} label="保存复盘快照" submit={async f => {
          await saveReview({ period, startDate: start, endDate: end, answers: Object.fromEntries(questions.map(q => [q, string(f, q)])) })
          setView({ mode: 'latest' })
          notify('已保存复盘快照')
        }}>{questions.map(q => <Field label={q} key={q}><textarea name={q} defaultValue={latest?.answers[q]} /></Field>)}</Fields>
      </Card>
      </div>
      {history.length > 0 && <div ref={historyRef} role="group" tabIndex={-1} aria-label="历史版本列表"><Card title="历史快照" className="c5">
        <ul className="review-history clean-list">{history.map((review, index) => (
          <li key={review.id}>
            <button className="review-history-button" aria-pressed={selected?.id === review.id}
              onClick={() => { setView({ mode: 'history', id: review.id }); summaryRef.current?.focus() }}>
              <b>版本 {history.length - index} · <time dateTime={review.savedAt}>{readableStamp(review)}</time></b>
              <span>{review.startDate} — {review.endDate} · {review.snapshot.completed} 项行动</span>
            </button>
          </li>
        ))}</ul>
        {selected && Object.values(selected.answers).some(Boolean) && <dl className="review-answers">
          {Object.entries(selected.answers).filter(([, answer]) => answer).map(([question, answer]) =>
            <div key={question}><dt>{question}</dt><dd className="preserve">{answer}</dd></div>)}
        </dl>}
      </Card></div>}
    </div>
  </main>
}

