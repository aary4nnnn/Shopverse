import { useState } from 'react'
import { Card } from '../components/ui/Card'
import { Input } from '../components/ui/Input'
import { Button } from '../components/ui/Button'
import { useAuth } from '../hooks/useAuth'

export function AccountRecoveryPage() {
  const { getSecurityQuestion, recoverPassword } = useAuth()

  const [email, setEmail] = useState('')
  const [securityQuestion, setSecurityQuestion] = useState('')
  const [securityAnswer, setSecurityAnswer] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [isLoadingQuestion, setIsLoadingQuestion] = useState(false)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  async function handleFindQuestion(event) {
    event.preventDefault()
    setSuccessMessage('')
    setError('')
    setIsLoadingQuestion(true)

    try {
      const question = await getSecurityQuestion(email)
      setSecurityQuestion(question)
    } catch {
      setError('Unable to load security question. Please try again.')
    } finally {
      setIsLoadingQuestion(false)
    }
  }

  async function handleRecover(event) {
    event.preventDefault()
    setError('')
    setSuccessMessage('')
    setIsSubmitting(true)

    try {
      const response = await recoverPassword(email, securityAnswer, newPassword)
      setSuccessMessage(response.message)
      setSecurityAnswer('')
      setNewPassword('')
    } catch (err) {
      setError(err?.response?.data?.error?.message || 'Recovery failed. Please try again.')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <div className="flex w-full justify-center px-4 py-10 sm:px-6 lg:py-16">
      <div className="w-full max-w-xl">
        <Card className="animate-fade-in-up">
          <h1 className="text-2xl font-semibold text-text">Forgot password</h1>
        <p className="mt-2 text-sm text-text/70">
          Provide your email, answer your security question, and set a new password.
        </p>

        <form className="mt-6 grid gap-4" onSubmit={handleFindQuestion}>
          <Input
            label="Email"
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            required
            autoComplete="email"
          />
          <Button type="submit" variant="secondary" disabled={isLoadingQuestion}>
            {isLoadingQuestion ? 'Checking...' : 'Show security question'}
          </Button>
        </form>

        {securityQuestion && (
          <form className="mt-6 grid gap-4" onSubmit={handleRecover}>
            <div className="rounded-md border border-border bg-bg p-3 text-sm text-text">
              <p className="font-medium">Security question</p>
              <p className="mt-1 text-text/80">{securityQuestion}</p>
            </div>

            <Input
              label="Security answer"
              type="password"
              value={securityAnswer}
              onChange={(event) => setSecurityAnswer(event.target.value)}
              required
            />
            <Input
              label="New password"
              type="password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              required
              autoComplete="new-password"
            />

            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Updating password...' : 'Reset password'}
            </Button>
          </form>
        )}

          {error && <p className="mt-4 text-sm text-danger">{error}</p>}
          {successMessage && <p className="mt-4 text-sm text-accent">{successMessage}</p>}
        </Card>
      </div>
    </div>
  )
}
