import { Clock, Mail, MapPin, Navigation, Phone } from 'lucide-react'
import { WhatsAppButton } from '@/components/store/WhatsAppButton'
import { Alert } from '@/components/ui/alert'
import { Skeleton } from '@/components/ui/skeleton'
import { useStoreSettings } from '@/hooks/useStoreSettings'
import { directionsUrl } from '@/lib/storeSettings'
import { normalizePhone } from '@/lib/whatsapp'

export function ContactRoute() {
  const { settings, status } = useStoreSettings()
  const directions = directionsUrl(settings)
  const phone = settings.phone || settings.whatsapp
  const phoneDigits = normalizePhone(phone)

  if (status === 'loading') return <Skeleton className="h-96 rounded-xl" />

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">Contact and visit us</h1>
        <p className="text-sm text-muted-foreground">Message us, call, or come and see samples at the shop.</p>
      </div>

      {!phoneDigits && !settings.address ? (
        <Alert variant={status === 'error' ? 'error' : 'info'}>
          {status === 'error'
            ? 'We could not load the contact details. Check your connection and try again.'
            : 'Our contact details are being added. Please check back soon.'}
        </Alert>
      ) : (
        <div className="grid gap-6 lg:grid-cols-[360px_1fr]">
          <div className="space-y-5">
            <WhatsAppButton
              message="Hello Shree Creation, I have a question."
              label="Message on WhatsApp"
              className="w-full"
            />
            <ul className="space-y-1 text-base">
              {phoneDigits && (
                <li>
                  <a href={`tel:+${phoneDigits}`} className="flex min-h-11 items-center gap-3 hover:text-primary">
                    <Phone className="h-5 w-5 shrink-0 text-primary" /> {phone}
                  </a>
                </li>
              )}
              {settings.email && (
                <li>
                  <a href={`mailto:${settings.email}`} className="flex min-h-11 items-center gap-3 break-all hover:text-primary">
                    <Mail className="h-5 w-5 shrink-0 text-primary" /> {settings.email}
                  </a>
                </li>
              )}
              {settings.hours && (
                <li className="flex gap-3 py-2.5">
                  <Clock className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span className="whitespace-pre-line">{settings.hours}</span>
                </li>
              )}
              {settings.address && (
                <li className="flex gap-3 py-2.5">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
                  <span className="whitespace-pre-line">{settings.address}</span>
                </li>
              )}
            </ul>
            {directions && (
              <a
                href={directions}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-lg border border-border px-5 font-medium hover:bg-muted"
              >
                <Navigation className="h-5 w-5" /> Get directions
              </a>
            )}
          </div>
          {settings.address && (
            <iframe
              title="Map showing the Shree Creation shop"
              src={`https://www.google.com/maps?q=${encodeURIComponent(settings.address)}&output=embed`}
              className="h-80 w-full rounded-xl border border-border lg:h-full lg:min-h-96"
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
            />
          )}
        </div>
      )}
    </div>
  )
}
