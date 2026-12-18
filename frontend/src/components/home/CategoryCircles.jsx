import { Link } from 'react-router-dom'
import { SectionHeading } from './ProductTile'
import { CATEGORIES, fallbackImage } from './storefrontArt'
import { FallbackImage } from '../ui/FallbackImage'
import { useCategoryCounts } from '../../hooks/useCategoryCounts'

const SLUGS = CATEGORIES.map((category) => category.slug)

/** Circular category row — one scrollable line on mobile, full row on desktop. */
export function CategoryCircles() {
  const counts = useCategoryCounts(SLUGS)

  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <SectionHeading
        title="Shop by category"
        subtitle="Eight departments, one storefront — jump straight into the aisle you want."
        to="/catalogue"
        action="Browse all"
      />

      <ul className="-mx-4 flex snap-x gap-5 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-4 sm:gap-6 sm:overflow-visible sm:px-0 lg:grid-cols-8">
        {CATEGORIES.map((category) => {
          const count = counts[category.slug]

          return (
            <li key={category.slug} className="snap-start">
              <Link
                to={`/catalogue?category=${category.slug}`}
                className="group flex w-24 flex-col items-center gap-2 sm:w-full"
              >
                <span className="relative block aspect-square w-24 overflow-hidden rounded-full ring-2 ring-border transition-all duration-300 group-hover:ring-primary sm:w-full">
                  <FallbackImage
                    src={category.image}
                    fallbackSrc={fallbackImage(category.slug)}
                    loading="lazy"
                    className="h-full w-full transition-transform duration-500 ease-out group-hover:scale-110"
                  />
                </span>
                <span className="text-center text-sm font-semibold text-text transition-colors group-hover:text-primary">
                  {category.label}
                </span>
                <span className="text-xs text-muted">
                  {count === undefined ? '—' : count === null ? 'Browse' : `${count} items`}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
