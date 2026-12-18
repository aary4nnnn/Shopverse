import { useContext, useEffect, useState } from 'react'
import { Loader2, Pencil, Star, Trash2 } from 'lucide-react'
import { AuthContext } from '../../context/AuthContext'
import { ToastContext } from '../../context/ToastContext'
import { createReview, deleteReview, fetchReviews, updateReview } from '../../services/reviewApi'
import { parseApiError } from '../../utilities/apiError'
import { formatDate } from '../../utilities/format'
import { cn } from '../../utilities/cn'

/** Read-only star display for an average/given rating. */
function StarRating({ value, size = 'h-4 w-4' }) {
  const rounded = Math.round(Number(value) || 0)

  return (
    <div className="flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn(size, star <= rounded ? 'fill-amber-400 text-amber-400' : 'text-border')}
        />
      ))}
    </div>
  )
}

/** Clickable 1-5 star picker used by the review form. */
function StarRatingInput({ value, onChange }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={`${star} star${star === 1 ? '' : 's'}`}
          onClick={() => onChange(star)}
          className="p-0.5"
        >
          <Star
            className={cn(
              'h-6 w-6 transition-colors',
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-border hover:text-amber-300',
            )}
          />
        </button>
      ))}
    </div>
  )
}

function ReviewForm({ initial, busy, error, onSubmit, onCancel }) {
  const [rating, setRating] = useState(initial?.rating ?? 0)
  const [comment, setComment] = useState(initial?.comment ?? '')

  function handleSubmit(event) {
    event.preventDefault()
    onSubmit({ rating, comment })
  }

  return (
    <form
      onSubmit={handleSubmit}
      className="flex flex-col gap-3 rounded-xl border border-border bg-surface/40 p-4"
    >
      <StarRatingInput value={rating} onChange={setRating} />
      <textarea
        value={comment}
        onChange={(event) => setComment(event.target.value)}
        placeholder="Share what you thought (optional)"
        rows={3}
        className="w-full rounded-lg border border-border bg-bg px-3 py-2 text-sm text-text placeholder:text-muted/70 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
      />
      {error && <p className="text-xs font-medium text-danger">{error}</p>}
      <div className="flex items-center gap-2">
        <button
          type="submit"
          disabled={busy || rating < 1}
          className="inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
          {busy && <Loader2 className="h-4 w-4 animate-spin" />}
          {initial ? 'Save changes' : 'Submit review'}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="text-sm font-medium text-muted hover:text-text"
          >
            Cancel
          </button>
        )}
      </div>
    </form>
  )
}

/**
 * Product review list + the current customer's own review management
 * (User Story 7). Anyone can read reviews; only a customer with a
 * delivered order containing this product may post one, enforced
 * server-side -- this UI simply surfaces whatever the API allows/refuses.
 */
