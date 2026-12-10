import { assertFails, assertSucceeds, type RulesTestEnvironment } from '@firebase/rules-unit-testing'
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest'
import { buildTestEnv } from './testEnv'

let testEnv: RulesTestEnvironment

beforeAll(async () => {
  testEnv = await buildTestEnv()
})

afterAll(async () => {
  await testEnv.cleanup()
})

beforeEach(async () => {
  await testEnv.clearFirestore()

  await testEnv.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore()

    await db.collection('users').doc('customerA').set({
      uid: 'customerA',
      roleDisplay: 'customer',
      name: 'Customer A',
    })
    await db.collection('users').doc('customerB').set({
      uid: 'customerB',
      roleDisplay: 'customer',
      name: 'Customer B',
    })

    await db.collection('products').doc('prod1').set({
      title: 'Acrylic Nameplate',
      basePricePaise: 50000,
      isActive: true,
    })

    await db.collection('orders').doc('orderA').set({
      customerId: 'customerA',
      status: 'delivered',
      totalPaise: 100000,
    })

    await db.collection('customRequests').doc('reqA').set({
      customerId: 'customerA',
      status: 'submitted',
      title: 'Custom LED sign',
    })

    await db.collection('quotations').doc('quoteA').set({
      customerId: 'customerA',
      sellerId: 'sellerA',
      status: 'sent',
      totalPaise: 100000,
    })

    await db
      .collection('orders')
      .doc('orderA')
      .collection('orderEvents')
      .doc('eventA')
      .set({ type: 'status_change', actorId: 'sellerA', fromStatus: null, toStatus: 'new' })
  })
})

describe('users/{uid}', () => {
  it('2. customer can read their own profile', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(customerA.collection('users').doc('customerA').get())
  })

  it('3. customer cannot read another customer\'s profile', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('users').doc('customerB').get())
  })

  it('4. customer cannot change their own role (roleDisplay) via Firestore', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA.collection('users').doc('customerA').update({ roleDisplay: 'superAdmin' }),
    )
  })
})

describe('customRequests/{id} — private customer attachments', () => {
  it('1. unauthenticated user cannot read a private custom request', async () => {
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertFails(guest.collection('customRequests').doc('reqA').get())
  })

  it('owner can read their own custom request', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(customerA.collection('customRequests').doc('reqA').get())
  })

  it('another customer cannot read someone else\'s custom request', async () => {
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).firestore()
    await assertFails(customerB.collection('customRequests').doc('reqA').get())
  })
})

describe('products/{id} — seller-managed catalogue', () => {
  it('5. customer cannot edit a product price', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('products').doc('prod1').update({ basePricePaise: 1 }))
  })

  it('7. customer cannot create a new product', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA.collection('products').doc('prod2').set({ title: 'Fake', basePricePaise: 1, isActive: true }),
    )
  })

  it('9. authorized seller can edit a product price', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(seller.collection('products').doc('prod1').update({ basePricePaise: 60000 }))
  })

  it('guest can read an active product', async () => {
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(guest.collection('products').doc('prod1').get())
  })
})

describe('orders/{id} — protected from client writes', () => {
  it('6. a customer cannot read another customer\'s order', async () => {
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).firestore()
    await assertFails(customerB.collection('orders').doc('orderA').get())
  })

  it('owner can read their own order', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(customerA.collection('orders').doc('orderA').get())
  })

  it('no client — not even the owner — can directly write an order', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('orders').doc('orderA').update({ totalPaise: 1 }))
  })

  it('9. authorized seller can read any order', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(seller.collection('orders').doc('orderA').get())
  })
})

describe('auditLogs — never client-writable or client-readable', () => {
  it('super admin cannot read auditLogs directly', async () => {
    const admin = testEnv.authenticatedContext('adminA', { role: 'superAdmin' }).firestore()
    await assertFails(admin.collection('auditLogs').doc('log1').get())
  })

  it('no client can write auditLogs', async () => {
    const admin = testEnv.authenticatedContext('adminA', { role: 'superAdmin' }).firestore()
    await assertFails(
      admin.collection('auditLogs').doc('log1').set({ action: 'forged', actorId: 'adminA' }),
    )
  })
})

describe('settings/bootstrap — internal flag', () => {
  it('no client, including super admin, can read the bootstrap flag', async () => {
    const admin = testEnv.authenticatedContext('adminA', { role: 'superAdmin' }).firestore()
    await assertFails(admin.collection('settings').doc('bootstrap').get())
  })
})

