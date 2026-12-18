import { Link } from 'react-router-dom'
import { ArrowDownCircle, ArrowUpCircle, Wallet as WalletIcon } from 'lucide-react'
import { useWallet } from '../../hooks/useWallet'
import { formatCurrency, formatDateTime } from '../../utilities/format'
import { cn } from '../../utilities/cn'

/** This tab is a summary; the full history lives on the wallet page. */
const RECENT_LIMIT = 10

// Keys mirror WalletTransaction's `type` enum exactly
// (backend/src/models/WalletTransaction.js).
const TYPE_LABELS = {
  cashback_credit: 'Cashback earned',
  spend_debit: 'Spent at checkout',
  reversal: 'Cashback reversed',
  shortfall_adjustment: 'Unrecovered reversal',
}

/** Wallet balance + recent transactions for the profile page (FR-062). */
export function WalletTab() {
  // Shares the app-wide wallet cache rather than re-fetching, so the balance
  // here can never drift from the header/checkout view.
  const { balance, transactions, isLoading, error } = useWallet()

  if (isLoading) {
    return <p className="py-6 text-sm text-muted">Loading your wallet…</p>
  }

  if (error) {
    return <p className="py-6 text-sm text-danger">{error}</p>
  }

  const items = transactions.slice(0, RECENT_LIMIT)

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-gradient-to-br from-primary/10 to-accent/10 px-5 py-4">
        <div className="flex items-center gap-3">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <WalletIcon className="h-5 w-5" />
          </span>
          <div>
            <p className="text-xs uppercase tracking-wide text-muted">Wallet balance</p>
            <p className="text-2xl font-bold tabular-nums text-text">{formatCurrency(balance)}</p>
          </div>
        </div>
      </div>

      {items.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted">No wallet activity yet.</p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {items.map((transaction) => {
            // Amounts are stored signed (debits are negative), so the sign of
            // the amount — not the type — decides the direction.
            const isCredit = transaction.amount > 0
            return (
              <li key={transaction.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex items-center gap-3">
                  {isCredit ? (
                    <ArrowUpCircle className="h-5 w-5 shrink-0 text-emerald-500" />
                  ) : (
                    <ArrowDownCircle className="h-5 w-5 shrink-0 text-rose-500" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-text">
                      {TYPE_LABELS[transaction.type] || transaction.type}
                    </p>
                    <p className="text-xs text-muted">{formatDateTime(transaction.createdAt)}</p>
                  </div>
                </div>
                <p
                  className={cn(
                    'text-sm font-semibold tabular-nums',
                    isCredit ? 'text-emerald-600 dark:text-emerald-400' : 'text-rose-600 dark:text-rose-400',
                  )}
                >
                  {isCredit ? '+' : ''}
                  {formatCurrency(transaction.amount)}
                </p>
              </li>
            )
          })}
        </ul>
      )}

      {transactions.length > items.length && (
        <Link
          to="/wallet"
          className="inline-block text-sm font-medium text-primary transition-colors hover:underline"
        >
          View all {transactions.length} transactions
        </Link>
      )}
    </div>
  )
}
