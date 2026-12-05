import { Card } from './TodayCards'
import type { ReviewStats } from './review'
import type { ReviewKind } from './reviewPeriods'

type Bucket = NonNullable<ReviewStats['series']>[number]
const metrics = {
  effort: { title: '投入时长趋势', unit: '分钟', first: '实际投入', second: '计划估算',
    values: (row: Bucket) => [row.focus + row.habMin, row.est] },
  tasks: { title: '任务完成趋势', unit: '项', first: '已完成', second: '已安排',
    values: (row: Bucket) => [row.done, row.planned] },
}

function shortDay(date: string) {
  return Number(date.slice(5, 7)) + '/' + Number(date.slice(8))
}

export function ReviewCharts({ series, kind }: { series: Bucket[]; kind: ReviewKind }) {
  return <div className="review-charts">{Object.values(metrics).map(metric => {
    const maximum = Math.max(1, ...series.flatMap(metric.values))
    return <Card key={metric.title} label={metric.title} className="teal">
      <h2>{metric.title}</h2>
      <p className="review-chart-key"><span>{metric.first}</span><span>{metric.second}</span><small>{metric.unit}</small></p>
      <ul className="review-chart-list">{series.map(row => {
        const label = kind === 'month' ? shortDay(row.start) + '–' + shortDay(row.end) : Number(row.start.slice(5, 7)) + ' 月'
        const [first, second] = metric.values(row)
        return <li key={row.start} aria-label={label + '，' + metric.first + ' ' + first + '，' + metric.second + ' ' + second}>
          <strong>{label}</strong>
          <div aria-hidden="true" className="review-chart-bars">
            {[first, second].map((value, index) => <div key={index} className="review-chart-track">
              <i style={{ width: value / maximum * 100 + '%' }} />
            </div>)}
          </div>
          <span aria-hidden="true">{first} / {second}</span>
        </li>
      })}</ul>
    </Card>
  })}</div>
}
