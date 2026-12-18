import { cn } from '../../utilities/cn'

/**
 * Reusable, theme-aware card container used across product listings,
 * dashboards, and forms. Pass `hoverable` for an interactive lift effect.
 */
export function Card({ className, hoverable = false, children, ...props }) {
  return (
    <div
      className={cn(
        'rounded-xl border border-border bg-bg p-4 shadow-card transition-shadow duration-200 sm:p-6',
        hoverable && 'hover:border-border hover:shadow-card-hover',
        className,
      )}
      {...props}
    >
      {children}
    </div>
  )
}
