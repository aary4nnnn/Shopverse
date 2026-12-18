import { CheckCircle2, Clock3, PackageCheck, PackageOpen, Truck, XCircle } from 'lucide-react'

/**
 * Display metadata for the backend order statuses
 * (`Placed | Processing | Shipped | Delivered | Cancelled`, data-model.md).
 * No status is invented client-side.
 */
export const STATUS_META = {
  Placed: {
    label: 'Confirmed',
    description: 'We have received your order.',
    icon: PackageCheck,
    badge: 'bg-primary/10 text-primary ring-primary/20',
  },
  Processing: {
    label: 'Processing',
    description: 'The merchant is preparing your items.',
    icon: Clock3,
    badge: 'bg-amber-500/10 text-amber-600 ring-amber-500/20 dark:text-amber-400',
  },
  Shipped: {
    label: 'Shipped',
    description: 'Your parcel is on its way.',
    icon: Truck,
    badge: 'bg-sky-500/10 text-sky-600 ring-sky-500/20 dark:text-sky-400',
  },
  Delivered: {
    label: 'Delivered',
    description: 'Your order has arrived.',
    icon: CheckCircle2,
    badge: 'bg-emerald-500/10 text-emerald-600 ring-emerald-500/20 dark:text-emerald-400',
  },
  Cancelled: {
    label: 'Cancelled',
    description: 'This order was cancelled and the stock returned.',
    icon: XCircle,
    badge: 'bg-rose-500/10 text-rose-600 ring-rose-500/20 dark:text-rose-400',
  },
}

/** Fulfilment path a healthy order walks through, in order. */
export const TRACKING_STEPS = ['Placed', 'Processing', 'Shipped', 'Delivered']

export function statusMeta(status) {
  return STATUS_META[status] ?? { label: status, icon: PackageOpen, badge: STATUS_META.Placed.badge }
}

export function trackingIndex(status) {
  return TRACKING_STEPS.indexOf(status)
}
