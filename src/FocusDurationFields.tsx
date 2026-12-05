import { breakDurations, focusDurations } from './focusTimer'

export function focusDefaults(saved?: { focusMin?: number; breakMin?: number }) {
  return {
    focusMin: focusDurations.find(value => value === saved?.focusMin) ?? 25,
    breakMin: breakDurations.find(value => value === saved?.breakMin) ?? 5,
  }
}

export function FocusDurationFields({ focusMin, breakMin, disabled, change }: {
  focusMin: number; breakMin: number; disabled?: boolean
  change: (key: 'focusMin' | 'breakMin', value: number) => void
}) {
  return <>
    <label>专注时长<select disabled={disabled} value={focusMin}
      onChange={event => change('focusMin', Number(event.target.value))}>
      {focusDurations.map(value => <option key={value} value={value}>{value} 分钟</option>)}
    </select></label>
    <label>休息时长<select disabled={disabled} value={breakMin}
      onChange={event => change('breakMin', Number(event.target.value))}>
      {breakDurations.map(value => <option key={value} value={value}>{value ? value + ' 分钟' : '不休息'}</option>)}
    </select></label>
  </>
}
