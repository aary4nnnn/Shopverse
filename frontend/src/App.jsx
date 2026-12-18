import { useState, useEffect } from 'react'
import { NavLink, Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { useAuth } from './hooks/useAuth'
import { useCart } from './hooks/useCart'
import { ProtectedRoute } from './components/routing/ProtectedRoute'
import { PublicRoute } from './components/routing/PublicRoute'
import { ThemeToggle } from './components/ui/ThemeToggle'
import { Button } from './components/ui/Button'
import { HomePage } from './pages/HomePage'
import { CataloguePage } from './pages/CataloguePage'
import { ProductDetailPage } from './pages/ProductDetailPage'
import { LoginPage } from './pages/LoginPage'
import { RegisterPage } from './pages/RegisterPage'
import { AccountRecoveryPage } from './pages/AccountRecoveryPage'
import { NotPermittedPage } from './pages/NotPermittedPage'
import { NotFoundPage } from './pages/NotFoundPage'
import { MerchantLayout } from './components/merchant/MerchantLayout'
import { NavSearch } from './components/layout/NavSearch'
import { ProfileMenu } from './components/layout/ProfileMenu'
import { AnnouncementBar } from './components/layout/AnnouncementBar'
import { SiteFooter } from './components/layout/SiteFooter'
import { RevealFooter } from './components/layout/RevealFooter'
import { FilterBar } from './components/catalogue/FilterBar'
import { MerchantDashboardPage } from './pages/MerchantDashboardPage'
import { ProductListPage } from './pages/merchant/ProductListPage'
import { ProductFormPage } from './pages/merchant/ProductFormPage'
import { CouponListPage } from './pages/merchant/CouponListPage'
import { CouponFormPage } from './pages/merchant/CouponFormPage'
import { MerchantOrdersPage } from './pages/merchant/MerchantOrdersPage'
import { ProfilePage } from './pages/ProfilePage'
import { CartPage } from './pages/CartPage'
import { CheckoutPage } from './pages/CheckoutPage'
import { OrderHistoryPage } from './pages/OrderHistoryPage'
import { OrderDetailPage } from './pages/OrderDetailPage'
import { WalletPage } from './pages/WalletPage'
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage'
import { CartIcon } from './components/ui/icons'
import { cn } from './utilities/cn'

const NAV_LINKS = [
  { to: '/', label: 'Shop' },
  { to: '/catalogue', label: 'Catalogue' },
]

function NavItem({ to, label, onClick }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'relative text-sm font-medium transition-colors hover:text-primary',
          isActive ? 'text-primary' : 'text-text/80',
        )
      }
    >
      {({ isActive }) => (
        <span className="relative">
          {label}
          <span
            className={cn(
              'absolute -bottom-1 left-0 h-0.5 w-full origin-left scale-x-0 rounded-full bg-primary transition-transform duration-200',
              isActive && 'scale-x-100',
            )}
          />
        </span>
      )}
    </NavLink>
  )
}

/** Cart entry point with a live line-count badge (customers only). */
function CartNavLink({ onClick }) {
  const { itemCount } = useCart()
  const [isTargetPulsing, setIsTargetPulsing] = useState(false)

  useEffect(() => {
    function handleArrival() {
      setIsTargetPulsing(true)
      window.setTimeout(() => setIsTargetPulsing(false), 260)
    }

    window.addEventListener('shopverse:cart-fly-arrived', handleArrival)
    return () => {
      window.removeEventListener('shopverse:cart-fly-arrived', handleArrival)
    }
  }, [])

  return (
    <NavLink
      to="/cart"
      onClick={onClick}
      className={({ isActive }) =>
        cn(
          'relative inline-flex items-center gap-2 text-sm font-medium transition-colors hover:text-primary',
          isActive ? 'text-primary' : 'text-text/80',
        )
      }
    >
      <span
        className={cn('relative rounded-full', isTargetPulsing && 'animate-cart-target-pulse')}
        data-cart-fly-target="true"
      >
        <CartIcon className="h-5 w-5" />
        {itemCount > 0 && (
          <span
            key={itemCount}
            className="absolute -right-2 -top-1.5 flex h-4 min-w-4 animate-badge-pop items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white"
          >
            {itemCount}
          </span>
        )}
      </span>
      <span className="md:sr-only">Cart</span>
    </NavLink>
  )
}

