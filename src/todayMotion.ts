import { useSyncExternalStore } from 'react'

const motionQuery = '(prefers-reduced-motion: reduce)'
function subscribe(callback: () => void) {
  const media = matchMedia(motionQuery)
  media.addEventListener('change', callback)
  return () => media.removeEventListener('change', callback)
}
export function useReducedMotion() {
  return useSyncExternalStore(subscribe, () => matchMedia(motionQuery).matches)
}

export function playTaskCompletion(button: HTMLElement, layer: HTMLElement, accent?: string) {
  const bounds = button.getBoundingClientRect()
  const color = accent ?? getComputedStyle(button).getPropertyValue('--orange')
  for (let index = 0; index < 16; index++) {
    const spark = document.createElement('i')
    spark.style.left = (bounds.left + bounds.width / 2) + 'px'
    spark.style.top = (bounds.top + bounds.height / 2) + 'px'
    spark.style.backgroundColor = index % 3 ? color : '#ffd9a0'
    layer.append(spark)
    const angle = index * Math.PI / 8
    const distance = 50 + Math.random() * 60
    const animation = spark.animate([
      { transform: 'scale(1)', opacity: 1 },
      { transform: `translate(${Math.cos(angle) * distance}px,${Math.sin(angle) * distance + 18}px) scale(.2)`, opacity: 0 },
    ], { duration: 650 + Math.random() * 200, easing: 'cubic-bezier(.15,.8,.3,1)' })
    animation.onfinish = animation.oncancel = () => spark.remove()
  }
}
