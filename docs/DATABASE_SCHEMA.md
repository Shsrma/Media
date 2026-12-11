# Database Schema — Cloud Firestore

Conventions: all documents have `createdAt`/`updatedAt` (`Timestamp`, server-set).
IDs are Firestore auto-IDs unless noted. Money fields are integer **paise** to
avoid float rounding. All collections are top-level unless noted as a subcollection.

## users/{uid}
Mirrors Firebase Auth user; authoritative role lives in the Auth **custom claim**,
this field is display/query convenience only.

| Field | Type | Notes |
|---|---|---|
| uid | string | = doc id, = Auth uid |
| name | string | |
| email | string \| null | |
| phone | string \| null | E.164 |
| roleDisplay | 'customer' \| 'seller' \| 'super_admin' | **not trusted** by rules |
| defaultAddress | map \| null | { line1, line2, city, state, pincode, country } |
| fcmTokens | string[] | for push; pruned on invalid-token error |
| isActive | boolean | soft-disable by admin |
| createdAt, updatedAt | Timestamp | |

Indexes: none beyond default (looked up by uid directly).

## categories/{categoryId}
| Field | Type |
|---|---|
| name, slug | string |
| description | string |
| imageUrl | string (public Storage path) |
| parentId | string \| null (self-reference, one level deep) |
| sortOrder | number |
| isActive | boolean |

Index: `isActive asc, sortOrder asc`.

## materials/{materialId}
e.g. Acrylic, MDF, Sunboard — open-ended; the seller adds more via
`/seller/materials` with no code change (Phase 4).
| Field | Type |
|---|---|
| name | string |
| description | string | *(Phase 4)* |
| unit | string ('sheet', 'sqft', 'piece') |
| costPerUnitPaise | number |
| thicknesses | string[] | *(Phase 4)* free-form, e.g. `['3mm','5mm','6mm']` |
| isActive | boolean |
| internalNotes | string | *(Phase 4)* seller-only, never shown to customers |

## products/{productId}
| Field | Type | Notes |
|---|---|---|
| title, slug | string | |
| description | string | |
| categoryId | string | ref → categories |
| images | string[] | public Storage URLs, catalogue workflow only |
| basePricePaise | number | base price in paise |
| type | 'catalogue' \| 'custom_template' | custom_template = starting point for a custom request |
| materialsAvailable | string[] | ref list → materials |
| thicknessOptions | string[] | *(Phase 4)* free-form, e.g. `['3mm','5mm']`, independent of `materials.thicknesses` |
| dimensions | map \| null | *(Phase 4)* `{ widthCm, heightCm, depthCm, notes }` |
| customizable | boolean | allows size/text/color options at order time |
| variantOptions | map[] \| null | [{ name: 'Size', values: ['6in','8in'] }, ...] |
| stockQty | number \| null | null for made-to-order items |
| availabilityStatus | 'in_stock' \| 'made_to_order' \| 'out_of_stock' | *(Phase 4)* |
| isFeatured | boolean | *(Phase 4)* |
| ratingAvg | number | denormalized from reviews, updated by Function |
| ratingCount | number | denormalized |
| isActive | boolean | doubles as the archive/restore flag in the Phase 4 seller catalogue UI |

Indexes: `categoryId asc, isActive asc`; `isActive asc, ratingAvg desc`.

Storage: product/category images also live at `categories/{categoryId}/{file}`
(public read, seller/admin write — added in Phase 4, same shape as
`catalogue/{productId}/{file}`) so categories can carry their own image.

## inventory/{materialId or sku}
Tracks raw-material / finished-stock quantity separate from `products.stockQty`
display field (which is denormalized from here by a Function on write).
| Field | Type |
|---|---|
| refType | 'material' \| 'product' |
| refId | string |
| quantityOnHand | number |
| reorderThreshold | number |
| lastRestockedAt | Timestamp |

