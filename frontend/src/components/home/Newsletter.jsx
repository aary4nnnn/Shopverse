import { useState } from 'react'
import { MailIcon } from '../ui/icons'
import { cn } from '../../utilities/cn'

/** Full-width newsletter capture. Client-side only — no backend involved. */
export function Newsletter() {
  const [email, setEmail] = useState('')
  const [subscribed, setSubscribed] = useState(false)

  function handleSubscribe(event) {
    event.preventDefault()
    setEmail('')
    setSubscribed(true)
  }

  return (
    <section className="w-full bg-surface">
      <div className="mx-auto flex w-full max-w-7xl flex-col items-center gap-6 px-4 py-14 text-center sm:px-6 lg:flex-row lg:justify-between lg:px-8 lg:text-left">
        <div className="flex items-start gap-4">
          <span className="hidden h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary sm:flex">
            <MailIcon className="h-5 w-5" />
          </span>
          <div>
            <h2 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
              Join the Shopverse circle
            </h2>
            <p className="mt-2 max-w-md text-sm text-muted">
              Drops, restocks and merchant stories — one thoughtful email a week, never spam.
            </p>
          </div>
        </div>

        <div className="w-full max-w-md">
          <form onSubmit={handleSubscribe} className="flex w-full items-center gap-2">
            <label htmlFor="newsletter-email" className="sr-only">
              Email address
            </label>
            <input
              id="newsletter-email"
              type="email"
              required
              value={email}
              onChange={(event) => {
                setEmail(event.target.value)
                setSubscribed(false)
              }}
              placeholder="you@example.com"
              className="h-12 flex-1 rounded-full border border-border bg-bg px-5 text-sm text-text placeholder:text-muted focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            <button
              type="submit"
              className="h-12 shrink-0 rounded-full bg-primary px-6 text-sm font-semibold text-white transition-transform hover:scale-[1.03]"
            >
              Subscribe
            </button>
          </form>

          <p
            role="status"
            aria-live="polite"
            className={cn(
              'mt-2 text-sm font-medium text-primary transition-opacity duration-300',
              subscribed ? 'opacity-100' : 'opacity-0',
            )}
          >
            You&apos;re on the list — watch your inbox for the next drop.
          </p>
        </div>
      </div>
    </section>
  )
}
