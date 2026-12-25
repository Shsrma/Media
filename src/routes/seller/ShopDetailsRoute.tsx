import { useEffect, useState, type FormEvent } from 'react'
import { Save } from 'lucide-react'
import { Alert } from '@/components/ui/alert'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Skeleton } from '@/components/ui/skeleton'
import { Textarea } from '@/components/ui/textarea'
import { useToast } from '@/hooks/useToast'
import { listenToStoreSettings, saveStoreSettings } from '@/lib/repositories/settings'
import { validateStoreSettings, type StoreSettings, type StoreSettingsErrors } from '@/lib/storeSettings'

const FIELDS: { key: keyof StoreSettings; label: string; hint?: string; type?: string; long?: boolean }[] = [
  { key: 'whatsapp', label: 'WhatsApp number', type: 'tel', hint: 'Customer orders and custom requests go to this number.' },
  { key: 'phone', label: 'Phone for calls (optional)', type: 'tel', hint: 'Leave empty to use the WhatsApp number.' },
  { key: 'email', label: 'Email (optional)', type: 'email' },
  { key: 'address', label: 'Shop address', long: true, hint: 'The map on the contact page uses this address.' },
  { key: 'mapUrl', label: 'Google Maps link (optional)', type: 'url', hint: 'In Google Maps, open your shop, tap Share, then paste the link here.' },
  { key: 'hours', label: 'Opening hours (optional)', long: true },
]

export function ShopDetailsRoute() {
  const { showToast } = useToast()
  const [form, setForm] = useState<StoreSettings | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [errors, setErrors] = useState<StoreSettingsErrors>({})
  const [saving, setSaving] = useState(false)

  useEffect(
    () =>
      // Fill the form once. Later updates must not overwrite what is being typed.
      listenToStoreSettings(
        (settings) => setForm((prev) => prev ?? settings),
        () => setLoadFailed(true),
      ),
    [],
  )

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!form) return
    const found = validateStoreSettings(form)
    setErrors(found)
    if (Object.keys(found).length > 0) return
    setSaving(true)
    try {
      const trimmed = Object.fromEntries(Object.entries(form).map(([k, v]) => [k, v.trim()])) as unknown as StoreSettings
      await saveStoreSettings(trimmed)
      showToast({ variant: 'success', title: 'Shop details saved.' })
    } catch (error) {
      showToast({
        variant: 'error',
        title: 'Could not save shop details',
        description: error instanceof Error ? error.message : 'Try again.',
      })
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold">Shop details</h1>
        <p className="text-sm text-muted-foreground">Customers see these on the contact page.</p>
      </div>
      {loadFailed && !form && <Alert variant="error">Could not load the shop details. Refresh the page to try again.</Alert>}
      {!form && !loadFailed && <Skeleton className="h-96 rounded-xl" />}
      {form && (
        <form onSubmit={handleSubmit} noValidate className="space-y-5">
          {FIELDS.map(({ key, label, hint, type, long }) => {
            const props = {
              id: `shop-${key}`,
              value: form[key],
              'aria-invalid': Boolean(errors[key]),
              'aria-describedby': errors[key] || hint ? `shop-${key}-help` : undefined,
              onChange: (e: { target: { value: string } }) => setForm({ ...form, [key]: e.target.value }),
            }
            return (
              <div key={key}>
                <Label htmlFor={props.id}>{label}</Label>
                {long ? <Textarea {...props} /> : <Input type={type} {...props} />}
                {(errors[key] || hint) && (
                  <p id={`shop-${key}-help`} className={`mt-1 text-xs ${errors[key] ? 'text-red-500' : 'text-muted-foreground'}`}>
                    {errors[key] ?? hint}
                  </p>
                )}
              </div>
            )
          })}
          <Button type="submit" size="lg" loading={saving} className="w-full sm:w-auto">
            <Save className="h-4 w-4" /> Save shop details
          </Button>
        </form>
      )}
    </div>
  )
}
