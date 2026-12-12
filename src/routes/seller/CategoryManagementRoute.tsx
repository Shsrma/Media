import { useEffect, useState } from 'react'
import { Archive, ArchiveRestore, FolderTree, Pencil, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Skeleton } from '@/components/ui/skeleton'
import { EmptyState } from '@/components/ui/empty-state'
import { Alert } from '@/components/ui/alert'
import { Dialog } from '@/components/ui/dialog'
import { useToast } from '@/hooks/useToast'
import { archiveCategory, listAllCategoriesForSeller, restoreCategory } from '@/lib/repositories/categories'
import { countProductsInCategory } from '@/lib/repositories/products'
import { CategoryFormDialog } from '@/features/categories/CategoryFormDialog'
import type { CategoryDoc } from '@/types/firestore'

type State =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; categories: (CategoryDoc & { id: string })[] }

export function CategoryManagementRoute() {
  const [state, setState] = useState<State>({ status: 'loading' })
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<(CategoryDoc & { id: string }) | undefined>(undefined)
  const [archiveConfirm, setArchiveConfirm] = useState<{ category: CategoryDoc & { id: string }; productCount: number } | null>(null)
  const [checkingArchiveId, setCheckingArchiveId] = useState<string | null>(null)
  const [archiving, setArchiving] = useState(false)
  const [reloadToken, setReloadToken] = useState(0)
  const { showToast } = useToast()

  useEffect(() => {
    let active = true
    listAllCategoriesForSeller()
      .then((categories) => {
        if (active) setState({ status: 'ready', categories })
      })
      .catch((error: unknown) => {
        if (active) setState({ status: 'error', message: error instanceof Error ? error.message : 'Failed to load categories.' })
      })
    return () => {
      active = false
    }
  }, [reloadToken])

  function load() {
    setState({ status: 'loading' })
    setReloadToken((t) => t + 1)
  }

  async function requestArchive(category: CategoryDoc & { id: string }) {
    setCheckingArchiveId(category.id)
    try {
      const productCount = await countProductsInCategory(category.id)
      setArchiveConfirm({ category, productCount })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not check category products',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    } finally {
      setCheckingArchiveId(null)
    }
  }

  async function confirmArchive() {
    if (!archiveConfirm) return
    setArchiving(true)
    try {
      await archiveCategory(archiveConfirm.category.id)
      showToast({ variant: 'success', title: `${archiveConfirm.category.name} archived.` })
      setArchiveConfirm(null)
      load()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not archive category',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    } finally {
      setArchiving(false)
    }
  }

  async function handleRestore(category: CategoryDoc & { id: string }) {
    try {
      await restoreCategory(category.id)
      showToast({ variant: 'success', title: `${category.name} restored.` })
      load()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not restore category',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    }
  }

  const nextSortOrder = state.status === 'ready' ? state.categories.length : 0

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-semibold">Categories</h1>
          <p className="text-sm text-muted-foreground">Organize your catalogue — MDF, Acrylic, Name Plates, LED Boards, and more.</p>
        </div>
        <Button
          type="button"
          onClick={() => {
            setEditing(undefined)
            setDialogOpen(true)
          }}
        >
          <Plus className="h-4 w-4" /> Add category
        </Button>
      </div>

      {state.status === 'loading' && (
        <div className="space-y-2">
          {Array.from({ length: 4 }).map((_, i) => (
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

      {state.status === 'ready' && state.categories.length === 0 && (
        <EmptyState
          icon={FolderTree}
          title="No categories yet"
          description='Create categories such as "Acrylic Products", "MDF Products", "Name Plates", or "LED Boards" to organize your products.'
          action={
            <Button
              type="button"
              size="sm"
              onClick={() => {
                setEditing(undefined)
                setDialogOpen(true)
              }}
            >
              <Plus className="h-4 w-4" /> Add category
            </Button>
          }
        />
      )}

      {state.status === 'ready' && state.categories.length > 0 && (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 text-xs uppercase text-muted-foreground">
              <tr>
                <th className="px-4 py-3">Order</th>
                <th className="px-4 py-3">Name</th>
                <th className="px-4 py-3">Slug</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {state.categories.map((c) => (
                <tr key={c.id} className="border-t border-border/60">
                  <td className="px-4 py-3 text-muted-foreground">{c.sortOrder}</td>
                  <td className="px-4 py-3 font-medium">{c.name}</td>
                  <td className="px-4 py-3 text-muted-foreground">{c.slug}</td>
                  <td className="px-4 py-3">
                    <Badge variant={c.isActive ? 'success' : 'muted'}>{c.isActive ? 'Active' : 'Archived'}</Badge>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          setEditing(c)
                          setDialogOpen(true)
                        }}
                      >
                        <Pencil className="h-3.5 w-3.5" /> Edit
                      </Button>
                      {c.isActive ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          loading={checkingArchiveId === c.id}
                          onClick={() => requestArchive(c)}
                        >
                          <Archive className="h-3.5 w-3.5" /> Archive
                        </Button>
                      ) : (
                        <Button type="button" size="sm" variant="ghost" onClick={() => handleRestore(c)}>
                          <ArchiveRestore className="h-3.5 w-3.5" /> Restore
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <CategoryFormDialog
        open={dialogOpen}
        onClose={() => setDialogOpen(false)}
        onSaved={() => void load()}
        category={editing}
        nextSortOrder={nextSortOrder}
      />

      <Dialog
        open={archiveConfirm !== null}
        onClose={() => setArchiveConfirm(null)}
        title="Archive category?"
        description={
          archiveConfirm
            ? archiveConfirm.productCount > 0
              ? `${archiveConfirm.productCount} product(s) currently use "${archiveConfirm.category.name}". Archiving hides the category from customers but keeps those products linked to it — you can restore it anytime.`
              : `"${archiveConfirm?.category.name}" has no products yet.`
            : undefined
        }
      >
        <div className="flex justify-end gap-2">
          <Button type="button" variant="outline" onClick={() => setArchiveConfirm(null)}>
            Cancel
          </Button>
          <Button type="button" variant="destructive" loading={archiving} onClick={confirmArchive}>
            Archive
          </Button>
        </div>
      </Dialog>
    </div>
  )
}
