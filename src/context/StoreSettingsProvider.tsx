import { useEffect, useState, type ReactNode } from 'react'
import { StoreSettingsContext } from '@/context/store-settings-context'
import { listenToStoreSettings } from '@/lib/repositories/settings'
import { EMPTY_STORE_SETTINGS, type StoreSettings } from '@/lib/storeSettings'

export function StoreSettingsProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<{ settings: StoreSettings; status: 'loading' | 'ready' | 'error' }>({
    settings: EMPTY_STORE_SETTINGS,
    status: 'loading',
  })
  useEffect(
    () =>
      listenToStoreSettings(
        (settings) => setValue({ settings, status: 'ready' }),
        () => setValue((prev) => ({ ...prev, status: 'error' })),
      ),
    [],
  )
  return <StoreSettingsContext.Provider value={value}>{children}</StoreSettingsContext.Provider>
}
