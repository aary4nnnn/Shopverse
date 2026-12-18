import { clsx } from 'clsx'
import { twMerge } from 'tailwind-merge'

/**
 * Combines conditional class names (`clsx`) and resolves conflicting
 * Tailwind utility classes (`tailwind-merge`) — the standard helper used
 * by every component in `components/ui/` so callers can override styles
 * via a `className` prop without specificity fights.
 */
export function cn(...inputs) {
  return twMerge(clsx(inputs))
}
