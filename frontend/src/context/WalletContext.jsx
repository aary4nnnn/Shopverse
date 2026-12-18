import { createContext, useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../hooks/useAuth'
import { fetchWallet } from '../services/walletApi'
import { parseApiError } from '../utilities/apiError'

// eslint-disable-next-line react-refresh/only-export-components
export const WalletContext = createContext(null)

const EMPTY_WALLET = { balance: 0, transactions: [] }

function normalizeWallet(data) {
  if (!data) return EMPTY_WALLET

  return {
    balance: Number(data.balance) || 0,
    transactions: Array.isArray(data.transactions) ? data.transactions : [],
  }
}

/**
 * Holds the customer's wallet balance and transaction history (User Story
 * 9, FR-060–FR-066). The wallet is a customer-only resource, so merchants
 * and signed-out visitors always see an empty, non-loading wallet and the
 * API is never called on their behalf.
 */
export function WalletProvider({ children }) {
  const { user, isLoading: isAuthLoading } = useAuth()
  const isCustomer = user?.role === 'customer'
  const customerId = isCustomer ? user.id : null

  // `ownerId` records which customer the cached wallet belongs to, so a
  // different (or signed-out) user never sees the previous shopper's balance.
  const [loaded, setLoaded] = useState({ ownerId: undefined, wallet: EMPTY_WALLET })
  const [error, setError] = useState(null)
  const [isRefreshing, setIsRefreshing] = useState(false)

  useEffect(() => {
    if (isAuthLoading) return undefined

    let cancelled = false

    async function load() {
      if (!isCustomer) {
        setLoaded({ ownerId: null, wallet: EMPTY_WALLET })
        return
      }

      try {
        const data = await fetchWallet()
        if (!cancelled) setLoaded({ ownerId: customerId, wallet: normalizeWallet(data) })
      } catch (requestError) {
        if (cancelled) return
        setError(parseApiError(requestError, 'We could not load your wallet.').message)
        setLoaded({ ownerId: customerId, wallet: EMPTY_WALLET })
      }
    }

    load()
    return () => {
      cancelled = true
    }
  }, [isAuthLoading, isCustomer, customerId])

  const refresh = useCallback(async () => {
    if (!isCustomer) return

    setIsRefreshing(true)
    setError(null)

    try {
      const data = await fetchWallet()
      setLoaded({ ownerId: customerId, wallet: normalizeWallet(data) })
    } catch (requestError) {
      setError(parseApiError(requestError, 'We could not load your wallet.').message)
    } finally {
      setIsRefreshing(false)
    }
  }, [isCustomer, customerId])

  const isCurrent = loaded.ownerId === customerId
  const wallet = isCurrent ? loaded.wallet : EMPTY_WALLET

  const value = useMemo(
    () => ({
      balance: wallet.balance,
      transactions: wallet.transactions,
      isLoading: isAuthLoading || !isCurrent,
      isRefreshing,
      error,
      refresh,
    }),
    [wallet, isAuthLoading, isCurrent, isRefreshing, error, refresh],
  )

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>
}
