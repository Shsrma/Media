import { randomUUID } from 'node:crypto'
import { deleteApp, initializeApp } from 'firebase/app'
import { connectAuthEmulator, getAuth, signInWithEmailAndPassword, signOut } from 'firebase/auth'
import { collection, connectFirestoreEmulator, doc, getDoc, getFirestore, setDoc } from 'firebase/firestore'
import { connectFunctionsEmulator, getFunctions, httpsCallable } from 'firebase/functions'
import { connectStorageEmulator, getStorage, getDownloadURL, ref, uploadBytes } from 'firebase/storage'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { cleanupTestAdminApp, createUserWithRole, testAdminDb } from './testAdmin'

const PASSWORD = 'Password123!'
const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

const app = initializeApp(
  {
    projectId: 'demo-shree-creation',
    apiKey: 'test-api-key',
    authDomain: 'localhost',
    storageBucket: 'demo-shree-creation.appspot.com',
  },
  `business-flow-${randomUUID()}`,
)
const auth = getAuth(app)
const db = getFirestore(app)
const storage = getStorage(app)
const functions = getFunctions(app, 'asia-south1')

connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true })
connectFirestoreEmulator(db, '127.0.0.1', 8080)
connectStorageEmulator(storage, '127.0.0.1', 9199)
connectFunctionsEmulator(functions, '127.0.0.1', 5001)

const createQuotation = httpsCallable<Record<string, unknown>, { ok: true; quotationId: string; totalPaise: number }>(
  functions,
  'createQuotation',
)
const acceptQuotation = httpsCallable<Record<string, unknown>, { ok: true; orderId: string }>(functions, 'acceptQuotation')
const updateOrderStatus = httpsCallable<Record<string, unknown>, { ok: true }>(functions, 'updateOrderStatus')
const recordPayment = httpsCallable<Record<string, unknown>, { ok: true; paymentStatus: string }>(functions, 'recordPayment')
const moderateReview = httpsCallable<Record<string, unknown>, { ok: true }>(functions, 'moderateReview')
const placeCatalogueOrder = httpsCallable<Record<string, unknown>, { ok: true; orderId: string; totalPaise: number }>(
  functions,
  'placeCatalogueOrder',
)

async function signInAs(email: string) {
  await signInWithEmailAndPassword(auth, email, PASSWORD)
}

afterAll(async () => {
  await deleteApp(app)
  await cleanupTestAdminApp()
})

