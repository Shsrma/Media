import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { connectFirestoreEmulator, doc, getDoc, getFirestore } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { cleanupTestAdminApp, createUserWithRole, testAdminDb } from './testAdmin'

const PASSWORD = 'Password123!'

const app = initializeApp(
  {
    projectId: 'demo-shree-creation',
    apiKey: 'test-api-key',
    authDomain: 'localhost',
  },
  `custom-request-status-${randomUUID()}`,
)
const auth = getAuth(app)
const db = getFirestore(app)
const functions = getFunctions(app, 'asia-south1')

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectFunctionsEmulator(functions, '127.0.0.1', 5001)

const updateCustomRequestStatus = httpsCallable<
  { requestId: string; newStatus: string; note?: string },
  { ok: true; previousStatus: string; newStatus: string }
>(functions, 'updateCustomRequestStatus')

async function signInAs(email: string) {
  await signInWithEmailAndPassword(auth, email, PASSWORD)
}

afterAll(async () => {
  await deleteApp(app)
  await cleanupTestAdminApp()
})

describe('updateCustomRequestStatus — the only authorized way a seller changes request status', () => {
  let sellerEmail = ''
  let customerUid = ''
  let otherCustomerEmail = ''
  let requestId = ''

  beforeAll(async () => {
    const seller = await createUserWithRole('seller')
    sellerEmail = seller.email
    const customer = await createUserWithRole('customer')
    customerUid = customer.uid
    const otherCustomer = await createUserWithRole('customer')
    otherCustomerEmail = otherCustomer.email
  })

  beforeEach(async () => {
    // Seed the custom request directly via the Admin SDK — this is test
    // fixture setup only; the real app only ever creates these via
    // createCustomRequest (the owning customer, status 'submitted').
    requestId = `req-${randomUUID()}`
    await testAdminDb.collection('customRequests').doc(requestId).set({
      customerId: customerUid,
      title: 'Custom LED sign',
      description: 'A test request',
      status: 'submitted',
      quotationId: null,
    })
    await signOut(auth).catch(() => undefined)
  })

  it('a signed-out caller is rejected', async () => {
    await expect(updateCustomRequestStatus({ requestId, newStatus: 'under_review' })).rejects.toThrow()
  })

  it('a customer (non-seller) cannot change a custom request status', async () => {
    await signInAs(otherCustomerEmail)
    await expect(updateCustomRequestStatus({ requestId, newStatus: 'under_review' })).rejects.toThrow()
    await signOut(auth)
  })

  it('rejects an invalid status value', async () => {
    await signInAs(sellerEmail)
    await expect(updateCustomRequestStatus({ requestId, newStatus: 'quoted' })).rejects.toThrow()
    await signOut(auth)
  })

  it('an authorized seller can move a request to under_review, and it is reflected in Firestore', async () => {
    await signInAs(sellerEmail)
    const result = await updateCustomRequestStatus({ requestId, newStatus: 'under_review' })
    expect(result.data).toMatchObject({ ok: true, previousStatus: 'submitted', newStatus: 'under_review' })

    const snap = await getDoc(doc(db, 'customRequests', requestId))
    expect(snap.data()?.status).toBe('under_review')
    await signOut(auth)
  })

  it('an authorized seller can reject a request, and a notification is created for the customer', async () => {
    await signInAs(sellerEmail)
    const result = await updateCustomRequestStatus({ requestId, newStatus: 'rejected', note: 'Missing dimensions' })
    expect(result.data.newStatus).toBe('rejected')
    await signOut(auth)

    const notifications = await testAdminDb
      .collection('notifications')
      .where('userId', '==', customerUid)
      .where('type', '==', 'custom_request_status_changed')
      .get()
    expect(notifications.size).toBeGreaterThan(0)
    expect(notifications.docs.some((d) => String(d.data().body).includes('Missing dimensions'))).toBe(true)
  })

  it('rejects changing a request that is already quoted or converted', async () => {
    const quotedId = `req-quoted-${randomUUID()}`
    await testAdminDb.collection('customRequests').doc(quotedId).set({
      customerId: customerUid,
      title: 'Already quoted',
      description: 'Locked',
      status: 'quoted',
      quotationId: 'quote-1',
    })
    await signInAs(sellerEmail)
    await expect(updateCustomRequestStatus({ requestId: quotedId, newStatus: 'rejected' })).rejects.toThrow()
    await expect(updateCustomRequestStatus({ requestId: 'bad/id', newStatus: 'under_review' })).rejects.toThrow()
    await signOut(auth)
  })

  it('rejects a no-op status update to the same status', async () => {
    await signInAs(sellerEmail)
    await updateCustomRequestStatus({ requestId, newStatus: 'under_review' })
    await expect(updateCustomRequestStatus({ requestId, newStatus: 'under_review' })).rejects.toThrow()
    await signOut(auth)
  })
})
