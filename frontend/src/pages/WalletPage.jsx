import { Link } from 'react-router-dom'
import { AlertCircle, ArrowDownRight, ArrowUpRight, Receipt, Wallet as WalletIcon } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { useWallet } from '../hooks/useWallet'
import { formatCurrency, formatDateTime } from '../utilities/format'
import { cn } from '../utilities/cn'

const TRANSACTION_LABELS = {
  cashback_credit: 'Cashback earned',
  spend_debit: 'Spent at checkout',
  reversal: 'Cashback reversed',
  shortfall_adjustment: 'Unrecovered reversal',
}

function shortOrderId(orderId) {
  return `#${String(orderId).slice(-8).toUpperCase()}`
}

function TransactionRow({ transaction }) {
  const isCredit = transaction.amount > 0
  const label = TRANSACTION_LABELS[transaction.type] || transaction.type

  return (
    <li className="flex items-center justify-between gap-4 border-b border-border px-5 py-4 last:border-b-0">
      <div className="flex items-center gap-3">
        <span
          className={cn(
            'flex h-9 w-9 shrink-0 items-center justify-center rounded-full',
            isCredit ? 'bg-primary/10 text-primary' : 'bg-danger/10 text-danger',
          )}
        >
          {isCredit ? <ArrowDownRight className="h-[18px] w-[18px]" /> : <ArrowUpRight className="h-[18px] w-[18px]" />}
        </span>
        <div>
          <p className="text-sm font-medium text-text">{label}</p>
          <p className="text-xs text-muted">
            {formatDateTime(transaction.createdAt)}
            {transaction.orderId && (
              <>
                {' · '}
                <Link to={`/orders/${transaction.orderId}`} className="hover:text-primary hover:underline">
                  {shortOrderId(transaction.orderId)}
                </Link>
              </>
            )}
          </p>
        </div>
      </div>
      <span className={cn('text-sm font-semibold', isCredit ? 'text-primary' : 'text-danger')}>
        {isCredit ? '+' : ''}
        {formatCurrency(transaction.amount)}
      </span>
    </li>
  )
}

/** Customer wallet view: current balance plus full transaction history (FR-060–FR-066). */
export function WalletPage() {
  const { balance, transactions, isLoading, error, refresh } = useWallet()

  return (
    <div className="mx-auto w-full max-w-3xl px-4 py-10 sm:px-6 lg:py-16">
      <div className="mb-8 flex items-center gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-accent text-white">
          <WalletIcon className="h-6 w-6" />
        </span>
        <div>
          <h1 className="text-2xl font-semibold text-text">My wallet</h1>
          <p className="text-sm text-muted">Earn 10% cashback once an order is delivered, spend it anytime at checkout.</p>
        </div>
      </div>

      {error && (
        <div className="mb-6 flex items-center gap-2 rounded-xl border border-danger/30 bg-danger/10 px-4 py-3 text-sm text-danger">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
          <button type="button" onClick={refresh} className="ml-auto font-medium underline">
            Retry
          </button>
        </div>
      )}

      <Card className="mb-6 animate-fade-in-up">
        <p className="text-xs uppercase tracking-wide text-muted">Available balance</p>
        <p className="mt-1 text-4xl font-bold text-text">
          {isLoading ? '—' : formatCurrency(balance)}
        </p>
      </Card>

      <div className="overflow-hidden rounded-2xl border border-border bg-bg shadow-sm">
        <div className="flex items-center justify-between border-b border-border bg-surface/60 px-5 py-3.5">
          <div className="flex items-center gap-2">
            <Receipt className="h-[18px] w-[18px] text-muted" />
            <h2 className="text-sm font-semibold text-text">Transaction history</h2>
          </div>
          <Badge tone="neutral">{transactions.length}</Badge>
        </div>

        {isLoading ? (
          <p className="px-5 py-10 text-center text-sm text-muted">Loading your wallet…</p>
        ) : transactions.length === 0 ? (
          <p className="px-5 py-10 text-center text-sm text-muted">
            No wallet activity yet. Cashback lands here once your first order is delivered.
          </p>
        ) : (
          <ul>
            {transactions.map((transaction) => (
              <TransactionRow key={transaction.id} transaction={transaction} />
            ))}
          </ul>
        )}
      </div>
    </div>
  )
}