describe('quotations/{id} — seller-authored, customer cannot forge acceptance or totals', () => {
  it('11. an authorized seller can create a quotation', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(
      seller
        .collection('quotations')
        .doc('quoteB')
        .set({ customerId: 'customerA', sellerId: 'sellerA', status: 'draft', totalPaise: 50000 }),
    )
  })

  it('9. customer cannot modify a quotation total', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('quotations').doc('quoteA').update({ totalPaise: 1 }))
  })

  it('13. customer cannot directly set a quotation to accepted (must go through acceptQuotation)', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('quotations').doc('quoteA').update({ status: 'accepted' }))
  })

  it('customer can directly reject a quotation sent to them', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(customerA.collection('quotations').doc('quoteA').update({ status: 'rejected' }))
  })

  it('10. customer cannot assign themselves seller privileges via a quotation write', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA
        .collection('quotations')
        .doc('quoteC')
        .set({ customerId: 'customerA', sellerId: 'customerA', status: 'sent', totalPaise: 1 }),
    )
  })
})

describe('orders/{orderId}/orderEvents/{eventId} — immutable status history', () => {
  it('14. no client can update an existing order event', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertFails(
      seller.collection('orders').doc('orderA').collection('orderEvents').doc('eventA').update({ toStatus: 'tampered' }),
    )
  })

  it('14. no client can delete an existing order event', async () => {
    const admin = testEnv.authenticatedContext('adminA', { role: 'superAdmin' }).firestore()
    await assertFails(admin.collection('orders').doc('orderA').collection('orderEvents').doc('eventA').delete())
  })

  it('a customer cannot create their own order event entry', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA
        .collection('orders')
        .doc('orderA')
        .collection('orderEvents')
        .doc('fake')
        .set({ type: 'note', actorId: 'customerA' }),
    )
  })

  it('the order owner can read their own event history', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(
      customerA.collection('orders').doc('orderA').collection('orderEvents').doc('eventA').get(),
    )
  })
})

describe('reviews/{id} — purchase-gated creation, moderation-gated visibility', () => {
  it('15/18. customer can submit a review for their own delivered order', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(
      customerA.collection('reviews').doc('reviewA').set({
        productId: 'prod1',
        orderId: 'orderA',
        customerId: 'customerA',
        rating: 5,
        text: 'Great quality',
        moderationStatus: 'pending',
        isVerifiedPurchase: false,
      }),
    )
  })

  it('a customer cannot review an order that is not theirs', async () => {
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).firestore()
    await assertFails(
      customerB.collection('reviews').doc('reviewX').set({
        productId: 'prod1',
        orderId: 'orderA',
        customerId: 'customerB',
        rating: 5,
        text: 'Not mine',
        moderationStatus: 'pending',
        isVerifiedPurchase: false,
      }),
    )
  })

  it('a customer cannot self-approve their own review', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await customerA.collection('reviews').doc('reviewA').set({
      productId: 'prod1',
      orderId: 'orderA',
      customerId: 'customerA',
      rating: 5,
      text: 'Great',
      moderationStatus: 'pending',
      isVerifiedPurchase: false,
    })
    await assertFails(
      customerA.collection('reviews').doc('reviewA').update({ moderationStatus: 'approved' }),
    )
  })

  it('18. public (unauthenticated) cannot read a pending review', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('reviews').doc('reviewPending').set({
        productId: 'prod1',
        customerId: 'customerA',
        orderId: 'orderA',
        moderationStatus: 'pending',
      })
    })
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertFails(guest.collection('reviews').doc('reviewPending').get())
  })

  it('19. public (unauthenticated) can read an approved review', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('reviews').doc('reviewApproved').set({
        productId: 'prod1',
        customerId: 'customerA',
        orderId: 'orderA',
        moderationStatus: 'approved',
      })
    })
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(guest.collection('reviews').doc('reviewApproved').get())
  })

  it('20. no client can modify moderationStatus to approved on another seller\'s behalf without the seller role', async () => {
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).firestore()
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('reviews').doc('reviewA').set({
        productId: 'prod1',
        customerId: 'customerA',
        orderId: 'orderA',
        moderationStatus: 'pending',
      })
    })
    await assertFails(customerB.collection('reviews').doc('reviewA').update({ moderationStatus: 'approved' }))
  })
})
