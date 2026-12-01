import { useState, type ReactNode } from 'react'
import { Card, displayMinutes } from '../../components/ui'
import type { Period, ReviewBucket, ReviewSnapshot } from '../../domain/model'

const projectMetrics = { projectChanges: '状态变化', restarted: '重新启动', milestones: '里程碑' } as const
type ProjectMetric = keyof typeof projectMetrics
type BarRow = { key: string; label: string; value: number | null; text: ReactNode; detail?: string; part?: number }

function Bars({ rows, max, name, tone }: { rows: BarRow[]; max: number; name: string; tone: 'orange' | 'teal' }) {
  return <ul className={'review-bars review-bars-' + tone} aria-label={name}>{rows.map(row =>
    <li key={row.key} className="review-bar-row" data-label-key={row.key}>
      <span className="review-bar-label">{row.label}</span>
      <span className="review-bar-track" aria-hidden="true">
        {row.value !== null && row.value > 0 && <span className="review-bar-fill" style={{ width: row.value / max * 100 + '%' }}>
          {row.part !== undefined && row.part > 0 && <span className="review-bar-part" style={{ width: row.part / row.value * 100 + '%' }} />}
        </span>}
      </span>
      <span className="review-bar-value">{row.text}</span>
      {row.detail && <small className="review-bar-detail">{row.detail}</small>}
    </li>)}</ul>
}

function bucketLabel(period: Period, { start, end }: ReviewBucket) {
  const short = (date: string) => Number(date.slice(5, 7)) + '/' + Number(date.slice(8))
  if (period === 'week') return short(start)
  if (period === 'month') return start === end ? short(start) : short(start) + '–' + short(end)
  return Number(start.slice(5, 7)) + ' 月'
}

export function ReviewCharts({ snapshot, period }: { snapshot: ReviewSnapshot; period: Period }) {
  const [projectMetric, setProjectMetric] = useState<ProjectMetric>('projectChanges')
  const { trends, habits } = snapshot
  const buckets = trends?.buckets ?? []
  const future = (b: ReviewBucket) => !!trends && b.start > trends.asOf
  const row = (b: ReviewBucket, value: number | null, text: ReactNode): BarRow => ({
    key: b.start, label: bucketLabel(period, b), value: future(b) ? null : value, text: future(b) ? '未到' : text,
  })
  return <div className="review-chart-grid">
    {trends ? <>
      <Card title="完成行动趋势" className="c2 review-chart">
        <p className="muted review-chart-caption"><span className="review-legend-minimum" aria-hidden="true" />浅橙显示其中的最小行动。</p>
        <Bars name="分段完成行动" rows={buckets.map(b => ({
          ...row(b, b.completed, b.completed + ' 项'), part: b.minimum,
          detail: !future(b) && (b.minimum || b.extra) ? [
            b.minimum ? '最小 ' + b.minimum : '', b.extra ? '计划外 ' + b.extra : '',
          ].filter(Boolean).join(' · ') : undefined,
        }))} max={Math.max(1, ...buckets.map(b => b.completed))} tone="orange" />
      </Card>
      <Card title="实际投入趋势" className="c2 review-chart">
        <p className="muted review-chart-caption">按记录归属日期汇总，含自由专注。</p>
        <Bars name="分段实际投入" rows={buckets.map(b => row(b, b.minutes, b.minutes === null ? '无记录' : displayMinutes(b.minutes) + ' 分钟'))}
          max={Math.max(1, ...buckets.map(b => b.minutes ?? 0))} tone="orange" />
      </Card>
      <Card title="项目动态趋势" className="c5 review-chart">
        <div className="review-project-controls" role="group" aria-label="项目图表指标">
          {(Object.keys(projectMetrics) as ProjectMetric[]).map(metric => <button key={metric} className="pill"
            aria-pressed={projectMetric === metric} onClick={() => setProjectMetric(metric)}>{projectMetrics[metric]}</button>)}
        </div>
        <Bars name={'分段' + projectMetrics[projectMetric]} rows={buckets.map(b => row(b, b[projectMetric], b[projectMetric] + (projectMetric === 'milestones' ? ' 个' : ' 次')))}
          max={Math.max(1, ...buckets.map(b => b[projectMetric]))} tone="teal" />
      </Card>
    </> : <Card title="历史趋势" className="c5 review-chart">
      <p className="muted">这份旧快照只保存了汇总数据。切到实时统计可查看由当前记录生成的趋势。</p>
    </Card>}
    <Card title="习惯达成率" className="c4 review-chart">
      {habits.length > 0 ? <Bars name="习惯达成数据" rows={habits.map((habit, index) => ({
        key: String(index), label: habit.title, value: habit.rate,
        text: habit.rate + '%', detail: displayMinutes(habit.achieved) + ' / ' + displayMinutes(habit.target) + ' ' + habit.unit,
      }))} max={100} tone="teal" /> : <p className="muted">这个周期没有适用的习惯目标。</p>}
    </Card>
  </div>
}

