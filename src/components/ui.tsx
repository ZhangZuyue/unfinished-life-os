import { Children, cloneElement, isValidElement, useEffect, useId, useRef, type FormEvent, type PointerEvent, type ReactNode } from 'react'

export function Card({ className = '', title, action, children }: { className?: string; title: string; action?: ReactNode; children: ReactNode }) {
  function glow(event: PointerEvent<HTMLElement>) {
    if (event.pointerType === 'touch' || !matchMedia('(any-pointer: fine)').matches) return
    const rect = event.currentTarget.getBoundingClientRect()
    event.currentTarget.style.setProperty('--x', (event.clientX - rect.left) + 'px')
    event.currentTarget.style.setProperty('--y', (event.clientY - rect.top) + 'px')
  }
  return <section aria-label={title} className={'card ' + className} onPointerMove={glow}>
    <div className="card-heading"><h2>{title}</h2>{action}</div>{children}
  </section>
}
export function Dialog({ title, close, children }: { title: string; close: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const dialog = ref.current
    dialog?.showModal()
    return () => { dialog?.close() }
  }, [])
  return <dialog ref={ref} aria-label={title} onCancel={event => { event.preventDefault(); close() }}>
    <header className="page-heading"><h2>{title}</h2><button className="icon-button" type="button" onClick={close} aria-label="关闭">×</button></header>
    {children}
  </dialog>
}
export function Fields({ submit, children, label = '保存' }: { submit: (data: FormData) => Promise<unknown>; children?: ReactNode; label?: string }) {
  const ref = useRef<HTMLFormElement>(null)
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')
    const status = form.querySelector<HTMLElement>('[role=alert]')
    if (!button || !status || button.disabled) return
    const data = new FormData(form)
    button.disabled = true
    status.textContent = ''
    try { await submit(data) }
    catch (error) { status.textContent = error instanceof Error && !error.message.startsWith('[') ? error.message : '保存失败，请检查输入和本地存储。' }
    finally { button.disabled = false }
  }
  return <form ref={ref} className="fields" onSubmit={save}>{children}<div role="alert" className="form-error" /><button className="pill primary" type="submit">{label}</button></form>
}
export function Field({ label, children }: { label: string; children: ReactNode }) {
  const id = useId()
  return <label className="field"><span id={id}>{label}</span>{Children.map(children, child =>
    isValidElement<{ 'aria-labelledby'?: string }>(child) && ['input', 'select', 'textarea'].some(tag => child.type === tag)
      ? cloneElement(child, { 'aria-labelledby': id }) : child)}</label>
}
export const string = (form: FormData, key: string) => String(form.get(key) ?? '').trim()
export const option = (form: FormData, key: string) => string(form, key) || undefined
export const number = (form: FormData, key: string) => Number(string(form, key))
export const numeric = (form: FormData, key: string) => option(form, key) === undefined ? undefined : number(form, key)
export const displayMinutes = (value: number) => Number(value.toFixed(2)).toString()

export type Notice = { key: number; text: string; undo?: () => Promise<unknown> }
export function Toast({ notice, close }: { notice?: Notice; close: () => void }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(close)
  const origin = useRef<HTMLElement | null>(null)
  useEffect(() => { closeRef.current = close }, [close])
  useEffect(() => {
    if (!notice) return
    if (!ref.current?.contains(document.activeElement)) origin.current = document.activeElement as HTMLElement | null
    const timer = window.setTimeout(() => {
      if (!ref.current?.contains(document.activeElement)) closeRef.current()
    }, 4500)
    return () => clearTimeout(timer)
  }, [notice])
  return <div className={'toast' + (notice ? ' on' : '')} ref={ref}
    onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) closeRef.current() }}>
    <span role="status" aria-live="polite">{notice?.text}</span>
    {notice?.undo && <button onClick={async () => {
      try {
        await notice.undo?.()
        if (ref.current?.contains(document.activeElement) && origin.current?.isConnected) origin.current.focus({ preventScroll: true })
        closeRef.current()
      } catch { if (ref.current) ref.current.firstElementChild!.textContent = '撤销失败，请重试。' }
    }}>撤销</button>}
  </div>
}

