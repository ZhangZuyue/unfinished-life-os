import { useCallback, useEffect, useRef, useState } from 'react'

export function useMedia(query: string) {
  const [matches, setMatches] = useState(() => matchMedia(query).matches)
  useEffect(() => {
    const media = matchMedia(query)
    const update = () => setMatches(media.matches)
    media.addEventListener('change', update)
    update()
    return () => media.removeEventListener('change', update)
  }, [query])
  return matches
}
export function useAnimatedNumber(value: number | null, reduced: boolean) {
  const [display, setDisplay] = useState(value ?? 0)
  const current = useRef(value ?? 0)
  useEffect(() => {
    const end = value ?? 0
    if (reduced || value === null) { current.current = end; setDisplay(end); return }
    let frame = 0
    const start = current.current, startAt = performance.now()
    const tick = (time: number) => {
      const ratio = Math.min(1, (time - startAt) / 550)
      current.current = start + (end - start) * ratio
      setDisplay(Math.round(current.current))
      if (ratio < 1) frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [value, reduced])
  if (value === null) return '—'
  const rounded = reduced ? value : value < 100 ? Math.min(display, 99) : display
  return rounded + '%'
}
export function useSparks(reduced: boolean, light: boolean) {
  const effects = useRef(new Map<HTMLElement, Animation>())
  useEffect(() => {
    const active = effects.current
    return () => {
      for (const [node, animation] of active) { animation.cancel(); node.remove() }
      active.clear()
    }
  }, [reduced])
  return useCallback((anchor: Element | null, count: number) => {
    if (!anchor?.isConnected || reduced || matchMedia('(prefers-reduced-motion: reduce)').matches) return
    const rect = anchor.getBoundingClientRect()
    const accent = getComputedStyle(anchor.closest('.card') ?? document.body).getPropertyValue('--ac').trim() || '#FF6A1F'
    const colors = light ? [accent, '#FF8A3D', accent, '#FFB070', accent] : ['#fff', '#FFF1D6', '#fff', accent, '#FFD9A0']
    const available = Math.min(count, 160 - effects.current.size)
    for (let index = 0; index < available; index++) {
      const node = document.createElement('i')
      node.className = 'spark'
      node.setAttribute('aria-hidden', 'true')
      const color = colors[index % colors.length]
      Object.assign(node.style, { left: rect.left + rect.width / 2 + 'px', top: rect.top + rect.height / 2 + 'px', background: color, boxShadow: '0 0 8px ' + color })
      document.body.append(node)
      const angle = Math.PI * 2 * index / count + Math.random() * .4
      const distance = (count > 20 ? 120 : 50) + Math.random() * 60
      const animation = node.animate([
        { transform: 'translate(0,0) scale(1)', opacity: 1 },
        { transform: 'translate(' + Math.cos(angle) * distance + 'px,' + (Math.sin(angle) * distance + 18) + 'px) scale(.2)', opacity: 0 },
      ], { duration: 650 + Math.random() * 250, easing: 'cubic-bezier(.15,.8,.3,1)' })
      effects.current.set(node, animation)
      animation.onfinish = () => { node.remove(); effects.current.delete(node) }
    }
  }, [light, reduced])
}

