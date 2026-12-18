import { BadgeCheckIcon, HeadsetIcon, RestoreIcon, ShieldIcon } from '../ui/icons'

const BENEFITS = [
  {
    icon: BadgeCheckIcon,
    title: 'Quality products',
    copy: 'Every listing comes from a verified merchant storefront.',
  },
  {
    icon: HeadsetIcon,
    title: 'Customer support',
    copy: 'Real people, ready to help with any order question.',
  },
  {
    icon: RestoreIcon,
    title: 'Easy returns',
    copy: 'Cancel before dispatch or return within 30 days.',
  },
  {
    icon: ShieldIcon,
    title: 'Secure payments',
    copy: 'Role-protected checkout with encrypted sessions.',
  },
]

/** Four-up reassurance row that closes the homepage. */
export function TrustBar() {
  return (
    <section className="mx-auto w-full max-w-7xl px-4 py-14 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {BENEFITS.map(({ icon: Icon, title, copy }) => (
          <div
            key={title}
            className="flex items-start gap-3 rounded-2xl border border-border bg-bg p-5 shadow-card transition-shadow duration-300 hover:shadow-card-hover"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              <Icon className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-bold text-text">{title}</p>
              <p className="mt-1 text-xs leading-relaxed text-muted">{copy}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}
