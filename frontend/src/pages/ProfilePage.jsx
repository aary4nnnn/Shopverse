import { useEffect, useState } from 'react'
import { CalendarDays, MapPin, Package, Pencil, Star, Wallet } from 'lucide-react'
import { Card } from '../components/ui/Card'
import { Badge } from '../components/ui/Badge'
import { Button } from '../components/ui/Button'
import { OrderHistoryTab } from '../components/profile/OrderHistoryTab'
import { MyReviewsTab } from '../components/profile/MyReviewsTab'
import { WalletTab } from '../components/profile/WalletTab'
import { AddressBookTab } from '../components/profile/AddressBookTab'
import { EditProfileModal } from '../components/profile/EditProfileModal'
import { useAuth } from '../hooks/useAuth'
import { useWallet } from '../hooks/useWallet'
import { fetchMyOrders } from '../services/orderApi'
import { formatCurrency, formatDate } from '../utilities/format'
import { cn } from '../utilities/cn'

function initialsOf(name) {
  return (name || '?')
    .split(' ')
    .map((part) => part[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
}

/** Shows the customer's avatar image, or their initials when none is set or it fails to load. */
function Avatar({ name, src }) {
  const [hasError, setHasError] = useState(false)

  if (src && !hasError) {
    return (
      <img
        src={src}
        alt={name || 'Profile photo'}
        referrerPolicy="no-referrer"
        onError={() => setHasError(true)}
        className="h-24 w-24 shrink-0 rounded-full border-4 border-surface object-cover shadow-lg"
      />
    )
  }

  return (
    <div className="flex h-24 w-24 shrink-0 items-center justify-center rounded-full border-4 border-surface bg-gradient-to-br from-primary to-accent text-2xl font-bold text-white shadow-lg">
      {initialsOf(name)}
    </div>
  )
}

function StatTile({ icon: Icon, label, value }) {
  return (
    <div className="flex items-center gap-3 rounded-xl border border-border bg-canvas/40 px-4 py-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
        <Icon className="h-4 w-4" />
      </span>
      <div className="min-w-0">
        <p className="text-xs uppercase tracking-wide text-muted">{label}</p>
        <p className="truncate text-lg font-bold tabular-nums text-text">{value}</p>
      </div>
    </div>
  )
}

const TABS = [
  { value: 'orders', label: 'Order history', icon: Package, Component: OrderHistoryTab },
  { value: 'addresses', label: 'Addresses', icon: MapPin, Component: AddressBookTab },
  { value: 'reviews', label: 'My reviews', icon: Star, Component: MyReviewsTab },
  { value: 'wallet', label: 'Wallet', icon: Wallet, Component: WalletTab },
]

export function ProfilePage() {
  const { user, updateProfile } = useAuth()
  const { balance } = useWallet()
  const [activeTab, setActiveTab] = useState(TABS[0].value)
  const [isEditing, setIsEditing] = useState(false)
  const [orderCount, setOrderCount] = useState(null)

  const ActiveComponent = TABS.find((tab) => tab.value === activeTab)?.Component
  const isCustomer = user?.role === 'customer'

  useEffect(() => {
    if (!isCustomer) return undefined
    let cancelled = false
    fetchMyOrders({ page: 1, pageSize: 1 })
      .then((result) => {
        if (!cancelled) setOrderCount(result.total)
      })
      .catch(() => {
        if (!cancelled) setOrderCount(null)
      })
    return () => {
      cancelled = true
    }
  }, [isCustomer])

  return (
    <div className="flex w-full justify-center px-4 py-10 sm:px-6 lg:py-16">
      <div
        className={cn(
          'w-full max-w-2xl',
          isCustomer && 'max-w-6xl lg:grid lg:grid-cols-[20rem_1fr] lg:items-start lg:gap-6',
        )}
      >
        <Card className={cn('animate-fade-in-up overflow-hidden p-0', isCustomer && 'lg:sticky lg:top-24')}>
          <div className="h-24 bg-gradient-to-r from-primary via-primary to-accent" />
          <div className="-mt-12 px-6 pb-6">
            <Avatar name={user?.name} src={user?.avatarUrl} />
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-text">{user?.name || 'My profile'}</h1>
              {user?.role && (
                <Badge tone="primary" className="capitalize">
                  {user.role}
                </Badge>
              )}
            </div>
            <p className="mt-1 break-all text-sm text-muted">{user?.email || '—'}</p>
            {user?.createdAt && (
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                <CalendarDays className="h-3.5 w-3.5" />
                Member since {formatDate(user.createdAt)}
              </p>
            )}

            <Button
              variant="secondary"
              size="sm"
              className="mt-4 w-full"
              onClick={() => setIsEditing(true)}
            >
              <Pencil className="h-4 w-4" />
              Edit profile
            </Button>

            {isCustomer && (
              <div className="mt-6 grid gap-3 border-t border-border pt-6 sm:grid-cols-2 lg:grid-cols-1">
                <StatTile icon={Package} label="Orders" value={orderCount ?? '—'} />
                <StatTile icon={Wallet} label="Wallet balance" value={formatCurrency(balance)} />
              </div>
            )}
          </div>
        </Card>

        {isEditing && (
          <EditProfileModal
            user={user}
            onClose={() => setIsEditing(false)}
            onSave={updateProfile}
          />
        )}

        {isCustomer && (
          <Card className="mt-6 animate-fade-in-up lg:mt-0">
            <div className="-mx-1 flex gap-1 overflow-x-auto border-b border-border px-1 pb-3">
              {TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setActiveTab(tab.value)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                    activeTab === tab.value
                      ? 'bg-primary/10 text-primary'
                      : 'text-muted hover:bg-surface hover:text-text',
                  )}
                >
                  <tab.icon className="h-4 w-4" />
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="pt-4">{ActiveComponent && <ActiveComponent />}</div>
          </Card>
        )}
      </div>
    </div>
  )
}


