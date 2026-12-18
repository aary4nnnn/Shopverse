/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router-dom'

vi.mock('../../src/services/productApi', () => ({
  fetchProducts: vi.fn().mockResolvedValue({ data: [], page: 1, pageSize: 12, total: 0 }),
  fetchProduct: vi.fn(),
}))

import App from '../../src/App'
import { AuthContext } from '../../src/context/AuthContext'
import { CartContext } from '../../src/context/CartContext'
import { WalletContext } from '../../src/context/WalletContext'
import { ThemeProvider } from '../../src/context/ThemeContext'
import { ToastProvider } from '../../src/context/ToastContext'
import { ToastContext } from '../../src/context/ToastContext'
import { Toaster } from '../../src/components/ui/Toaster'
import { ThemeToggle } from '../../src/components/ui/ThemeToggle'
import { useToast } from '../../src/hooks/useToast'

function cartValue(itemCount = 0) {
  const cart = {
    items: [],
    itemCount,
    totalQuantity: itemCount,
    total: 0,
    hasUnavailableItems: false,
  }

  return {
    cart,
    ...cart,
    isLoading: false,
    isBusy: false,
    isPending: () => false,
    error: null,
    clearError: vi.fn(),
    refresh: vi.fn(),
    addItem: vi.fn(),
    updateItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
  }
}

const wallet = {
  balance: 0,
  transactions: [],
  isLoading: false,
  isRefreshing: false,
  error: null,
  refresh: vi.fn(),
}

function renderApp({ user = null, route = '/', cart = cartValue() } = {}) {
  return render(
    <ThemeProvider>
      <ToastProvider>
        <AuthContext.Provider value={{ user, isLoading: false, logout: vi.fn() }}>
          <WalletContext.Provider value={wallet}>
            <CartContext.Provider value={cart}>
              <MemoryRouter initialEntries={[route]}>
                <App />
              </MemoryRouter>
            </CartContext.Provider>
          </WalletContext.Provider>
        </AuthContext.Provider>
      </ToastProvider>
    </ThemeProvider>,
  )
}

