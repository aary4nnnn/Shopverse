import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Input } from '../../components/ui/Input'
import { Select } from '../../components/ui/Select'
import { PageHeader } from '../../components/merchant/PageHeader'
import { AlertIcon, ArrowLeftIcon } from '../../components/ui/icons'
import { createCoupon, fetchMyCoupon, updateCoupon } from '../../services/couponApi'
import { parseApiError } from '../../utilities/apiError'

const EMPTY_FORM = {
  code: '',
  discountType: 'percentage',
  discountValue: '',
  minOrderValue: '',
  globalUsageLimit: '',
  perCustomerUsageLimit: '',
  startsAt: '',
  expiresAt: '',
  isVisible: 'true',
}

const CODE_MIN = 3
const CODE_MAX = 30

/** Converts an ISO date string into the value `<input type="datetime-local">` expects. */
function toLocalInputValue(isoString) {
  if (!isoString) return ''
  const date = new Date(isoString)
  if (Number.isNaN(date.getTime())) return ''
  const pad = (value) => String(value).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(
    date.getHours(),
  )}:${pad(date.getMinutes())}`
}

/** Client-side mirror of couponService.validateCouponInput (FR-054). */
function validate(form) {
  const errors = {}

  const code = form.code.trim()
  if (code.length < CODE_MIN || code.length > CODE_MAX) {
    errors.code = `Code must be between ${CODE_MIN} and ${CODE_MAX} characters.`
  }

  const discountValue = Number(form.discountValue)
  if (form.discountValue === '' || !Number.isFinite(discountValue) || discountValue <= 0) {
    errors.discountValue = 'Enter a discount greater than 0.'
  }

  if (form.minOrderValue !== '') {
    const minOrderValue = Number(form.minOrderValue)
    if (!Number.isFinite(minOrderValue) || minOrderValue < 0) {
      errors.minOrderValue = 'Enter a minimum order value of 0 or more.'
    }
  }

  for (const field of ['globalUsageLimit', 'perCustomerUsageLimit']) {
    if (form[field] !== '') {
      const limit = Number(form[field])
      if (!Number.isInteger(limit) || limit < 1) {
        errors[field] = 'Enter a whole number of 1 or more, or leave blank for unlimited.'
      }
    }
  }

  if (!form.startsAt) {
    errors.startsAt = 'Choose a start date.'
  }

  if (!form.expiresAt) {
    errors.expiresAt = 'Choose an expiry date.'
  }

  if (form.startsAt && form.expiresAt && new Date(form.startsAt) >= new Date(form.expiresAt)) {
    errors.expiresAt = 'Expiry must be after the start date.'
  }

  return errors
}

function FormSection({ title, description, children }) {
  return (
    <section className="rounded-xl border border-border bg-bg p-4 shadow-card sm:p-6">
      <div className="mb-5">
        <h2 className="text-sm font-semibold text-text">{title}</h2>
        {description && <p className="mt-0.5 text-xs text-muted">{description}</p>}
      </div>
      <div className="space-y-4">{children}</div>
    </section>
  )
}

/**
 * Create/edit form for a merchant's own coupon. Edit mode hydrates from
 * `GET /api/coupons/:id`, so only the owning merchant can load it; the
 * server re-validates every field on submit (User Story 8, FR-054).
 */
export function CouponFormPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const isEdit = Boolean(id)

  const [form, setForm] = useState(EMPTY_FORM)
  const [coupon, setCoupon] = useState(null)
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [isLoading, setIsLoading] = useState(isEdit)
  const [isSaving, setIsSaving] = useState(false)

  useEffect(() => {
    if (!isEdit) return undefined
    let cancelled = false

    async function load() {
      try {
        const data = await fetchMyCoupon(id)
        if (cancelled) return

        setCoupon(data)
        setForm({
          code: data.code ?? '',
          discountType: data.discountType ?? 'percentage',
          discountValue: String(data.discountValue ?? ''),
          minOrderValue: data.minOrderValue ? String(data.minOrderValue) : '',
          globalUsageLimit: data.globalUsageLimit === null ? '' : String(data.globalUsageLimit),
          perCustomerUsageLimit:
            data.perCustomerUsageLimit === null ? '' : String(data.perCustomerUsageLimit),
          startsAt: toLocalInputValue(data.startsAt),
          expiresAt: toLocalInputValue(data.expiresAt),
          isVisible: data.isVisible === false ? 'false' : 'true',
        })
      } catch (requestError) {
        if (!cancelled) {
          setFormError(parseApiError(requestError, 'Unable to load this coupon.').message)
        }
      } finally {
        if (!cancelled) setIsLoading(false)
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [id, isEdit])

  function setField(field, value) {
    setForm((current) => ({ ...current, [field]: value }))
    setErrors((current) => (current[field] ? { ...current, [field]: undefined } : current))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)

    const nextErrors = validate(form)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    const payload = {
      code: form.code.trim(),
      discountType: form.discountType,
      discountValue: Number(form.discountValue),
      minOrderValue: form.minOrderValue === '' ? 0 : Number(form.minOrderValue),
      globalUsageLimit: form.globalUsageLimit === '' ? null : Number(form.globalUsageLimit),
      perCustomerUsageLimit:
        form.perCustomerUsageLimit === '' ? null : Number(form.perCustomerUsageLimit),
      startsAt: new Date(form.startsAt).toISOString(),
      expiresAt: new Date(form.expiresAt).toISOString(),
      isVisible: form.isVisible === 'true',
    }

    setIsSaving(true)

    try {
      if (isEdit) {
        await updateCoupon(id, payload)
      } else {
        await createCoupon(payload)
      }
      navigate('/merchant/coupons')
    } catch (requestError) {
      const { message, field } = parseApiError(requestError, 'Unable to save this coupon.')
      if (field) {
        setErrors((current) => ({ ...current, [field]: message }))
      } else {
        setFormError(message)
      }
    } finally {
      setIsSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="mx-auto w-full max-w-3xl space-y-4">
        <div className="h-8 w-56 animate-pulse rounded bg-surface" />
        <div className="h-72 animate-pulse rounded-xl bg-surface" />
      </div>
    )
  }

  return (
    <div className="mx-auto w-full max-w-3xl space-y-6">
      <Link
        to="/merchant/coupons"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-text"
      >
        <ArrowLeftIcon className="h-4 w-4" />
        Back to coupons
      </Link>

      <PageHeader
        title={isEdit ? 'Edit coupon' : 'New coupon'}
        description={
          isEdit
            ? 'Update this coupon. Changes apply the next time a customer validates it.'
            : 'Create a discount code customers can apply to your products at checkout.'
        }
        actions={
          coupon && (
            <div className="flex items-center gap-2">
              <Badge tone={coupon.isActive ? 'primary' : 'neutral'}>
                {coupon.isActive ? 'Active' : 'Deactivated'}
              </Badge>
              <Badge tone={coupon.isVisible === false ? 'neutral' : 'success'}>
                {coupon.isVisible === false ? 'Hidden' : 'Visible'}
              </Badge>
            </div>
          )
        }
      />

      {formError && (
        <div className="flex items-start gap-2 rounded-lg border border-danger/20 bg-danger/5 px-4 py-3 text-sm text-danger">
          <AlertIcon className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{formError}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        <FormSection title="Code & discount" description="Shown to customers at checkout.">
          <Input
            label="Coupon code"
            value={form.code}
            onChange={(event) => setField('code', event.target.value.toUpperCase())}
            error={errors.code}
            placeholder="e.g. SAVE10"
            maxLength={CODE_MAX}
            required
          />
          <div className="grid gap-4 sm:grid-cols-2">
            <Select
              label="Discount type"
              value={form.discountType}
              onChange={(event) => setField('discountType', event.target.value)}
            >
              <option value="percentage">Percentage off</option>
              <option value="fixed">Fixed amount off</option>
            </Select>
            <Input
              label={form.discountType === 'percentage' ? 'Discount (%)' : 'Discount amount'}
              type="number"
              min="0"
              step="0.01"
              value={form.discountValue}
              onChange={(event) => setField('discountValue', event.target.value)}
              error={errors.discountValue}
              required
            />
          </div>
          <Input
            label="Minimum order value"
            type="number"
            min="0"
            step="0.01"
            value={form.minOrderValue}
            onChange={(event) => setField('minOrderValue', event.target.value)}
            error={errors.minOrderValue}
            hint="Checked against your own items in the customer's cart. Leave blank for no minimum."
          />
        </FormSection>

        <FormSection title="Usage limits" description="Optional caps on how often this coupon can be used.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Global usage limit"
              type="number"
              min="1"
              step="1"
              value={form.globalUsageLimit}
              onChange={(event) => setField('globalUsageLimit', event.target.value)}
              error={errors.globalUsageLimit}
              hint="Leave blank for unlimited."
            />
            <Input
              label="Per-customer usage limit"
              type="number"
              min="1"
              step="1"
              value={form.perCustomerUsageLimit}
              onChange={(event) => setField('perCustomerUsageLimit', event.target.value)}
              error={errors.perCustomerUsageLimit}
              hint="Leave blank for unlimited."
            />
          </div>
        </FormSection>

        <FormSection title="Active window" description="When this coupon can be applied.">
          <div className="grid gap-4 sm:grid-cols-2">
            <Input
              label="Starts at"
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => setField('startsAt', event.target.value)}
              error={errors.startsAt}
              required
            />
            <Input
              label="Expires at"
              type="datetime-local"
              value={form.expiresAt}
              onChange={(event) => setField('expiresAt', event.target.value)}
              error={errors.expiresAt}
              required
            />
          </div>
        </FormSection>

        <FormSection
          title="Visibility"
          description="Controls where the coupon is advertised — not whether it works."
        >
          <Select
            label="Checkout visibility"
            value={form.isVisible}
            onChange={(event) => setField('isVisible', event.target.value)}
            hint={
              form.isVisible === 'true'
                ? 'Listed in the available coupons section at checkout, where customers can browse and apply it in one click.'
                : 'Not listed at checkout. Customers who already have the code can still enter it manually, and it is validated exactly the same way.'
            }
          >
            <option value="true">Visible — show at checkout</option>
            <option value="false">Hidden — code entry only</option>
          </Select>
        </FormSection>

        <div className="flex items-center justify-end gap-2">
          <Button type="button" variant="secondary" onClick={() => navigate('/merchant/coupons')}>
            Cancel
          </Button>
          <Button type="submit" disabled={isSaving}>
            {isSaving ? 'Saving…' : isEdit ? 'Save changes' : 'Create coupon'}
          </Button>
        </div>
      </form>
    </div>
  )
}
