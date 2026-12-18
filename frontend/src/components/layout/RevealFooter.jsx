import { useEffect, useRef, useState } from 'react'
import { cn } from '../../utilities/cn'

/**
 * Footer that stays out of the way until the shopper actually reaches the
 * bottom of the page, then slides into view. Falls back to always-visible
 * where `IntersectionObserver` is unavailable (SSR, jsdom, old browsers).
 */
export function RevealFooter({ children }) {
  const sentinelRef = useRef(null)
  const [revealed, setRevealed] = useState(typeof IntersectionObserver === 'undefined')

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      ([entry]) => setRevealed(entry.isIntersecting),
      { rootMargin: '0px 0px -8px 0px' },
    )
    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full" />
      <footer
        className={cn(
          'w-full border-t border-border bg-surface/60 py-6 transition-all duration-500 ease-out',
          revealed ? 'translate-y-0 opacity-100' : 'translate-y-6 opacity-0',
        )}
      >
        {children}
      </footer>
    </>
  )
}
