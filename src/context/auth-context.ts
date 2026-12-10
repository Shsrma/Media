import { createContext } from 'react'
import type { User } from 'firebase/auth'
import type { Role } from '@/types/auth'

export interface AuthState {
  user: User | null
  role: Role | null
  initializing: boolean
  refreshRole: () => Promise<void>
}

export const AuthContext = createContext<AuthState | undefined>(undefined)
