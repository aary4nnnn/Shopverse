import { useId, useState } from 'react'
import { cn } from '../../utilities/cn'
import { EyeIcon } from './icons'

/**
 * Reusable, theme-aware input field with a label and an optional
 * error-message slot (rendered when `error` is truthy).
 * Password fields get a built-in show/hide toggle.
 */
export function Input({ label, error, hint, leading, id, className, type = 'text', ...props }) {
  const generatedId = useId()
  const inputId = id ?? generatedId
  const [isRevealed, setIsRevealed] = useState(false)

  const isPassword = type === 'password'
  const resolvedType = isPassword && isRevealed ? 'text' : type

  return (
    <div className="flex w-full flex-col gap-1.5">
      {label && (
        <label htmlFor={inputId} className="text-sm font-medium text-text">
          {label}
        </label>
      )}
      <div className="relative">
        {leading && (
          <span className="pointer-events-none absolute left-3 top-1/2 flex -translate-y-1/2 items-center text-sm text-muted">
            {leading}
          </span>
        )}
        <input
          id={inputId}
          type={resolvedType}
          className={cn(
            'w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text shadow-sm',
            'transition-colors duration-150 placeholder:text-muted hover:border-muted/60',
            'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
            'disabled:cursor-not-allowed disabled:opacity-60',
            leading && 'pl-9',
            isPassword && 'pr-10',
            error && 'border-danger hover:border-danger focus:border-danger focus:ring-danger/20',
            className,
          )}
          aria-invalid={Boolean(error)}
          aria-describedby={error ? `${inputId}-error` : undefined}
          {...props}
        />
        {isPassword && (
          <button
            type="button"
            onClick={() => setIsRevealed((revealed) => !revealed)}
            aria-label={isRevealed ? 'Hide password' : 'Show password'}
            aria-pressed={isRevealed}
            aria-controls={inputId}
            disabled={props.disabled}
            className="absolute right-2 top-1/2 flex -translate-y-1/2 items-center justify-center rounded-md p-1.5 text-muted transition-colors duration-150 hover:text-primary focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30 active:scale-95 disabled:cursor-not-allowed disabled:opacity-60"
          >
            <EyeIcon closed={!isRevealed} className="h-5 w-5" />
          </button>
        )}
      </div>
      {error ? (
        <p id={`${inputId}-error`} className="text-xs font-medium text-danger">
          {error}
        </p>
      ) : (
        hint && <p className="text-xs text-muted">{hint}</p>
      )}
    </div>
  )
}
