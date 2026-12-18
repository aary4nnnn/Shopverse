/** @vitest-environment jsdom */
import '@testing-library/jest-dom/vitest'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'

const walletState = {
  balance: 0,
  transactions: [],
  isLoading: false,
  error: null,
  refresh: vi.fn(),
}

vi.mock('../../src/hooks/useWallet', () => ({ useWallet: () => walletState }))

import { WalletTab } from '../../src/components/profile/WalletTab'

/** Matches the real `GET /api/wallet` payload: a plain, signed array. */
function setWallet(overrides) {
  Object.assign(walletState, { balance: 0, transactions: [], isLoading: false, error: null }, overrides)
}

function renderTab() {
  return render(
    <MemoryRouter>
      <WalletTab />
    </MemoryRouter>,
  )
}

function transaction(overrides = {}) {
  return {
    id: 't1',
    type: 'cashback_credit',
    amount: 25,
    orderId: null,
    createdAt: '2026-06-01T10:00:00.000Z',
    ...overrides,
  }
}

describe('WalletTab', () => {
  afterEach(() => {
    cleanup()
  })

  it('renders the balance and history from a plain transactions array', () => {
    setWallet({ balance: 25, transactions: [transaction()] })
    renderTab()

    expect(screen.getByText('$25.00')).toBeInTheDocument()
    expect(screen.getByText('Cashback earned')).toBeInTheDocument()
  })

  it('labels a spend using the real spend_debit type', () => {
    setWallet({ balance: 0, transactions: [transaction({ type: 'spend_debit', amount: -25 })] })
    renderTab()

    expect(screen.getByText('Spent at checkout')).toBeInTheDocument()
    expect(screen.queryByText('spend_debit')).not.toBeInTheDocument()
  })

  it('does not double-sign an already-negative amount', () => {
    setWallet({ transactions: [transaction({ type: 'spend_debit', amount: -25 })] })
    renderTab()

    expect(screen.getByText('-$25.00')).toBeInTheDocument()
    expect(screen.queryByText('--$25.00')).not.toBeInTheDocument()
  })

  it('shows an empty state rather than crashing with no activity', () => {
    setWallet({ transactions: [] })
    renderTab()

    expect(screen.getByText(/No wallet activity yet/i)).toBeInTheDocument()
  })

  it('truncates to the ten most recent and links to the full history', () => {
    const many = Array.from({ length: 13 }, (_, index) =>
      transaction({ id: `t${index}`, amount: index + 1 }),
    )
    setWallet({ transactions: many })
    renderTab()

    expect(screen.getAllByRole('listitem')).toHaveLength(10)
    expect(screen.getByRole('link', { name: /view all 13 transactions/i })).toHaveAttribute(
      'href',
      '/wallet',
    )
  })

  it('omits the link when everything already fits', () => {
    setWallet({ transactions: [transaction()] })
    renderTab()

    expect(screen.queryByRole('link', { name: /view all/i })).not.toBeInTheDocument()
  })

  it('surfaces a load failure', () => {
    setWallet({ error: 'We could not load your wallet.' })
    renderTab()

    expect(screen.getByText('We could not load your wallet.')).toBeInTheDocument()
  })

  it('shows a loading state', () => {
    setWallet({ isLoading: true })
    renderTab()

    expect(screen.getByText(/Loading your wallet/i)).toBeInTheDocument()
  })
})
