import { createContext } from 'react'
import { EMPTY_STORE_SETTINGS, type StoreSettings } from '@/lib/storeSettings'

export const StoreSettingsContext = createContext<{ settings: StoreSettings; status: 'loading' | 'ready' | 'error' }>({
  settings: EMPTY_STORE_SETTINGS,
  status: 'loading',
})
