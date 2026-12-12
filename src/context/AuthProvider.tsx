import { useCallback, useEffect, useState, type ReactNode } from 'react'
import type { User } from 'firebase/auth'
import { getCurrentRole, subscribeToAuthState } from '@/lib/firebase-auth'
import { AuthContext } from '@/context/auth-context'
import type { Role } from '@/types/auth'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null)
  const [role, setRole] = useState<Role | null>(null)
  const [initializing, setInitializing] = useState(true)

  const refreshRole = useCallback(async () => {
    if (!user) {
      setRole(null)
      return
    }
    setRole(await getCurrentRole(user, true))
  }, [user])

  useEffect(() => {
    const unsubscribe = subscribeToAuthState(async (nextUser) => {
      setUser(nextUser)
      if (!nextUser) {
        setRole(null)
        setInitializing(false)
        return
      }
      try {
        setRole(await getCurrentRole(nextUser))
      } catch {
        setRole(null)
      } finally {
        setInitializing(false)
      }
    })
    return unsubscribe
  }, [])

  return (
    <AuthContext.Provider value={{ user, role, initializing, refreshRole }}>{children}</AuthContext.Provider>
  )
}
