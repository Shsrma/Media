import {
  type User,
  type UserCredential,
  AuthErrorCodes,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  onIdTokenChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from 'firebase/auth'
import { setDoc } from 'firebase/firestore'
import { auth } from '@/lib/firebase'
import { serverTimestamp, userDoc } from '@/lib/firebase-firestore'
import type { AppAuthError, Role, UserProfile } from '@/types/auth'

export interface RegisterInput {
  name: string
  email: string
  password: string
  phone?: string
}

/** E.164-ish check: "+" followed by 8-15 digits. Good enough without OTP verification. */
const PHONE_REGEX = /^\+[1-9]\d{7,14}$/

export function isValidPhone(phone: string): boolean {
  return PHONE_REGEX.test(phone)
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  [AuthErrorCodes.EMAIL_EXISTS]: 'An account with this email already exists.',
  [AuthErrorCodes.INVALID_EMAIL]: 'That email address looks invalid.',
  [AuthErrorCodes.INVALID_PASSWORD]: 'Incorrect email or password.',
  [AuthErrorCodes.USER_DELETED]: 'Incorrect email or password.',
  [AuthErrorCodes.WEAK_PASSWORD]: 'Password must be at least 6 characters.',
  [AuthErrorCodes.TOO_MANY_ATTEMPTS_TRY_LATER]: 'Too many attempts — please wait a moment and try again.',
  'auth/invalid-credential': 'Incorrect email or password.',
  'auth/network-request-failed': 'Network error — check your connection and try again.',
}

function toAppAuthError(error: unknown): AppAuthError {
  const code = typeof error === 'object' && error !== null && 'code' in error ? String((error as { code: unknown }).code) : 'unknown'
  const message = AUTH_ERROR_MESSAGES[code] ?? 'Something went wrong. Please try again.'
  return { code, message }
}

/** Creates the Firestore users/{uid} profile doc for a freshly-registered account. */
async function createUserProfileDoc(uid: string, input: RegisterInput): Promise<void> {
  const profile: Omit<UserProfile, 'createdAt' | 'updatedAt'> & {
    createdAt: ReturnType<typeof serverTimestamp>
    updatedAt: ReturnType<typeof serverTimestamp>
  } = {
    uid,
    name: input.name,
    email: input.email,
    phone: input.phone ?? null,
    roleDisplay: 'customer' satisfies Role,
    defaultAddress: null,
    fcmTokens: [],
    isActive: true,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  }
  await setDoc(userDoc(uid), profile as unknown as UserProfile)
}

export async function registerWithEmail(input: RegisterInput): Promise<UserCredential> {
  if (input.phone && !isValidPhone(input.phone)) {
    throw { code: 'app/invalid-phone', message: 'Enter phone in international format, e.g. +919549004444.' } satisfies AppAuthError
  }

  try {
    const credential = await createUserWithEmailAndPassword(auth, input.email, input.password)
    await updateProfile(credential.user, { displayName: input.name })
    await createUserProfileDoc(credential.user.uid, input)
    await sendEmailVerification(credential.user)
    return credential
  } catch (error) {
    throw toAppAuthError(error)
  }
}

export async function loginWithEmail(email: string, password: string): Promise<UserCredential> {
  try {
    return await signInWithEmailAndPassword(auth, email, password)
  } catch (error) {
    throw toAppAuthError(error)
  }
}

export async function logout(): Promise<void> {
  await signOut(auth)
}

export async function sendResetPasswordEmail(email: string): Promise<void> {
  try {
    await sendPasswordResetEmail(auth, email)
  } catch (error) {
    throw toAppAuthError(error)
  }
}

export async function resendVerificationEmail(): Promise<void> {
  if (!auth.currentUser) {
    throw { code: 'app/not-signed-in', message: 'Sign in first.' } satisfies AppAuthError
  }
  try {
    await sendEmailVerification(auth.currentUser)
  } catch (error) {
    throw toAppAuthError(error)
  }
}

/**
 * Resolves the trusted role claim for the current user. Forces an ID token
 * refresh so a just-changed role (e.g. right after bootstrapInitialAdmin)
 * is reflected immediately rather than waiting for the ~1hr natural
 * refresh cycle.
 */
export async function getCurrentRole(user: User, forceRefresh = false): Promise<Role | null> {
  const tokenResult = await user.getIdTokenResult(forceRefresh)
  const role = tokenResult.claims.role
  return role === 'customer' || role === 'seller' || role === 'superAdmin' ? role : null
}

export function subscribeToAuthState(callback: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, callback)
}

export function subscribeToIdTokenChanges(callback: (user: User | null) => void): () => void {
  return onIdTokenChanged(auth, callback)
}
