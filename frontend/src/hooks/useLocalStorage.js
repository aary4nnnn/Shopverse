import { useCallback, useEffect, useState } from 'react'

/**
 * Generic localStorage-backed state hook. Mirrors `useState`'s API but
 * persists the value as JSON under `key`, and stays in sync across
 * browser tabs/windows via the `storage` event.
 */
export function useLocalStorage(key, initialValue) {
  const [storedValue, setStoredValue] = useState(() => {
    if (typeof window === 'undefined') return initialValue

    try {
      const item = window.localStorage.getItem(key)
      return item !== null ? JSON.parse(item) : initialValue
    } catch {
      return initialValue
    }
  })

  const setValue = useCallback(
    (value) => {
      setStoredValue((prev) => {
        const next = value instanceof Function ? value(prev) : value

        try {
          window.localStorage.setItem(key, JSON.stringify(next))
        } catch {
          // Ignore write failures (e.g. storage disabled/full).
        }

        return next
      })
    },
    [key],
  )

  useEffect(() => {
    function handleStorage(event) {
      if (event.key !== key) return

      try {
        setStoredValue(event.newValue !== null ? JSON.parse(event.newValue) : initialValue)
      } catch {
        // Ignore malformed values written by another tab.
      }
    }

    window.addEventListener('storage', handleStorage)
    return () => window.removeEventListener('storage', handleStorage)
  }, [key, initialValue])

  return [storedValue, setValue]
}
