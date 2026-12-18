import { useRef, useState } from 'react'

function Stars({ value, className = 'text-lg' }) {
  const rounded = Math.round(value)
  return (
    <span className={`inline-flex ${className}`} aria-label={`${value.toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <span key={n} className={n <= rounded ? 'text-amber-400' : 'text-gray-300'}>
          ★
        </span>
      ))}
    </span>
  )
}

/** Local-only reviews section with photo/video attachments (state is not persisted). */
export default function Reviews({ initialReviews = [] }) {
  const [reviews, setReviews] = useState(initialReviews)
  const [text, setText] = useState('')
  const [rating, setRating] = useState(5)
  const [files, setFiles] = useState([])
  const [error, setError] = useState('')
  const fileInputRef = useRef(null)

  const count = reviews.length
  const average = count ? reviews.reduce((sum, r) => sum + r.rating, 0) / count : 0

  function handleFiles(event) {
    const selected = Array.from(event.target.files ?? []).map((file) => ({
      id: `${file.name}-${file.size}-${crypto.randomUUID()}`,
      name: file.name,
      type: file.type.startsWith('video/') ? 'video' : 'image',
      url: URL.createObjectURL(file),
    }))
    setFiles((prev) => [...prev, ...selected])
    event.target.value = ''
  }

  function removeFile(id) {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id)
      if (target) URL.revokeObjectURL(target.url)
      return prev.filter((f) => f.id !== id)
    })
  }

  function handleSubmit(event) {
    event.preventDefault()
    if (!text.trim()) {
      setError('Please write your review before submitting.')
      return
    }

    const review = {
      id: crypto.randomUUID(),
      text: text.trim(),
      rating: Number(rating),
      date: new Date().toISOString(),
      media: files.map(({ url, type, name }) => ({ url, type, name })),
    }

    setReviews((prev) => [review, ...prev])
    setText('')
    setRating(5)
    setFiles([])
    setError('')
  }

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Reviews</h2>
        <div className="flex items-center gap-2 text-sm text-gray-600">
          <Stars value={average} />
          <span>
            {average.toFixed(1)} ({count} {count === 1 ? 'review' : 'reviews'})
          </span>
        </div>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mt-5 space-y-4 rounded-xl border border-gray-200 bg-gray-50 p-4"
        noValidate
      >
        <div>
          <label htmlFor="review-text" className="mb-1 block text-sm font-medium text-gray-700">
            Your review
          </label>
          <textarea
            id="review-text"
            rows={4}
            value={text}
            onChange={(e) => {
              setText(e.target.value)
              if (error) setError('')
            }}
            placeholder="Write your review..."
            aria-invalid={Boolean(error)}
            className="w-full resize-y rounded-lg border border-gray-300 bg-white p-3 text-sm text-gray-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
          />
          {error && (
            <p role="alert" className="mt-1 text-sm text-red-600">
              {error}
            </p>
          )}
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="sm:w-48">
            <label htmlFor="review-rating" className="mb-1 block text-sm font-medium text-gray-700">
              Rating
            </label>
            <select
              id="review-rating"
              value={rating}
              onChange={(e) => setRating(e.target.value)}
              className="w-full rounded-lg border border-gray-300 bg-white p-2.5 text-sm text-gray-900 focus:border-amber-500 focus:outline-none focus:ring-2 focus:ring-amber-200"
            >
              {[5, 4, 3, 2, 1].map((n) => (
                <option key={n} value={n}>
                  {'★'.repeat(n)}
                  {'☆'.repeat(5 - n)} ({n})
                </option>
              ))}
            </select>
          </div>

          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*,video/*"
              multiple
              onChange={handleFiles}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="w-full rounded-lg border border-gray-300 bg-white px-4 py-2.5 text-sm font-medium text-gray-700 transition-colors hover:bg-gray-100 sm:w-auto"
            >
              Add Photos / Videos
            </button>
          </div>
        </div>

        {files.length > 0 && (
          <ul className="flex flex-wrap gap-3">
            {files.map((file) => (
              <li key={file.id} className="relative h-20 w-20">
                {file.type === 'video' ? (
                  <video
                    src={file.url}
                    muted
                    className="h-20 w-20 rounded-lg border border-gray-200 object-cover"
                  />
                ) : (
                  <img
                    src={file.url}
                    alt={file.name}
                    className="h-20 w-20 rounded-lg border border-gray-200 object-cover"
                  />
                )}
                <button
                  type="button"
                  onClick={() => removeFile(file.id)}
                  aria-label={`Remove ${file.name}`}
                  className="absolute -right-2 -top-2 flex h-5 w-5 items-center justify-center rounded-full bg-red-600 text-xs font-bold leading-none text-white shadow hover:bg-red-700"
                >
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}

        <button
          type="submit"
          className="w-full rounded-lg bg-amber-400 px-5 py-2.5 text-sm font-semibold text-gray-900 transition-colors hover:bg-amber-500 sm:w-auto"
        >
          Submit review
        </button>
      </form>

      <div className="mt-6">
        {count === 0 ? (
          <p className="text-sm text-gray-500">No reviews yet.</p>
        ) : (
          <ul className="space-y-4">
            {reviews.map((review) => (
              <li key={review.id} className="rounded-xl border border-gray-200 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <Stars value={review.rating} className="text-base" />
                  <time dateTime={review.date} className="text-xs text-gray-500">
                    {new Date(review.date).toLocaleDateString(undefined, {
                      year: 'numeric',
                      month: 'short',
                      day: 'numeric',
                    })}
                  </time>
                </div>
                <p className="mt-2 whitespace-pre-line break-words text-sm text-gray-800">
                  {review.text}
                </p>

                {review.media.length > 0 && (
                  <div className="mt-3 grid grid-cols-[repeat(auto-fill,8rem)] gap-3">
                    {review.media.map((item, index) =>
                      item.type === 'video' ? (
                        <video
                          key={`${item.url}-${index}`}
                          src={item.url}
                          controls
                          className="h-32 w-32 rounded-lg bg-black object-cover"
                        />
                      ) : (
                        <img
                          key={`${item.url}-${index}`}
                          src={item.url}
                          alt={item.name}
                          className="h-32 w-32 rounded-lg object-cover"
                        />
                      ),
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  )
}
