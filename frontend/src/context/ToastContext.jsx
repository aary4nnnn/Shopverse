import { createContext, useCallback, useMemo, useRef, useState } from 'react'

// eslint-disable-next-line react-refresh/only-export-components
export const ToastContext = createContext(null)

const DEFAULT_DURATION = 4000

/**
 * App-wide toast queue. Any component can announce success/error feedback
 * without owning its own banner markup; the queue is rendered once by
 * `components/ui/Toaster.jsx`.
 */
export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([])
  const timers = useRef(new Map())

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id))
    const timer = timers.current.get(id)
    if (timer) {
      clearTimeout(timer)
      timers.current.delete(id)
    }
  }, [])

  const notify = useCallback(
    ({ title, description, tone = 'info', duration = DEFAULT_DURATION }) => {
      const id = `${Date.now()}-${Math.random().toString(16).slice(2)}`
      setToasts((current) => [...current.slice(-2), { id, title, description, tone }])

      if (duration > 0) {
        timers.current.set(
          id,
          setTimeout(() => dismiss(id), duration),
        )
      }

      return id
    },
    [dismiss],
  )

  const value = useMemo(
    () => ({
      toasts,
      dismiss,
      notify,
      success: (title, description) => notify({ title, description, tone: 'success' }),
      error: (title, description) => notify({ title, description, tone: 'error' }),
      info: (title, description) => notify({ title, description, tone: 'info' }),
    }),
    [toasts, dismiss, notify],
  )

  return <ToastContext.Provider value={value}>{children}</ToastContext.Provider>
}
