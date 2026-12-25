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
      quotationId: null,
      createdAt: new Date('2026-01-01T00:00:00Z'),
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

describe('productCosts and settings/store', () => {
  it('only sellers can read or write what an item costs to make', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    const customer = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(seller.collection('productCosts').doc('prod1').set({ costPaise: 20000 }))
    await assertSucceeds(seller.collection('productCosts').doc('prod1').get())
    await assertFails(customer.collection('productCosts').doc('prod1').get())
    await assertFails(guest.collection('productCosts').doc('prod1').get())
    await assertFails(customer.collection('productCosts').doc('prod1').set({ costPaise: 1 }))
  })

  it('visitors can read shop contact details, but only sellers can change them', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    const customer = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertSucceeds(seller.collection('settings').doc('store').set({ whatsapp: '919800000000' }))
    await assertSucceeds(guest.collection('settings').doc('store').get())
    await assertFails(customer.collection('settings').doc('store').set({ whatsapp: '910000000000' }))
    await assertFails(seller.collection('settings').doc('bootstrap').set({ completed: false }))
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

  it('owner cannot change orderId or productId on their own pending review', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await customerA.collection('reviews').doc('reviewPendingEdit').set({
      productId: 'prod1',
      orderId: 'orderA',
      customerId: 'customerA',
      rating: 4,
      text: 'Initial',
      moderationStatus: 'pending',
      isVerifiedPurchase: false,
      createdAt: 1,
    })
    await assertFails(
      customerA.collection('reviews').doc('reviewPendingEdit').update({ productId: 'other-prod' }),
    )
    await assertFails(
      customerA.collection('reviews').doc('reviewPendingEdit').update({ orderId: 'other-order' }),
    )
  })
})

describe('categories/{id} — seller-managed catalogue reference data', () => {
  it('seller can create a category', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(
      seller.collection('categories').doc('catAcrylic').set({
        name: 'Acrylic Products',
        slug: 'acrylic-products',
        description: '',
        imageUrl: '',
        parentId: null,
        sortOrder: 0,
        isActive: true,
      }),
    )
  })

  it('customer cannot create a category', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA.collection('categories').doc('catFake').set({ name: 'Fake', slug: 'fake', isActive: true }),
    )
  })

  it('customer cannot archive (write) an existing category', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('categories').doc('catMdf').set({
        name: 'MDF Products',
        slug: 'mdf-products',
        isActive: true,
        sortOrder: 1,
      })
    })
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('categories').doc('catMdf').update({ isActive: false }))
  })

  it('seller can archive and restore a category', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('categories').doc('catMdf2').set({
        name: 'MDF Products',
        slug: 'mdf-products-2',
        isActive: true,
        sortOrder: 2,
      })
    })
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(seller.collection('categories').doc('catMdf2').update({ isActive: false }))
    await assertSucceeds(seller.collection('categories').doc('catMdf2').update({ isActive: true }))
  })

  it('guest cannot read an archived category', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('categories').doc('catArchived').set({
        name: 'Archived',
        slug: 'archived',
        isActive: false,
        sortOrder: 3,
      })
    })
    const guest = testEnv.unauthenticatedContext().firestore()
    await assertFails(guest.collection('categories').doc('catArchived').get())
  })
})

describe('materials/{id} — seller/admin-only, no customer access at all', () => {
  it('seller can create a material', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(
      seller.collection('materials').doc('matAcrylic').set({
        name: 'Acrylic',
        description: '',
        unit: 'sheet',
        costPerUnitPaise: 15000,
        thicknesses: ['3mm', '5mm'],
        isActive: true,
        internalNotes: '',
      }),
    )
  })

  it('customer cannot read any material', async () => {
    await testEnv.withSecurityRulesDisabled(async (context) => {
      await context.firestore().collection('materials').doc('matMdf').set({ name: 'MDF', isActive: true })
    })
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('materials').doc('matMdf').get())
  })

  it('customer cannot create a material', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('materials').doc('matFake').set({ name: 'Fake', isActive: true }))
  })
})

describe('customRequests/{id} — status is seller/admin writable, never by another customer', () => {
  it('seller can update a custom request status', async () => {
    const seller = testEnv.authenticatedContext('sellerA', { role: 'seller' }).firestore()
    await assertSucceeds(seller.collection('customRequests').doc('reqA').update({ status: 'under_review' }))
  })

  it('a different customer cannot update someone else\'s custom request', async () => {
    const customerB = testEnv.authenticatedContext('customerB', { role: 'customer' }).firestore()
    await assertFails(customerB.collection('customRequests').doc('reqA').update({ status: 'under_review' }))
  })
})

describe('customRequests/{id} — SEC-01: the owning customer cannot self-advance their own request', () => {
  it('1. owner cannot change status to under_review directly', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('customRequests').doc('reqA').update({ status: 'under_review' }))
  })

  it('2. owner cannot change status to quoted directly', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('customRequests').doc('reqA').update({ status: 'quoted' }))
  })

  it('3. owner cannot change status to converted directly', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('customRequests').doc('reqA').update({ status: 'converted' }))
  })

  it('4. owner cannot add/replace quotationId', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('customRequests').doc('reqA').update({ quotationId: 'forged-quote' }))
  })

  it('5. owner cannot change customerId (reassign the request to themselves again is a no-op, to someone else is denied)', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(customerA.collection('customRequests').doc('reqA').update({ customerId: 'customerB' }))
  })

  it('6. owner cannot change createdAt', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA.collection('customRequests').doc('reqA').update({ createdAt: new Date('2030-01-01T00:00:00Z') }),
    )
  })

  it('owner CAN still edit legitimate content fields while submitted (title, description, materialPreference)', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertSucceeds(
      customerA.collection('customRequests').doc('reqA').update({
        title: 'Updated title',
        description: 'More detail about the design',
        materialPreference: 'Acrylic 5mm',
      }),
    )
  })

  it('owner cannot smuggle a status change alongside an otherwise-legitimate field edit', async () => {
    const customerA = testEnv.authenticatedContext('customerA', { role: 'customer' }).firestore()
    await assertFails(
      customerA.collection('customRequests').doc('reqA').update({ title: 'Sneaky edit', status: 'quoted' }),
    )
  })
})
