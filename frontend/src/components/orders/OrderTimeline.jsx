import { XCircle } from 'lucide-react'
import { STATUS_META, TRACKING_STEPS, trackingIndex } from './orderStatus'
import { formatDateTime } from '../../utilities/format'
import { cn } from '../../utilities/cn'

function StepIcon({ status, state }) {
  const Icon = STATUS_META[status].icon

  return (
    <span
      className={cn(
        'relative z-10 flex h-10 w-10 items-center justify-center rounded-full border-2 transition-colors',
        state === 'done' && 'border-transparent bg-gradient-to-br from-primary to-accent text-white',
        state === 'current' &&
          'border-primary bg-bg text-primary ring-4 ring-primary/15',
        state === 'todo' && 'border-border bg-bg text-muted',
      )}
    >
      <Icon className="h-[18px] w-[18px]" />
    </span>
  )
}

/**
 * Fulfilment tracker for a single order. Steps map 1:1 to the backend
 * statuses (`Placed → Processing → Shipped → Delivered`); a cancelled
 * order replaces the track entirely rather than showing a fake step.
 */
export function OrderTimeline({ status, placedAt, cancelledAt, className }) {
  if (status === 'Cancelled') {
    return (
      <div
        className={cn(
          'flex items-start gap-3 rounded-2xl border border-rose-300/60 bg-rose-50/70 px-4 py-4 dark:border-rose-500/30 dark:bg-rose-500/10',
          className,
        )}
      >
        <XCircle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
        <div>
          <p className="text-sm font-semibold text-rose-700 dark:text-rose-300">Order cancelled</p>
          <p className="mt-0.5 text-xs text-rose-700/80 dark:text-rose-300/80">
            {cancelledAt
              ? `Cancelled on ${formatDateTime(cancelledAt)}. Stock has been returned to the merchant.`
              : 'Stock has been returned to the merchant.'}
          </p>
        </div>
      </div>
    )
  }

  const current = Math.max(0, trackingIndex(status))
  const progress = (current / (TRACKING_STEPS.length - 1)) * 100

  return (
    <div className={className}>
      {/* Horizontal track (sm and up) */}
      <div className="hidden sm:block">
        <div className="relative px-5">
          <div className="absolute left-5 right-5 top-5 h-0.5 -translate-y-1/2 rounded-full bg-border" />
          <div
            className="absolute left-5 top-5 h-0.5 -translate-y-1/2 rounded-full bg-gradient-to-r from-primary to-accent transition-[width] duration-500"
            style={{ width: `calc((100% - 2.5rem) * ${progress / 100})` }}
          />
          <ol className="relative flex justify-between">
            {TRACKING_STEPS.map((step, index) => {
              const state = index < current ? 'done' : index === current ? 'current' : 'todo'

              return (
                <li key={step} className="flex w-24 flex-col items-center text-center">
                  <StepIcon status={step} state={state} />
                  <p
                    className={cn(
                      'mt-2.5 text-xs font-semibold',
                      state === 'todo' ? 'text-muted' : 'text-text',
                    )}
                  >
                    {STATUS_META[step].label}
                  </p>
                  {index === 0 && placedAt && (
                    <p className="mt-0.5 text-[11px] text-muted">{formatDateTime(placedAt)}</p>
                  )}
                </li>
              )
            })}
          </ol>
        </div>
      </div>

      {/* Vertical track (mobile) */}
      <ol className="space-y-0 sm:hidden">
        {TRACKING_STEPS.map((step, index) => {
          const state = index < current ? 'done' : index === current ? 'current' : 'todo'
          const isLast = index === TRACKING_STEPS.length - 1

          return (
            <li key={step} className="relative flex gap-3 pb-5 last:pb-0">
              {!isLast && (
                <span
                  aria-hidden="true"
                  className={cn(
                    'absolute left-5 top-10 h-[calc(100%-2.5rem)] w-0.5 -translate-x-1/2 rounded-full',
                    index < current ? 'bg-gradient-to-b from-primary to-accent' : 'bg-border',
                  )}
                />
              )}
              <StepIcon status={step} state={state} />
              <div className="pt-1">
                <p
                  className={cn(
                    'text-sm font-semibold',
                    state === 'todo' ? 'text-muted' : 'text-text',
                  )}
                >
                  {STATUS_META[step].label}
                </p>
                <p className="text-xs text-muted">
                  {index === 0 && placedAt
                    ? formatDateTime(placedAt)
                    : STATUS_META[step].description}
                </p>
              </div>
            </li>
          )
        })}
      </ol>
    </div>
  )
}
