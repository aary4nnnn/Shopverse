import { Link } from 'react-router-dom'
import { FallbackImage } from '../ui/FallbackImage'
import { SALE_IMAGE, fallbackImage } from './storefrontArt'

/** Wide seasonal promo strip between the category row and new arrivals. */
export function SaleBanner() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
      <div className="relative overflow-hidden rounded-[28px] bg-sidebar shadow-card">
        <FallbackImage
          src={SALE_IMAGE}
          fallbackSrc={fallbackImage('sale', '1800/700')}
          loading="lazy"
          className="h-[260px] w-full opacity-60 sm:h-[300px]"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-sidebar via-sidebar/80 to-transparent" />

        <div className="absolute inset-0 flex items-center">
          <div className="flex w-full items-center justify-between gap-8 px-6 sm:px-10 lg:px-14">
            <div className="max-w-md text-sidebar-text">
              <span className="inline-flex rounded-full bg-accent/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent">
                Limited time offer
              </span>
              <h2 className="mt-4 text-3xl font-extrabold tracking-tight sm:text-4xl">
                Seasonal sale is live
              </h2>
              <p className="mt-2 max-w-sm text-sm text-sidebar-text/80">
                Save big across clothing, footwear and home picks — while stock lasts.
              </p>
              <Link
                to="/catalogue?sort=price_asc"
                className="mt-6 inline-flex h-11 items-center rounded-full bg-primary px-6 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.03]"
              >
                Explore deals
              </Link>
            </div>

            <div className="hidden h-32 w-32 shrink-0 flex-col items-center justify-center rounded-full bg-primary text-white shadow-lg sm:flex lg:h-40 lg:w-40">
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">
                Up to
              </span>
              <span className="text-3xl font-extrabold lg:text-4xl">40%</span>
              <span className="text-xs font-semibold uppercase tracking-[0.18em] text-white/80">
                Off
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
