import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'

/** Shown when an authenticated user's role doesn't permit the requested route (FR-016). */
export function NotPermittedPage() {
  return (
    <div className="flex w-full flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
      <p className="text-6xl">🚫</p>
      <h1 className="animate-fade-in-up mt-4 text-3xl font-bold text-text">Not permitted</h1>
      <p className="mt-2 max-w-sm text-text/70">
        You don&apos;t have access to this area with your current account role.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to home</Button>
      </Link>
    </div>
  )
}