function AppShell() {
  const { user, logout } = useAuth()
  const [isMenuOpen, setIsMenuOpen] = useState(false)
  const { pathname } = useLocation()

  // On an auth page, offer the opposite action so the CTA is never a no-op.
  const authCta = pathname.startsWith('/login')
    ? { to: '/register', label: 'Sign up' }
    : { to: '/login', label: 'Log in' }

  return (
    <div className="flex min-h-screen w-full flex-col bg-bg text-text">
      <AnnouncementBar />
      <header className="sticky top-0 z-40 w-full border-b border-border bg-bg/80 backdrop-blur-md">
        <div className="flex w-full items-center justify-between gap-4 px-4 py-3 sm:px-6 lg:px-8">
          <Link
            to="/"
            className="bg-gradient-to-r from-primary to-accent bg-clip-text text-xl font-extrabold tracking-tight text-transparent"
          >
            Shopverse
          </Link>

          <div className="hidden min-w-0 flex-1 justify-center px-4 md:flex">
            <NavSearch className="max-w-md" />
          </div>

          <nav className="hidden items-center gap-6 md:flex">
            {NAV_LINKS.map((link) => (
              <NavItem key={link.to} to={link.to} label={link.label} />
            ))}
            {user?.role === 'merchant' && <NavItem to="/merchant" label="Dashboard" />}
            {user?.role === 'customer' && <CartNavLink />}
            <ThemeToggle />
            {user ? (
              <ProfileMenu user={user} onLogout={logout} />
            ) : (
              <Link
                to={authCta.to}
                className="inline-flex items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-white shadow-sm transition-all duration-150 hover:shadow-md hover:brightness-110 active:scale-95"
              >
                {authCta.label}
              </Link>
            )}
          </nav>

          <button
            type="button"
            className="inline-flex items-center justify-center rounded-md p-2 transition-colors hover:bg-surface md:hidden"
            aria-label="Toggle navigation menu"
            aria-expanded={isMenuOpen}
            onClick={() => setIsMenuOpen((open) => !open)}
          >
            <span className="sr-only">Menu</span>
            <div className="flex h-5 w-6 flex-col justify-between">
              <span
                className={cn(
                  'h-0.5 w-full rounded-full bg-text transition-transform duration-200',
                  isMenuOpen && 'translate-y-[9px] rotate-45',
                )}
              />
              <span
                className={cn(
                  'h-0.5 w-full rounded-full bg-text transition-opacity duration-200',
                  isMenuOpen && 'opacity-0',
                )}
              />
              <span
                className={cn(
                  'h-0.5 w-full rounded-full bg-text transition-transform duration-200',
                  isMenuOpen && '-translate-y-[9px] -rotate-45',
                )}
              />
            </div>
          </button>
        </div>

        <div className="px-4 pb-3 sm:px-6 md:hidden">
          <NavSearch id="nav-search-mobile" />
        </div>

        <nav
          className={cn(
            'grid overflow-hidden border-t border-border transition-all duration-300 ease-out md:hidden',
            isMenuOpen ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0',
          )}
        >
          <div className="flex flex-col gap-3 overflow-hidden px-4 py-3 sm:px-6">
            {NAV_LINKS.map((link) => (
              <NavItem key={link.to} to={link.to} label={link.label} onClick={() => setIsMenuOpen(false)} />
            ))}
            {user?.role === 'merchant' && (
              <NavItem to="/merchant" label="Dashboard" onClick={() => setIsMenuOpen(false)} />
            )}
            {user?.role === 'admin' && (
              <NavItem to="/admin" label="Admin" onClick={() => setIsMenuOpen(false)} />
            )}
            {user && <NavItem to="/profile" label="Profile" onClick={() => setIsMenuOpen(false)} />}
            {user?.role === 'customer' && (
              <NavItem to="/orders" label="Orders" onClick={() => setIsMenuOpen(false)} />
            )}
            {user?.role === 'customer' && (
              <NavItem to="/wallet" label="Wallet" onClick={() => setIsMenuOpen(false)} />
            )}
            {user?.role === 'customer' && <CartNavLink onClick={() => setIsMenuOpen(false)} />}
            <div className="flex items-center justify-between pt-2">
              <ThemeToggle />
              {user ? (
                <Button variant="secondary" size="sm" onClick={logout}>
                  Log out
                </Button>
              ) : (
                <Link
                  to={authCta.to}
                  className="text-sm font-medium text-primary"
                  onClick={() => setIsMenuOpen(false)}
                >
                  {authCta.label}
                </Link>
              )}
            </div>
          </div>
        </nav>

        {/* Dense filter strip — renders itself only once a search is active. */}
        <FilterBar />
      </header>

      <main className="w-full flex-1">
        <div key={pathname} className="animate-route-in motion-reduce:animate-none">
          <Outlet />
        </div>
      </main>

      <RevealFooter>
        <SiteFooter />
      </RevealFooter>
    </div>
  )
}

