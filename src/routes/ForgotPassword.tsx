import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { sendResetPasswordEmail } from '@/lib/firebase-auth'
import type { AppAuthError } from '@/types/auth'

export function ForgotPassword() {
  const [email, setEmail] = useState('')
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    setError(null)
    setSubmitting(true)
    try {
      await sendResetPasswordEmail(email)
      setSent(true)
    } catch (err) {
      setError((err as AppAuthError).message)
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="min-h-svh flex items-center justify-center px-4">
      <div className="glass-panel w-full max-w-sm rounded-lg p-8 shadow-xl">
        <h1 className="mb-1 text-xl font-semibold">Reset password</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Enter the email on your account and we'll send a reset link.
        </p>

        {sent ? (
          <p className="text-sm">Check your inbox for a password reset link.</p>
        ) : (
          <form onSubmit={handleSubmit}>
            <label htmlFor="email" className="mb-1 block text-sm font-medium">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mb-4 w-full rounded-lg border border-border bg-transparent px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-ring"
            />

            {error && (
              <p role="alert" className="mb-4 text-sm text-red-500">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-60"
            >
              {submitting ? 'Sending…' : 'Send reset link'}
            </button>
          </form>
        )}

        <p className="mt-4 text-center text-sm text-muted-foreground">
          <Link to="/login" className="text-primary hover:underline">
            Back to sign in
          </Link>
        </p>
      </div>
    </main>
  )
}