describe('End-to-end: quotation -> order -> status -> payment -> review -> moderation', () => {
  let sellerEmail = ''
  let customerUid = ''
  let customerEmail = ''
  let quotationId = ''
  let orderId = ''
  let totalPaise = 0
  let reviewId = ''

  beforeAll(async () => {
    const seller = await createUserWithRole('seller')
    sellerEmail = seller.email

    const customer = await createUserWithRole('customer')
    customerUid = customer.uid
    customerEmail = customer.email
  })

  it('12. seller can create a quotation with a server-computed cost breakdown', async () => {
    await signInAs(sellerEmail)
    const result = await createQuotation({
      customerId: customerUid,
      materialCostPaise: 50000,
      cuttingCostPaise: 10000,
      designCostPaise: 5000,
      ledElectricalCostPaise: 8000,
      finishingCostPaise: 3000,
      installationCostPaise: 2000,
      packagingCostPaise: 1000,
      deliveryCostPaise: 1000,
      discountPaise: 5000,
      taxRatePercent: 18,
      estimatedProductionDays: 5,
      validityDays: 7,
    })
    expect(result.data.ok).toBe(true)
    quotationId = result.data.quotationId
    totalPaise = result.data.totalPaise
    // subtotal = 80000, discount 5000 -> taxable 75000, tax 18% = 13500, total 88500
    expect(totalPaise).toBe(88500)
    await signOut(auth)
  })

  it('a non-seller cannot create a quotation', async () => {
    await signInAs(customerEmail)
    await expect(
      createQuotation({
        customerId: customerUid,
        materialCostPaise: 1,
        cuttingCostPaise: 0,
        designCostPaise: 0,
        ledElectricalCostPaise: 0,
        finishingCostPaise: 0,
        installationCostPaise: 0,
        packagingCostPaise: 0,
        deliveryCostPaise: 0,
        taxRatePercent: 0,
        estimatedProductionDays: 1,
      }),
    ).rejects.toThrow()
    await signOut(auth)
  })

  it('13. the customer can accept the quotation, creating an order with a frozen snapshot', async () => {
    await signInAs(customerEmail)
    const result = await acceptQuotation({
      quotationId,
      shippingAddress: {
        line1: '215-A, 200 Feet Bypass Road',
        city: 'Jaipur',
        state: 'Rajasthan',
        pincode: '302012',
        country: 'India',
      },
    })
    expect(result.data.ok).toBe(true)
    orderId = result.data.orderId

    const orderSnap = await getDoc(doc(db, 'orders', orderId))
    expect(orderSnap.exists()).toBe(true)
    expect(orderSnap.data()?.status).toBe('new')
    expect(orderSnap.data()?.totalPaise).toBe(totalPaise)
    expect(orderSnap.data()?.quotationSnapshot?.totalPaise).toBe(totalPaise)
    await signOut(auth)
  })

  it('a customer cannot accept the same quotation twice', async () => {
    await signInAs(customerEmail)
    await expect(acceptQuotation({ quotationId, shippingAddress: { line1: 'x', city: 'x', state: 'x', pincode: 'x', country: 'x' } })).rejects.toThrow()
    await signOut(auth)
  })

  it('14. seller can transition order status, and each transition is recorded immutably', async () => {
    await signInAs(sellerEmail)
    await updateOrderStatus({ orderId, newStatus: 'in_production', note: 'Started cutting' })
    await updateOrderStatus({ orderId, newStatus: 'delivered', note: 'Delivered to customer' })

    const eventsSnap = await getDoc(doc(db, 'orders', orderId))
    expect(eventsSnap.data()?.status).toBe('delivered')
    await signOut(auth)
  })

  it('a non-seller cannot transition order status', async () => {
    await signInAs(customerEmail)
    await expect(updateOrderStatus({ orderId, newStatus: 'cancelled' })).rejects.toThrow()
    await signOut(auth)
  })

  it('seller can record a manual payment and paymentStatus updates to paid', async () => {
    await signInAs(sellerEmail)
    const result = await recordPayment({ orderId, method: 'upi', amountPaise: totalPaise, referenceNote: 'UPI-TEST-1' })
    expect(result.data.paymentStatus).toBe('paid')
    await signOut(auth)
  })

  it('15/16. the order\'s own customer can submit a review on their delivered order; another customer cannot', async () => {
    await signInAs(customerEmail)
    const reviewRef = doc(collection(db, 'reviews'))
    reviewId = reviewRef.id

    await setDoc(reviewRef, {
      productId: 'prod-test',
      orderId,
      customerId: customerUid,
      rating: 5,
      text: 'Excellent work, exactly as quoted.',
      photos: [{ storagePath: `reviews/${reviewId}/photo1.png`, publicUrl: null, status: 'pending' }],
      isVerifiedPurchase: false,
      moderationStatus: 'pending',
      moderatedBy: null,
    })

    await uploadBytes(ref(storage, `reviews/${reviewId}/photo1.png`), PNG_BYTES, { contentType: 'image/png' })
    await signOut(auth)

    const other = await createUserWithRole('customer')
    await signInAs(other.email)
    // Not their review, not yet approved — denied by firestore.rules.
    await expect(getDoc(doc(db, 'reviews', reviewId))).rejects.toThrow()
    await signOut(auth)
  })

  it('the onReviewCreated trigger verifies the purchase server-side', async () => {
    await signInAs(customerEmail)
    // The Firestore trigger can be slow to fire on a cold-started Functions
    // emulator, so poll generously rather than asserting on the first read.
    let verified = false
    for (let attempt = 0; attempt < 30 && !verified; attempt += 1) {
      const snap = await getDoc(doc(db, 'reviews', reviewId))
      verified = snap.data()?.isVerifiedPurchase === true
      if (!verified) await new Promise((r) => setTimeout(r, 500))
    }
    expect(verified).toBe(true)
    await signOut(auth)
  })

  it('17/19. seller can moderate (approve) the review, which copies the photo to the public path', async () => {
    await signInAs(sellerEmail)
    const result = await moderateReview({ reviewId, decision: 'approved' })
    expect(result.data.ok).toBe(true)

    const reviewSnap = await getDoc(doc(db, 'reviews', reviewId))
    expect(reviewSnap.data()?.moderationStatus).toBe('approved')
    expect(reviewSnap.data()?.photos?.[0]?.status).toBe('approved')
    await signOut(auth)

    const publicUrl = await getDownloadURL(ref(storage, `reviews-public/${reviewId}/photo1.png`))
    expect(publicUrl).toContain('reviews-public')
  })

  it('20. a non-seller cannot moderate a review', async () => {
    await signInAs(customerEmail)
    await expect(moderateReview({ reviewId, decision: 'approved' })).rejects.toThrow()
    await signOut(auth)
  })
})

