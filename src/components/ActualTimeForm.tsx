import { Field, Fields, number, option } from './ui'

export function ActualTimeForm({ label, record }: { label: string; record: (start: number, duration: number) => Promise<unknown> }) {
  return <Fields label={label} submit={async form => {
    const duration = number(form, 'duration')
    const ending = option(form, 'ending')
    const end = ending ? new Date(ending).getTime() : Date.now()
    await record(end - Math.round(duration * 60000), duration)
  }}>
    <Field label="实际分钟"><input name="duration" type="number" min=".01" max="1440" step=".01" required autoFocus /></Field>
    <Field label="结束时间（设备时区，留空表示现在）"><input name="ending" type="datetime-local" /></Field>
  </Fields>
}
