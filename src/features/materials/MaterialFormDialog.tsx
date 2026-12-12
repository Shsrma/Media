import { useState } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Select } from '@/components/ui/select'
import { Label } from '@/components/ui/label'
import { useToast } from '@/hooks/useToast'
import { createMaterial, updateMaterial } from '@/lib/repositories/materials'
import { validateMaterialForm, type MaterialFormErrors } from '@/lib/validation/materialValidation'
import type { MaterialDoc } from '@/types/firestore'

interface MaterialFormDialogProps {
  open: boolean
  onClose: () => void
  onSaved: () => void
  material?: MaterialDoc & { id: string }
}

/** See CategoryFormDialog for why the form fields are a keyed inner component rather than reset via effect. */
export function MaterialFormDialog({ open, onClose, onSaved, material }: MaterialFormDialogProps) {
  return (
    <Dialog open={open} onClose={onClose} title={material ? 'Edit material' : 'New material'}>
      {open && <MaterialFormFields key={material?.id ?? 'new'} material={material} onClose={onClose} onSaved={onSaved} />}
    </Dialog>
  )
}

function MaterialFormFields({
  material,
  onClose,
  onSaved,
}: {
  material?: MaterialDoc & { id: string }
  onClose: () => void
  onSaved: () => void
}) {
  const [name, setName] = useState(material?.name ?? '')
  const [description, setDescription] = useState(material?.description ?? '')
  const [unit, setUnit] = useState<MaterialDoc['unit']>(material?.unit ?? 'sheet')
  const [thicknesses, setThicknesses] = useState((material?.thicknesses ?? []).join(', '))
  const [costRupees, setCostRupees] = useState(material ? (material.costPerUnitPaise / 100).toString() : '')
  const [internalNotes, setInternalNotes] = useState(material?.internalNotes ?? '')
  const [errors, setErrors] = useState<MaterialFormErrors>({})
  const [saving, setSaving] = useState(false)
  const { showToast } = useToast()

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const costPerUnitPaise = costRupees ? Math.round(Number(costRupees) * 100) : null
    const validation = validateMaterialForm({ name, unit, costPerUnitPaise })
    setErrors(validation)
    if (Object.keys(validation).length > 0) return

    setSaving(true)
    try {
      const thicknessList = thicknesses
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean)

      if (material) {
        await updateMaterial(material.id, {
          name,
          description,
          unit,
          thicknesses: thicknessList,
          costPerUnitPaise: costPerUnitPaise!,
          internalNotes,
        })
      } else {
        await createMaterial({
          name,
          description,
          unit,
          thicknesses: thicknessList,
          costPerUnitPaise: costPerUnitPaise!,
          internalNotes,
          isActive: true,
        })
      }
      showToast({ variant: 'success', title: material ? 'Material updated.' : 'Material added.' })
      onSaved()
      onClose()
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not save material',
        description: error instanceof Error ? error.message : 'Unknown error.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <Label htmlFor="mat-name">Name</Label>
        <Input
          id="mat-name"
          placeholder="e.g. Acrylic, MDF, Sunboard"
          value={name}
          aria-invalid={Boolean(errors.name)}
          aria-describedby={errors.name ? 'mat-name-error' : undefined}
          onChange={(e) => setName(e.target.value)}
        />
        {errors.name && (
          <p id="mat-name-error" className="mt-1 text-xs text-red-500">
            {errors.name}
          </p>
        )}
      </div>
      <div>
        <Label htmlFor="mat-desc">Description</Label>
        <Textarea id="mat-desc" value={description} onChange={(e) => setDescription(e.target.value)} />
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <Label htmlFor="mat-unit">Unit</Label>
          <Select
            id="mat-unit"
            value={unit}
            aria-invalid={Boolean(errors.unit)}
            aria-describedby={errors.unit ? 'mat-unit-error' : undefined}
            onChange={(e) => setUnit(e.target.value as MaterialDoc['unit'])}
          >
            <option value="sheet">Sheet</option>
            <option value="sqft">Sq. ft</option>
            <option value="piece">Piece</option>
          </Select>
          {errors.unit && (
            <p id="mat-unit-error" className="mt-1 text-xs text-red-500">
              {errors.unit}
            </p>
          )}
        </div>
        <div>
          <Label htmlFor="mat-cost">Cost per unit (₹)</Label>
          <Input
            id="mat-cost"
            type="number"
            min="0"
            step="0.01"
            value={costRupees}
            aria-invalid={Boolean(errors.costPerUnitPaise)}
            aria-describedby={errors.costPerUnitPaise ? 'mat-cost-error' : undefined}
            onChange={(e) => setCostRupees(e.target.value)}
          />
          {errors.costPerUnitPaise && (
            <p id="mat-cost-error" className="mt-1 text-xs text-red-500">
              {errors.costPerUnitPaise}
            </p>
          )}
        </div>
      </div>
      <div>
        <Label htmlFor="mat-thickness">Available thicknesses (comma separated)</Label>
        <Input id="mat-thickness" placeholder="3mm, 5mm, 6mm, 9mm" value={thicknesses} onChange={(e) => setThicknesses(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="mat-notes">Internal notes (seller-only, never shown to customers)</Label>
        <Textarea id="mat-notes" value={internalNotes} onChange={(e) => setInternalNotes(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2 pt-2">
        <Button type="button" variant="outline" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" loading={saving}>
          {material ? 'Save changes' : 'Add material'}
        </Button>
      </div>
    </form>
  )
}
