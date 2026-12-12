import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { buildTestEnv } from './testEnv'

let testEnv: RulesTestEnvironment

const PNG_BYTES = new Uint8Array([0x89, 0x50, 0x4e, 0x47])

beforeAll(async () => {
  testEnv = await buildTestEnv()
})

afterAll(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearStorage()
  await testEnv.clearFirestore()

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()
    await db.collection('orders').doc('orderA').set({ customerId: 'customerA', status: 'delivered' })
    await db.collection('reviews').doc('reviewA').set({ customerId: 'customerA' })
  })
})

describe('custom-requests/{uid}/... — private workflow A', () => {
  it('owner can upload their own attachment', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    await assertSucceeds(
      customerA
        .ref('custom-requests/customerA/req1/sketch.png')
        .put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('owner cannot overwrite their own attachment with a disallowed content type (update must be validated like create)', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    await customerA
      .ref('custom-requests/customerA/req1/sketch.png')
      .put(PNG_BYTES, { contentType: 'image/png' } as never)
    await assertFails(
      customerA
        .ref('custom-requests/customerA/req1/sketch.png')
        .put(PNG_BYTES, { contentType: 'application/x-msdownload' } as never),
    )
  })

  it('a different customer cannot read another customer\'s attachment', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).storage()
    await customerA
      .ref('custom-requests/customerA/req1/sketch.png')
      .put(PNG_BYTES, { contentType: 'image/png' } as never)
    await assertFails(customerB.ref('custom-requests/customerA/req1/sketch.png').getDownloadURL())
  })
})

describe('catalogue/{productId}/... — public read, seller-only write', () => {
  it('8. a customer cannot upload directly to the catalogue path', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    await assertFails(
      customerA
        .ref('catalogue/prod1/hero.png')
        .put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('9. an authorized seller can upload to the catalogue path', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await assertSucceeds(
      seller.ref('catalogue/prod1/hero.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('anyone can read a catalogue image', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await seller.ref('catalogue/prod1/hero.png').put(PNG_BYTES, { contentType: 'image/png' } as never)
    const guest = testEnv.unauthenticatedContext().storage()
    await assertSucceeds(guest.ref('catalogue/prod1/hero.png').getDownloadURL())
  })
})

describe('categories/{categoryId}/... — public read, seller-only write', () => {
  it('a customer cannot upload to the category image path', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    await assertFails(
      customerA.ref('categories/cat1/hero.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('an authorized seller can upload a category image', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await assertSucceeds(
      seller.ref('categories/cat1/hero.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('anyone can read a category image', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await seller.ref('categories/cat1/hero.png').put(PNG_BYTES, { contentType: 'image/png' } as never)
    const guest = testEnv.unauthenticatedContext().storage()
    await assertSucceeds(guest.ref('categories/cat1/hero.png').getDownloadURL())
  })
})

describe('reviews-public/{reviewId}/... — only Function-written, never client-written', () => {
  it('10. no client — not even the review\'s own author or a seller — can publish a review photo directly', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()

    await assertFails(
      customerA
        .ref('reviews-public/reviewA/photo1.png')
        .put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
    await assertFails(
      seller.ref('reviews-public/reviewA/photo1.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('a pending (unapproved) review photo stays private, not public', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    await customerA
      .ref('reviews/reviewA/photo1.png')
      .put(PNG_BYTES, { contentType: 'image/png' } as never)

    const guest = testEnv.unauthenticatedContext().storage()
    await assertFails(guest.ref('reviews/reviewA/photo1.png').getDownloadURL())
  })
})

describe('orders/{orderId}/production/... — seller uploads, scoped to the order owner', () => {
  it('seller can upload a production photo', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await assertSucceeds(
      seller
        .ref('orders/orderA/production/progress1.png')
        .put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
  })

  it('the order\'s own customer can read a production photo, another customer cannot', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    await seller
      .ref('orders/orderA/production/progress1.png')
      .put(PNG_BYTES, { contentType: 'image/png' } as never)

    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).storage()

    await assertSucceeds(customerA.ref('orders/orderA/production/progress1.png').getDownloadURL())
    await assertFails(customerB.ref('orders/orderA/production/progress1.png').getDownloadURL())
  })
})

describe('orders/{orderId}/quality-control/... — same ownership scoping as production', () => {
  it('seller can upload a QC photo; customer cannot upload, but can read their own', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).storage()
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).storage()
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).storage()

    await assertSucceeds(
      seller.ref('orders/orderA/quality-control/qc1.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
    await assertFails(
      customerA.ref('orders/orderA/quality-control/qc2.png').put(PNG_BYTES, { contentType: 'image/png' } as never),
    )
    await assertSucceeds(customerA.ref('orders/orderA/quality-control/qc1.png').getDownloadURL())
    await assertFails(customerB.ref('orders/orderA/quality-control/qc1.png').getDownloadURL())
  })
})
