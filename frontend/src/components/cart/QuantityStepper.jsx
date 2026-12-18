import { MinusIcon, PlusIcon } from '../ui/icons'
import { cn } from '../../utilities/cn'

export function Spinner({ className }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent',
        className,
      )}
    />
  )
}

const STEP_BUTTON =
  'flex h-9 w-9 items-center justify-center rounded-full text-text transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:text-muted/50'

/**
 * Stock-bounded quantity control shared by the cart and the product page:
 * it never offers a quantity the merchant cannot fulfil (FR-030).
 * `minQuantity={0}` lets the last decrement remove the line entirely.
 */
export function QuantityStepper({
  quantity,
  max,
  label,
  disabled = false,
  minQuantity = 1,
  onChange,
}) {
  const canDecrease = quantity > minQuantity
  const canIncrease = quantity < max

  return (
    <div className="inline-flex items-center rounded-full border border-border bg-bg p-1 shadow-sm">
      <button
        type="button"
        aria-label={`Decrease quantity of ${label}`}
        disabled={disabled || !canDecrease}
        onClick={(event) => onChange(quantity - 1, event)}
        className={STEP_BUTTON}
      >
        <MinusIcon className="h-4 w-4" />
      </button>

      <span
        aria-live="polite"
        className="w-10 text-center text-sm font-semibold tabular-nums text-text"
      >
        {disabled ? <Spinner className="h-3.5 w-3.5 align-middle text-primary" /> : quantity}
      </span>

      <button
        type="button"
        aria-label={`Increase quantity of ${label}`}
        disabled={disabled || !canIncrease}
        onClick={(event) => onChange(quantity + 1, event)}
        className={STEP_BUTTON}
      >
        <PlusIcon className="h-4 w-4" />
      </button>
    </div>
  )
}
