import { useEffect, useRef } from 'react'

type Rocket = { kind: 'rocket'; startX: number; startY: number; x: number; y: number; targetX: number; targetY: number; age: number }
type Spark = { kind: 'spark'; x: number; y: number; vx: number; vy: number; life: number; age: number; color: string; style: Style }
type Style = { colors: string[]; speed: number; spread: number; drag: number; gravity: number; decay: number; tail: number; width: number; split?: boolean }
type Point = { x: number; y: number }
const LIMIT = 600
const willow: Style = { colors: ['#FFF3D6', '#FFD9A0', '#FFFFFF', '#FFC27A'], speed: 1.6, spread: 3.4, drag: .982, gravity: .055, decay: .0055, tail: 8, width: 1.5 }
const peony: Style = { colors: ['#8FD3FF', '#5B8CFF', '#B8E6FF', '#4FD1E0', '#FFFFFF'], speed: 3, spread: 5, drag: .985, gravity: .01, decay: .004, tail: 1.5, width: 2.6, split: true }
const cluster: Style = { colors: ['#E8743B', '#F0A04B', '#D98A3D', '#C8553D', '#F2B35E'], speed: 1.5, spread: 5, drag: .978, gravity: .03, decay: .0075, tail: 5, width: 1.7 }
const blue: Style = { ...cluster, colors: ['#3E5C8A', '#6C86B0', '#5A6F9E'], speed: .8, spread: 2.6, tail: 4, width: 1.5 }
const tuft: Style = { ...peony, colors: ['#fff', '#BFE8FF'], speed: .9, spread: 1.6, drag: .955, decay: .02, tail: 4, width: 1.8, split: false }

