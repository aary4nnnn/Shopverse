import { RestoreIcon, ShieldIcon, TruckIcon } from '../ui/icons'

const MESSAGES = [
  { icon: TruckIcon, text: 'Free shipping on orders over $49' },
  { icon: RestoreIcon, text: 'Easy 30-day returns' },
  { icon: ShieldIcon, text: 'Secure payments' },
]

/** Slim promotional strip that sits above the navbar on every storefront page. */
export function AnnouncementBar() {
  return (
    <div className="w-full bg-sidebar text-sidebar-text">
      <div className="mx-auto flex w-full max-w-7xl items-center justify-center gap-6 px-4 py-2 text-[11px] font-medium tracking-wide sm:px-6 sm:text-xs lg:px-8">
        {MESSAGES.map(({ icon: Icon, text }, index) => (
          <span
            key={text}
            className={index === 0 ? 'flex items-center gap-2' : 'hidden items-center gap-2 sm:flex'}
          >
            <Icon className="h-3.5 w-3.5 text-accent" />
            {text}
          </span>
        ))}
      </div>
    </div>
  )
}
