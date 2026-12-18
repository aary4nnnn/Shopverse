import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../../hooks/useAuth'
import { useLocalStorage } from '../../hooks/useLocalStorage'
import { ThemeToggle } from '../ui/ThemeToggle'
import { cn } from '../../utilities/cn'
import {
  CouponsIcon,
  LogoutIcon,
  OrdersIcon,
  OverviewIcon,
  ProductsIcon,
  StoreIcon,
} from '../ui/icons'

const SIDEBAR_COLLAPSED_KEY = 'shopverse.merchant.sidebarCollapsed'

function ChevronLeftIcon({ className }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M15 18l-6-6 6-6" />
    </svg>
  )
}

const NAV_SECTIONS = [
  {
    label: 'Store',
    items: [
      { to: '/merchant/dashboard', label: 'Overview', icon: OverviewIcon, end: true },
      { to: '/merchant/products', label: 'Products', icon: ProductsIcon },
      { to: '/merchant/orders', label: 'Orders', icon: OrdersIcon },
      { to: '/merchant/coupons', label: 'Coupons', icon: CouponsIcon },
    ],
  },
]

function initialsOf(name = '') {
  return (
    name
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || 'M'
  )
}

function SidebarContent({ user, onNavigate, onLogout, collapsed = false, onToggleCollapse }) {
  return (
    <div className="flex h-full flex-col bg-sidebar">
      <div
        className={cn(
          'flex h-16 items-center border-b border-white/5',
          collapsed ? 'justify-center px-2' : 'gap-2.5 px-5',
        )}
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
          <StoreIcon className="h-4 w-4" />
        </span>
        {!collapsed && (
          <div className="leading-tight">
            <p className="text-sm font-semibold text-sidebar-text">Shopverse</p>
            <p className="text-[11px] font-medium uppercase tracking-wider text-sidebar-muted">
              Merchant
            </p>
          </div>
        )}
        {/* Collapse toggle — only shown on the desktop (non-drawer) sidebar. */}
        {onToggleCollapse && (
          <button
            type="button"
            onClick={onToggleCollapse}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'hidden rounded-md p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text lg:inline-flex',
              collapsed ? 'absolute left-1/2 top-16 -translate-x-1/2' : 'ml-auto',
            )}
          >
            <ChevronLeftIcon className={cn('h-4 w-4 transition-transform', collapsed && 'rotate-180')} />
          </button>
        )}
      </div>

      <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-5">
        {NAV_SECTIONS.map((section) => (
          <div key={section.label}>
            {!collapsed && (
              <p className="px-3 pb-2 text-[11px] font-semibold uppercase tracking-wider text-sidebar-muted/70">
                {section.label}
              </p>
            )}
            <ul className="space-y-0.5">
              {section.items.map(({ to, label, icon: Icon, end, disabled }) => (
                <li key={to}>
                  {disabled ? (
                    <span
                      className={cn(
                        'flex cursor-not-allowed items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted/50',
                        collapsed && 'justify-center',
                      )}
                      aria-disabled="true"
                      title={collapsed ? label : undefined}
                    >
                      <Icon className="h-[18px] w-[18px]" />
                      {!collapsed && label}
                    </span>
                  ) : (
                    <NavLink
                      to={to}
                      end={end}
                      onClick={onNavigate}
                      title={collapsed ? label : undefined}
                      className={({ isActive }) =>
                        cn(
                          'flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                          collapsed && 'justify-center',
                          isActive
                            ? 'bg-primary/15 text-white shadow-[inset_3px_0_0_rgb(var(--color-primary))]'
                            : 'text-sidebar-muted hover:bg-sidebar-hover hover:text-sidebar-text',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <Icon
                            className={cn('h-[18px] w-[18px]', isActive && 'text-primary')}
                          />
                          {!collapsed && label}
                        </>
                      )}
                    </NavLink>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      <div className="border-t border-white/5 p-3">
        <Link
          to="/"
          onClick={onNavigate}
          title={collapsed ? 'View storefront' : undefined}
          className={cn(
            'mb-1 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text',
            collapsed && 'justify-center',
          )}
        >
          <OverviewIcon className="h-[18px] w-[18px]" />
          {!collapsed && 'View storefront'}
        </Link>

        <div
          className={cn(
            'flex items-center gap-3 rounded-lg px-3 py-2',
            collapsed && 'justify-center',
          )}
        >
          <span
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white/10 text-xs font-semibold text-sidebar-text"
            title={collapsed ? user?.name : undefined}
          >
            {initialsOf(user?.name)}
          </span>
          {!collapsed && (
            <>
              <div className="min-w-0 flex-1 leading-tight">
                <p className="truncate text-sm font-medium text-sidebar-text">{user?.name}</p>
                <p className="truncate text-xs text-sidebar-muted">{user?.email}</p>
              </div>
              <button
                type="button"
                onClick={onLogout}
                aria-label="Log out"
                className="rounded-md p-1.5 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text"
              >
                <LogoutIcon className="h-[18px] w-[18px]" />
              </button>
            </>
          )}
        </div>
        {collapsed && (
          <button
            type="button"
            onClick={onLogout}
            aria-label="Log out"
            title="Log out"
            className="mt-1 flex w-full items-center justify-center rounded-md p-2 text-sidebar-muted transition-colors hover:bg-sidebar-hover hover:text-sidebar-text"
          >
            <LogoutIcon className="h-[18px] w-[18px]" />
          </button>
        )}
      </div>
    </div>
  )
}

/**
 * Merchant dashboard shell: fixed dark sidebar on `lg+`, slide-over drawer
 * below it, and a sticky top bar. Replaces the storefront chrome for every
 * `/merchant/*` route.
 */
export function MerchantLayout() {
  const { user, logout } = useAuth()
  const [isDrawerOpen, setIsDrawerOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useLocalStorage(SIDEBAR_COLLAPSED_KEY, false)

  return (
    <div className="min-h-screen bg-canvas text-text">
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-40 hidden border-r border-black/10 transition-[width] duration-200 ease-out lg:block',
          isCollapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarContent
          user={user}
          onLogout={logout}
          collapsed={isCollapsed}
          onToggleCollapse={() => setIsCollapsed((value) => !value)}
        />
      </aside>

      {isDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          <div
            className="absolute inset-0 bg-black/50 backdrop-blur-sm"
            role="presentation"
            onClick={() => setIsDrawerOpen(false)}
          />
          <aside className="absolute inset-y-0 left-0 w-64 shadow-xl">
            <SidebarContent
              user={user}
              onLogout={logout}
              onNavigate={() => setIsDrawerOpen(false)}
            />
          </aside>
        </div>
      )}

      <div className={cn('transition-[padding] duration-200 ease-out', isCollapsed ? 'lg:pl-16' : 'lg:pl-64')}>
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-border bg-bg/85 px-4 backdrop-blur sm:px-6 lg:px-8">
          <button
            type="button"
            onClick={() => setIsDrawerOpen(true)}
            aria-label="Open navigation"
            className="-ml-1 rounded-lg p-2 text-muted transition-colors hover:bg-surface hover:text-text lg:hidden"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.75"
              strokeLinecap="round"
              className="h-5 w-5"
              aria-hidden="true"
            >
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
          </button>

          <div className="flex-1" />

          <Link
            to="/"
            className="hidden rounded-lg px-3 py-1.5 text-sm font-medium text-muted transition-colors hover:bg-surface hover:text-text sm:block"
          >
            View storefront
          </Link>
          <ThemeToggle />
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-primary to-accent text-xs font-semibold text-white">
            {initialsOf(user?.name)}
          </span>
        </header>

        <main className="px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
