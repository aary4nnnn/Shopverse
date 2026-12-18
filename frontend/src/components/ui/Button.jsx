import { cn } from '../../utilities/cn'

const VARIANT_CLASSES = {
  primary: 'bg-primary text-white shadow-sm hover:bg-primary/90 focus-visible:outline-primary',
  secondary:
    'bg-bg text-text border border-border shadow-sm hover:bg-surface focus-visible:outline-primary',
  danger: 'bg-danger text-white shadow-sm hover:bg-danger/90 focus-visible:outline-danger',
  ghost: 'bg-transparent text-muted hover:bg-surface hover:text-text focus-visible:outline-primary',
}

const SIZE_CLASSES = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-9 px-3.5 text-sm',
  lg: 'h-11 px-5 text-sm',
}

/**
 * Reusable, theme-aware button. Sizes/variants compose Tailwind utilities
 * driven by the CSS-variable color tokens in styles/theme.css.
 */
export function Button({
  variant = 'primary',
  size = 'md',
  type = 'button',
  className,
  children,
  ...props
}) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-lg font-medium whitespace-nowrap',
        'transition-colors duration-150 ease-out',
        'focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2',
        'disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none',
        SIZE_CLASSES[size],
        VARIANT_CLASSES[variant],
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}