describe('App navigation', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('renders the storefront chrome with search and primary links', async () => {
    renderApp({ route: '/catalogue' })

    // The brand mark appears in both the header and the footer.
    const brand = await screen.findAllByRole('link', { name: 'Shopverse' })
    expect(brand[0]).toHaveAttribute('href', '/')
    expect(screen.getAllByRole('search').length).toBeGreaterThan(0)
    expect(screen.getAllByRole('link', { name: 'Catalogue' }).length).toBeGreaterThan(0)
  })

  it('offers log in to anonymous visitors and hides account areas', async () => {
    renderApp({ route: '/catalogue' })

    // Rendered once for the desktop nav and once inside the mobile drawer.
    const loginLinks = await screen.findAllByRole('link', { name: 'Log in' })
    expect(loginLinks[0]).toHaveAttribute('href', '/login')
    expect(screen.queryByRole('link', { name: /Cart/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dashboard' })).not.toBeInTheDocument()
  })

  it('shows the cart entry with a live badge for customers', async () => {
    renderApp({ user: { id: 'c1', role: 'customer' }, route: '/catalogue', cart: cartValue(3) })

    const cartLinks = await screen.findAllByRole('link', { name: /Cart/ })
    expect(cartLinks[0]).toHaveAttribute('href', '/cart')
    expect(screen.getAllByText('3').length).toBeGreaterThan(0)
  })

  it('renders the homepage for a signed-in customer', async () => {
    renderApp({ user: { id: 'c1', role: 'customer' } })

    expect(await screen.findByRole('heading', { level: 1 })).toHaveTextContent(
      'Live beautifully.',
    )
    expect(screen.getAllByRole('link', { name: /Cart/ }).length).toBeGreaterThan(0)
  })

  it('shows the dashboard link for merchants and no cart', async () => {
    renderApp({ user: { id: 'm1', role: 'merchant' }, route: '/catalogue' })

    expect(screen.getAllByRole('link', { name: 'Dashboard' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('link', { name: /Cart/ })).not.toBeInTheDocument()
  })

  it('toggles the mobile navigation drawer', async () => {
    const user = userEvent.setup()
    renderApp({ route: '/catalogue' })

    const toggle = screen.getByRole('button', { name: 'Toggle navigation menu' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'true')

    await user.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('renders a 404 page for an unknown route', async () => {
    renderApp({ route: '/does-not-exist' })

    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Back to home' })).toBeInTheDocument()
  })

  it('redirects an anonymous visitor away from the cart route', async () => {
    renderApp({ route: '/cart' })

    expect(await screen.findByRole('heading', { name: 'Log in' })).toBeInTheDocument()
  })

  it('refuses the merchant dashboard to a customer', async () => {
    renderApp({ user: { id: 'c1', role: 'customer' }, route: '/merchant' })

    await waitFor(() =>
      expect(screen.queryByRole('link', { name: 'Products' })).not.toBeInTheDocument(),
    )
  })

  it('keeps the public catalogue reachable without an account', async () => {
    renderApp({ route: '/catalogue' })

    expect(await screen.findByText('No products match your filters')).toBeInTheDocument()
  })
})

describe('ThemeToggle', () => {
  afterEach(cleanup)

  beforeEach(() => {
    window.localStorage.clear()
    document.documentElement.classList.remove('dark')
  })

  it('switches the document theme and persists the choice', async () => {
    const user = userEvent.setup()

    render(
      <ThemeProvider>
        <ThemeToggle />
      </ThemeProvider>,
    )

    const toggle = screen.getByRole('button', { name: 'Switch to dark mode' })
    await user.click(toggle)

    await waitFor(() => expect(document.documentElement).toHaveClass('dark'))
    expect(JSON.parse(window.localStorage.getItem('shopverse.theme'))).toBe('dark')

    await user.click(screen.getByRole('button', { name: 'Switch to light mode' }))
    await waitFor(() => expect(document.documentElement).not.toHaveClass('dark'))
  })
})

describe('Toaster', () => {
  afterEach(cleanup)

  function Trigger() {
    const toast = useToast()
    return (
      <button type="button" onClick={() => toast.success('Saved', 'All good')}>
        Notify
      </button>
    )
  }

  it('renders nothing until something is announced', () => {
    render(
      <ToastProvider>
        <Toaster />
      </ToastProvider>,
    )

    expect(screen.queryByRole('region', { name: 'Notifications' })).not.toBeInTheDocument()
  })

  it('shows and dismisses an announced toast', async () => {
    const user = userEvent.setup()

    render(
      <ToastProvider>
        <Trigger />
        <Toaster />
      </ToastProvider>,
    )

    await user.click(screen.getByRole('button', { name: 'Notify' }))

    expect(await screen.findByText('Saved')).toBeInTheDocument()
    expect(screen.getByText('All good')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Dismiss notification' }))
    await waitFor(() => expect(screen.queryByText('Saved')).not.toBeInTheDocument())
  })

  it('auto-dismisses a toast after its duration', async () => {
    vi.useFakeTimers()

    function AutoTrigger() {
      const toast = useToast()
      return (
        <button type="button" onClick={() => toast.notify({ title: 'Temp', duration: 1000 })}>
          Notify
        </button>
      )
    }

    render(
      <ToastProvider>
        <AutoTrigger />
        <Toaster />
      </ToastProvider>,
    )

    act(() => {
      screen.getByRole('button', { name: 'Notify' }).click()
    })
    expect(screen.getByText('Temp')).toBeInTheDocument()

    act(() => {
      vi.advanceTimersByTime(1100)
    })
    expect(screen.queryByText('Temp')).not.toBeInTheDocument()

    vi.useRealTimers()
  })

  it('throws a clear error when used outside its provider', () => {
    function Orphan() {
      useToast()
      return null
    }

    expect(() => render(<Orphan />)).toThrow('useToast must be used within a ToastProvider')
  })

  it('keeps the queue capped so it never covers the page', () => {
    function Spammer() {
      const { notify, toasts } = useToast()
      return (
        <div>
          <button type="button" onClick={() => notify({ title: `T${toasts.length}` })}>
            Spam
          </button>
          <p data-testid="queued">{toasts.length}</p>
        </div>
      )
    }

    render(
      <ToastContext.Consumer>
        {() => null}
      </ToastContext.Consumer>,
    )
    cleanup()

    render(
      <ToastProvider>
        <Spammer />
      </ToastProvider>,
    )

    const button = screen.getByRole('button', { name: /Spam/ })
    act(() => {
      button.click()
      button.click()
      button.click()
      button.click()
    })

    expect(Number(screen.getByTestId('queued').textContent)).toBeLessThanOrEqual(3)
  })
})
