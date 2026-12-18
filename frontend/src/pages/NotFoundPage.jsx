import { Link } from 'react-router-dom'
import { Button } from '../components/ui/Button'

/** Catch-all 404 route. */
export function NotFoundPage() {
  return (
    <div className="flex w-full flex-col items-center justify-center px-4 py-20 text-center sm:px-6">
      <p className="text-6xl">🧭</p>
      <h1 className="animate-fade-in-up mt-4 text-3xl font-bold text-text">Page not found</h1>
      <p className="mt-2 max-w-sm text-text/70">
        The page you&apos;re looking for doesn&apos;t exist or may have moved.
      </p>
      <Link to="/" className="mt-6">
        <Button>Back to home</Button>
      </Link>
    </div>
  )
}
