import { cn } from '../../utilities/cn'

const TONE_CLASSES = {
  neutral: 'bg-surface text-muted ring-border',
  success: 'bg-accent/10 text-accent ring-accent/20',
  danger: 'bg-danger/10 text-danger ring-danger/20',
  warning: 'bg-warning/10 text-warning ring-warning/20',
  primary: 'bg-primary/10 text-primary ring-primary/20',
}

/**
 * Reusable, theme-aware status/availability badge (e.g. out-of-stock,
 * order status).
 */
export function Badge({ tone = 'neutral', className, children }) {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset',
        TONE_CLASSES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}
