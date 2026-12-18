const ORBS = [
  { top: '12%', left: '6%', size: 240, color: 'rgb(var(--color-primary) / 0.28)', delay: '0s', duration: '15s' },
  { top: '8%', right: '8%', size: 260, color: 'rgb(var(--color-accent) / 0.28)', delay: '3s', duration: '18s' },
  { bottom: '10%', left: '14%', size: 300, color: 'rgb(var(--color-accent) / 0.22)', delay: '6s', duration: '20s' },
  { bottom: '8%', right: '10%', size: 230, color: 'rgb(var(--color-primary) / 0.24)', delay: '9s', duration: '16s' },
]

const BUBBLES = [
  { top: '24%', left: '18%', size: 96, delay: '1s', duration: '13s' },
  { top: '34%', right: '15%', size: 64, delay: '4s', duration: '11s' },
  { bottom: '22%', left: '30%', size: 48, delay: '2.5s', duration: '12s' },
  { bottom: '16%', right: '24%', size: 80, delay: '7s', duration: '17s' },
  { top: '16%', left: '46%', size: 40, delay: '5s', duration: '10s' },
]

/**
 * Decorative, non-interactive animated background for the auth pages. Soft
 * blurred colour orbs add depth while crisp translucent circles drift as
 * "bubbles". Geometry and colour are set inline (via theme CSS variables so
 * they adapt to dark mode); motion reuses the shared `animate-blob` keyframe,
 * which is disabled under `prefers-reduced-motion`.
 */
export function AuthBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
      {ORBS.map((orb, index) => (
        <span
          key={`orb-${index}`}
          className="animate-blob absolute rounded-full"
          style={{
            top: orb.top,
            left: orb.left,
            right: orb.right,
            bottom: orb.bottom,
            height: orb.size,
            width: orb.size,
            background: orb.color,
            filter: 'blur(55px)',
            animationDelay: orb.delay,
            animationDuration: orb.duration,
          }}
        />
      ))}
      {BUBBLES.map((bubble, index) => (
        <span
          key={`bubble-${index}`}
          className="animate-blob absolute rounded-full"
          style={{
            top: bubble.top,
            left: bubble.left,
            right: bubble.right,
            bottom: bubble.bottom,
            height: bubble.size,
            width: bubble.size,
            border: '1px solid rgb(var(--color-primary) / 0.30)',
            background: 'rgb(var(--color-primary) / 0.07)',
            backdropFilter: 'blur(2px)',
            animationDelay: bubble.delay,
            animationDuration: bubble.duration,
          }}
        />
      ))}
    </div>
  )
}
