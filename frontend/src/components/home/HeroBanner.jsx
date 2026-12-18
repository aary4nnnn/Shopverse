import { Link } from 'react-router-dom'
import { FallbackImage } from '../ui/FallbackImage'
import { useProductSlice } from '../../hooks/useProductSlice'
import { formatCurrency } from '../../utilities/format'
import { HERO_IMAGE, fallbackImage, productArtwork } from './storefrontArt'

/** Floating promo card: a real top-rated catalogue product, not dummy data. */
function PromoCard() {
  const { status, data } = useProductSlice({ limit: 1, sort: 'rating' })
  const product = data[0]

  if (status !== 'ready' || !product) return null

  return (
    <article className="w-56 rounded-2xl bg-bg p-3 shadow-card-hover ring-1 ring-border">
      <div className="flex h-32 w-full items-center justify-center rounded-xl border border-border bg-surface p-3">
        <FallbackImage
          src={productArtwork(product)}
          fallbackSrc={fallbackImage(product.id)}
          alt={product.name}
          loading="lazy"
          className="h-full w-full object-contain"
        />
      </div>
      <p className="mt-3 truncate text-sm font-semibold text-text">{product.name}</p>
      <p className="mt-0.5 text-lg font-extrabold text-primary">
        {formatCurrency(product.price)}
      </p>
      <Link
        to={`/products/${product.id}`}
        className="mt-3 flex h-9 w-full items-center justify-center rounded-full bg-primary text-xs font-semibold text-white transition-transform hover:scale-[1.02]"
      >
        Shop this
      </Link>
    </article>
  )
}

/** Full-width storefront hero: fashion backdrop, headline, CTA and promo card. */
export function HeroBanner() {
  return (
    <section className="relative w-full overflow-hidden bg-canvas">
      <FallbackImage
        src={HERO_IMAGE}
        fallbackSrc={fallbackImage('hero', '1800/900')}
        loading="eager"
        className="h-[420px] w-full sm:h-[500px] lg:h-[560px]"
      />
      <div className="absolute inset-0 bg-gradient-to-r from-sidebar/85 via-sidebar/55 to-transparent" />

      <div className="absolute inset-0">
        <div className="mx-auto flex h-full w-full max-w-7xl items-center justify-between gap-10 px-4 sm:px-6 lg:px-8">
          <div className="max-w-xl text-sidebar-text">
            <span className="inline-flex rounded-full bg-accent/20 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.18em] text-accent backdrop-blur-sm">
              New season edit
            </span>
            <h1 className="mt-4 text-4xl font-extrabold leading-[1.1] tracking-tight sm:text-5xl lg:text-6xl">
              Live beautifully.
              <span className="block italic text-accent">Shop effortlessly.</span>
            </h1>
            <p className="mt-4 max-w-md text-sm text-sidebar-text/80 sm:text-base">
              Curated styles, quality tech and everyday essentials from independent merchants —
              delivered to your door.
            </p>
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <Link
                to="/catalogue"
                className="inline-flex h-12 items-center rounded-full bg-primary px-7 text-sm font-semibold text-white shadow-lg transition-transform hover:scale-[1.03]"
              >
                Shop now
              </Link>
              <Link
                to="/catalogue?sort=newest"
                className="inline-flex h-12 items-center rounded-full border border-white/30 px-7 text-sm font-semibold text-sidebar-text backdrop-blur-sm transition-colors hover:bg-white/10"
              >
                New arrivals
              </Link>
            </div>
          </div>

          <div className="hidden lg:block">
            <PromoCard />
          </div>
        </div>
      </div>
    </section>
  )
}
