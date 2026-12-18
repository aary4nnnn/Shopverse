/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { AxiosError } from 'axios'

import { AuthContext } from '../../src/context/AuthContext'
import { LoginPage } from '../../src/pages/LoginPage'
import { RegisterPage } from '../../src/pages/RegisterPage'

const QUESTIONS = ['What was the name of your first pet?', 'In what city were you born?']

function renderWithAuth(ui, authValue, initialEntries = ['/']) {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter initialEntries={initialEntries}>
        <Routes>
          {ui}
          <Route path="/" element={<div>Storefront</div>} />
          <Route path="/merchant" element={<div>Merchant Dashboard</div>} />
          <Route path="/login" element={<div>Login Landing</div>} />
        </Routes>
      </MemoryRouter>
    </AuthContext.Provider>,
  )
}

function authValue(overrides = {}) {
  return {
    user: null,
    token: null,
    isLoading: false,
    login: vi.fn(),
    register: vi.fn(),
    logout: vi.fn(),
    getSecurityQuestions: vi.fn().mockResolvedValue(QUESTIONS),
    getSecurityQuestion: vi.fn(),
    recoverPassword: vi.fn(),
    ...overrides,
  }
}

describe('LoginPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('submits the typed credentials and lands a customer on the storefront', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockResolvedValue({ id: 'c1', role: 'customer' })

    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue({ login }),
      ['/login-form'],
    )

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(login).toHaveBeenCalledWith('ada@example.com', 'Secret123!')
    expect(await screen.findByText('Storefront')).toBeInTheDocument()
  })

  it('lands a merchant on the merchant dashboard', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockResolvedValue({ id: 'm1', role: 'merchant' })

    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue({ login }),
      ['/login-form'],
    )

    await user.type(screen.getByLabelText('Email'), 'merchant@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Merchant Dashboard')).toBeInTheDocument()
  })

  it('shows a generic message for a rejected login and never leaks which field failed', async () => {
    const user = userEvent.setup()
    const login = vi.fn().mockRejectedValue(
      new AxiosError('Request failed', '401', undefined, undefined, {
        status: 401,
        data: { error: { code: 'AUTH_ERROR', message: 'No user with that email' } },
      }),
    )

    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue({ login }),
      ['/login-form'],
    )

    await user.type(screen.getByLabelText('Email'), 'ghost@example.com')
    await user.type(screen.getByLabelText('Password'), 'nope')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByText('Invalid email or password')).toBeInTheDocument()
    expect(screen.queryByText('No user with that email')).not.toBeInTheDocument()
  })

  it('keeps required fields enforced by the browser before any request is made', async () => {
    const user = userEvent.setup()
    const login = vi.fn()

    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue({ login }),
      ['/login-form'],
    )

    expect(screen.getByLabelText('Email')).toBeRequired()
    expect(screen.getByLabelText('Password')).toBeRequired()

    await user.click(screen.getByRole('button', { name: 'Log in' }))
    expect(login).not.toHaveBeenCalled()
  })

  it('disables the submit button while the request is in flight', async () => {
    const user = userEvent.setup()
    let release
    const login = vi.fn(
      () =>
        new Promise((resolve) => {
          release = () => resolve({ id: 'c1', role: 'customer' })
        }),
    )

    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue({ login }),
      ['/login-form'],
    )

    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.click(screen.getByRole('button', { name: 'Log in' }))

    expect(await screen.findByRole('button', { name: 'Logging in...' })).toBeDisabled()

    release()
    await screen.findByText('Storefront')
  })

  it('links to registration and account recovery', () => {
    renderWithAuth(
      <Route path="/login-form" element={<LoginPage />} />,
      authValue(),
      ['/login-form'],
    )

    expect(screen.getByRole('link', { name: 'Create account' })).toHaveAttribute(
      'href',
      '/register',
    )
    expect(screen.getByRole('link', { name: 'Forgot password?' })).toHaveAttribute(
      'href',
      '/forgot-password',
    )
  })
})

