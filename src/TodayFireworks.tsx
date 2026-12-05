import { useEffect, useRef } from 'react'

type Point = { x: number; y: number }
type Particle = Point & { vx: number; vy: number; life: number; color: string; split: boolean; gravity: number }

export function TodayFireworks({ light, celebrate }: { light: boolean; celebrate: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    const particles: Particle[] = []
    const rockets: { start: Point; end: Point; age: number }[] = []
    let frame = 0
    let previous = 0
    let scheduled = 0
    let nextLaunch = performance.now() + 120

    function fit() {
      const ratio = Math.min(2, devicePixelRatio)
      canvas.width = innerWidth * ratio
      canvas.height = innerHeight * ratio
      ctx!.setTransform(ratio, 0, 0, ratio, 0, 0)
    }

    function scatter(point: Point, count: number, colors: string[], speed: number, gravity: number, willow = false, split = false) {
      for (let i = 0; i < count && particles.length < 950; i++) {
        const angle = Math.random() * (willow ? Math.PI : 2 * Math.PI) - Math.PI
        const velocity = (.25 + Math.random() * .75) * speed
        particles.push({ ...point, vx: Math.cos(angle) * velocity, vy: Math.sin(angle) * velocity,
          life: .8 + Math.random() * .5, color: colors[i % colors.length], split, gravity })
      }
    }

    function explode(point: Point) {
      if (light) {
        scatter(point, 120, ['#e8743b', '#d98a3d', '#c8553d', '#f2b35e'], 6, .03)
        for (let i = 0; i < 4; i++) {
          scatter({ x: point.x + (Math.random() - .5) * 220, y: point.y + (Math.random() - .5) * 140 },
            32, ['#3e5c8a', '#6c86b0'], 3, .03)
        }
        scatter(point, 28, ['#e0a030'], 2.5, .02)
      } else if (Math.random() < .5) {
        scatter(point, 110, ['#ffe9bf', '#ffd28a', '#fff6e0'], 6, .05, true)
      } else {
        scatter(point, 54, ['#8fd3ff', '#b8e6ff', '#4fd1e0', '#ffffff'], 8, .01, false, true)
      }
    }

    function launch(end: Point) {
      if (particles.length > 700) return
      rockets.push({ start: { x: innerWidth * (.35 + Math.random() * .3), y: innerHeight + 8 }, end, age: 0 })
    }

    function draw(now: number) {
      const step = previous ? Math.min(3, (now - previous) / 16.7) : 1
      previous = now
      ctx!.clearRect(0, 0, innerWidth, innerHeight)
      if (celebrate && scheduled < 6 && now >= nextLaunch) {
        launch({ x: innerWidth * (.12 + Math.random() * .76), y: innerHeight * (.12 + Math.random() * .38) })
        scheduled++
        nextLaunch += 330
      }
      ctx!.lineCap = 'round'
      for (let i = rockets.length - 1; i >= 0; i--) {
        const rocket = rockets[i]
        const at = (age: number) => 1 - (1 - Math.min(1, age / 55)) ** 3
        const before = at(rocket.age)
        rocket.age += step
        const progress = at(rocket.age)
        ctx!.globalAlpha = 1
        ctx!.strokeStyle = light ? '#e8743b' : '#cfe8ff'
        ctx!.lineWidth = 2
        ctx!.beginPath()
        const dx = rocket.end.x - rocket.start.x, dy = rocket.end.y - rocket.start.y
        ctx!.moveTo(rocket.start.x + dx * before, rocket.start.y + dy * before)
        ctx!.lineTo(rocket.start.x + dx * progress, rocket.start.y + dy * progress)
        ctx!.stroke()
        if (progress === 1) { rockets.splice(i, 1); explode(rocket.end) }
      }
      for (let i = particles.length - 1; i >= 0; i--) {
        const particle = particles[i]
        particle.life -= step * .008
        particle.vx *= .982 ** step
        particle.vy = particle.vy * .982 ** step + particle.gravity * step
        particle.x += particle.vx * step
        particle.y += particle.vy * step
        if (particle.split && particle.life < .63) {
          particles.splice(i, 1)
          scatter(particle, 14, [particle.color, '#ffffff'], 2.2, .012)
          continue
        }
        if (particle.life <= 0) { particles.splice(i, 1); continue }
        ctx!.globalAlpha = Math.min(1, particle.life)
        ctx!.strokeStyle = particle.color
        ctx!.lineWidth = 1.5
        const trail = particle.gravity === .05 ? 10 : 5
        ctx!.beginPath()
        ctx!.moveTo(particle.x - particle.vx * trail, particle.y - particle.vy * trail)
        ctx!.lineTo(particle.x, particle.y)
        ctx!.stroke()
      }
      if (rockets.length || particles.length || (celebrate && scheduled < 6)) frame = requestAnimationFrame(draw)
      else { frame = 0; previous = 0 }
    }

    function background(event: MouseEvent) {
      if (!(event.target instanceof Element) || !event.target.closest('.app') ||
          event.target.closest('.card, .backup, .undo-toast, button, dialog, input, a')) return
      launch({ x: event.clientX, y: event.clientY })
      if (!frame) frame = requestAnimationFrame(draw)
    }

    fit()
    if (celebrate) frame = requestAnimationFrame(draw)
    window.addEventListener('resize', fit)
    document.addEventListener('click', background)
    return () => {
      cancelAnimationFrame(frame)
      ctx.clearRect(0, 0, innerWidth, innerHeight)
      window.removeEventListener('resize', fit)
      document.removeEventListener('click', background)
    }
  }, [light, celebrate])
  return <canvas ref={ref} className="today-fireworks" aria-hidden="true" />
}
