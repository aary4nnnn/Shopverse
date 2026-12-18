import { useContext } from 'react'
import { WalletContext } from '../context/WalletContext'

/**
 * Reads the server-synced wallet balance and history from `WalletContext`
 * (FR-060–FR-066). Must be used within a `<WalletProvider>`.
 */
export function useWallet() {
  const context = useContext(WalletContext)

  if (!context) {
    throw new Error('useWallet must be used within a WalletProvider')
  }

  return context
}
