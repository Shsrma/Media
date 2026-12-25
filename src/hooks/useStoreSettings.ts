import { useContext } from 'react'
import { StoreSettingsContext } from '@/context/store-settings-context'

export function useStoreSettings() {
  return useContext(StoreSettingsContext)
}
