import { useState } from 'react'
import { saveDailyReflection } from '../../application/actions'
import { Dialog, Field, Fields, string } from '../../components/ui'
import type { State } from '../../domain/model'

export function DailyReflection({ records, today, notify }: {
  records: State['dailyReflections']; today: string; notify: (message: string) => void;
}) {
  const [openedDate, setOpenedDate] = useState<string>()
  const [confirm, setConfirm] = useState(false)
  const existing = records.find(record => record.localDate === openedDate)
  const hasToday = records.some(record => record.localDate === today)
  function close() { setOpenedDate(undefined); setConfirm(false) }
  return <>
    <button className="text-button" type="button" onClick={() => setOpenedDate(today)}>
      {hasToday ? '编辑一句话回顾' : '写一句话回顾'}
    </button>
    {openedDate && <Dialog title={confirm ? '清除一句话回顾' : '一句话回顾'} close={close}>
      <p className="muted">{openedDate}</p>
      {confirm ? <Fields key="clear" label="确认清除" submit={async () => {
        await saveDailyReflection(openedDate, '')
        close()
        notify('已清除回顾')
      }}><p>清除当天保存的这句话。</p></Fields> :
        <Fields label="保存回顾" submit={async form => {
          const text = string(form, 'reflection')
          if (!text) throw new Error('请写下一句话再保存')
          await saveDailyReflection(openedDate, text)
          close()
          notify('已保存回顾')
        }}>
          <Field label="今天想记住什么"><input name="reflection" required maxLength={280} defaultValue={existing?.text} autoFocus /></Field>
        </Fields>}
      {existing && !confirm && <button className="text-button" type="button" onClick={() => setConfirm(true)}>清除回顾</button>}
    </Dialog>}
  </>
}
