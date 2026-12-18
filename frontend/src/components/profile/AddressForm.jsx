import { cn } from '../../utilities/cn'
import { ADDRESS_FIELDS } from '../../utilities/address'

function Field({ field, value, error, onChange }) {
  const id = `address-${field.name}`

  return (
    <div className={cn('flex flex-col gap-1.5', field.span === 2 && 'sm:col-span-2')}>
      <label htmlFor={id} className="text-sm font-medium text-text">
        {field.label}
      </label>
      <input
        id={id}
        value={value ?? ''}
        onChange={(event) => onChange(field.name, event.target.value)}
        placeholder={field.placeholder}
        aria-invalid={Boolean(error)}
        className={cn(
          'h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text shadow-sm',
          'transition-colors placeholder:text-muted/70',
          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
          error && 'border-danger focus:border-danger focus:ring-danger/20',
        )}
      />
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
    </div>
  )
}

/**
 * The five shipping fields plus optional book-keeping (label, type, default),
 * shared by the profile address book and the checkout "new address" step.
 */
export function AddressForm({ address, errors = {}, onChange, showBookFields = false }) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
      {showBookFields && (
        <>
          <div className="flex flex-col gap-1.5">
            <label htmlFor="address-label" className="text-sm font-medium text-text">
              Label <span className="font-normal text-muted">(optional)</span>
            </label>
            <input
              id="address-label"
              value={address.label ?? ''}
              onChange={(event) => onChange('label', event.target.value)}
              placeholder="Home, Office…"
              maxLength={40}
              className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text shadow-sm transition-colors placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
          </div>

          <div className="flex flex-col gap-1.5">
            <label htmlFor="address-type" className="text-sm font-medium text-text">
              Address type
            </label>
            <select
              id="address-type"
              value={address.type ?? 'shipping'}
              onChange={(event) => onChange('type', event.target.value)}
              className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text shadow-sm transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            >
              <option value="shipping">Shipping</option>
              <option value="billing">Billing</option>
            </select>
          </div>
        </>
      )}

      {ADDRESS_FIELDS.map((field) => (
        <Field
          key={field.name}
          field={field}
          value={address[field.name]}
          error={errors[field.name]}
          onChange={onChange}
        />
      ))}
    </div>
  )
}
