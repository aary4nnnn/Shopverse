/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { renderHook } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router-dom'

import { ProtectedRoute } from '../../src/components/routing/ProtectedRoute'
import { PublicRoute } from '../../src/components/routing/PublicRoute'
import { useAuth } from '../../src/hooks/useAuth'
import { AuthContext } from '../../src/context/AuthContext'

function renderWithRoutes(ui, authValue, initialEntries = ['/']) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>{ui}</Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

describe('ProtectedRoute', () => {
  it('redirects unauthenticated users to /login', () => {
    renderWithRoutes(
      <>
        <Route element={<ProtectedRoute />}>
          <Route path="/private" element={<div>Private Page</div>} />
        </Route>
        <Route path="/login" element={<div>Login Page</div>} />
      </>,
      { user: null, isLoading: false },
      ['/private'],
    )

    expect(screen.getByText('Login Page')).toBeInTheDocument()
  })

  it('redirects disallowed roles to /not-permitted', () => {
    renderWithRoutes(
      <>
        <Route element={<ProtectedRoute allowedRoles={['merchant']} />}>
          <Route path="/merchant" element={<div>Merchant Page</div>} />
        </Route>
        <Route path="/not-permitted" element={<div>Not Permitted</div>} />
      </>,
      {
        user: { id: 'u1', role: 'customer' },
        isLoading: false,
      },
      ['/merchant'],
    )

    expect(screen.getByText('Not Permitted')).toBeInTheDocument()
  })

  it('renders child route for allowed authenticated user', () => {
    renderWithRoutes(
      <Route element={<ProtectedRoute allowedRoles={['merchant']} />}>
        <Route path="/merchant" element={<div>Merchant Page</div>} />
      </Route>,
      {
        user: { id: 'u1', role: 'merchant' },
        isLoading: false,
      },
      ['/merchant'],
    )

    expect(screen.getByText('Merchant Page')).toBeInTheDocument()
  })
})

describe('PublicRoute', () => {
  it('renders child route for unauthenticated users', () => {
    renderWithRoutes(
      <Route element={<PublicRoute />}>
        <Route path="/login" element={<div>Login Form</div>} />
      </Route>,
      { user: null, isLoading: false },
      ['/login'],
    )

    expect(screen.getByText('Login Form')).toBeInTheDocument()
  })

  it('redirects authenticated users to role landing page', () => {
    renderWithRoutes(
      <>
        <Route element={<PublicRoute />}>
          <Route path="/login" element={<div>Login Form</div>} />
        </Route>
        <Route path="/merchant" element={<div>Merchant Dashboard</div>} />
      </>,
      {
        user: { id: 'u1', role: 'merchant' },
        isLoading: false,
      },
      ['/login'],
    )

    expect(screen.getByText('Merchant Dashboard')).toBeInTheDocument()
  })
})

describe('useAuth', () => {
  it('throws when used outside AuthProvider', () => {
    const run = () => renderHook(() => useAuth())
    expect(run).toThrow('useAuth must be used within an AuthProvider')
  })

  it('returns context value inside AuthProvider', () => {
    const wrapper = ({ children }) => (
      <AuthContext.Provider value={{ user: { id: 'u1' }, isLoading: false }}>
        {children}
      </AuthContext.Provider>
    )

    const { result } = renderHook(() => useAuth(), { wrapper })

    expect(result.current.user).toEqual({ id: 'u1' })
    expect(result.current.isLoading).toBe(false)
  })
})
