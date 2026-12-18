import { useState } from 'react'
import { Package } from 'lucide-react'
import { cn } from '../../utilities/cn'

/** Product thumbnail with a neutral fallback when the image is missing or broken. */
export function OrderItemThumb({ src, alt = '', className }) {
  const [failed, setFailed] = useState(false)

  if (!src || failed) {
    return (
      <div
        className={cn(
          'flex items-center justify-center rounded-xl border border-border bg-surface text-muted',
          className,
        )}
      >
        <Package className="h-5 w-5" />
      </div>
    )
  }

  return (
    <img
      src={src}
      alt={alt}
      loading="lazy"
      onError={() => setFailed(true)}
      className={cn('rounded-xl border border-border bg-surface object-contain p-2.5', className)}
    />
  )
}
