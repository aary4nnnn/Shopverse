import { useId } from 'react'
import { cn } from '../../utilities/cn'

/**
 * Reusable, theme-aware multiline field matching Input's label/error anatomy.
 */
export function Textarea({ label, error, hint, id, className, ...props }) {
  const generatedId = useId()
  const fieldId = id ?? generatedId

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <label htmlFor={fieldId} className="text-sm font-medium text-text">
          {label}
        </label>
      )}
      <textarea
        id={fieldId}
        className={cn(
          'w-full resize-y rounded-lg border border-border bg-bg px-3 py-2 text-sm leading-relaxed text-text shadow-sm',
          'transition-colors duration-150 placeholder:text-muted hover:border-muted/60',
          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
          error && 'border-danger focus:border-danger focus:ring-danger/20',
          className,
        )}
        aria-invalid={Boolean(error)}
        aria-describedby={error ? `${fieldId}-error` : undefined}
        {...props}
      />
      {error ? (
        <p id={`${fieldId}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}
