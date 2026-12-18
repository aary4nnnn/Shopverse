import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react'
import { useToast } from '../../hooks/useToast'
import { cn } from '../../utilities/cn'

const TONES = {
  success: { icon: CheckCircle2, accent: 'text-emerald-600 dark:text-emerald-400' },
  error: { icon: AlertCircle, accent: 'text-danger' },
  info: { icon: Info, accent: 'text-primary' },
}

/** Single, app-wide toast stack rendered above every route. */
export function Toaster() {
  const { toasts, dismiss } = useToast()

  if (toasts.length === 0) return null

  return (
    <div
      role="region"
      aria-label="Notifications"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-[60] flex flex-col items-center gap-2 p-4 sm:inset-x-auto sm:right-0 sm:top-0 sm:items-end sm:p-6"
    >
      {toasts.map((toast) => {
        const tone = TONES[toast.tone] ?? TONES.info
        const Icon = tone.icon

        return (
          <div
            key={toast.id}
            role="status"
            aria-live="polite"
            className="animate-rise pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-xl border border-border bg-bg px-4 py-3 shadow-card-hover"
          >
            <Icon className={cn('mt-0.5 h-5 w-5 shrink-0', tone.accent)} />
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-text">{toast.title}</p>
              {toast.description && (
                <p className="mt-0.5 text-xs leading-relaxed text-muted">{toast.description}</p>
              )}
            </div>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              aria-label="Dismiss notification"
              className="-mr-1 -mt-1 rounded-md p-1 text-muted transition-colors hover:bg-surface hover:text-text"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )
      })}
    </div>
  )
}
