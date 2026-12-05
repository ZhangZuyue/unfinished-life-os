import { useEffect, useState, type FormEvent } from 'react'
import { createRoot } from 'react-dom/client'
import { useLiveQuery } from 'dexie-react-hooks'
import { addTask, db, dayKey, isCompleted, progress, setCompleted } from './tasks'
import { PrototypeImport } from './PrototypeImport'
import './style.css'

function Today() {
  const [date, setDate] = useState(() => dayKey(new Date()))
  const [title, setTitle] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const refresh = () => setDate(dayKey(new Date()))
    const interval = window.setInterval(refresh, 1000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      clearInterval(interval)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])
  const tasks = useLiveQuery(() => db.tasks.where('date').equals(date).toArray(), [date])
  const percent = progress(tasks ?? [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    try {
      await addTask(db, title)
      setTitle('')
      setError('')
    } catch { setError('行动保存失败，请检查输入和浏览器存储。') }
  }
  return <main><header>Unfinished <small>Life OS</small></header>
    <h1>今日行动</h1><p>{date}</p><section aria-label="今日进度">
    <h2>今日进度</h2><output>{tasks === undefined ? '读取中' : percent === null ? '尚未安排' : percent + '%'}</output></section>
    <section><h2>行动清单</h2><form onSubmit={submit}><label>行动名称<input required value={title} onChange={e => setTitle(e.target.value)} /></label>
    <button type="submit">添加行动</button></form>
    <ul>{tasks?.map(task => <li key={task.id}><label><input type="checkbox" checked={isCompleted(task)}
      onChange={e => void setCompleted(db, task.id, e.target.checked).catch(() => setError('状态保存失败，请重试。'))} />{task.title}</label></li>)}</ul>
    {error && <p role="alert">{error}</p>}</section><PrototypeImport /></main>
}
createRoot(document.getElementById('root')!).render(<Today />)
