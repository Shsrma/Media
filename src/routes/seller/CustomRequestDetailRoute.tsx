import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, FileText, Loader2 } from 'lucide-react'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Select } from '@/components/ui/select'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { Alert } from '@/components/ui/alert'
import { useToast } from '@/hooks/useToast'
import { customRequestsRepository } from '@/lib/repositories/customRequests'
import { userDoc } from '@/lib/firebase-firestore'
import { getDoc } from 'firebase/firestore'
import { getPrivateFileObjectUrl } from '@/lib/firebase-storage'
import { updateCustomRequestStatusFn } from '@/lib/functions-api'
import type { CustomRequestDoc } from '@/types/firestore'
import type { UserProfile } from '@/types/auth'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'not-found' }
  | { status: 'ready'; request: CustomRequestDoc & { id: string }; customer: UserProfile | null }

const SETTABLE_STATUSES = ['under_review', 'rejected'] as const

export function CustomRequestDetailRoute() {
  const { id } = useParams<{ id: string }>()
  const [state, setState] = useState<State>({ status: 'loading' })
  const [attachmentUrls, setAttachmentUrls] = useState<Record<string, string>>({})
  const [attachmentErrors, setAttachmentErrors] = useState<Record<string, string>>({})
  const [newStatus, setNewStatus] = useState<(typeof SETTABLE_STATUSES)[number]>('under_review')
  const [statusNote, setStatusNote] = useState('')
  const [changingStatus, setChangingStatus] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const { showToast } = useToast()

  useEffect(() => {
    if (!id) return
    let active = true
    customRequestsRepository
      .get(id)
      .then((request) => {
        if (!active) return
        if (!request) {
          setState({ status: 'not-found' })
          return
        }
        return getDoc(userDoc(request.customerId))
          .then((customerSnap) => {
            if (active) setState({ status: 'ready', request, customer: customerSnap.exists() ? customerSnap.data() : null })
          })
          .catch(() => {
            // Gracefully render the request even if the customer profile doc is unavailable.
            if (active) setState({ status: 'ready', request, customer: null })
          })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load request.' })
      })
    return () => {
      active = false
    }
  }, [id, reloadToken])

  function load() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  useEffect(() => {
    if (state.status !== 'ready') return
    let cancelled = false
    // Tracked locally (not via the `attachmentUrls` state) so the cleanup
    // below revokes exactly the URLs *this* effect run created — closing
    // over `attachmentUrls` instead captured its value from render time
    // (always `{}` on the very first run), so no object URL was ever
    // actually revoked.
    const createdUrls: string[] = []
    for (const attachment of state.request.attachments) {
      getPrivateFileObjectUrl(attachment.storagePath)
        .then((url) => {
          if (cancelled) {
            URL.revokeObjectURL(url)
            return
          }
          createdUrls.push(url)
          setAttachmentUrls((prev) => ({ ...prev, [attachment.storagePath]: url }))
        })
        .catch((error: unknown) => {
          if (!cancelled) {
            setAttachmentErrors((prev) => ({
              ...prev,
              [attachment.storagePath]: error instanceof Error ? error.message : 'Preview unavailable.',
            }))
          }
        })
    }
    return () => {
      cancelled = true
      createdUrls.forEach((url) => URL.revokeObjectURL(url))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [state.status === 'ready' ? state.request.id : null])

  async function handleStatusChange() {
    if (!id) return
    setChangingStatus(true)
    try {
      const trimmedNote = statusNote.trim()
      await updateCustomRequestStatusFn({
        requestId: id,
        newStatus,
        note: trimmedNote || undefined,
      })
      showToast({ variant: 'success', title: `Status updated to ${newStatus.replace(/_/g, ' ')}.` })
      setStatusNote('')
      load()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not update status',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    } finally {
      setChangingStatus(false)
    }
  }

  if (state.status === 'loading') {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-64 w-full rounded-xl" />
      </div>
    )
  }

  if (state.status === 'not-found') {
    return <Alert variant="error">That custom request could not be found.</Alert>
  }

  if (state.status === 'error') {
    return <Alert variant="error">{state.message}</Alert>
  }

  const { request, customer } = state

  return (
    <div className="space-y-6">
      <Link to="/seller/custom-requests" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-primary">
        <ArrowLeft className="h-3.5 w-3.5" /> Back to custom requests
      </Link>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold">{request.title}</h1>
          <p className="text-sm text-muted-foreground">Request #{request.id.slice(0, 8)}</p>
        </div>
        <Badge variant="default">{request.status.replace(/_/g, ' ')}</Badge>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Description</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm whitespace-pre-wrap">{request.description || 'No description provided.'}</p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Dimensions &amp; material</CardTitle>
            </CardHeader>
            <CardContent className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
              <div>
                <p className="text-xs text-muted-foreground">Width</p>
                <p>{request.dimensions?.widthCm ?? '—'} cm</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Height</p>
                <p>{request.dimensions?.heightCm ?? '—'} cm</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Depth</p>
                <p>{request.dimensions?.depthCm ?? '—'} cm</p>
              </div>
              <div>
                <p className="text-xs text-muted-foreground">Material preference</p>
                <p>{request.materialPreference ?? '—'}</p>
              </div>
              {request.dimensions?.notes && (
                <div className="col-span-full">
                  <p className="text-xs text-muted-foreground">Notes</p>
                  <p>{request.dimensions.notes}</p>
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Reference attachments</CardTitle>
            </CardHeader>
            <CardContent>
              {request.attachments.length === 0 ? (
                <p className="text-sm text-muted-foreground">No reference files were attached to this request.</p>
              ) : (
                <div className="flex flex-wrap gap-3">
                  {request.attachments.map((a) => (
                    <div key={a.storagePath} className="w-28">
                      <div className="flex h-28 w-28 items-center justify-center overflow-hidden rounded-lg border border-border bg-muted">
                        {a.contentType.startsWith('image/') && attachmentUrls[a.storagePath] ? (
                          <img src={attachmentUrls[a.storagePath]} alt={a.fileName} className="h-full w-full object-cover" />
                        ) : a.contentType === 'application/pdf' && attachmentUrls[a.storagePath] ? (
                          <a
                            href={attachmentUrls[a.storagePath]}
                            target="_blank"
                            rel="noreferrer"
                            className="flex flex-col items-center gap-1 text-muted-foreground hover:text-primary"
                          >
                            <FileText className="h-6 w-6" />
                            <span className="text-[10px]">Open PDF</span>
                          </a>
                        ) : attachmentErrors[a.storagePath] ? (
                          <FileText className="h-6 w-6 text-muted-foreground" />
                        ) : (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        )}
                      </div>
                      <p className="mt-1 truncate text-xs text-muted-foreground" title={a.fileName}>
                        {a.fileName}
                      </p>
                      <p className="text-[10px] text-muted-foreground">{Math.round(a.sizeBytes / 1024)} KB</p>
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Customer</CardTitle>
            </CardHeader>
            <CardContent className="space-y-1 text-sm">
              <p className="font-medium">{customer?.name ?? request.customerId}</p>
              {customer?.email && <p className="text-muted-foreground">{customer.email}</p>}
              {customer?.phone && <p className="text-muted-foreground">{customer.phone}</p>}
              <p className="text-xs text-muted-foreground">
                Submitted {request.createdAt?.toDate ? request.createdAt.toDate().toLocaleString() : '—'}
              </p>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Update status</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                Status changes go through the server-side <code>updateCustomRequestStatus</code> function, never a
                direct write — every change is audit-logged and notifies the customer.
              </p>
              <div>
                <Label htmlFor="request-status">Next status</Label>
                <Select
                  id="request-status"
                  value={newStatus}
                  disabled={request.status === 'quoted' || request.status === 'converted'}
                  onChange={(e) => setNewStatus(e.target.value as typeof newStatus)}
                >
                  {SETTABLE_STATUSES.map((s) => (
                    <option key={s} value={s}>
                      {s.replace(/_/g, ' ')}
                    </option>
                  ))}
                </Select>
              </div>
              <div>
                <Label htmlFor="request-status-note">Note for customer / audit log (optional)</Label>
                <Textarea
                  id="request-status-note"
                  placeholder="Optional reason or review note…"
                  value={statusNote}
                  disabled={request.status === 'quoted' || request.status === 'converted'}
                  onChange={(e) => setStatusNote(e.target.value)}
                />
              </div>
              <Button
                type="button"
                className="w-full"
                loading={changingStatus}
                disabled={
                  request.status === 'quoted' || request.status === 'converted' || newStatus === request.status
                }
                onClick={handleStatusChange}
              >
                Update status
              </Button>
              {(request.status === 'quoted' || request.status === 'converted') && (
                <p className="text-xs text-muted-foreground">
                  This request already has a quotation. Quoted/converted status changes happen through the quotation
                  workflow (a later phase), not here.
                </p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
