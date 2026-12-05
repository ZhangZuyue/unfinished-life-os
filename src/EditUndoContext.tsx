import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import type { EditReceipt } from './editUndo'

type Notice = { label: string; receipt: EditReceipt }
const Context = createContext<{ offer: (label: string, receipt?: EditReceipt) => void; notice?: Notice;
  clear: (receipt?: EditReceipt) => void }>({ offer: () => {}, clear: () => {} })

export function EditUndoProvider({ children }: { children: ReactNode }) {
  const [notice, setNotice] = useState<Notice>()
  return <Context.Provider value={{ notice, offer: (label, receipt) => { if (receipt) setNotice({ label, receipt }) },
    clear: receipt => setNotice(current => !receipt || current?.receipt === receipt ? undefined : current) }}>{children}</Context.Provider>
}

export const useEditUndo = () => useContext(Context)

export function EditUndoBanner() {
  const { notice, clear } = useEditUndo()
  const [response, setResponse] = useState<{ notice: Notice; text: string; failed?: boolean }>()
  const busy = useRef(false)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!response || response.failed) return
    const timeout = setTimeout(() => setResponse(undefined), 3000)
    return () => clearTimeout(timeout)
  }, [response])

  if (!notice) return response && !response.failed ? <div className="undo-toast edit-undo"><span role="status">{response.text}</span></div> : null
  return <div className="undo-toast edit-undo" aria-label="保存撤销">
    <span role="status">{response?.notice === notice && response.failed ? response.text : '已保存「' + notice.label + '」'}</span>
    {!(response?.notice === notice && response.failed) && <button className="pill" disabled={saving} onClick={async () => {
      if (busy.current) return
      busy.current = true
      setSaving(true)
      try { await notice.receipt.restore(); clear(notice.receipt); setResponse({ notice, text: '已撤销保存' }) }
      catch (error) { setResponse({ notice, text: error instanceof Error ? error.message : '撤销失败，请重试。', failed: true }) }
      finally { busy.current = false; setSaving(false) }
    }}>撤销保存</button>}
    <button className="pill" aria-label="关闭保存提示" disabled={saving} onClick={() => { clear(); setResponse(undefined) }}>×</button>
  </div>
}
