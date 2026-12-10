export type Role = 'customer' | 'seller' | 'superAdmin'

export interface Address {
  line1: string
  line2?: string
  city: string
  state: string
  pincode: string
  country: string
}

export interface UserProfile {
  uid: string
  name: string
  email: string | null
  phone: string | null
  roleDisplay: Role
  defaultAddress: Address | null
  fcmTokens: string[]
  isActive: boolean
  createdAt: unknown
  updatedAt: unknown
}

export interface AppAuthError {
  code: string
  message: string
}
