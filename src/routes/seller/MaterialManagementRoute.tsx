import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, Layers, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { useToast } from '@/hooks/useToast'
import { archiveMaterial, listAllMaterials, restoreMaterial } from '@/lib/repositories/materials'
import { MaterialFormDialog } from '@/features/materials/MaterialFormDialog'
import type { MaterialDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; materials: (MaterialDoc & { id: string })[] }

export function MaterialManagementRoute() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<(MaterialDoc & { id: string }) | undefined>(undefined)
  const [reloadToken, setReloadToken] = useState(0)
  const { showToast } = useToast()

  useEffect(() => {
    let active = true
    listAllMaterials()
      .then((materials) => {
        if (active) setState({ status: 'ready', materials })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load materials.' })
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function load() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  async function handleArchiveToggle(material: MaterialDoc & { id: string }) {
    try {
      if (material.isActive) {
        await archiveMaterial(material.id)
        showToast({ variant: 'success', title: `${material.name} archived.` })
      } else {
        await restoreMaterial(material.id)
        showToast({ variant: 'success', title: `${material.name} restored.` })
      }
      load()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not update material',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Materials</h1>
          <p className="text-sm text-muted-foreground">MDF, Acrylic, Sunboard — add more any time, no code changes needed.</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditing(undefined)
            setDialogOpen(true)
          }}
        >
          <Plus className="h-4 w-4" /> Add material
        </Button>
      </div>

      {state.status === 'loading' && (
        <div className="space-y-2">
          {Array.from({ length: 3 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-full rounded-lg" />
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

      {state.status === 'ready' && state.materials.length === 0 && (
        <EmptyState
          icon={Layers}
          title="No materials yet"
          description="Add materials like MDF, Acrylic, or Sunboard with their available thicknesses."
          action={
            <Button type="button" size="sm" onClick={() => setDialogOpen(true)}>
              <Plus className="h-4 w-4" /> Add material
            </Button>
          }
        />
      )}

      {state.status === 'ready' && state.materials.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Thicknesses</th>
                <th className="px-4 py-3">Unit cost</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {state.materials.map((m) => (
                <tr key={m.id} className="border-t border-border/60">
                  <td className="px-4 py-3 font-medium">{m.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{(m.thicknesses ?? []).join(', ') || '—'}</td>
                  <td className="px-4 py-3">
                    ₹{(m.costPerUnitPaise / 100).toFixed(2)} / {m.unit}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={m.isActive ? 'success' : 'muted'}>{m.isActive ? 'Active' : 'Archived'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(m)
                          setDialogOpen(true)
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      <Button type="button" size="sm" variant="ghost" onClick={() => handleArchiveToggle(m)}>
                        {m.isActive ? <Archive className="h-3.5 w-3.5" /> : <ArchiveRestore className="h-3.5 w-3.5" />}
                        {m.isActive ? 'Archive' : 'Restore'}
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <MaterialFormDialog open={dialogOpen} onClose={() => setDialogOpen(false)} onSaved={() => void load()} material={editing} />
    </div>
  )
}
