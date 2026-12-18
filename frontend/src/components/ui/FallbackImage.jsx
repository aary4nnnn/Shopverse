import { useState } from 'react'
import { cn } from '../../utilities/cn'

/**
 * Decorative remote image (banners, category art) that swaps to a fallback
 * source if the primary host is unreachable — some networks block the CDN.
 */
export function FallbackImage({ src, fallbackSrc, alt = '', className, ...props }) {
  const [source, setSource] = useState(src)

  return (
    <img
      src={source}
      alt={alt}
      onError={() => {
        if (fallbackSrc && source !== fallbackSrc) setSource(fallbackSrc)
      }}
      className={cn('object-cover', className)}
      {...props}
    />
  )
}
