import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Inbox, Search } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Select } from '@/components/ui/select'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { listAllCustomRequestsForSeller } from '@/lib/repositories/customRequests'
import type { CustomRequestDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; requests: (CustomRequestDoc & { id: string })[] }

const STATUS_VARIANT: Record<CustomRequestDoc['status'], 'default' | 'success' | 'warning' | 'danger' | 'muted'> = {
  submitted: 'warning',
  under_review: 'default',
  quoted: 'success',
  converted: 'success',
  rejected: 'danger',
}

export function CustomRequestListRoute() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | CustomRequestDoc['status']>('all')
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    listAllCustomRequestsForSeller()
      .then((requests) => {
        if (active) setState({ status: 'ready', requests })
      })
      .catch((error: unknown) => {
        if (active) {
          setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load custom requests.' })
        }
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function load() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  const filtered = useMemo(() => {
    if (state.status !== 'ready') return []
    return state.requests.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false
      if (search && !r.title.toLowerCase().includes(search.toLowerCase())) return false
      return true
    })
  }, [state, search, statusFilter])

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Custom requests</h1>
        <p className="text-sm text-muted-foreground">Incoming custom design requests from customers.</p>
      </div>

      {state.status === 'ready' && (
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input placeholder="Search by title…" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
          </div>
          <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)} className="sm:w-48">
            <option value="all">All statuses</option>
            <option value="submitted">Submitted</option>
            <option value="under_review">Under review</option>
            <option value="quoted">Quoted</option>
            <option value="converted">Converted</option>
            <option value="rejected">Rejected</option>
          </Select>
        </div>
      )}

      {state.status === 'loading' && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-lg" />
          ))}
        </div>
      )}

      {state.status === 'error' && (
        <Alert variant="error">
          {state.message}
          <div className="mt-2">
            <Button size="sm" variant="outline" onClick={() => void load()}>
              Retry
            </Button>
          </div>
        </Alert>
      )}

      {state.status === 'ready' && state.requests.length === 0 && (
        <EmptyState icon={Inbox} title="No custom requests yet" description="Submitted customer design requests will appear here." />
      )}

      {state.status === 'ready' && state.requests.length > 0 && filtered.length === 0 && (
        <EmptyState icon={Search} title="No requests match your filters" />
      )}

      {state.status === 'ready' && filtered.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Request</th>
                <th className="px-4 py-3">Material preference</th>
                <th className="px-4 py-3">Submitted</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id} className="border-t border-border/60">
                  <td className="px-4 py-3">
                    <Link to={`/seller/custom-requests/${r.id}`} className="font-medium hover:text-primary">
                      {r.title}
                    </Link>
                    <div className="text-xs text-muted-foreground">#{r.id.slice(0, 8)}</div>
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{r.materialPreference ?? '—'}</td>
                  <td className="px-4 py-3 text-muted-foreground">
                    {r.createdAt?.toDate ? r.createdAt.toDate().toLocaleDateString() : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={STATUS_VARIANT[r.status]}>{r.status.replace(/_/g, ' ')}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link to={`/seller/custom-requests/${r.id}`}>
                      <Button type="button" size="sm" variant="outline">
                        View
                      </Button>
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
