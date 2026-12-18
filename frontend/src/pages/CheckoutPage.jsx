import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, Navigate, useNavigate } from 'react-router-dom'
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Check,
  CheckCircle2,
  ChevronRight,
  CreditCard,
  Landmark,
  Loader2,
  MapPin,
  Plus,
  ShieldCheck,
  Smartphone,
  Tag,
  Truck,
  Wallet as WalletIcon,
  X,
} from 'lucide-react'
import { OrderItemThumb } from '../components/orders/OrderItemThumb'
import { AddressForm } from '../components/profile/AddressForm'
import { useCart } from '../hooks/useCart'
import { useWallet } from '../hooks/useWallet'
import { useAddresses } from '../hooks/useAddresses'
import { useToast } from '../hooks/useToast'
import { placeOrder } from '../services/orderApi'
import { createAddress } from '../services/addressApi'
import { fetchAvailableCoupons, validateCoupon } from '../services/couponApi'
import { parseApiError } from '../utilities/apiError'
import {
  EMPTY_ADDRESS,
  formatAddressLines,
  toShippingAddress,
  validateAddress,
} from '../utilities/address'
import { formatCurrency, formatDate } from '../utilities/format'
import { cn } from '../utilities/cn'

const PAYMENT_METHODS = [
  { value: 'card', label: 'Card', hint: 'Credit or debit', icon: CreditCard },
  { value: 'upi', label: 'UPI', hint: 'Pay by handle', icon: Smartphone },
  { value: 'netbanking', label: 'Net banking', hint: 'Via your bank', icon: Landmark },
  { value: 'cod', label: 'Cash on delivery', hint: 'Pay at the door', icon: Banknote },
]

const NEW_ADDRESS = 'new'

// Mirrors couponService's rejection reasons (contracts/api.md, FR-057) with
// customer-facing copy, since rejection is a business outcome, not an error.
const COUPON_REASON_MESSAGES = {
  invalid: 'This coupon code is invalid.',
  not_active: 'This coupon is not currently active.',
  expired: 'This coupon has expired.',
  minimum_not_met: "Your order doesn't meet this coupon's minimum order value.",
  limit_reached: 'This coupon has reached its usage limit.',
}

/**
 * Describes a coupon returned by `GET /api/coupons/available`. The server
 * supplies the structured facts (and the authoritative `discountAmount`);
 * this only turns them into copy.
 */
function couponHeadline(coupon) {
  return coupon.discountType === 'percentage'
    ? `${coupon.discountValue}% off`
    : `${formatCurrency(coupon.discountValue)} off`
}

function couponScope(coupon) {
  return coupon.merchantName ? `${coupon.merchantName}'s items` : "the issuing merchant's items"
}

function couponTerms(coupon) {
  const terms = [`Applies to ${couponScope(coupon)} in this order`]

  if (coupon.minOrderValue > 0) {
    terms.push(`Minimum order of ${formatCurrency(coupon.minOrderValue)}`)
  }

  if (coupon.perCustomerUsageLimit) {
    terms.push(
      `Limit ${coupon.perCustomerUsageLimit} use${coupon.perCustomerUsageLimit === 1 ? '' : 's'} per customer`,
    )
  }

  terms.push(`Valid until ${formatDate(coupon.expiresAt)}`)

  return terms
}

function Panel({ title, description, icon: Icon, step, children }) {
  return (
    <section className="rounded-2xl border border-border bg-bg p-5 shadow-sm sm:p-6">
      <header className="mb-5 flex items-start gap-3.5">
        <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
          <Icon className="h-5 w-5" />
        </span>
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-muted">
            Step {step}
          </p>
          <h2 className="text-base font-semibold tracking-tight text-text">{title}</h2>
          {description && <p className="mt-0.5 text-sm text-muted">{description}</p>}
        </div>
      </header>
      {children}
    </section>
  )
}

/**
 * Checkout (User Story 5). The cart shown here is always the server-held
 * cart; prices and totals are re-computed by the API when the order is
 * placed, so nothing on this screen can influence what the customer pays.
 */