export function CelebrationLayer({ enabled, signal, light }: { enabled: boolean; signal: number; light: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const trigger = useRef<() => void>(() => {})
  const played = useRef(0)
  const palette = useRef(light)
  useEffect(() => { palette.current = light }, [light])
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!enabled || !canvas || !ctx) return
    let particles: (Rocket | Spark)[] = []
    let frame = 0, last = 0, fade = 0, previousClick = -Infinity, reserved = 0
    let expiry = 0
    const timers = new Map<number, number>()
    function fit() {
      const dpr = Math.min(devicePixelRatio || 1, 2)
      canvas!.width = Math.round(innerWidth * dpr)
      canvas!.height = Math.round(innerHeight * dpr)
      ctx!.setTransform(dpr, 0, 0, dpr, 0, 0)
    }
    function kick() {
      if (!frame) { last = performance.now(); frame = requestAnimationFrame(loop) }
    }
    function schedule(delay: number, count: number, callback: (quantity: number) => void) {
      const quantity = Math.min(count, LIMIT - particles.length - reserved)
      if (quantity <= 0) return
      reserved += quantity
      const timer = window.setTimeout(() => { timers.delete(timer); reserved -= quantity; callback(quantity) }, delay)
      timers.set(timer, quantity)
    }
    function addRocket({ x, y }: Point) {
      if (particles.length + reserved >= LIMIT) return
      const sx = innerWidth * (.35 + Math.random() * .3), sy = innerHeight + 8
      particles.push({ kind: 'rocket', startX: sx, startY: sy, x: sx, y: sy, targetX: x, targetY: y, age: 0 })
      kick()
    }
    function scatter(x: number, y: number, style: Style, count: number, source?: Spark) {
      const cap = Math.min(count, LIMIT - particles.length - reserved)
      for (let i = 0; i < cap; i++) {
        const angle = i / cap * Math.PI * 2 + Math.random() * .35
        const speed = style.speed + Math.random() * style.spread
        const color = source && i % 3 === 0 ? source.color : style.colors[Math.floor(Math.random() * style.colors.length)]
        particles.push({ kind: 'spark', x, y, style, color, age: 0, life: 1 + Math.random() * .28,
          vx: Math.cos(angle) * speed + (source?.vx ?? 0) * .3, vy: Math.sin(angle) * speed + (source?.vy ?? 0) * .3 })
      }
      kick()
    }
    function explode(x: number, y: number) {
      if (!palette.current) {
        const style = Math.random() < .5 ? willow : peony
        scatter(x, y, style, style === willow ? 150 : 54)
        return
      }
      scatter(x, y, cluster, 120)
      for (let i = 0; i < 4; i++) {
        const sx = x + (Math.random() - .5) * 260, sy = y + (Math.random() - .5) * 160
        schedule(120 + i * 140, 46, quantity => scatter(sx, sy, blue, quantity))
      }
    }
    function line(x: number, y: number, nx: number, ny: number, color: string, width: number, alpha: number) {
      ctx!.strokeStyle = color
      ctx!.lineWidth = width
      ctx!.globalAlpha = alpha
      ctx!.beginPath()
      ctx!.moveTo(x, y)
      ctx!.lineTo(nx, ny)
      ctx!.stroke()
    }
    function stop() {
      cancelAnimationFrame(frame)
      frame = fade = reserved = 0
      for (const timer of timers.keys()) clearTimeout(timer)
      timers.clear()
      clearTimeout(expiry)
      particles = []
      ctx!.clearRect(0, 0, innerWidth, innerHeight)
    }
    function loop(now: number) {
      const dt = Math.min(3, (now - last) / 16.7 || 1)
      last = now
      ctx!.globalCompositeOperation = 'destination-out'
      ctx!.globalAlpha = 1
      ctx!.fillStyle = 'rgba(0,0,0,.16)'
      ctx!.fillRect(0, 0, innerWidth, innerHeight)
      ctx!.globalCompositeOperation = palette.current ? 'source-over' : 'lighter'
      ctx!.lineCap = 'round'
      const initialCount = particles.length
      for (let index = initialCount - 1; index >= 0; index--) {
        const p = particles[index]
        p.age += dt
        if (p.kind === 'rocket') {
          const e = 1 - Math.pow(1 - Math.min(1, p.age / 55), 3)
          const x = p.startX + (p.targetX - p.startX) * e, y = p.startY + (p.targetY - p.startY) * e
          line(p.x, p.y, x, y, palette.current ? '#E8743B' : '#CFE8FF', 2.5, .9)
          if (p.age >= 55) { particles.splice(index, 1); explode(x, y) }
          else { p.x = x; p.y = y }
          continue
        }
        const drag = Math.pow(p.style.drag, dt)
        p.vx *= drag
        p.vy = p.vy * drag + p.style.gravity * dt
        p.x += p.vx * dt
        p.y += p.vy * dt
        p.life -= p.style.decay * dt
        if (p.style.split && p.age > 34 + (index % 11)) {
          particles.splice(index, 1); scatter(p.x, p.y, tuft, 14, p)
        } else if (p.life <= 0) particles.splice(index, 1)
        else line(p.x - p.vx * p.style.tail, p.y - p.vy * p.style.tail, p.x, p.y, p.color, p.style.width, Math.min(1, p.life * 1.5))
      }
      fade = particles.length ? 36 : fade - 1
      if (fade > 0) frame = requestAnimationFrame(loop)
      else { frame = 0; ctx!.clearRect(0, 0, innerWidth, innerHeight) }
    }
    const click = (event: MouseEvent) => {
      const now = performance.now()
      if (now - previousClick < 220 || (event.target as HTMLElement).closest('.card,button,a,dialog,.toast,header,nav')) return
      previousClick = now
      addRocket({ x: event.clientX, y: event.clientY })
      clearTimeout(expiry)
      expiry = window.setTimeout(stop, 8000)
    }
    trigger.current = () => {
      stop()
      canvas.dataset.launches = String(Number(canvas.dataset.launches ?? 0) + 1)
      for (let i = 0; i < 6; i++) schedule(120 + 330 * i, 1, () => addRocket({
        x: innerWidth * (.12 + Math.random() * .76), y: innerHeight * (.12 + Math.random() * .38),
      }))
      expiry = window.setTimeout(stop, 8000)
    }
    fit()
    window.addEventListener('resize', fit)
    document.addEventListener('click', click)
    return () => {
      stop()
      trigger.current = () => {}
      window.removeEventListener('resize', fit)
      document.removeEventListener('click', click)
    }
  }, [enabled])
  useEffect(() => {
    if (!enabled || !signal || played.current === signal) return
    played.current = signal
    trigger.current()
  }, [enabled, signal])
  return <canvas ref={canvasRef} className="fireworks" aria-hidden="true" data-enabled={enabled} />
}

