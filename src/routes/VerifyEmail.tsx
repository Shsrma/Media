import { useState } from 'react'
import { Link } from 'react-router-dom'
import { resendVerificationEmail } from '@/lib/firebase-auth'
import { useAuth } from '@/hooks/useAuth'

export function VerifyEmail() {
  const { user } = useAuth()
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function handleResend() {
    setError(null)
    try {
      await resendVerificationEmail()
      setSent(true)
    } catch {
      setError('Could not resend the email — try again shortly.')
    }
  }

  return (
    <main className="min-h-svh flex items-center justify-center px-4">
      <div className="glass-panel w-full max-w-sm rounded-lg p-8 text-center shadow-xl">
        <h1 className="mb-1 text-xl font-semibold">Verify your email</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          We sent a verification link to {user?.email ?? 'your email address'}. Click it, then come back here.
        </p>

        {error && <p className="mb-4 text-sm text-red-500">{error}</p>}
        {sent && <p className="mb-4 text-sm text-emerald-500">Verification email sent again.</p>}

        <button
          type="button"
          onClick={handleResend}
          className="mb-4 w-full rounded-lg border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
        >
          Resend email
        </button>

        <Link to="/" className="text-sm text-primary hover:underline">
          Back to home
        </Link>
      </div>
    </main>
  )
}