export function CheckoutPage() {
  const navigate = useNavigate()
  const { cart, isLoading, hasUnavailableItems, refresh } = useCart()
  const { balance: walletBalance, isLoading: isWalletLoading, refresh: refreshWallet } = useWallet()
  const { addresses, isLoading: isAddressesLoading, refresh: refreshAddresses } = useAddresses()
  const toast = useToast()

  const [address, setAddress] = useState(EMPTY_ADDRESS)
  const [chosenAddressId, setChosenAddressId] = useState(null)
  const [saveToAddressBook, setSaveToAddressBook] = useState(true)
  const [paymentMethod, setPaymentMethod] = useState('card')
  const [errors, setErrors] = useState({})
  const [formError, setFormError] = useState(null)
  const [isPlacing, setIsPlacing] = useState(false)

  const [couponInput, setCouponInput] = useState('')
  const [appliedCoupon, setAppliedCoupon] = useState(null)
  const [couponError, setCouponError] = useState(null)
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false)
  const [pendingCouponCode, setPendingCouponCode] = useState(null)
  const [loadedCoupons, setLoadedCoupons] = useState(null)
  const [autoAppliedCode, setAutoAppliedCode] = useState(null)

  const [useWalletBalance, setUseWalletBalance] = useState(false)
  const [walletAmountInput, setWalletAmountInput] = useState('')

  // Re-fetched whenever the cart changes, because eligibility and the
  // discount each coupon would produce both depend on the cart contents.
  const cartSignature = `${cart.totalQuantity}:${cart.total}`
  const isLoadingAvailable = loadedCoupons?.key !== cartSignature
  const availableCoupons = loadedCoupons?.data ?? []
  const couponInteractionBySignatureRef = useRef({})

  /**
   * Always re-checks the code against the server before showing a discount —
   * the listing's `discountAmount` is never trusted as the final figure, and
   * `POST /api/orders` re-validates once more when the order is placed.
   */
  const applyCouponCode = useCallback(async (rawCode) => {
    const code = String(rawCode ?? '').trim().toUpperCase()
    if (!code) return false

    setIsValidatingCoupon(true)
    setPendingCouponCode(code)
    setCouponError(null)

    try {
      const result = await validateCoupon(code)
      if (result.valid) {
        setAppliedCoupon({
          code,
          merchantId: result.merchantId,
          discountAmount: result.discountAmount,
        })
        return true
      } else {
        setAppliedCoupon(null)
        setCouponError(COUPON_REASON_MESSAGES[result.reason] || 'This coupon cannot be applied.')
        return false
      }
    } catch (requestError) {
      setAppliedCoupon(null)
      setCouponError(parseApiError(requestError, 'Unable to check this coupon.').message)
      return false
    } finally {
      setIsValidatingCoupon(false)
      setPendingCouponCode(null)
    }
  }, [])

  useEffect(() => {
    let cancelled = false

    fetchAvailableCoupons()
      .then(async (result) => {
        if (cancelled) return

        const coupons = result?.data ?? []
        setLoadedCoupons({ key: cartSignature, data: coupons })

        const hasManualInteraction = Boolean(couponInteractionBySignatureRef.current[cartSignature])
        if (hasManualInteraction || appliedCoupon || couponInput.trim() || coupons.length < 2) {
          return
        }

        const bestCoupon = coupons[0]
        const applied = await applyCouponCode(bestCoupon.code)

        if (applied && !cancelled) {
          setAutoAppliedCode(bestCoupon.code)
          toast.success('Best offer applied', `${bestCoupon.code} gave you the highest savings.`)
        }
      })
      .catch(() => {
        // The browsable list is a convenience; manual code entry still works.
        if (!cancelled) setLoadedCoupons({ key: cartSignature, data: [] })
      })

    return () => {
      cancelled = true
    }
  }, [cartSignature, appliedCoupon, couponInput, applyCouponCode, toast])

  if (!isLoading && cart.items.length === 0 && !isPlacing) {
    return <Navigate to="/cart" replace />
  }

  // Derived rather than stored, so the default lands on the picker as soon as
  // the address book loads without an effect writing state back.
  const savedShipping = addresses.filter((entry) => entry.type === 'shipping')
  const fallbackAddressId =
    savedShipping.find((entry) => entry.isDefault)?.id ?? savedShipping[0]?.id ?? NEW_ADDRESS
  const selectedAddressId = chosenAddressId ?? fallbackAddressId
  const isNewAddress = selectedAddressId === NEW_ADDRESS
  const selectedAddress = savedShipping.find((entry) => entry.id === selectedAddressId) ?? null

  function setField(name, value) {
    setAddress((current) => ({ ...current, [name]: value }))
    setErrors((current) => (current[name] ? { ...current, [name]: undefined } : current))
  }

  function markCouponInteraction() {
    couponInteractionBySignatureRef.current[cartSignature] = true
    setAutoAppliedCode(null)
  }

  function handleApplyCoupon() {
    markCouponInteraction()
    return applyCouponCode(couponInput)
  }

  function handleRemoveCoupon() {
    markCouponInteraction()
    setAppliedCoupon(null)
    setCouponError(null)
    setCouponInput('')
  }

  function handleToggleWallet() {
    setUseWalletBalance((current) => {
      const next = !current
      if (!next) setWalletAmountInput('')
      return next
    })
  }

  function handleUseMaxWallet() {
    setWalletAmountInput(String(walletApplicable))
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setFormError(null)

    const nextErrors = isNewAddress ? validateAddress(address) : {}

    if (!paymentMethod) {
      nextErrors.paymentMethod = 'Choose how you would like to pay.'
    }

    if (!isNewAddress && !selectedAddress) {
      nextErrors.shippingAddress = 'Choose a delivery address.'
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      return
    }

    setIsPlacing(true)

    try {
      if (isNewAddress && saveToAddressBook) {
        // Convenience only — a failed save must never block the order.
        try {
          await createAddress({ ...address, type: 'shipping' })
          await refreshAddresses()
        } catch {
          // Ignored deliberately.
        }
      }

      const order = await placeOrder({
        shippingAddress: toShippingAddress(isNewAddress ? address : selectedAddress),
        paymentMethod,
        couponCode: appliedCoupon?.code || undefined,
        walletAmount: walletAmount > 0 ? walletAmount : undefined,
      })
      await Promise.all([refresh(), refreshWallet()])
      toast.success('Order placed', 'We have reserved your items and notified the merchant.')
      navigate(`/orders/${order.id}`, { replace: true, state: { justPlaced: true } })
    } catch (requestError) {
      const { message, field } = parseApiError(requestError, 'We could not place your order.')
      if (field?.startsWith('shippingAddress.')) {
        setErrors((current) => ({ ...current, [field.split('.')[1]]: message }))
      } else if (field) {
        setErrors((current) => ({ ...current, [field]: message }))
      } else {
        setFormError(message)
        toast.error('Order not placed', message)
      }
      setIsPlacing(false)
      refresh()
    }
  }

  const canSubmit = !isLoading && !hasUnavailableItems && cart.items.length > 0 && !isPlacing
  const amountOwedAfterCoupon = Math.max(cart.total - (appliedCoupon?.discountAmount || 0), 0)
  const walletApplicable = Math.max(Math.min(walletBalance, amountOwedAfterCoupon), 0)
  const walletAmount = useWalletBalance
    ? Math.min(Math.max(Number(walletAmountInput) || 0, 0), walletApplicable)
    : 0
  const estimatedTotal = Math.max(amountOwedAfterCoupon - walletAmount, 0)

  return (
    <div className="min-h-screen w-full bg-canvas text-text">
      <div className="mx-auto w-full max-w-7xl px-4 py-8 sm:px-6 sm:py-10 lg:px-8">
        <nav aria-label="Breadcrumb" className="mb-6">
          <ol className="flex flex-wrap items-center gap-1.5 text-sm text-muted">
            <li>
              <Link to="/catalogue" className="transition-colors hover:text-primary">
                Catalogue
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="h-4 w-4" />
            </li>
            <li>
              <Link to="/cart" className="transition-colors hover:text-primary">
                Cart
              </Link>
            </li>
            <li aria-hidden="true">
              <ChevronRight className="h-4 w-4" />
            </li>
            <li aria-current="page" className="font-medium text-text">
              Checkout
            </li>
          </ol>
        </nav>

        <header className="mb-8">
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Checkout</h1>
          <p className="mt-1.5 text-sm text-muted">
            Confirm where it goes and how you&apos;ll pay — your total is calculated on our
            servers.
          </p>
        </header>

        {formError && (
          <div
            role="alert"
            className="mb-6 flex items-start gap-3 rounded-2xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger"
          >
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p className="font-medium">{formError}</p>
          </div>
        )}

        {hasUnavailableItems && (
          <div className="mb-6 flex items-start gap-3 rounded-2xl border border-amber-300/60 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 dark:border-amber-500/30 dark:bg-amber-500/10 dark:text-amber-300">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" />
            <p>
              Some items in your cart are out of stock or unavailable.{' '}
              <Link to="/cart" className="underline underline-offset-4">
                Review your cart
              </Link>{' '}
              before placing the order.
            </p>
          </div>
        )}

        <form
          onSubmit={handleSubmit}
          noValidate
          className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,1fr)_23rem]"
        >
          <div className="space-y-6">
            <Panel
              step="1"
              title="Shipping address"
              description={
                savedShipping.length > 0
                  ? 'Pick a saved address or enter a new one.'
                  : 'Where should we deliver this order?'
              }
              icon={MapPin}
            >
              {isAddressesLoading ? (
                <div className="space-y-2">
                  {[0, 1].map((key) => (
                    <div key={key} className="h-20 w-full animate-pulse rounded-xl bg-surface" />
                  ))}
                </div>
              ) : (
                <div className="space-y-4">
                  {savedShipping.length > 0 && (
                    <fieldset>
                      <legend className="sr-only">Choose a delivery address</legend>
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        {savedShipping.map((entry) => {
                          const isSelected = entry.id === selectedAddressId

                          return (
                            <label
                              key={entry.id}
                              className={cn(
                                'flex cursor-pointer gap-3 rounded-xl border p-3.5 transition-all',
                                isSelected
                                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                                  : 'border-border bg-bg hover:border-primary/40',
                              )}
                            >
                              <input
                                type="radio"
                                name="shippingAddressChoice"
                                value={entry.id}
                                checked={isSelected}
                                onChange={() => setChosenAddressId(entry.id)}
                                className="sr-only"
                              />
                              <span
                                className={cn(
                                  'mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border',
                                  isSelected ? 'border-primary bg-primary' : 'border-border',
                                )}
                              >
                                {isSelected && <Check className="h-3 w-3 text-white" />}
                              </span>
                              <span className="min-w-0">
                                <span className="flex flex-wrap items-center gap-1.5">
                                  <span className="text-sm font-semibold text-text">
                                    {entry.label || entry.fullName}
                                  </span>
                                  {entry.isDefault && (
                                    <span className="rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                                      Default
                                    </span>
                                  )}
                                </span>
                                <span className="mt-0.5 block text-xs leading-relaxed text-muted">
                                  {formatAddressLines(entry).join(', ')}
                                </span>
                              </span>
                            </label>
                          )
                        })}

                        <label
                          className={cn(
                            'flex cursor-pointer items-center gap-3 rounded-xl border border-dashed p-3.5 transition-all',
                            isNewAddress
                              ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                              : 'border-border bg-bg hover:border-primary/40',
                          )}
                        >
                          <input
                            type="radio"
                            name="shippingAddressChoice"
                            value={NEW_ADDRESS}
                            checked={isNewAddress}
                            onChange={() => setChosenAddressId(NEW_ADDRESS)}
                            className="sr-only"
                          />
                          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-surface text-muted">
                            <Plus className="h-4 w-4" />
                          </span>
                          <span className="text-sm font-semibold text-text">
                            Use a new address
                          </span>
                        </label>
                      </div>
                    </fieldset>
                  )}

                  {errors.shippingAddress && (
                    <p className="text-xs font-medium text-danger">{errors.shippingAddress}</p>
                  )}

                  {isNewAddress && (
                    <div className="space-y-4">
                      <AddressForm address={address} errors={errors} onChange={setField} />

                      <label className="flex items-center gap-2.5 text-sm text-text">
                        <input
                          type="checkbox"
                          checked={saveToAddressBook}
                          onChange={(event) => setSaveToAddressBook(event.target.checked)}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/20"
                        />
                        Save this address to my account
                      </label>
                    </div>
                  )}

                  {!isNewAddress && selectedAddress && (
                    <p className="text-xs text-muted">
                      Manage your saved addresses from{' '}
                      <Link to="/profile" className="font-medium text-primary hover:underline">
                        your profile
                      </Link>
                      .
                    </p>
                  )}
                </div>
              )}
            </Panel>

            <Panel
              step="2"
              title="Payment method"
              description="No gateway is charged — the method is recorded with your order."
              icon={CreditCard}
            >
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {PAYMENT_METHODS.map((method) => {
                  const Icon = method.icon
                  const isSelected = paymentMethod === method.value

                  return (
                    <label
                      key={method.value}
                      className={cn(
                        'flex cursor-pointer items-center gap-3 rounded-xl border p-3.5 transition-all',
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                          : 'border-border bg-bg hover:border-primary/40',
                      )}
                    >
                      <input
                        type="radio"
                        name="paymentMethod"
                        value={method.value}
                        checked={isSelected}
                        onChange={() => setPaymentMethod(method.value)}
                        className="sr-only"
                      />
                      <span
                        className={cn(
                          'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                          isSelected ? 'bg-primary text-white' : 'bg-surface text-muted',
                        )}
                      >
                        <Icon className="h-[18px] w-[18px]" />
                      </span>
                      <span className="min-w-0">
                        <span className="block text-sm font-semibold text-text">
                          {method.label}
                        </span>
                        <span className="block text-xs text-muted">{method.hint}</span>
                      </span>
                    </label>
                  )
                })}
              </div>
              {errors.paymentMethod && (
                <p className="mt-3 text-xs font-medium text-danger">{errors.paymentMethod}</p>
              )}
            </Panel>

            <Panel
              step="3"
              title="Coupons"
              description="Browse available offers or enter a code — each coupon only discounts items from the merchant that issued it."
              icon={Tag}
            >
              {appliedCoupon ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-primary/30 bg-primary/5 px-3.5 py-3">
                  <div className="flex items-center gap-2.5 text-sm">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-primary" />
                    <span className="font-semibold text-text">{appliedCoupon.code}</span>
                    <span className="text-muted">
                      −{formatCurrency(appliedCoupon.discountAmount)}
                    </span>
                    {autoAppliedCode === appliedCoupon.code && (
                      <span className="rounded-full bg-accent/15 px-2 py-0.5 text-[11px] font-semibold text-accent">
                        Best offer auto-applied
                      </span>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={handleRemoveCoupon}
                    className="inline-flex items-center gap-1 text-xs font-medium text-muted transition-colors hover:text-danger"
                  >
                    <X className="h-3.5 w-3.5" />
                    Remove
                  </button>
                </div>
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="flex-1">
                      <input
                        value={couponInput}
                        onChange={(event) => {
                          markCouponInteraction()
                          setCouponInput(event.target.value)
                          if (couponError) setCouponError(null)
                        }}
                        placeholder="Enter coupon code"
                        aria-label="Coupon code"
                        aria-invalid={Boolean(couponError)}
                        className={cn(
                          'h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm uppercase text-text shadow-sm',
                          'transition-colors placeholder:normal-case placeholder:text-muted/70',
                          'focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20',
                          couponError && 'border-danger focus:border-danger focus:ring-danger/20',
                        )}
                      />
                      {couponError && (
                        <p className="mt-1.5 text-xs font-medium text-danger">{couponError}</p>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyCoupon}
                      disabled={!couponInput.trim() || isValidatingCoupon}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors hover:border-primary/40 disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {isValidatingCoupon && !pendingCouponCode ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        'Apply'
                      )}
                    </button>
                  </div>

                  <section aria-labelledby="available-coupons-heading" className="space-y-3">
                    <div className="flex items-baseline justify-between gap-3">
                      <h3
                        id="available-coupons-heading"
                        className="text-sm font-semibold text-text"
                      >
                        Available coupons
                      </h3>
                      {!isLoadingAvailable && availableCoupons.length > 0 && (
                        <span className="text-xs text-muted">
                          {availableCoupons.length} offer
                          {availableCoupons.length === 1 ? '' : 's'} for your cart
                        </span>
                      )}
                    </div>

                    {isLoadingAvailable ? (
                      <div className="space-y-2">
                        {[0, 1].map((key) => (
                          <div
                            key={key}
                            className="h-20 w-full animate-pulse rounded-xl bg-surface"
                          />
                        ))}
                      </div>
                    ) : availableCoupons.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-border px-3.5 py-4 text-sm text-muted">
                        No coupons are available for the items in your cart right now. If you have a
                        code, enter it above.
                      </p>
                    ) : (
                      <ul className="space-y-2">
                        {availableCoupons.map((coupon) => {
                          const isApplying = pendingCouponCode === coupon.code

                          return (
                            <li
                              key={coupon.id}
                              className="flex flex-col gap-3 rounded-xl border border-border bg-surface/40 p-3.5 sm:flex-row sm:items-start sm:justify-between"
                            >
                              <div className="min-w-0 space-y-1.5">
                                <div className="flex flex-wrap items-center gap-2">
                                  <span className="rounded-md border border-dashed border-primary/40 bg-primary/5 px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wide text-primary">
                                    {coupon.code}
                                  </span>
                                  <span className="text-sm font-semibold text-text">
                                    {couponHeadline(coupon)}
                                  </span>
                                  <span className="text-xs font-medium text-accent">
                                    Saves {formatCurrency(coupon.discountAmount)}
                                  </span>
                                </div>
                                <ul className="space-y-0.5 text-xs text-muted">
                                  {couponTerms(coupon).map((term) => (
                                    <li key={term}>• {term}</li>
                                  ))}
                                </ul>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  markCouponInteraction()
                                  applyCouponCode(coupon.code)
                                }}
                                disabled={isValidatingCoupon}
                                aria-label={`Apply coupon ${coupon.code}`}
                                className="inline-flex h-9 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-primary/40 bg-bg px-4 text-sm font-semibold text-primary transition-colors hover:bg-primary/10 disabled:cursor-not-allowed disabled:opacity-60"
                              >
                                {isApplying ? (
                                  <Loader2 className="h-4 w-4 animate-spin" />
                                ) : (
                                  'Apply'
                                )}
                              </button>
                            </li>
                          )
                        })}
                      </ul>
                    )}
                  </section>
                </div>
              )}
            </Panel>

            {walletBalance > 0 && (
              <Panel
                step="4"
                title="Wallet balance"
                description={`You have ${formatCurrency(walletBalance)} available to spend on this order.`}
                icon={WalletIcon}
              >
                <label className="flex items-center gap-2.5 text-sm font-medium text-text">
                  <input
                    type="checkbox"
                    checked={useWalletBalance}
                    onChange={handleToggleWallet}
                    disabled={isWalletLoading}
                    className="h-4 w-4 rounded border-border text-primary focus:ring-2 focus:ring-primary/20"
                  />
                  Use my wallet balance
                </label>

                {useWalletBalance && (
                  <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-start">
                    <div className="flex-1">
                      <input
                        type="number"
                        min="0"
                        max={walletApplicable}
                        step="0.01"
                        value={walletAmountInput}
                        onChange={(event) => setWalletAmountInput(event.target.value)}
                        placeholder="Amount to use"
                        className="h-11 w-full rounded-xl border border-border bg-bg px-3.5 text-sm text-text shadow-sm transition-colors placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                      />
                      <p className="mt-1.5 text-xs text-muted">
                        Up to {formatCurrency(walletApplicable)} can be applied to this order.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleUseMaxWallet}
                      className="inline-flex h-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-border bg-surface px-4 text-sm font-semibold text-text transition-colors hover:border-primary/40"
                    >
                      Use max
                    </button>
                  </div>
                )}
              </Panel>
            )}

            <Link
              to="/cart"
              className="inline-flex items-center gap-1.5 text-sm font-medium text-muted transition-colors hover:text-primary"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to cart
            </Link>
          </div>

          <aside className="lg:sticky lg:top-24">
            <section className="overflow-hidden rounded-2xl border border-border bg-bg shadow-sm">
              <header className="bg-gradient-to-r from-primary to-accent px-5 py-4">
                <h2 className="text-sm font-semibold uppercase tracking-[0.14em] text-white">
                  Order summary
                </h2>
              </header>

              {/* Every line item lives in this single summary card. */}
              <ul className="divide-y divide-border px-5">
                {isLoading
                  ? [0, 1].map((row) => (
                      <li key={row} className="flex items-center gap-3 py-4">
                        <div className="h-14 w-14 animate-pulse rounded-xl bg-surface" />
                        <div className="flex-1 space-y-2">
                          <div className="h-3 w-2/3 animate-pulse rounded bg-surface" />
                          <div className="h-3 w-1/3 animate-pulse rounded bg-surface" />
                        </div>
                      </li>
                    ))
                  : cart.items.map((item) => (
                      <li key={item.productId} className="flex items-center gap-3 py-4">
                        <OrderItemThumb
                          src={item.imageUrl}
                          alt={item.name}
                          className="h-14 w-14 shrink-0"
                        />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-medium text-text">{item.name}</p>
                          <p className="text-xs text-muted">
                            {item.quantity} × {formatCurrency(item.price)}
                          </p>
                        </div>
                        <p className="shrink-0 text-sm font-semibold tabular-nums text-text">
                          {formatCurrency(item.lineSubtotal)}
                        </p>
                      </li>
                    ))}
              </ul>

              <div className="space-y-4 border-t border-border px-5 py-5">
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted">
                    Subtotal ({cart.totalQuantity} {cart.totalQuantity === 1 ? 'item' : 'items'})
                  </span>
                  <span className="font-medium tabular-nums text-text">
                    {formatCurrency(cart.total)}
                  </span>
                </div>
                <div className="flex items-baseline justify-between text-sm">
                  <span className="text-muted">Shipping</span>
                  <span className="font-medium text-text">Free</span>
                </div>
                {appliedCoupon && (
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-muted">Coupon discount ({appliedCoupon.code})</span>
                    <span className="font-medium tabular-nums text-primary">
                      −{formatCurrency(appliedCoupon.discountAmount)}
                    </span>
                  </div>
                )}
                {walletAmount > 0 && (
                  <div className="flex items-baseline justify-between text-sm">
                    <span className="text-muted">Wallet balance applied</span>
                    <span className="font-medium tabular-nums text-primary">
                      −{formatCurrency(walletAmount)}
                    </span>
                  </div>
                )}

                <div className="flex items-baseline justify-between border-t border-border pt-4">
                  <span className="text-base font-semibold text-text">Total</span>
                  <span className="text-2xl font-bold tabular-nums text-text">
                    {formatCurrency(estimatedTotal)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={!canSubmit}
                  className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-6 text-sm font-semibold tracking-wide text-white shadow-lg shadow-primary/25 transition-colors hover:bg-primary/90 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:cursor-not-allowed disabled:bg-border disabled:text-muted disabled:shadow-none"
                >
                  {isPlacing ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Placing order…
                    </>
                  ) : (
                    <>
                      Place order
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </button>

                <ul className="grid gap-2.5 border-t border-border pt-4">
                  <li className="flex items-center gap-2.5 text-xs text-muted">
                    <ShieldCheck className="h-4 w-4 text-primary" />
                    Totals are recomputed server-side at checkout
                  </li>
                  <li className="flex items-center gap-2.5 text-xs text-muted">
                    <Truck className="h-4 w-4 text-primary" />
                    Stock is reserved the moment your order is placed
                  </li>
                </ul>
              </div>
            </section>
          </aside>
        </form>
      </div>
    </div>
  )
}