## customRequests/{requestId}
Workflow A — customer custom design requests.
| Field | Type | Notes |
|---|---|---|
| customerId | string | ref → users |
| title | string | |
| description | string | |
| dimensions | map | { widthCm, heightCm, depthCm, notes } |
| categoryId | string \| null | |
| materialPreference | string \| null | *(Phase 4)* free-text, e.g. "Acrylic 5mm" — not a hard ref to `materials` |
| attachments | map[] | [{ storagePath, fileName, contentType, sizeBytes, uploadedAt }] — **private**, see SECURITY_PLAN |
| status | 'submitted' \| 'under_review' \| 'quoted' \| 'converted' \| 'rejected' | *(Phase 4)* `under_review`/`rejected` are set only via the `updateCustomRequestStatus` Cloud Function from the seller UI; `quoted` is set by `createQuotation`, `converted` by the (future) acceptance flow |
| quotationId | string \| null | set once a quotation is issued |

Index: `customerId asc, createdAt desc`; `status asc, createdAt desc` (seller queue).

## quotations/{quotationId}
| Field | Type | Notes |
|---|---|---|
| customRequestId | string \| null | null if quoted directly off a catalogue product |
| customerId | string | |
| sellerId | string | who prepared it |
| lineItems | map[] | [{ description, materialId, qty, unitPricePaise, totalPaise }] |
| subtotalPaise, taxPaise, totalPaise | number | |
| validUntil | Timestamp | |
| status | 'draft' \| 'sent' \| 'accepted' \| 'rejected' \| 'revised' | |
| revisionOf | string \| null | ref → prior quotation, chains revision history |
| revisionNote | string \| null | |
| orderId | string \| null | set once accepted and converted |

Index: `customerId asc, createdAt desc`; `status asc, createdAt desc`.

## orders/{orderId}
Created from an accepted quotation or direct catalogue checkout.
| Field | Type | Notes |
|---|---|---|
| customerId | string | |
| sellerId | string \| null | assigned handler |
| source | 'catalogue' \| 'custom' | |
| quotationSnapshot | map \| null | **frozen copy** of the quotation at acceptance time |
| itemsSnapshot | map[] | **frozen copy** of product title/price/image at order time — never mutated by later catalogue edits |
| shippingAddress | map | frozen at checkout |
| subtotalPaise, shippingPaise, taxPaise, discountPaise, totalPaise | number | |
| couponCode | string \| null | |
| status | 'pending' \| 'confirmed' \| 'in_production' \| 'quality_check' \| 'packed' \| 'shipped' \| 'delivered' \| 'cancelled' \| 'returned' | |
| paymentStatus | 'unpaid' \| 'partial' \| 'paid' \| 'refunded' | derived from `payments` sum |
| designApproval | map \| null | { status: 'pending'\|'approved'\|'changes_requested', approvedAt, note } |

Index: `customerId asc, createdAt desc`; `sellerId asc, status asc, createdAt desc`; `status asc, createdAt desc`.

### orders/{orderId}/orderEvents/{eventId} (subcollection)
Append-only status history (also queryable as a top-level `orderEvents` if a
cross-order admin feed is needed — modeled as subcollection to keep per-order reads
cheap and ordered).
| Field | Type |
|---|---|
| type | 'status_change' \| 'note' \| 'proof_uploaded' \| 'revision_uploaded' \| 'progress_photo' \| 'qc_photo' \| 'packaging_photo' \| 'payment_recorded' \| 'shipment_update' |
| actorId | string | who triggered it (customer/seller/system) |
| fromStatus, toStatus | string \| null | |
| note | string \| null | |
| attachments | map[] \| null | images for production workflow (C) — ownership scoped to the order |

Index: `createdAt asc` (natural timeline order), per-order.

## payments/{paymentId}
Manual payments only in this phase.
| Field | Type |
|---|---|
| orderId | string | |
| method | 'cash' \| 'upi' \| 'bank_transfer' | |
| amountPaise | number | |
| referenceNote | string \| null | UPI txn id / bank ref, entered by seller |
| recordedBy | string | seller/admin uid |
| recordedAt | Timestamp | |

