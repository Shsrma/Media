import { Link } from 'react-router-dom'

export function Forbidden() {
  return (
    <main className="min-h-svh flex items-center justify-center px-4">
      <div className="glass-panel w-full max-w-sm rounded-lg p-8 text-center shadow-xl">
        <h1 className="mb-1 text-xl font-semibold">403 — Not allowed</h1>
        <p className="mb-6 text-sm text-muted-foreground">
          Your account doesn't have access to this page.
        </p>
        <Link to="/" className="text-sm text-primary hover:underline">
          Back to home
        </Link>
      </div>
    </main>
  )
}