export function ProductReviews({ productId }) {
  // Plain `useContext` (not the throwing `useAuth`/`useToast` hooks) so this
  // component also renders sensibly outside the app's providers, matching
  // `AddToCart`'s pattern on this same page.
  const auth = useContext(AuthContext)
  const toast = useContext(ToastContext)
  const user = auth?.user ?? null

  // `loaded.key` records which product the current data belongs to, so the
  // loading status is derived instead of set synchronously inside the effect.
  const [loaded, setLoaded] = useState(null)
  const [mode, setMode] = useState('idle') // idle | creating | editing
  const [formError, setFormError] = useState(null)
  const [busy, setBusy] = useState(false)

  async function refresh() {
    try {
      const data = await fetchReviews(productId)
      setLoaded({ key: productId, status: 'ready', data, error: null })
    } catch (requestError) {
      const { message } = parseApiError(requestError, 'Unable to load reviews.')
      setLoaded({ key: productId, status: 'error', data: null, error: message })
    }
  }

  useEffect(() => {
    let cancelled = false

    async function run() {
      try {
        const data = await fetchReviews(productId)
        if (!cancelled) setLoaded({ key: productId, status: 'ready', data, error: null })
      } catch (requestError) {
        if (cancelled) return
        const { message } = parseApiError(requestError, 'Unable to load reviews.')
        setLoaded({ key: productId, status: 'error', data: null, error: message })
      }
    }

    run()
    return () => {
      cancelled = true
    }
  }, [productId])

  const isLoading = loaded?.key !== productId

  if (isLoading) {
    return <p className="text-sm text-muted">Loading reviews...</p>
  }

  if (loaded.status === 'error') {
    return <p className="text-sm text-danger">{loaded.error}</p>
  }

  const { data: reviews, total, averageRating } = loaded.data
  const average = Number(averageRating) || 0
  const reviewCount = Number(total) || 0
  const ownReview = user ? reviews.find((review) => review.customerId === user.id) : null

  async function handleCreate({ rating, comment }) {
    setBusy(true)
    setFormError(null)
    try {
      await createReview(productId, { rating, comment })
      setMode('idle')
      toast?.success('Review posted', 'Thanks for sharing your feedback.')
      await refresh()
    } catch (requestError) {
      const { message } = parseApiError(requestError, 'Unable to post your review.')
      setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  async function handleUpdate({ rating, comment }) {
    setBusy(true)
    setFormError(null)
    try {
      await updateReview(productId, ownReview.id, { rating, comment })
      setMode('idle')
      toast?.success('Review updated')
      await refresh()
    } catch (requestError) {
      const { message } = parseApiError(requestError, 'Unable to update your review.')
      setFormError(message)
    } finally {
      setBusy(false)
    }
  }

  async function handleDelete() {
    setBusy(true)
    try {
      await deleteReview(productId, ownReview.id)
      toast?.success('Review deleted')
      await refresh()
    } catch (requestError) {
      const { message } = parseApiError(requestError, 'Unable to delete your review.')
      toast?.error('Delete failed', message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="border-t border-border pt-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-sm font-semibold text-text">Reviews</h2>
        <div className="flex items-center gap-2">
          <StarRating value={average} />
          <span className="text-sm text-muted">
            {average.toFixed(1)} ({reviewCount} {reviewCount === 1 ? 'review' : 'reviews'})
          </span>
        </div>
      </div>

      {user?.role === 'customer' && (
        <div className="mt-4">
          {mode === 'idle' && !ownReview && (
            <button
              type="button"
              onClick={() => setMode('creating')}
              className="text-sm font-medium text-primary underline-offset-4 hover:underline"
            >
              Write a review
            </button>
          )}

          {mode === 'creating' && (
            <ReviewForm
              busy={busy}
              error={formError}
              onSubmit={handleCreate}
              onCancel={() => {
                setMode('idle')
                setFormError(null)
              }}
            />
          )}

          {ownReview && mode !== 'editing' && (
            <div className="flex items-center gap-3 rounded-xl border border-primary/20 bg-primary/5 px-4 py-3">
              <p className="text-sm text-text">You reviewed this product.</p>
              <button
                type="button"
                onClick={() => setMode('editing')}
                aria-label="Edit your review"
                className="text-muted hover:text-primary"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                disabled={busy}
                aria-label="Delete your review"
                className="text-muted hover:text-danger"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          )}

          {ownReview && mode === 'editing' && (
            <ReviewForm
              initial={ownReview}
              busy={busy}
              error={formError}
              onSubmit={handleUpdate}
              onCancel={() => {
                setMode('idle')
                setFormError(null)
              }}
            />
          )}
        </div>
      )}

      <ul className="mt-5 flex flex-col gap-4">
        {reviews.length === 0 && <li className="text-sm text-muted">No reviews yet.</li>}
        {reviews.map((review) => (
          <li key={review.id} className="rounded-xl border border-border px-4 py-3">
            <div className="flex items-center justify-between gap-3">
              <StarRating value={review.rating} />
              <span className="text-xs text-muted">{formatDate(review.createdAt)}</span>
            </div>
            {review.comment && <p className="mt-2 text-sm text-text/80">{review.comment}</p>}
          </li>
        ))}
      </ul>
    </section>
  )
}
