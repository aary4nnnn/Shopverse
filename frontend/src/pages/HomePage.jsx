import { Link } from 'react-router-dom'
import { HeroBanner } from '../components/home/HeroBanner'
import { CategoryCircles } from '../components/home/CategoryCircles'
import { SaleBanner } from '../components/home/SaleBanner'
import { NewArrivals } from '../components/home/NewArrivals'
import { Newsletter } from '../components/home/Newsletter'
import { TrustBar } from '../components/home/TrustBar'
import { useAuth } from '../hooks/useAuth'

/**
 * Storefront landing page: hero, category row, seasonal promo, new arrivals,
 * newsletter and trust strip. Every product section reads the live catalogue
 * API — the pagination-backed grid still lives on /catalogue.
 */
export function HomePage() {
  const { user } = useAuth()

  return (
    <div className="w-full bg-bg text-text">
      <HeroBanner />
      <CategoryCircles />
      <SaleBanner />
      <NewArrivals />
      <Newsletter />
      <TrustBar />

      {!user && (
        <section className="mx-auto w-full max-w-7xl px-4 pb-16 text-center sm:px-6 lg:px-8">
          <h2 className="text-2xl font-extrabold tracking-tight text-text sm:text-3xl">
            Start buying — or start selling
          </h2>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            Shopverse is free to browse. Create an account to track orders and earn cashback, or
            open a merchant storefront in minutes.
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/register"
              className="inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-white transition-transform hover:scale-[1.03]"
            >
              Create your account
            </Link>
            <Link
              to="/catalogue"
              className="inline-flex h-11 items-center rounded-full border border-border bg-bg px-6 text-sm font-semibold text-text transition-colors hover:bg-surface"
            >
              Browse the catalogue
            </Link>
          </div>
        </section>
      )}
    </div>
  )
}