/**
 * React Router route tree. Mobile-first responsive app shell (hamburger
 * nav below `md`, research.md §2a) wraps every route; `PublicRoute` guards
 * the auth pages and `ProtectedRoute` guards role-restricted areas.
 */
function App() {
  return (
    <Routes>
      {/* Merchant dashboard uses its own sidebar shell instead of the storefront chrome. */}
      <Route element={<ProtectedRoute allowedRoles={['merchant']} />}>
        <Route path="merchant" element={<MerchantLayout />}>
          <Route index element={<Navigate to="dashboard" replace />} />
          <Route path="dashboard" element={<MerchantDashboardPage />} />
          <Route path="products" element={<ProductListPage />} />
          <Route path="products/new" element={<ProductFormPage />} />
          <Route path="products/:id/edit" element={<ProductFormPage />} />
          <Route path="orders" element={<MerchantOrdersPage />} />
          <Route path="coupons" element={<CouponListPage />} />
          <Route path="coupons/new" element={<CouponFormPage />} />
          <Route path="coupons/:id/edit" element={<CouponFormPage />} />
        </Route>
      </Route>

      <Route element={<AppShell />}>
        <Route index element={<HomePage />} />
        {/* Public storefront — browsable without an account (User Story 3). */}
        <Route path="catalogue" element={<CataloguePage />} />
        <Route path="products/:id" element={<ProductDetailPage />} />
        <Route path="not-permitted" element={<NotPermittedPage />} />

        <Route element={<PublicRoute />}>
          <Route path="login" element={<LoginPage />} />
          <Route path="register" element={<RegisterPage />} />
          <Route path="forgot-password" element={<AccountRecoveryPage />} />
        </Route>

        <Route element={<ProtectedRoute />}>
          <Route path="profile" element={<ProfilePage />} />
        </Route>

        {/* Platform administration — single admin account only. */}
        <Route element={<ProtectedRoute allowedRoles={['admin']} />}>
          <Route path="admin" element={<AdminDashboardPage />} />
        </Route>

        {/* The cart is a customer-only resource (FR-013, FR-016). */}
        <Route element={<ProtectedRoute allowedRoles={['customer']} />}>
          <Route path="cart" element={<CartPage />} />
          <Route path="checkout" element={<CheckoutPage />} />
          <Route path="orders" element={<OrderHistoryPage />} />
          <Route path="orders/:id" element={<OrderDetailPage />} />
          <Route path="wallet" element={<WalletPage />} />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

export default App
