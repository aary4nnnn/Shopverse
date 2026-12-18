import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Pencil, Star, Trash2 } from 'lucide-react'
import { Button } from '../ui/Button'
import { Modal } from '../ui/Modal'
import { Textarea } from '../ui/Textarea'
import {
  createReview,
  deleteReview,
  fetchMyReviews,
  updateReview,
} from '../../services/reviewApi'
import { fetchMyOrders } from '../../services/orderApi'
import { parseApiError } from '../../utilities/apiError'
import { fetchAllPages } from '../../utilities/fetchAllPages'
import { formatDate } from '../../utilities/format'
import { cn } from '../../utilities/cn'

/** Five-star rating picker used inside the edit-review modal. */
function StarPicker({ value, onChange }) {
  return (
    <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          onClick={() => onChange(star)}
          className="p-0.5"
        >
          <Star
            className={cn(
              'h-6 w-6',
              star <= value ? 'fill-amber-400 text-amber-400' : 'text-border',
            )}
          />
        </button>
      ))}
    </div>
  )
}

function StarDisplay({ rating }) {
  return (
    <div className="flex items-center gap-0.5" aria-label={`${rating} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((star) => (
        <Star
          key={star}
          className={cn('h-4 w-4', star <= rating ? 'fill-amber-400 text-amber-400' : 'text-border')}
        />
      ))}
    </div>
  )
}

/** The signed-in customer's reviews, products awaiting a review, and inline edit/delete (FR-047). */
export function MyReviewsTab() {
  const [loaded, setLoaded] = useState(null)
  const [editing, setEditing] = useState(null)
  const [draft, setDraft] = useState({ rating: 5, comment: '' })
  const [saveError, setSaveError] = useState(null)
  const [isSaving, setIsSaving] = useState(false)
  const [deletingId, setDeletingId] = useState(null)

  async function load() {
    try {
      const [reviews, deliveredOrders] = await Promise.all([
        fetchAllPages(fetchMyReviews),
        fetchAllPages(fetchMyOrders, { status: 'Delivered' }),
      ])
      const reviewedIds = new Set(reviews.map((review) => review.productId))
      const seen = new Set()
      const toReview = []
      for (const order of deliveredOrders) {
        for (const item of order.items) {
          if (reviewedIds.has(item.productId) || seen.has(item.productId)) continue
          seen.add(item.productId)
          toReview.push({
            productId: item.productId,
            productName: item.productName,
            imageUrl: item.imageUrl,
          })
        }
      }
      setLoaded({ reviews, toReview, error: null })
    } catch (requestError) {
      setLoaded((prev) => ({
        reviews: prev?.reviews ?? [],
        toReview: prev?.toReview ?? [],
        error: parseApiError(requestError, 'We could not load your reviews.').message,
      }))
    }
  }

  useEffect(() => {
    load()
  }, [])

  function openEdit(review) {
    setEditing({ productId: review.productId, id: review.id, productName: review.product?.name })
    setDraft({ rating: review.rating, comment: review.comment || '' })
    setSaveError(null)
  }

  function openCreate(product) {
    setEditing({ productId: product.productId, id: null, productName: product.productName })
    setDraft({ rating: 5, comment: '' })
    setSaveError(null)
  }

  async function handleSave() {
    if (!editing) return
    setIsSaving(true)
    setSaveError(null)
    try {
      if (editing.id) {
        await updateReview(editing.productId, editing.id, draft)
      } else {
        await createReview(editing.productId, draft)
      }
      setEditing(null)
      await load()
    } catch (requestError) {
      setSaveError(parseApiError(requestError, 'We could not save your review.').message)
    } finally {
      setIsSaving(false)
    }
  }

  async function handleDelete(review) {
    if (!window.confirm('Delete this review?')) return
    setDeletingId(review.id)
    try {
      await deleteReview(review.productId, review.id)
      await load()
    } catch (requestError) {
      setLoaded((prev) => ({
        ...prev,
        error: parseApiError(requestError, 'We could not delete your review.').message,
      }))
    } finally {
      setDeletingId(null)
    }
  }

  if (!loaded) {
    return <p className="py-6 text-sm text-muted">Loading your reviews…</p>
  }

  if (loaded.error && !loaded.reviews.length && !loaded.toReview.length) {
    return <p className="py-6 text-sm text-danger">{loaded.error}</p>
  }

  return (
    <div className="space-y-5">
      {loaded.error && <p className="text-sm text-danger">{loaded.error}</p>}

      {loaded.toReview.length > 0 && (
        <section aria-labelledby="to-review-heading" className="space-y-3">
          <h3 id="to-review-heading" className="text-sm font-semibold text-text">
            Products to review
          </h3>
          <ul className="grid gap-3 sm:grid-cols-2">
            {loaded.toReview.map((product) => (
              <li
                key={product.productId}
                className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-border px-4 py-3"
              >
                <p className="min-w-0 truncate text-sm font-medium text-text">
                  {product.productName}
                </p>
                <Button variant="secondary" size="sm" onClick={() => openCreate(product)}>
                  <Star className="h-4 w-4" />
                  Write review
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {!loaded.reviews.length ? (
        <div className="flex flex-col items-center gap-2 py-10 text-center">
          <Star className="h-8 w-8 text-muted" />
          <p className="text-sm text-muted">You have not written any reviews yet.</p>
        </div>
      ) : (
        <ul className="space-y-3">
          {loaded.reviews.map((review) => (
            <li key={review.id} className="rounded-xl border border-border bg-canvas/40 px-4 py-3.5">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  {review.product ? (
                    <Link
                      to={`/products/${review.product.id}`}
                      className="text-sm font-semibold text-text hover:text-primary"
                    >
                      {review.product.name}
                    </Link>
                  ) : (
                    <p className="text-sm font-semibold text-text">Product no longer available</p>
                  )}
                  <div className="mt-1 flex items-center gap-2">
                    <StarDisplay rating={review.rating} />
                    <span className="text-xs text-muted">{formatDate(review.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => openEdit(review)}
                    aria-label="Edit review"
                  >
                    <Pencil className="h-4 w-4" />
                  </Button>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => handleDelete(review)}
                    disabled={deletingId === review.id}
                    aria-label="Delete review"
                    className="text-danger hover:text-danger"
                  >
                    <Trash2 className="h-4 w-4" />
                  </Button>
                </div>
              </div>

              {review.comment && <p className="mt-2 text-sm text-muted">{review.comment}</p>}
            </li>
          ))}
        </ul>
      )}

      <Modal
        isOpen={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit review' : `Review ${editing?.productName ?? 'product'}`}
      >
        <div className="space-y-4">
          <StarPicker value={draft.rating} onChange={(rating) => setDraft((d) => ({ ...d, rating }))} />
          <Textarea
            label="Your review"
            value={draft.comment}
            maxLength={1000}
            rows={4}
            onChange={(event) => setDraft((d) => ({ ...d, comment: event.target.value }))}
          />
          {saveError && <p className="text-sm text-danger">{saveError}</p>}
          <div className="flex justify-end gap-2">
            <Button variant="secondary" onClick={() => setEditing(null)} disabled={isSaving}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={isSaving}>
              {isSaving ? 'Saving…' : 'Save changes'}
            </Button>
          </div>
        </div>
      </Modal>
    </div>
  )
}
