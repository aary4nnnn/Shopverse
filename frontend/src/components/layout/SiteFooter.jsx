import { Link } from 'react-router-dom'

const COLUMNS = [
  {
    title: 'Shopping',
    links: [
      { label: 'All products', to: '/catalogue' },
      { label: 'New arrivals', to: '/catalogue?sort=newest' },
      { label: 'Top rated', to: '/catalogue?sort=rating' },
      { label: 'Best value', to: '/catalogue?sort=price_asc' },
    ],
  },
  {
    title: 'Customer service',
    links: [
      { label: 'My orders', to: '/orders' },
      { label: 'My cart', to: '/cart' },
      { label: 'My profile', to: '/profile' },
      { label: 'Account recovery', to: '/forgot-password' },
    ],
  },
  {
    title: 'Company',
    links: [
      { label: 'Sell on Shopverse', to: '/register' },
      { label: 'Merchant dashboard', to: '/merchant' },
      { label: 'Create an account', to: '/register' },
      { label: 'Log in', to: '/login' },
    ],
  },
]

const PAYMENT_METHODS = ['VISA', 'Mastercard', 'AMEX', 'PayPal', 'UPI']

export function SiteFooter() {
  return (
    <div className="mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8">
      <div className="grid grid-cols-2 gap-8 py-10 sm:grid-cols-2 lg:grid-cols-4">
        <div className="col-span-2 lg:col-span-1">
          <Link
            to="/"
            className="bg-gradient-to-r from-primary to-accent bg-clip-text text-xl font-extrabold tracking-tight text-transparent"
          >
            Shopverse
          </Link>
          <p className="mt-3 max-w-xs text-sm leading-relaxed text-muted">
            A marketplace built for customers and merchants to buy and sell with confidence.
          </p>
        </div>

        {COLUMNS.map((column) => (
          <nav key={column.title} aria-label={column.title}>
            <h2 className="text-sm font-bold text-text">{column.title}</h2>
            <ul className="mt-3 space-y-2">
              {column.links.map((link) => (
                <li key={`${column.title}-${link.label}`}>
                  <Link
                    to={link.to}
                    className="text-sm text-muted transition-colors hover:text-primary"
                  >
                    {link.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
        ))}
      </div>

      <div className="flex flex-col items-center justify-between gap-4 border-t border-border py-6 sm:flex-row">
        <p className="text-sm text-muted">
          © {new Date().getFullYear()} Shopverse. All rights reserved.
        </p>
        <ul className="flex flex-wrap items-center gap-2">
          {PAYMENT_METHODS.map((method) => (
            <li
              key={method}
              className="rounded-md border border-border bg-bg px-2.5 py-1 text-[10px] font-bold uppercase tracking-wide text-muted"
            >
              {method}
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}
