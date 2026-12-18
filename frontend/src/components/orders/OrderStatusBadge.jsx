import { statusMeta } from './orderStatus'
import { cn } from '../../utilities/cn'

/** Pill showing an order's current backend status. */
export function OrderStatusBadge({ status, className }) {
  const meta = statusMeta(status)
  const Icon = meta.icon

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset',
        meta.badge,
        className,
      )}
    >
      <Icon className="h-3.5 w-3.5" />
      {meta.label}
    </span>
  )
}
