import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { AuthBackdrop } from '../components/auth/AuthBackdrop'

const GENERIC_LOGIN_ERROR = 'Invalid email or password'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      const user = await login(email, password)
      const from = location.state?.from?.pathname
      const home =
        user.role === 'merchant' ? '/merchant' : user.role === 'admin' ? '/admin' : '/'
      navigate(from || home)
    } catch (err) {
      const status = err?.response?.status
      const message = err?.response?.data?.error?.message
      // A banned account is rejected with 403 and a specific reason; surface it
      // instead of the generic credential error.
      setError(status === 403 && message ? message : GENERIC_LOGIN_ERROR)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative flex w-full items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:py-16 min-h-[calc(100svh-4rem)]">
      <AuthBackdrop />
      <div className="relative z-10 w-full max-w-md">
        <Card className="animate-fade-in-up">
          <h1 className="text-2xl font-semibold text-text">Log in</h1>
        <p className="mt-2 text-sm text-text/70">Enter your credentials to continue.</p>

        <form className="mt-6 grid gap-4" onSubmit={handleSubmit}>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            autoComplete="email"
            required
          />
          <Input
            label="Password"
            type="password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            autoComplete="current-password"
            required
          />

          {error && <p className="text-sm text-danger">{error}</p>}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Logging in...' : 'Log in'}
          </Button>
        </form>

        <div className="mt-4 flex items-center justify-between text-sm">
          <Link to="/register" className="font-medium text-primary hover:underline">
            Create account
          </Link>
            <Link to="/forgot-password" className="font-medium text-primary hover:underline">
              Forgot password?
            </Link>
          </div>
        </Card>
      </div>
    </div>
  )
}