Index: `orderId asc, recordedAt asc`.

## shipments/{shipmentId}
| Field | Type |
|---|---|
| orderId | string | |
| carrier | string \| null | |
| trackingNumber | string \| null | |
| status | 'pending' \| 'dispatched' \| 'in_transit' \| 'delivered' \| 'failed' | |
| statusHistory | map[] | [{ status, note, at }] — simple embedded timeline (lower volume than orderEvents) |
| shippedAt, deliveredAt | Timestamp \| null | |

Index: `orderId asc`.

## reviews/{reviewId}
Workflow B.
| Field | Type | Notes |
|---|---|---|
| productId | string | |
| orderId | string | used to verify purchase — required, not optional |
| customerId | string | |
| rating | number (1–5) | |
| text | string | |
| photos | map[] | [{ storagePath, publicUrl: null until approved, status: 'pending'\|'approved'\|'rejected' }] |
| isVerifiedPurchase | boolean | set by Function after checking `orders` for a delivered/paid match |
| moderationStatus | 'pending' \| 'approved' \| 'rejected' | gates whether review (and photos) show publicly |
| moderatedBy | string \| null | |

Index: `productId asc, moderationStatus asc, createdAt desc`; `customerId asc, createdAt desc`.

## notifications/{notificationId}
| Field | Type |
|---|---|
| userId | string | recipient |
| channel | 'in_app' \| 'push' \| 'email' | |
| type | string | e.g. 'quotation_received', 'order_status_changed' |
| title, body | string | |
| data | map | deep-link payload (orderId, quotationId, ...) |
| readAt | Timestamp \| null | |

Index: `userId asc, readAt asc, createdAt desc` (unread-first inbox query).

## conversations/{conversationId} and conversations/{id}/messages/{messageId}
Lightweight record of WhatsApp/email touchpoints logged against a customer or
order (not a live chat system in this phase).
| Field (conversation) | Type |
|---|---|
| customerId | string |
| orderId \| null | string |
| channel | 'whatsapp' \| 'email' \| 'in_app' |
| subcollection `messages`: { direction: 'outbound'\|'inbound', body, sentAt, sentBy } | |

## settings/{singletonId}
Single-document (or few-document) store for store-wide config: delivery areas,
tax rate, business hours, WhatsApp number, feature flags. Writable only by
super_admin.

## coupons/{couponId}
| Field | Type |
|---|---|
| code | string (unique, indexed) |
| discountType | 'flat' \| 'percent' |
| discountValue | number |
| minOrderPaise | number \| null |
| validFrom, validUntil | Timestamp |
| usageLimit | number \| null |
| usedCount | number |
| isActive | boolean |

## auditLogs/{logId}
Append-only, written only by Cloud Functions (never directly by clients).
| Field | Type |
|---|---|
| actorId | string |
| actorRole | string |
| action | string, e.g. 'role_changed', 'quotation_revised', 'review_moderated' |
| targetType, targetId | string |
| before, after | map \| null — minimal diff, not full document dumps |
| createdAt | Timestamp |

Index: `actorId asc, createdAt desc`; `targetType asc, targetId asc, createdAt desc`.

## Data retention

- `auditLogs`, `orderEvents`, `payments`: retained indefinitely (financial/legal
  trail).
- Rejected `customRequests` attachments and rejected review photos: deleted from
  Storage after a configurable retention window (default 180 days) via a
  scheduled Cloud Function, once the parent document is also eligible for
  cleanup — exact window to be confirmed with the business owner before
  implementation.
- `notifications`: in-app notifications older than 90 days and already read may
  be pruned by a scheduled Function; this is a later-phase optimization, not
  implemented yet.

## Relationships summary

```
users ──┬─< customRequests ──< quotations ──< orders ──< orderEvents
        │                                        ├──< payments
        │                                        └──< shipments
        ├─< reviews >── products ──< categories
        └─< notifications
auditLogs, settings, coupons, materials, inventory — independent/reference collections
```
