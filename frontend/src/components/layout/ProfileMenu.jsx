import { useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import {
  ChevronDownIcon,
  LogoutIcon,
  MoonIcon,
  OrdersIcon,
  OverviewIcon,
  ProductsIcon,
  SunIcon,
  UserIcon,
  WalletIcon,
} from '../ui/icons'
import { useTheme } from '../../hooks/useTheme'
import { cn } from '../../utilities/cn'

/** First letter of the display name, used as the avatar fallback. */
function initial(name, email) {
  return (name?.trim()?.[0] || email?.trim()?.[0] || '?').toUpperCase()
}

function MenuLink({ to, icon: Icon, label, onSelect }) {
  return (
    <Link
      to={to}
      role="menuitem"
      onClick={onSelect}
      className="flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text transition-colors hover:bg-surface"
    >
      <Icon className="h-4 w-4 shrink-0 text-muted" />
      {label}
    </Link>
  )
}

/**
 * Avatar button in the navbar that opens the account menu. Entries are
 * role-scoped: customers get orders/wallet, merchants get their dashboard.
 */
export function ProfileMenu({ user, onLogout }) {
  const containerRef = useRef(null)
  const buttonRef = useRef(null)
  const { pathname } = useLocation()
  const { theme, toggleTheme, palette, setPalette, palettes } = useTheme()
  const isDark = theme === 'dark'

  // Tying the open flag to the route it was opened on closes the menu on any
  // navigation, including browser back/forward.
  const [menu, setMenu] = useState({ open: false, pathname })
  const isOpen = menu.open && menu.pathname === pathname

  const close = () => setMenu({ open: false, pathname })

  useEffect(() => {
    if (!isOpen) return undefined

    function handlePointerDown(event) {
      if (!containerRef.current?.contains(event.target)) close()
    }

    function handleKeyDown(event) {
      if (event.key !== 'Escape') return
      close()
      buttonRef.current?.focus()
    }

    document.addEventListener('mousedown', handlePointerDown)
    document.addEventListener('keydown', handleKeyDown)

    return () => {
      document.removeEventListener('mousedown', handlePointerDown)
      document.removeEventListener('keydown', handleKeyDown)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, pathname])

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setMenu({ open: !isOpen, pathname })}
        aria-haspopup="menu"
        aria-expanded={isOpen}
        aria-label="Account menu"
        className={cn(
          'flex items-center gap-1.5 rounded-full border border-border bg-surface py-1 pl-1 pr-2 transition-colors',
          'hover:border-muted/60 focus:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
          isOpen && 'border-primary ring-2 ring-primary/20',
        )}
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-xs font-bold text-white">
          {initial(user.name, user.email)}
        </span>
        <ChevronDownIcon
          className={cn('h-4 w-4 text-muted transition-transform', isOpen && 'rotate-180')}
        />
      </button>

      {isOpen && (
        <div
          role="menu"
          aria-label="Account"
          className="animate-slide-down absolute right-0 top-[calc(100%+6px)] z-50 w-56 rounded-2xl border border-border bg-bg p-1.5 shadow-xl"
        >
          <div className="border-b border-border/70 px-2.5 pb-2 pt-1">
            <p className="truncate text-sm font-semibold text-text">{user.name || 'Your account'}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
          </div>

          <div className="pt-1">
            <MenuLink to="/profile" icon={UserIcon} label="Profile" onSelect={close} />

            {user.role === 'customer' && (
              <>
                <MenuLink to="/orders" icon={OrdersIcon} label="Orders" onSelect={close} />
                <MenuLink to="/wallet" icon={WalletIcon} label="Wallet" onSelect={close} />
              </>
            )}

            {user.role === 'merchant' && (
              <>
                <MenuLink to="/merchant" icon={OverviewIcon} label="Dashboard" onSelect={close} />
                <MenuLink
                  to="/merchant/products"
                  icon={ProductsIcon}
                  label="My products"
                  onSelect={close}
                />
                <MenuLink to="/merchant/orders" icon={OrdersIcon} label="Orders" onSelect={close} />
              </>
            )}

            {user.role === 'admin' && (
              <MenuLink to="/admin" icon={OverviewIcon} label="Admin console" onSelect={close} />
            )}
          </div>

          <div className="mt-1 border-t border-border/70 px-2.5 pb-2 pt-2">
            <p className="px-0.5 pb-1.5 text-xs font-medium uppercase tracking-wide text-muted">
              Theme color
            </p>
            <div className="flex items-center gap-2" role="group" aria-label="Theme color">
              {palettes.map((option) => (
                <button
                  key={option.id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={palette === option.id}
                  title={option.label}
                  aria-label={option.label}
                  onClick={() => setPalette(option.id)}
                  className={cn(
                    'flex h-7 w-7 items-center justify-center rounded-full ring-offset-2 ring-offset-bg transition-shadow',
                    palette === option.id ? 'ring-2 ring-text' : 'hover:ring-2 hover:ring-border',
                  )}
                >
                  <span
                    className="h-5 w-5 rounded-full"
                    style={{ backgroundColor: option.swatch }}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-border/70 pt-1">
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={isDark}
              onClick={toggleTheme}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-text transition-colors hover:bg-surface"
            >
              {isDark ? (
                <MoonIcon className="h-4 w-4 shrink-0 text-muted" />
              ) : (
                <SunIcon className="h-4 w-4 shrink-0 text-muted" />
              )}
              {isDark ? 'Dark mode' : 'Light mode'}
            </button>
          </div>

          <div className="mt-1 border-t border-border/70 pt-1">
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                onLogout()
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-danger transition-colors hover:bg-danger/10"
            >
              <LogoutIcon className="h-4 w-4 shrink-0" />
              Log out
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
