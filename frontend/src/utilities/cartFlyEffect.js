function isVisible(element) {
  if (!element) return false
  const rect = element.getBoundingClientRect()
  return rect.width > 0 && rect.height > 0
}

function findCartTarget() {
  const targets = Array.from(document.querySelectorAll('[data-cart-fly-target="true"]'))
  return targets.find(isVisible) ?? targets[0] ?? null
}

/**
 * Lightweight add-to-cart motion cue.
 * Creates a small floating chip from the trigger element to the cart icon.
 */
export function triggerCartFlyEffect(originElement) {
  if (typeof window === 'undefined' || typeof document === 'undefined') return
  if (!originElement || typeof originElement.getBoundingClientRect !== 'function') return

  const prefersReducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  if (prefersReducedMotion) return

  const target = findCartTarget()
  if (!target) return

  const from = originElement.getBoundingClientRect()
  const to = target.getBoundingClientRect()

  const startX = from.left + from.width / 2
  const startY = from.top + from.height / 2
  const endX = to.left + to.width / 2
  const endY = to.top + to.height / 2

  const chip = document.createElement('div')
  chip.setAttribute('aria-hidden', 'true')
  chip.style.position = 'fixed'
  chip.style.left = `${startX - 10}px`
  chip.style.top = `${startY - 10}px`
  chip.style.width = '20px'
  chip.style.height = '20px'
  chip.style.borderRadius = '9999px'
  chip.style.background = 'linear-gradient(135deg, rgb(var(--color-primary)), rgb(var(--color-accent)))'
  chip.style.boxShadow = '0 8px 20px rgba(0,0,0,0.18)'
  chip.style.pointerEvents = 'none'
  chip.style.zIndex = '90'
  chip.style.opacity = '0.95'
  chip.style.transform = 'translate3d(0, 0, 0) scale(1)'
  chip.style.transition = 'transform 520ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 520ms ease-out'

  document.body.appendChild(chip)

  const deltaX = endX - startX
  const deltaY = endY - startY

  window.requestAnimationFrame(() => {
    chip.style.transform = `translate3d(${deltaX}px, ${deltaY}px, 0) scale(0.4)`
    chip.style.opacity = '0.08'
  })

  const cleanup = () => {
    chip.remove()
  }

  window.setTimeout(() => {
    window.dispatchEvent(new CustomEvent('shopverse:cart-fly-arrived'))
  }, 500)

  chip.addEventListener('transitionend', cleanup, { once: true })
  window.setTimeout(cleanup, 700)
}