describe('RegisterPage', () => {
  afterEach(cleanup)

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('populates the security-question dropdown from the platform list', async () => {
    const getSecurityQuestions = vi.fn().mockResolvedValue(QUESTIONS)

    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue({ getSecurityQuestions }),
      ['/register-form'],
    )

    expect(await screen.findByRole('option', { name: QUESTIONS[0] })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: QUESTIONS[1] })).toBeInTheDocument()
    expect(screen.getByLabelText('Security question')).toHaveValue(QUESTIONS[0])
  })

  it('registers a merchant with the chosen role, question and answer', async () => {
    const user = userEvent.setup()
    const register = vi.fn().mockResolvedValue({ id: 'm1' })

    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue({ register }),
      ['/register-form'],
    )

    await screen.findByRole('option', { name: QUESTIONS[0] })

    await user.type(screen.getByLabelText('Name'), 'Ada Lovelace')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.selectOptions(screen.getByLabelText('Role'), 'merchant')
    await user.selectOptions(screen.getByLabelText('Security question'), QUESTIONS[1])
    await user.type(screen.getByLabelText('Security answer'), 'london')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(register).toHaveBeenCalledWith({
      name: 'Ada Lovelace',
      email: 'ada@example.com',
      password: 'Secret123!',
      role: 'merchant',
      securityQuestion: QUESTIONS[1],
      securityAnswer: 'london',
    })
    expect(await screen.findByText('Login Landing')).toBeInTheDocument()
  })

  it('surfaces the API validation message for a duplicate email', async () => {
    const user = userEvent.setup()
    const register = vi.fn().mockRejectedValue(
      new AxiosError('Request failed', '409', undefined, undefined, {
        status: 409,
        data: { error: { code: 'CONFLICT', message: 'Email already registered' } },
      }),
    )

    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue({ register }),
      ['/register-form'],
    )

    await screen.findByRole('option', { name: QUESTIONS[0] })

    await user.type(screen.getByLabelText('Name'), 'Ada')
    await user.type(screen.getByLabelText('Email'), 'taken@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.type(screen.getByLabelText('Security answer'), 'rex')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(await screen.findByText('Email already registered')).toBeInTheDocument()
  })

  it('falls back to a generic message for a non-Axios failure', async () => {
    const user = userEvent.setup()
    const register = vi.fn().mockRejectedValue(new Error('boom'))

    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue({ register }),
      ['/register-form'],
    )

    await screen.findByRole('option', { name: QUESTIONS[0] })

    await user.type(screen.getByLabelText('Name'), 'Ada')
    await user.type(screen.getByLabelText('Email'), 'ada@example.com')
    await user.type(screen.getByLabelText('Password'), 'Secret123!')
    await user.type(screen.getByLabelText('Security answer'), 'rex')
    await user.click(screen.getByRole('button', { name: 'Create account' }))

    expect(
      await screen.findByText('Registration failed. Please try again.'),
    ).toBeInTheDocument()
  })

  it('warns when the security questions cannot be loaded', async () => {
    const getSecurityQuestions = vi.fn().mockRejectedValue(new Error('offline'))

    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue({ getSecurityQuestions }),
      ['/register-form'],
    )

    expect(
      await screen.findByText('Unable to load security questions. Please refresh and try again.'),
    ).toBeInTheDocument()
  })

  it('defaults new accounts to the customer role', async () => {
    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue(),
      ['/register-form'],
    )

    await screen.findByRole('option', { name: QUESTIONS[0] })
    expect(screen.getByLabelText('Role')).toHaveValue('customer')
  })

  it('marks every credential field as required', async () => {
    renderWithAuth(
      <Route path="/register-form" element={<RegisterPage />} />,
      authValue(),
      ['/register-form'],
    )

    await screen.findByRole('option', { name: QUESTIONS[0] })

    expect(screen.getByLabelText('Name')).toBeRequired()
    expect(screen.getByLabelText('Email')).toBeRequired()
    expect(screen.getByLabelText('Password')).toBeRequired()
    expect(screen.getByLabelText('Security answer')).toBeRequired()
  })
})

describe('logout', () => {
  afterEach(cleanup)

  it('clears the session through the auth context action', async () => {
    const logout = vi.fn().mockResolvedValue(undefined)

    function LogoutButton() {
      return (
        <button type="button" onClick={logout}>
          Log out
        </button>
      )
    }

    const user = userEvent.setup()
    renderWithAuth(
      <Route path="/account" element={<LogoutButton />} />,
      authValue({ user: { id: 'c1', role: 'customer' }, logout }),
      ['/account'],
    )

    await user.click(screen.getByRole('button', { name: 'Log out' }))
    await waitFor(() => expect(logout).toHaveBeenCalledTimes(1))
  })
})
