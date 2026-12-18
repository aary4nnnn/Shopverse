import { useEffect, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { AxiosError } from 'axios'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'
import { AuthBackdrop } from '../components/auth/AuthBackdrop'

const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  role: 'customer',
  securityQuestion: '',
  securityAnswer: '',
}

export function RegisterPage() {
  const navigate = useNavigate()
  const { register, getSecurityQuestions } = useAuth()

  const [form, setForm] = useState(INITIAL_FORM)
  const [questions, setQuestions] = useState([])
  const [error, setError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false

    async function loadQuestions() {
      try {
        const values = await getSecurityQuestions()
        if (!cancelled) {
          setQuestions(values)
          setForm((prev) => ({ ...prev, securityQuestion: values[0] || '' }))
        }
      } catch {
        if (!cancelled) {
          setError('Unable to load security questions. Please refresh and try again.')
        }
      }
    }

    loadQuestions()

    return () => {
      cancelled = true
    }
  }, [getSecurityQuestions])

  function onChange(event) {
    const { name, value } = event.target
    setForm((prev) => ({ ...prev, [name]: value }))
  }

  async function onSubmit(event) {
    event.preventDefault()
    setError('')
    setIsSubmitting(true)

    try {
      await register(form)
      navigate('/login')
    } catch (err) {
      if (err instanceof AxiosError) {
        setError(err.response?.data?.error?.message || 'Registration failed. Please try again.')
      } else {
        setError('Registration failed. Please try again.')
      }
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="relative flex w-full items-center justify-center overflow-hidden px-4 py-10 sm:px-6 lg:py-16 min-h-[calc(100svh-4rem)]">
      <AuthBackdrop />
      <div className="relative z-10 w-full max-w-xl">
        <Card className="animate-fade-in-up">
          <h1 className="text-2xl font-semibold text-text">Create your account</h1>
        <p className="mt-2 text-sm text-text/70">
          Register as a customer or merchant to start using Shopverse.
        </p>

        <form className="mt-6 grid gap-4" onSubmit={onSubmit}>
          <Input
            label="Name"
            name="name"
            value={form.name}
            onChange={onChange}
            required
            autoComplete="name"
          />
          <Input
            label="Email"
            name="email"
            type="email"
            value={form.email}
            onChange={onChange}
            required
            autoComplete="email"
          />
          <Input
            label="Password"
            name="password"
            type="password"
            value={form.password}
            onChange={onChange}
            required
            autoComplete="new-password"
          />

          <div className="grid gap-1">
            <label htmlFor="role" className="text-sm font-medium text-text">
              Role
            </label>
            <select
              id="role"
              name="role"
              value={form.role}
              onChange={onChange}
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text transition-colors duration-150 hover:border-primary/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              <option value="customer">Customer</option>
              <option value="merchant">Merchant</option>
            </select>
          </div>

          <div className="grid gap-1">
            <label htmlFor="securityQuestion" className="text-sm font-medium text-text">
              Security question
            </label>
            <select
              id="securityQuestion"
              name="securityQuestion"
              value={form.securityQuestion}
              onChange={onChange}
              required
              className="w-full rounded-md border border-border bg-surface px-3 py-2 text-sm text-text transition-colors duration-150 hover:border-primary/50 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/30"
            >
              {questions.map((question) => (
                <option key={question} value={question}>
                  {question}
                </option>
              ))}
            </select>
          </div>

          <Input
            label="Security answer"
            name="securityAnswer"
            type="password"
            value={form.securityAnswer}
            onChange={onChange}
            required
            autoComplete="off"
          />

          {error && <p className="text-sm text-danger">{error}</p>}

          <Button type="submit" disabled={isSubmitting} className="w-full">
            {isSubmitting ? 'Creating account...' : 'Create account'}
          </Button>
        </form>

          <p className="mt-4 text-sm text-text/80">
            Already have an account?{' '}
            <Link to="/login" className="font-medium text-primary hover:underline">
              Log in
            </Link>
          </p>
        </Card>
      </div>
    </div>
  )
}