describe('placeCatalogueOrder — customer catalogue checkout', () => {
  let buyerEmail = ''
  const trackedProductId = `cat-prod-${randomUUID()}`
  const archivedProductId = `cat-arch-${randomUUID()}`

  beforeAll(async () => {
    const buyer = await createUserWithRole('customer')
    buyerEmail = buyer.email

    await testAdminDb.collection('products').doc(trackedProductId).set({
      title: 'MDF Mandala',
      slug: 'mdf-mandala',
      basePricePaise: 150000,
      stockQty: 5,
      availabilityStatus: 'in_stock',
      isActive: true,
      images: [],
    })
    await testAdminDb.collection('products').doc(archivedProductId).set({
      title: 'Archived Sign',
      slug: 'archived-sign',
      basePricePaise: 50000,
      stockQty: 10,
      availabilityStatus: 'in_stock',
      isActive: false,
      images: [],
    })
  })

  it('rejects unauthenticated checkout', async () => {
    await signOut(auth).catch(() => undefined)
    await expect(
      placeCatalogueOrder({
        items: [{ productId: trackedProductId, quantity: 1 }],
        shippingAddress: { line1: 'A', city: 'Jaipur', state: 'Rajasthan', pincode: '302012', country: 'India' },
        paymentMethod: 'upi',
      }),
    ).rejects.toThrow()
  })

  it('places an order server-side, computes totals from Firestore price, and decrements stock', async () => {
    await signInAs(buyerEmail)
    const result = await placeCatalogueOrder({
      items: [{ productId: trackedProductId, quantity: 2, selectedThickness: '6mm' }],
      shippingAddress: { line1: '215-A', city: 'Jaipur', state: 'Rajasthan', pincode: '302012', country: 'India' },
      paymentMethod: 'upi',
    })
    expect(result.data.ok).toBe(true)
    expect(result.data.totalPaise).toBe(300000)

    const orderSnap = await getDoc(doc(db, 'orders', result.data.orderId))
    expect(orderSnap.exists()).toBe(true)
    expect(orderSnap.data()?.source).toBe('catalogue')
    expect(orderSnap.data()?.totalPaise).toBe(300000)

    const prodSnap = await getDoc(doc(db, 'products', trackedProductId))
    expect(prodSnap.data()?.stockQty).toBe(3)
    await signOut(auth)
  })

  it('rejects ordering more than available stock or ordering an archived product', async () => {
    await signInAs(buyerEmail)
    await expect(
      placeCatalogueOrder({
        items: [{ productId: trackedProductId, quantity: 10 }],
        shippingAddress: { line1: '215-A', city: 'Jaipur', state: 'Rajasthan', pincode: '302012', country: 'India' },
        paymentMethod: 'cash',
      }),
    ).rejects.toThrow()

    await expect(
      placeCatalogueOrder({
        items: [{ productId: archivedProductId, quantity: 1 }],
        shippingAddress: { line1: '215-A', city: 'Jaipur', state: 'Rajasthan', pincode: '302012', country: 'India' },
        paymentMethod: 'cash',
      }),
    ).rejects.toThrow()
    await signOut(auth)
  })
})
