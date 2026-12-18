import { cn } from '../../utilities/cn'

const TONE_CLASSES = {
  neutral: 'bg-surface text-muted',
  primary: 'bg-primary/10 text-primary',
  success: 'bg-accent/10 text-accent',
  warning: 'bg-warning/10 text-warning',
  danger: 'bg-danger/10 text-danger',
}

const BAR_CLASSES = {
  neutral: 'bg-border',
  primary: 'bg-primary',
  success: 'bg-accent',
  warning: 'bg-warning',
  danger: 'bg-danger',
}

/** Compact KPI tile used on the dashboard overview and product list. */
export function StatCard({ label, value, hint, icon: Icon, tone = 'neutral', isLoading }) {
  return (
    <div className="group relative overflow-hidden rounded-2xl border border-border bg-bg p-4 shadow-card transition-all duration-200 hover:-translate-y-0.5 hover:shadow-card-hover sm:p-5">
      <span className={cn('absolute inset-x-0 top-0 h-1', BAR_CLASSES[tone])} aria-hidden="true" />
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-medium text-muted">{label}</p>
        {Icon && (
          <span
            className={cn(
              'flex h-10 w-10 items-center justify-center rounded-xl transition-transform duration-200 group-hover:scale-110',
              TONE_CLASSES[tone],
            )}
          >
            <Icon className="h-5 w-5" />
          </span>
        )}
      </div>
      {isLoading ? (
        <div className="mt-3 h-8 w-24 animate-pulse rounded bg-surface" />
      ) : (
        <p className="mt-2 text-3xl font-bold tracking-tight text-text">{value}</p>
      )}
      {hint && <p className="mt-1 text-xs text-muted">{hint}</p>}
    </div>
  )
}
