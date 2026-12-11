# Gemini Independent Review — Phase 4

**Project:** Shree Creation (Jaipur, Rajasthan, India)  
**Repository:** `E:\A\my projects\Media\Media` (branch `main`, clean working tree at commit `a5d8ba3`)  
**Review Scope:** Phase 4 seller dashboard, product/category/material catalogue management, custom-request queue/detail, `updateCustomRequestStatus` Cloud Function, Firestore/Storage rules, tests, build, and Firebase emulator safety.  
**Constraint respected:** No source files, rules, package dependencies, or Firebase configurations were modified, and no billing, deployment, or production operations were performed.

---

## 1. Executive Summary

Phase 4 delivers a substantial, well-structured foundation for the seller workspace: 7 functional route views under a shared `SellerLayout`, a custom Tailwind UI primitive kit, pure form validators with 25 passing unit tests, real Firestore `getCountFromServer` dashboard aggregates, and a server-authorized `updateCustomRequestStatus` callable Cloud Function.

However, **Phase 4 is not ready to proceed to Phase 5 without targeted fixes.** Independent code inspection uncovered several High and Medium security, data-integrity, and functional defects:

1. **Firestore security gap (`firestore.rules`)**: A customer updating their own `'submitted'` custom request is not prevented from mutating `status` (e.g., to `'quoted'` or `'converted'`) or `quotationId`.
2. **Emulator safety configuration (`tests/integration/firebase-client-init.test.ts`, `tests/integration/testAdmin.ts`, `.env.local`)**: `.env.local` binds the real production project ID (`shree-creation-2e768`), which leaks into emulator requests (confirmed in `firestore-debug.log`), and `testAdmin.ts` lacks fail-closed emulator-host assertions despite Application Default Credentials (ADC) being active on the host.
3. **Multi-image upload data loss (`ProductImageUploader.tsx`)**: A stale closure over `images` overwrites concurrently uploaded files, silently dropping images from the product while leaving orphaned objects in Storage. Removing an image in edit mode also deletes the Storage object immediately before the form is saved.
4. **Broken comma-separated inputs (`ProductForm.tsx`)**: Splitting and filtering `thicknessOptions` and `variantOptions` values on every `onChange` strips trailing commas immediately, preventing sellers from typing multiple values normally.
5. **Custom-request workflow & preview bugs (`functions/src/customRequests.ts`, `CustomRequestDetailRoute.tsx`)**: `updateCustomRequestStatus` can overwrite `'quoted'` or `'converted'` requests without a transaction; PDF attachments spin forever; and object URLs from `getPrivateFileObjectUrl` are never revoked due to a stale closure.
6. **Incomplete category image workflow (`CategoryFormDialog.tsx`)**: `categories/{categoryId}/{fileName}` was added to `storage.rules` and `storagePaths.categoryImage`, yet the category dialog has no image upload UI and hardcodes `imageUrl: ''`.

Additionally, **zero React UI tests and zero manual browser QA** have been run on the seven seller screens, and `test:rules` / `test:integration` could not be independently executed inside the sandbox.

---

## 2. Verified Implementation

The following Phase 4 deliverables were directly verified by reading the implementation, rules, and build/test files:

- **Routing & Role Guarding (`src/App.tsx`, `src/components/routing/ProtectedRoute.tsx`, `src/context/AuthProvider.tsx`)**:
  - All seller routes (`/seller`, `/seller/products`, `/seller/products/new`, `/seller/products/:id/edit`, `/seller/categories`, `/seller/materials`, `/seller/custom-requests`, `/seller/custom-requests/:id`) are nested under `<ProtectedRoute roles={['seller', 'superAdmin']} />` and `<SellerLayout />`.
  - Unauthenticated users redirect to `/login`; authenticated users without `'seller'` or `'superAdmin'` custom claims redirect to `/403`.
- **Seller Layout & UI Primitives (`src/components/layout/*`, `src/components/ui/*`)**:
  - `SellerSidebar`, `SellerMobileNav`, `SellerLayout` (with dark/light theme toggle via `useTheme()`), and 14 reusable UI primitives (`alert`, `badge`, `button`, `card`, `checkbox`, `dialog`, `empty-state`, `input`, `label`, `select`, `skeleton`, `textarea`, `toast-context`, `ToastProvider`) are implemented.
- **Seller Dashboard (`src/routes/SellerHome.tsx`, `src/features/dashboard/useSellerDashboardStats.ts`, `StatCard.tsx`)**:
  - Fetches 8 real aggregate counts via `getCountFromServer` across `products`, `customRequests`, `quotations`, and `orders`, with loading skeleton, error + retry, and empty-activity banner states.
- **Product Catalogue Management (`src/features/products/ProductList.tsx`, `ProductForm.tsx`, `ProductImageUploader.tsx`, `src/routes/seller/Product{New,Edit}Route.tsx`)**:
  - Search (title/slug), category filter, active/archived filter, client-side pagination (`PAGE_SIZE = 10`), archive/restore soft toggles, product create/edit form (title, auto-slug, category, description, base price in paise, stock quantity, availability status, thickness options, material checkboxes, dimensions, customizable toggle, variant options, featured toggle, publish toggle, multi-image uploader, live customer preview panel).
- **Category & Material Management (`src/routes/seller/CategoryManagementRoute.tsx`, `CategoryFormDialog.tsx`, `MaterialManagementRoute.tsx`, `MaterialFormDialog.tsx`)**:
  - Create, edit, archive, and restore categories (`sortOrder`, `description`) with a live `countProductsInCategory` confirmation warning before archiving.
  - Create, edit, archive, and restore open-ended materials (`name`, `description`, `unit`, `costPerUnitPaise`, `thicknesses`, `internalNotes`).
- **Custom Request Queue & Cloud Function (`src/routes/seller/CustomRequestListRoute.tsx`, `CustomRequestDetailRoute.tsx`, `functions/src/customRequests.ts`)**:
  - Queue with title search and status filter; detail view displaying customer info (`users/{customerId}`), dimensions, `materialPreference`, private attachment previews via `getPrivateFileObjectUrl`, and status updates via `updateCustomRequestStatusFn` (`httpsCallable`).
  - `updateCustomRequestStatus` checks live Auth role (`requireRole(request, ['seller', 'superAdmin'])`), restricts `newStatus` to `['under_review', 'rejected']`, writes an `auditLogs` entry, and creates a customer notification.
- **Rules & Validation (`firestore.rules`, `storage.rules`, `src/lib/validation/*`)**:
  - `storage.rules` includes `categories/{categoryId}/{fileName}` (`allow read: if true; allow write: if isSeller() && isValidImage();`).
  - Pure validators exist in `productValidation.ts`, `categoryValidation.ts`, and `materialValidation.ts`, with 25 passing unit tests.

---

## 3. Security Findings

### SEC-01 — High: Owning customer can tamper with `customRequests` `status` and `quotationId` via direct Firestore write
- **File & rule:** `firestore.rules` lines 93–97 (`match /customRequests/{requestId}`, `allow update`)
- **Explanation:**
  ```
  allow update: if isSeller()
    || (isSignedIn()
        && resource.data.customerId == request.auth.uid
        && resource.data.status == 'submitted'
        && request.resource.data.customerId == request.auth.uid);
  ```
  While `resource.data.status == 'submitted'`, the owning customer is only prevented from changing `customerId`. There is no constraint keeping `status == 'submitted'`, `quotationId == resource.data.quotationId`, or `createdAt` unchanged.
- **Attack scenario:** An authenticated customer creates a custom request (`status: 'submitted'`), then executes a direct Firestore `updateDoc` setting `{ status: 'quoted', quotationId: '<arbitrary-id>' }` or `{ status: 'converted' }` or `{ status: 'under_review' }`. This corrupts the seller queue and custom-request state machine while bypassing `createQuotation` and `updateCustomRequestStatus`. (`tests/rules/firestore.rules.test.ts` line 426 only tested `customerB` updating `customerA`'s request, never `customerA` tampering with their own request.)
- **Recommended correction:** Restrict customer updates on `customRequests/{requestId}` to mutable content fields only, e.g.:
  ```
  && request.resource.data.status == 'submitted'
  && unchanged('customerId')
  && unchanged('quotationId')
  && unchanged('createdAt')
  && request.resource.data.diff(resource.data).affectedKeys()
       .hasOnly(['title', 'description', 'dimensions', 'categoryId', 'materialPreference', 'attachments', 'updatedAt'])
  ```

### SEC-02 — High: `moderateReview` copies unvalidated `storagePath`, risking private file exposure (carried from Phase 3)
- **Files & functions:** `firestore.rules` lines 173–180 (`reviews` `allow create`) and `functions/src/reviews.ts` lines 78–83 (`moderateReview`)
- **Explanation:** `firestore.rules` does not validate `request.resource.data.photos[*].storagePath` when a customer creates a review, and `moderateReview` runs via `adminStorage` (bypassing `storage.rules`) and copies `bucket.file(photo.storagePath)` to `reviews-public/{reviewId}/${fileName}` without verifying that `photo.storagePath` starts with `reviews/${reviewId}/`.
- **Attack scenario:** A customer with a delivered order submits a review containing `photos: [{ storagePath: 'custom-requests/<victimUid>/<reqId>/secret.pdf', publicUrl: null, status: 'pending' }]`. If a seller approves the review, `moderateReview` copies another customer's private design file into the publicly readable `reviews-public/` bucket path.
- **Recommended correction:** In `moderateReview` (`functions/src/reviews.ts`), enforce `photo.storagePath.startsWith(\`reviews/${reviewId}/\`)` and reject path traversal (`..`), failing with `failed-precondition` or `invalid-argument` if violated.

### SEC-03 — Medium: `updateCustomRequestStatus` allows overwriting `'quoted'`/`'converted'` requests, lacks transaction, and hardcodes `actorRole`
- **File & function:** `functions/src/customRequests.ts` lines 31–72 (`updateCustomRequestStatus`)
- **Explanation:**
  1. The function reads `snap = await requestRef.get()` and updates `status` without a Firestore transaction (`runTransaction`), creating a race condition with `createQuotation`.
  2. It does not check `previousStatus`. Even if a request is already `'quoted'` (with a linked `quotationId`), `'converted'` (linked to an order), or already at `newStatus`, `updateCustomRequestStatus` overwrites it to `'under_review'` or `'rejected'`.
  3. Line 54 hardcodes `actorRole: 'seller'` in `auditLogs` even when invoked by a `superAdmin`.
  4. `requestId` is checked with `requireNonEmptyString` only; a string containing `/` (e.g., `'a/b'`) causes `adminDb.collection('customRequests').doc(requestId)` to throw a raw SDK error rather than `HttpsError('invalid-argument', ...)`.
- **Reproduction scenario:** Seller creates a quotation for request `R` (`status: 'quoted'`). Seller (or admin) calls `updateCustomRequestStatus({ requestId: R, newStatus: 'rejected' })` from the detail page (where the button remains enabled). The request becomes `'rejected'` while an active quotation/order still references it.
- **Recommended correction:** Run the read-check-update inside `adminDb.runTransaction`; reject transitions when `previousStatus` is `'quoted'` or `'converted'` (`failed-precondition`) or equals `newStatus`; reject `requestId` containing `/`; and record the caller's actual resolved role (`'seller' | 'superAdmin'`) in `auditLogs`.

### SEC-04 — Medium: Sellers can directly update `customRequests` via Firestore rules, bypassing `updateCustomRequestStatus`
- **File & rule:** `firestore.rules` line 93 (`allow update: if isSeller() || ...`)
- **Explanation:** While `SECURITY_PLAN.md` §12 documents this as intentional, direct Firestore updates by a seller bypass audit logging (`auditLogs`) and customer notifications (`notifications`), and allow setting arbitrary `status`, `customerId`, or `quotationId` values.
- **Recommended correction:** Once quotation creation uses `createQuotation` (Admin SDK), disallow direct seller `update` on `status`/`quotationId`/`customerId` in `firestore.rules` (or deny direct seller updates on `customRequests` altogether).

### SEC-05 — Medium: `reviews` customer update rule omits `unchanged('orderId')` and `unchanged('productId')`
- **File & rule:** `firestore.rules` lines 183–188 (`match /reviews/{reviewId}`)
- **Explanation:** While `moderationStatus == 'pending'` and `isVerifiedPurchase == false`, the review's author can update `orderId` or `productId` (e.g., moving a review onto a different product or an unowned order before `onReviewCreated` runs).
- **Recommended correction:** Require `unchanged('orderId') && unchanged('productId') && unchanged('createdAt')` on customer updates.

### SEC-06 — Low: `firestore.rules` lacks field/schema validation on seller writes (`products`, `categories`, `materials`) and `users` updates
- **File & rules:** `firestore.rules` lines 53–55, 63, 68, 74
- **Explanation:** Sellers can write invalid values directly (e.g., negative `basePricePaise`, missing `isActive`, or overwriting `ratingAvg`/`ratingCount` on `products`), and customers updating `users/{uid}` can modify `isActive` or `createdAt` (though `uid` and `roleDisplay` are locked).
- **Recommended correction:** Add `affectedKeys()` allowlisting on `users/{uid}` updates and basic type/bounds checks (`basePricePaise > 0`, `isActive is bool`) on `products`/`categories`/`materials`.

### SEC-07 — Low: Stale custom claims persist up to 1 hour after role demotion
- **Files:** `src/context/AuthProvider.tsx` lines 21–25, `src/lib/firebase-auth.ts` lines 123–127
- **Explanation:** `AuthProvider` uses `onAuthStateChanged` and calls `getCurrentRole(nextUser)` (`forceRefresh = false`). While Cloud Functions (`requireRole`) re-check `adminAuth.getUser(uid)` live, Firestore/Storage rules read `request.auth.token.role`, so a demoted seller retains client UI and Firestore/Storage rule access until token expiry (~1h). (Already acknowledged in `SECURITY_PLAN.md` §10.)
- **Recommended correction:** Switch `AuthProvider` to `onIdTokenChanged` and add a token-revocation / forced re-auth mechanism on role demotion in a later admin phase.

---

## 4. Functional Findings

### FUNC-01 — High: Stale closure in `ProductImageUploader` drops concurrent multi-file uploads
- **File & function:** `src/features/products/ProductImageUploader.tsx` lines 53–88 (`handleFiles`)
- **Explanation:** Inside the `for (const file of Array.from(fileList))` loop, every upload promise resolves with `onChange([...images, path])`. Each closure captures the same `images` prop from the render when files were selected. When 2+ files are selected via `<input type="file" multiple />`, the second completion overwrites the first, leaving only the last-finished image in `form.images` while all earlier uploaded files remain orphaned in Firebase Storage.
- **Recommended correction:** Change `onChange` (or wrap in `ProductForm`) to accept a functional updater `setImages((prev) => [...prev, path])` (or accumulate paths via ref/functional `setForm((prev) => ({ ...prev, images: [...prev.images, path] }))`).

### FUNC-02 — High: Comma-separated inputs in `ProductForm` strip commas on every keystroke
- **File & lines:** `src/features/products/ProductForm.tsx` lines 275–285 (`thicknessOptions`) and lines 381–390 (`variantOptions[idx].values`)
- **Explanation:** Both inputs render `value={arr.join(', ')}` and immediately parse `onChange` with `e.target.value.split(',').map((s) => s.trim()).filter(Boolean)`. Typing a trailing comma (e.g., `"3mm,"`) produces `['3mm']`, so React immediately re-renders `value="3mm"` and deletes the comma as the user types. (Contrast with `MaterialFormDialog.tsx`, which properly keeps raw text in local state and splits on submit.)
- **Recommended correction:** Store the raw comma-separated string in component state (just like `MaterialFormDialog.tsx`) and parse into `string[]` on blur or form submission.

### FUNC-03 — Medium: `CategoryFormDialog` omits category image upload despite Storage rules and schema support
- **Files:** `src/features/categories/CategoryFormDialog.tsx` lines 75–84, `storage.rules` lines 100–103, `src/lib/firebase-storage.ts` line 59
- **Explanation:** `storage.rules` added `categories/{categoryId}/{fileName}` and `firebase-storage.ts` added `storagePaths.categoryImage`, and `docs/PROGRESS.md` highlights category image support, yet `CategoryFormDialog.tsx` has no image upload control and hardcodes `imageUrl: ''` on create (and omits `imageUrl` on edit). Note also that `createCategory` auto-generates the Firestore ID after save, so image upload will need a pre-generated doc ID (similar to `createProductWithId`).
- **Recommended correction:** Add a single-image uploader using `storagePaths.categoryImage` and `createCategoryWithId` (matching `ProductForm`), and display category thumbnails in `CategoryManagementRoute`.

### FUNC-04 — Medium: Memory leak and broken PDF preview in `CustomRequestDetailRoute`
- **Files & lines:** `src/routes/seller/CustomRequestDetailRoute.tsx` lines 65–87, 193–199, and `src/lib/firebase-storage.ts` lines 120–124
- **Explanation:**
  1. **Unrevoked Object URLs:** In `useEffect`, the cleanup `Object.values(attachmentUrls).forEach((url) => URL.revokeObjectURL(url))` closes over the initial empty `{}` `attachmentUrls` state because `attachmentUrls` is omitted from the dependency array (`eslint-disable-next-line`). Consequently, **no object URL is ever revoked** on unmount or route change. Additionally, if `getPrivateFileObjectUrl` resolves after `cancelled = true`, the created object URL is never revoked.
  2. **PDF infinite spinner:** `validateDesignFile` and `storage.rules` permit `application/pdf`, but lines 193–199 only render `<img>` when `a.contentType.startsWith('image/')`; PDFs have no error and are not `image/*`, so they spin `<Loader2 />` indefinitely!
  3. **Missing MIME type on Blob:** `getPrivateFileObjectUrl` constructs `new Blob([bytes])` without passing `contentType`, which prevents browsers from opening PDF object URLs cleanly.
- **Recommended correction:** Track created URLs in a `useRef<string[]>` (and revoke inside `if (cancelled)` on late resolution plus on cleanup), pass `contentType` to `getPrivateFileObjectUrl`, and render a "View / Download PDF" button/link for `application/pdf` attachments.

### FUNC-05 — Medium: Removing an image in `ProductImageUploader` deletes from Storage before saving edits
- **File & function:** `src/features/products/ProductImageUploader.tsx` lines 90–99 (`handleRemove`)
- **Explanation:** When editing an existing product, clicking Remove on an image calls `deleteFile(path)` immediately while only updating React form state. If the seller navigates away or cancels without clicking "Save changes", the Firestore document still points to the deleted Storage file, breaking the live product's images. Conversely, abandoning a new product after uploading leaves orphaned files in `catalogue/{newProductId}/`.
- **Recommended correction:** Queue removals in form state and perform `deleteFile` only after `updateProduct` succeeds; cancel in-flight uploads on unmount (`handle.cancel()`).

### FUNC-06 — Medium: `ProductEditRoute` does not reset `ProductForm` state if route `:id` changes
- **Files:** `src/routes/seller/ProductEditRoute.tsx` lines 19–33, 58 and `src/features/products/ProductForm.tsx` lines 55–76
- **Explanation:** `ProductEditRoute` does not reset `state` to `{ status: 'loading' }` when `id` changes, and `<ProductForm>` has no `key={state.product.id}`. Navigating directly between two product edit URLs leaves `ProductForm` mounted with the previous product's `useState` values.
- **Recommended correction:** Pass `key={state.product.id}` to `<ProductForm>` and reset `state` to `{ status: 'loading' }` when `id` changes.

### FUNC-07 — Medium: Missing `ProductForm` validations, missing `type` selector, and `<a href>` reload bug
- **Files:** `src/features/products/ProductForm.tsx` lines 206, 299, 320–355, 367–411; `src/lib/validation/productValidation.ts`
- **Explanation:**
  1. Empty-state links (`<a href="/seller/categories">` at line 206 and `<a href="/seller/materials">` at line 299) cause full-page reloads, discarding unsaved form data instead of using React Router `<Link>`.
  2. `ProductForm` exposes no control for `ProductDoc.type` (`'catalogue' | 'custom_template'`), hardcoding `'catalogue'`.
  3. `validateProductForm` does not validate `dimensions` (negative numbers or `NaN` can be saved), `variantOptions` (empty `name` or empty `values` arrays can be saved), or `slug` uniqueness across `products`/`categories`.
  4. `ProductPreviewImage` (`ProductForm.tsx` line 486) calls `getPublicFileUrl(path).then(...)` with no `.catch()`, causing an unhandled promise rejection if a file is missing.

### FUNC-08 — Medium: Unhandled promise rejection and missing validations in Categories/Materials/Dashboard
- **Files:**
  - `src/routes/seller/CategoryManagementRoute.tsx` line 48: `requestArchive` awaits `countProductsInCategory(category.id)` without `try/catch`, risking an unhandled promise rejection and silently failing to open the archive dialog.
  - `src/features/categories/CategoryFormDialog.tsx` line 131 & `categoryValidation.ts`: `sortOrder` (`Number(e.target.value)`) is not validated (allows `NaN` or negative numbers).
  - `src/features/products/ProductList.tsx` lines 107–130: changing `search`, `categoryFilter`, or `availabilityFilter` does not call `setPage(0)`, leaving the user on a stale page index; additionally, `availabilityFilter` filters `isActive` (`Active`/`Archived`) rather than `availabilityStatus` (`in_stock`/`made_to_order`/`out_of_stock`).
  - `src/features/dashboard/useSellerDashboardStats.ts` line 36: `pendingPayments` queries `where('paymentStatus', 'in', ['unpaid', 'partial'])` across *all* orders, including `'cancelled'` and `'returned'` orders, inflating pending payment counts.
  - `src/routes/seller/CustomRequestDetailRoute.tsx` lines 48–50: if reading `users/{request.customerId}` fails (e.g., deleted user doc), the entire detail screen errors out instead of rendering with `customer: null`. Also, `updateCustomRequestStatusFn` can be invoked with the same status the request already has, and the UI `note` field is not exposed despite backend support.

### FUNC-09 — Low: Missing composite index for `listProductsByCategoryPage`
- **Files:** `src/lib/repositories/products.ts` lines 19–31 vs `firestore.indexes.json` lines 12–18
- **Explanation:** `listProductsByCategoryPage` (intended for Phase 2 category browsing) filters by `categoryId == ...` and `isActive == true` and orders by `createdAt desc`. `firestore.indexes.json` only indexes `(categoryId ASC, isActive ASC)` without `createdAt DESC`, so that query will fail with a missing-index error in Firestore once wired to UI.

---

## 5. Firebase Emulator Safety

### Verdict: **Unsafe** (fail-open configuration when misinvoked + unverified in sandbox)

**Evidence observed:**
1. **Production `projectId` leaks into emulator traffic (`.env.local`, `tests/integration/firebase-client-init.test.ts`, `firestore-debug.log`)**:
   - `.env.local` (and `.env.example`) sets `VITE_FIREBASE_PROJECT_ID=shree-creation-2e768` (the real project) alongside `VITE_USE_FIREBASE_EMULATORS=true`.
   - `tests/integration/firebase-client-init.test.ts` imports the real `src/lib/firebase.ts` module, which initializes the SDK with `projectId: 'shree-creation-2e768'`.
   - `firestore-debug.log` lines 31–32 explicitly log:
     `Multiple projectIds are not recommended in single project mode. Requested project ID shree-creation-2e768, but the emulator is configured for demo-shree-creation.`
   - If `.env.local` ever has `VITE_USE_FIREBASE_EMULATORS` changed to `'false'` or omitted, importing `src/lib/firebase.ts` initializes client SDKs against the real `shree-creation-2e768` project (and line 27 of `firebase-client-init.test.ts` only throws inside the 3rd `it(...)` block, after module import has already initialized `app`, `auth`, `db`, `storage`, `functions` and called `setPersistence`).
2. **Admin SDK test helper has no emulator-host guard (`tests/integration/testAdmin.ts`)**:
   - `testAdmin.ts` calls `initializeApp({ projectId: 'demo-shree-creation' }, 'test-admin')`, `getAuth(testAdminApp)`, and `getFirestore(testAdminApp)` relying *only* on `firebase emulators:exec` setting `FIRESTORE_EMULATOR_HOST` and `FIREBASE_AUTH_EMULATOR_HOST`.
   - `firebase-debug.log` line 32 confirms ADC is present on the developer machine:
     `[warn] ! functions: Application Default Credentials detected. Non-emulated services will access production using these credentials. Be careful!`
   - If a developer runs `npx vitest run tests/integration` directly (outside `firebase emulators:exec`), `testAdmin.ts` does not abort—it attempts live GCP/Firebase Admin calls using ADC.
3. **Functions Admin SDK (`functions/src/admin.ts`)**:
   - Calls `initializeApp()` with no explicit emulator guard; safe only when executed inside the Functions emulator (`firebase emulators:exec` / `emulators:start`) which injects `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, and `FIREBASE_STORAGE_EMULATOR_HOST`.
4. **What *is* properly targeted when invoked via `npm run test:integration` / `npm run test:rules`**:
   - `package.json` passes `--project demo-shree-creation` to `firebase emulators:exec`.
   - `auth-roles.test.ts`, `business-flow.test.ts`, and `custom-request-status.test.ts` all hardcode `projectId: 'demo-shree-creation'` and explicitly call `connectAuthEmulator`, `connectFirestoreEmulator`, `connectStorageEmulator`, and `connectFunctionsEmulator` on `127.0.0.1`.
   - `tests/rules/testEnv.ts` uses `PROJECT_ID = 'demo-shree-creation'` and `127.0.0.1` ports `8080`/`9199`.
5. **Sandbox execution note:** `npm run test:rules` failed in the sandbox with `EPERM: operation not permitted, open 'C:\Users\ankur\.config\configstore\firebase-tools.json'` because `firebase-tools` accesses user-global config outside the workspace, and `npm run test:integration` was intentionally not executed outside the sandbox to avoid using live CLI/ADC credentials.

**Recommended safe corrections:**
- Add a top-of-file fail-closed guard in `tests/integration/testAdmin.ts` throwing immediately if `!process.env.FIRESTORE_EMULATOR_HOST || !process.env.FIREBASE_AUTH_EMULATOR_HOST`.
- Add a dedicated `.env.test` (or override `VITE_FIREBASE_PROJECT_ID=demo-shree-creation` and `VITE_USE_FIREBASE_EMULATORS=true` in `vitest.config.ts` / test setup) so `firebase-client-init.test.ts` never reads the real `shree-creation-2e768` project ID, and add an explicit guard at the top of `firebase-client-init.test.ts` before calling Firebase APIs.
- In `src/lib/firebase.ts`, consider using `demo-shree-creation` (or warning loudly) whenever `USE_EMULATORS` is `true` so `npm run dev` also stays aligned with `singleProjectMode: true`.

---

## 6. Test Assessment

### Independently verified in this review
- `npm run lint` (`eslint .`) — **Passed** (exit code 0).
- `npm run build` (`tsc -b && vite build`) — **Passed** (exit code 0; `dist/assets/index-nwFnu9T9.js` `1,197.05 kB` / `367.12 kB` gzip, chunk-size warning observed).
- `npm --prefix functions run build` (`tsc`) — **Passed** (exit code 0).
- `npm run test:unit` (`vitest run tests/unit`) — **25/25 passed** across 3 files (`productValidation.test.ts`: 15, `categoryValidation.test.ts`: 4, `materialValidation.test.ts`: 6).

### Exist in repo, NOT executed in this review
- `npm run test:rules` (`tests/rules/firestore.rules.test.ts`, `tests/rules/storage.rules.test.ts` — 55 tests reported by Claude): Failed to launch in sandbox due to `firebase-tools` `EPERM` on `C:\Users\ankur\.config\configstore\firebase-tools.json`.
- `npm run test:integration` (`tests/integration/auth-roles.test.ts`, `firebase-client-init.test.ts`, `business-flow.test.ts`, `custom-request-status.test.ts` — 26 tests reported by Claude): Not executed per safety restriction against running tests with potential ADC/production-credential interaction.

### Missing tests
- **Zero React / component / DOM tests** (`@testing-library/react` / `jsdom` not present): None of the 7 seller screens, dialogs, pagination, or `ProductImageUploader` / `CustomRequestDetailRoute` object-URL lifecycle are tested.
- **No unit tests for `ProductForm` / `CategoryFormDialog` / `MaterialFormDialog` edge cases**: `dimensions`, `variantOptions`, `sortOrder`, and comma-parsing behavior are untested.
- **No backend tests for `updateCustomRequestStatus` edge cases**: Transitioning out of `'quoted'` or `'converted'`, same-status updates, `superAdmin` caller role, `note` audit payload, and malformed `requestId` (`'/'`) are untested.

### Tests providing insufficient security coverage
- `tests/rules/firestore.rules.test.ts` line 420–430 only tests `customerB` modifying `customerA`'s custom request; it **never tests `customerA` (the owner) escalating `status` or tampering with `quotationId`** on their own `'submitted'` request (SEC-01).
- `tests/rules/firestore.rules.test.ts` never tests a customer updating `orderId`/`productId` on their own `'pending'` review (SEC-05).
- `tests/rules/storage.rules.test.ts` does not test oversized files (`>= 10MB` / `>= 20MB`), disallowed MIME types (e.g., `text/html`, `image/svg+xml`, `application/javascript`), or `moderateReview` path-traversal/cross-prefix `storagePath` attacks (SEC-02).

---

## 7. UI and Accessibility

### Automated / Code-level UI & A11y issues
1. **No focus trap or focus restoration in `Dialog.tsx`**: `Dialog` sets `role="dialog"` and `aria-modal="true"` and handles `Escape`, but keyboard `Tab` focus escapes into background content and focus is not returned to the trigger button on close.
2. **Keyboard & touch accessibility in `ProductImageUploader.tsx`**: The "Remove image" button (`opacity-0 group-hover:opacity-100`) is hidden to keyboard users (missing `focus-visible:opacity-100`) and awkward on touch devices where hover does not persist.
3. **Screen-reader announcements (`ToastProvider.tsx`, `ProductForm.tsx`)**: Toast container lacks `aria-live="polite"`; form error `<p>` tags are not linked to inputs via `aria-describedby` / `aria-invalid`.
4. **Native `<select>` dark-mode contrast (`src/index.css`)**: `:root` and `.dark` do not set `color-scheme: light` / `color-scheme: dark`, which on Windows Chromium can render native `<select>` `<option>` popups with light backgrounds and light text in dark mode.
5. **Navigation landmarks & mobile truncation (`SellerSidebar.tsx`, `SellerMobileNav.tsx`)**: `<nav>` elements lack `aria-label`; `"Custom requests"` in the 5-item bottom bar may clip on 320px viewports.
6. **Stale copy**: `src/routes/Home.tsx` line 17 still says `"Phase 1: Firebase backend foundation"`, and `src/routes/Account.tsx` line 11 says `"Phase 1 placeholder"`.
7. **Unhandled async rejections in UI**: `AuthProvider.tsx` (`getCurrentRole`), `CategoryManagementRoute.tsx` (`requestArchive`), and `ProductForm.tsx` (`ProductPreviewImage`).

### Manual browser QA checklist required before sign-off
All 7 seller screens require end-to-end manual testing via `npm run dev` + `npm run emulators` across desktop and mobile viewports in both light and dark themes:
1. `/seller` (Dashboard): Verify all 8 cards, loading skeletons, empty alert when 0, and error + Retry (e.g., temporarily stop emulators).
2. `/seller/products` (Product list): Search by title/slug, category filter, active/archived filter, pagination next/prev + filter reset, archive/restore toast + refresh.
3. `/seller/products/new` (Create product): Validation errors, slug auto-generation + manual override, price/stock inputs, thickness/variant comma entry, multi-image concurrent upload progress/removal/error recovery, live preview toggle, draft vs published save.
4. `/seller/products/:id/edit` (Edit product): Load existing fields, replace/remove images (including cancelling edit without saving), save updates, navigate between two products.
5. `/seller/categories` (Categories): Create/edit dialog, sortOrder ordering, archive confirmation with live product count, restore.
6. `/seller/materials` (Materials): Create/edit dialog, thicknesses, unit cost (including `0`), internal notes, archive/restore.
7. `/seller/custom-requests` & `/seller/custom-requests/:id`: Search, status filter, customer details, image AND PDF attachment previews, status updates via `updateCustomRequestStatus`, and behavior on `'quoted'`/`'converted'` requests.

---

## 8. Performance and Maintainability

- **Bundle size (`1,197.05 kB` JS / `367.12 kB` gzip)**: Verified during `npm run build` (`vite v8.4.2`). Every route and all Firebase SDK modules (`auth`, `firestore`, `storage`, `functions`) plus `framer-motion` and `lucide-react` ship in one entry chunk, triggering Vite's >500 kB warning. Route-level `React.lazy()` + `Suspense` (especially splitting `/seller/*` from public/customer routes) will reduce initial public load substantially.
- **Unbounded/client-side list fetches**: `listAllProductsForSeller(500)`, `listAllCategoriesForSeller(200)`, `listAllMaterials(200)`, and `listAllCustomRequestsForSeller(300)` fetch single large pages and filter client-side. This is acceptable for a small catalogue, but the UI does not indicate truncation if counts exceed the cap, and `CustomRequestListRoute` renders up to 300 rows without pagination.
- **Timer/upload cleanup**: `ToastProvider.tsx` schedules 5s `setTimeout`s without clearing on unmount; `ProductImageUploader.tsx` does not cancel in-flight uploads on unmount.
- **Dependencies & tooling (`package.json`, `functions/package.json`)**:
  - **Unused dependency**: `class-variance-authority` (`^0.7.1`) is in `dependencies` but imported nowhere in `src/`.
  - **Node version mismatch**: Host runs Node `v26.12.1` / npm `11.18.0`, whereas `functions/package.json` specifies `"engines": { "node": "20" }` and `@types/node: ^22.10.1`.
  - **Functions lint script gap**: `functions/package.json` defines `"lint": "eslint src --ext .ts"`, but `functions/` has no local `eslint` dependency or `.eslintrc` config (`functions/node_modules/.bin/eslint` does not exist).
  - **Vulnerability audit**: `npm audit` could not connect to `registry.npmjs.org` in the offline sandbox (`ENOTFOUND`), so live advisory status could not be checked here.
  - **Type safety**: `tsc -b` and `tsc` pass cleanly; repositories rely on `as never` casts in 7 places (`createRepository.ts`, `products.ts`, `categories.ts`, `materials.ts`, `customRequests.ts`, `reviews.ts`) to bridge `serverTimestamp()` `FieldValue` types.

---

## 9. Findings Summary

| ID | Severity | Area | Finding | File | Recommended action |
|---|---|---|---|---|---|
| SEC-01 | High | Firestore Rules | Owning customer can alter `status` & `quotationId` on `'submitted'` custom requests | `firestore.rules` (L93–97) | Lock `status == 'submitted'`, `unchanged('quotationId')`, and allowlist editable keys |
| EMU-01 | High | Emulator Safety | `.env.local` real `projectId` leaks into emulator tests (`singleProjectMode` mismatch); `testAdmin.ts` lacks emulator-host guards with ADC active | `tests/integration/testAdmin.ts`, `firebase-client-init.test.ts`, `.env.local` | Fail closed if `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` missing; isolate test `projectId` to `demo-shree-creation` |
| FUNC-01 | High | Product Images | Stale `images` closure drops concurrent multi-file uploads & orphans files in Storage | `src/features/products/ProductImageUploader.tsx` (L53–88) | Use functional state updater (`onChange` / `setForm`) so concurrent uploads append safely |
| FUNC-02 | High | Product Form | Splitting/filtering comma-separated inputs on every `onChange` strips commas while typing | `src/features/products/ProductForm.tsx` (L275–285, L381–390) | Keep raw string state during editing and parse on blur/submit |
| SEC-02 | High | Storage / Functions | `moderateReview` copies arbitrary `photo.storagePath` without `reviews/{reviewId}/` prefix check | `functions/src/reviews.ts` (L78–83), `firestore.rules` (L173–180) | Enforce `reviews/${reviewId}/` prefix and disallow `..` before Admin copy |
| SEC-03 | Medium | Cloud Functions | `updateCustomRequestStatus` lacks transaction, overwrites `'quoted'`/`'converted'`, hardcodes `actorRole: 'seller'`, doesn't reject `/` in ID | `functions/src/customRequests.ts` (L31–72) | Use `runTransaction`, block transitions from `'quoted'`/`'converted'`, log true role, validate `requestId` |
| FUNC-03 | Medium | Categories | Category image upload UI missing (`imageUrl: ''` hardcoded) despite rules & path helper | `src/features/categories/CategoryFormDialog.tsx` | Add category image uploader using `storagePaths.categoryImage` and pre-generated ID |
| FUNC-04 | Medium | Custom Requests | Object URLs never revoked (stale closure); PDF attachments spin indefinitely | `src/routes/seller/CustomRequestDetailRoute.tsx` (L65–87, L193–199) | Track URLs in a `useRef` for revocation; handle `application/pdf` previews/downloads |
| FUNC-05 | Medium | Product Images | Image removal deletes Storage object immediately before edit form is saved | `src/features/products/ProductImageUploader.tsx` (L90–99) | Defer `deleteFile` until `updateProduct` succeeds; cancel in-flight uploads on unmount |
| FUNC-06 | Medium | Product Edit | `ProductEditRoute` doesn't key `ProductForm` or reset loading state on `:id` change | `src/routes/seller/ProductEditRoute.tsx` (L19–58) | Pass `key={state.product.id}` and reset state on `id` change |
| FUNC-07 | Medium | Product Form | `<a href>` causes full reload; missing `type` selector, dimension/variant/slug validation, and `.catch()` on preview image | `src/features/products/ProductForm.tsx`, `productValidation.ts` | Use `<Link>`, add `type` field & validation, handle preview URL errors |
| FUNC-08 | Medium | Seller Screens | Unhandled rejection in `requestArchive`; stale `page` on filter; `pendingPayments` includes cancelled/returned orders | `CategoryManagementRoute.tsx`, `ProductList.tsx`, `useSellerDashboardStats.ts` | Add `try/catch`, reset `page` on filter change, exclude terminal statuses from pending payments |
| SEC-04 | Medium | Firestore Rules | Direct seller `update` on `customRequests` bypasses audit log & notifications | `firestore.rules` (L93) | Restrict or disallow direct seller `status`/`quotationId` writes |
| SEC-05 | Medium | Firestore Rules | Customer review update allows mutating `orderId`/`productId` while `pending` | `firestore.rules` (L183–188) | Enforce `unchanged('orderId') && unchanged('productId')` |
| FUNC-09 | Low | Firestore Indexes | Missing `(categoryId, isActive, createdAt)` index for `listProductsByCategoryPage` | `firestore.indexes.json` (L12–18) | Add `createdAt DESC` to that index before Phase 2 storefront |
| SEC-06 | Low | Firestore Rules | Missing field/bounds checks on seller catalogue writes & `users` updates | `firestore.rules` (L53–74) | Add `affectedKeys()` allowlist and numeric/boolean type checks |
| A11Y-01 | Low | UI / A11y | `Dialog` lacks focus trap/restoration; remove-image button hidden to keyboard/touch; missing `color-scheme` CSS | `dialog.tsx`, `ProductImageUploader.tsx`, `index.css`, `ToastProvider.tsx` | Add focus management, `focus-visible:opacity-100`, `color-scheme`, and `aria-live` |
| PERF-01 | Low | Build / Deps | 1.2 MB single JS bundle (>500 kB Vite warning); unused `class-variance-authority`; Node 26 vs Functions 20; missing `functions` ESLint setup | `src/App.tsx`, `package.json`, `functions/package.json` | Add `React.lazy()` route splitting; clean up deps/linting |

---

## 10. Phase 4 Verdict

**PASS WITH FIXES — Phase 4 can proceed after specified fixes.**

Phase 4 established the right overall architecture (server-trusted custom claims, private object-URL reads, `updateCustomRequestStatus` Cloud Function, pure validators, clean `tsc`/ESLint builds, and soft-archive patterns). However, Phase 5 (quotations/orders/storefront) directly depends on Phase 4's product data, category images, custom-request state integrity, and safe emulator test harness. Fixing the High and Medium items below—and running `test:rules`, `test:integration`, and a manual browser pass on all 7 seller screens—is required before starting Phase 5.

---

## Claude Remediation — Batch 1

**Scope:** EMU-01, SEC-01, SEC-02, FUNC-01, FUNC-02, FUNC-05 only, per explicit
instruction. FUNC-03/04/06/07/08/09, SEC-03/04/05/06/07, A11Y-01, and PERF-01
are **not** addressed in this batch and remain open — see §3–9 above for
their descriptions; nothing in those sections was touched.

**Initial state verified before editing:** branch `main`, HEAD `a5d8ba3`
("Verison-2"), working tree clean except this review document itself
(untracked). No unexpected changes were present.

### EMU-01 — Fail-closed emulator safety — **Fixed**

- **Files changed:** `tests/integration/testAdmin.ts`,
  `tests/integration/firebase-client-init.test.ts`, `.env.test` (new),
  `.gitignore`.
- **What changed:**
  - `testAdmin.ts` now throws immediately at module-evaluation time — before
    `initializeApp()` runs — if `FIRESTORE_EMULATOR_HOST` or
    `FIREBASE_AUTH_EMULATOR_HOST` is not set. Verified this throws when the
    file (transitively, via `business-flow.test.ts`) is run with plain
    `npx vitest run tests/integration/business-flow.test.ts`, with no
    emulator running.
  - `firebase-client-init.test.ts` no longer statically imports
    `src/lib/firebase.ts` at the top of the file (a static import is hoisted
    ahead of any guard code by the module loader). It now has a top-level
    `assertRunningInsideEmulatorHarness()` guard that checks
    `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` /
    `FIREBASE_STORAGE_EMULATOR_HOST`, called first inside `beforeAll`, and
    only then does a **dynamic** `await import('../../src/lib/firebase')`
    actually initialize the real client module. A second check immediately
    after the import fail-closes again if `USE_EMULATORS` is false or the
    resolved `projectId` isn't the expected demo id — before any test body
    runs. Verified this throws when run directly with no emulator running.
  - **New `.env.test`** (committed — contains only the dummy, already
    publicly-documented emulator values from `docs/FIREBASE_SETUP.md`
    §Path A, no secrets): Vite/Vitest load `.env.test` for the default
    "test" mode with **higher priority than `.env.local`**, so every
    `import.meta.env.VITE_FIREBASE_*` read during any `vitest run` —
    `test:unit`, `test:rules`, `test:integration` alike — now resolves to
    `demo-shree-creation` and dummy credentials, never the real project id
    sitting in the developer's git-ignored `.env.local`. This fixes the
    root cause of the "Multiple projectIds are not recommended in single
    project mode" warning Gemini found in `firestore-debug.log`, for every
    test file, not just one. `.gitignore` was given a `!.env.test`
    exception (matching the existing `!.env.example` pattern) so this file
    is actually tracked.
  - Confirmed empirically: `grep -i projectId firestore-debug.log` after a
    fresh `npm run test:integration` run found **zero** matches (previously
    this string appeared in the mismatch warning).
- **Emulator project consistency:** `tests/rules/testEnv.ts` already
  hardcoded `demo-shree-creation` (unchanged); `.env.test` now makes the
  client module agree everywhere else too. No change was made to
  `firebase.json`, `firestore.rules`, `storage.rules` project
  configuration, or the real `shree-creation-2e768` project.
- **Tests added:** none new (this is a process/config fix, verified by
  direct invocation rather than a `.test.ts` file — see "Tests executed"
  below).
- **Tests executed:**
  - `npx vitest run tests/integration/firebase-client-init.test.ts` (no
    emulator running) → fails closed with the expected message, 0 tests
    run.
  - `npx vitest run tests/integration/business-flow.test.ts` (no emulator
    running) → fails closed at `testAdmin.ts` import time with the expected
    message, 0 tests run.
  - `npm run test:rules` → 63/63 passed.
  - `npm run test:integration` → 26/26 passed (including
    `firebase-client-init.test.ts`'s 3 tests, now via the dynamic-import
    path, against the real emulator).
- **Remaining risk:** `functions/src/admin.ts` (the Cloud Functions' own
  Admin SDK init) still has no explicit emulator-host guard of its own —
  out of scope for this batch (not listed in the instruction) and lower
  risk in practice, since it only ever runs inside the Functions emulator
  process itself (which sets these env vars for itself). Also, a developer
  could still hand-edit `.env.test` locally to point elsewhere — this
  closes the *default/accidental* leak, not a deliberate local tamper.

### SEC-01 — `customRequests` owner self-advancement — **Fixed**

- **Files changed:** `firestore.rules`, `tests/rules/firestore.rules.test.ts`.
- **What changed:** The customer-owned branch of `customRequests/{requestId}`'s
  `allow update` now requires `unchanged('customerId')`,
  `unchanged('status')`, `unchanged('quotationId')`, and `unchanged('createdAt')`,
  plus `request.resource.data.diff(resource.data).affectedKeys().hasOnly([...])`
  restricted to the actual customer-editable fields verified against
  `CustomRequestDoc` in `src/types/firestore.ts`: `title`, `description`,
  `dimensions`, `categoryId`, `materialPreference`, `attachments`,
  `updatedAt`. The rule stays default-deny (seller/admin branch unchanged);
  no new bypass was introduced.
- **Tests added** (`tests/rules/firestore.rules.test.ts`, new describe
  block `customRequests/{id} — SEC-01`): owner denied changing `status` to
  `under_review` / `quoted` / `converted`; owner denied adding/replacing
  `quotationId`; owner denied changing `customerId`; owner denied changing
  `createdAt`; owner denied smuggling a `status` change alongside an
  otherwise-legitimate edit; owner **still allowed** to edit `title`,
  `description`, `materialPreference` while `submitted` (positive control,
  proves the fix isn't just "deny everything"). The `reqA` fixture was
  extended with `quotationId: null` and a fixed `createdAt` so `unchanged()`
  has a real prior value to compare against.
- **Tests executed:** `npm run test:rules` → 63/63 passed (8 new tests in
  this block, up from 55 total before this batch).
- **Remaining risk:** none identified for this specific gap. SEC-04/SEC-05/
  SEC-06 (direct seller writes, `reviews` update allowlist, missing
  bounds-checks on `products`/`categories`/`materials`/`users`) are
  separate, lower-priority findings explicitly left for a later batch.

### SEC-02 — `moderateReview` unvalidated `storagePath` — **Fixed**

- **Files changed:** `functions/src/reviewPhotoPath.ts` (new, pure/
  dependency-free), `functions/src/validation.ts`, `functions/src/reviews.ts`,
  `tests/unit/reviewPhotoPath.test.ts` (new).
- **What changed:** `moderateReview` now validates **every** photo's
  `storagePath` with `requireReviewOwnedStoragePath(path, reviewId)` —
  rejecting a non-string/empty path, any path containing `..` or `\`, any
  path not starting with the exact `reviews/${reviewId}/` prefix, and any
  path with a nested sub-path after that prefix — before copying anything.
  Validation runs for the whole `photos` array (via `.map()`, which throws
  synchronously on the first bad entry) **before** any `bucket.file(...).copy(...)`
  call, so a single malicious entry blocks the whole approval rather than
  partially copying valid photos first. The core check
  (`checkReviewOwnedStoragePath`) is a pure function with zero Firebase
  imports, specifically so it's unit-testable without the Cloud Functions
  runtime; `requireReviewOwnedStoragePath` in `validation.ts` is a thin
  `HttpsError`-throwing wrapper around it, used by `reviews.ts`.
- **Tests added** (`tests/unit/reviewPhotoPath.test.ts`, 11 tests): (1) a
  valid review-owned path is accepted; (2) a custom-request attachment path
  is rejected; (3) another review's image path is rejected; (4) a path
  containing `..` is rejected (plus a variant that starts with the right
  prefix but still traverses out); (5) an empty path and non-string paths
  (`undefined`/`null`/number/object) are all rejected; plus extra coverage
  for a nested sub-path, a same-prefix-but-different-review-id string
  collision (`reviewA2` vs `reviewA`), and a backslash-based traversal
  attempt.
- **Tests executed:** `npm run test:unit` → 51/51 passed (includes these 11);
  `npm --prefix functions run build` → clean (confirms `reviews.ts`'s new
  import/call compiles).
- **Remaining risk:** `moderateReview` is exercised end-to-end by the
  existing `business-flow.test.ts` integration test with a legitimate photo
  path only — there is no integration-level test driving an actual forged
  `storagePath` through the real callable against the emulator (the unit
  tests cover the validator directly instead). Adding that integration
  case is reasonable follow-up work, not done in this batch.

### FUNC-01 — Concurrent multi-image upload data loss — **Fixed**

- **Files changed:** `src/features/products/ProductImageUploader.tsx`,
  `src/features/products/ProductForm.tsx`,
  `tests/unit/concurrentImageUpload.test.ts` (new).
- **What changed:** `ProductImageUploader`'s `onChange` prop contract
  changed from `(images: string[]) => void` to a functional updater,
  `(update: (prev: string[]) => string[]) => void` — the same shape as
  React's own `setState` functional form. Every upload completion now calls
  `onChange((prev) => [...prev, path])` instead of closing over the
  `images` array captured at file-selection time, so two or more uploads
  completing in any order each append onto whatever the array actually is
  at that moment. `ProductForm` wires this through
  `onChange={(update) => setForm((prev) => ({ ...prev, images: update(prev.images) }))}`.
- **Tests added** (`tests/unit/concurrentImageUpload.test.ts`, 3 tests): a
  model of the *old* buggy pattern demonstrating it actually does lose
  earlier uploads (only the last of 3 survives) — a regression anchor
  proving the bug was real, not just asserted; a model of the *fixed*
  pattern proving all 3 images survive regardless of which of 3 possible
  completion orders is simulated; and a check that the fixed pattern
  correctly appends onto pre-existing images (edit-mode scenario).
- **Tests executed:** `npm run test:unit` → 51/51 passed (includes these 3).
- **Needs manual browser testing:** there is no React component-test
  infrastructure in this repo (no `@testing-library/react`/`jsdom`), so the
  actual `ProductImageUploader` component was not rendered or driven by an
  automated test. **Manual verification required:** open
  `/seller/products/new` or `/seller/products/:id/edit` against the
  emulator, select 3+ images at once, and confirm all of them appear in the
  final list (not just one).

### FUNC-05 — Premature Storage deletion on image removal — **Fixed**

- **Files changed:** `src/features/products/ProductImageUploader.tsx`,
  `src/features/products/ProductForm.tsx`,
  `src/lib/pendingDeletionQueue.ts` (new),
  `tests/unit/pendingDeletionQueue.test.ts` (new).
- **What changed:** `ProductImageUploader.handleRemove` no longer calls
  `deleteFile()` at all — it only updates the visible list (via the
  functional `onChange`) and calls a new `onImageQueuedForRemoval(path)`
  prop. `ProductForm` owns a `createPendingDeletionQueue()` instance
  (`src/lib/pendingDeletionQueue.ts`, a small pure/testable queue:
  `queue()`, `peek()`, `flush()`) and only calls `.flush(deleteFile)`
  **after** `createProductWithId`/`updateProduct` has already resolved
  successfully. If the save throws, `flush()` is never called, the queue
  (and the still-live Storage objects) are left untouched, and the error
  toast was updated to say "Your previous images were left untouched."
  `ProductImageUploader` also now cancels any still-in-flight
  `uploadBytesResumable` task on unmount (`handle.cancel()`, a real
  SDK-supported cancel for in-progress transfers — not claimed to affect an
  already-completed transfer) and guards every post-await `setUploads`/
  `onChange` call with a `mountedRef` check, fixing the unmount-safety gap
  from Part C of this instruction.
- **Tests added** (`tests/unit/pendingDeletionQueue.test.ts`, 5 tests):
  queuing a path does not call delete; a successful flush deletes every
  queued path exactly once; flush clears the queue so a second flush is a
  no-op; never calling flush (simulated failed save) deletes nothing; one
  failing delete inside a flush doesn't throw or block the others
  (`Promise.allSettled` semantics).
- **Tests executed:** `npm run test:unit` → 51/51 passed (includes these 5).
- **Needs manual browser testing:** same caveat as FUNC-01 — no component
  test exercised the real `ProductImageUploader`/`ProductForm` pair.
  **Manual verification required:** in edit mode, remove an image, then
  (a) save successfully and confirm the old file is actually gone from
  Storage (via the Emulator UI at `http://127.0.0.1:4000/storage`), and
  (b) remove an image, trigger a save failure (e.g. stop the emulator
  mid-save), and confirm the original Storage object is still intact and
  the error toast appears.

### FUNC-02 — Comma-separated input stripping — **Fixed**

- **Files changed:** `src/features/products/ProductForm.tsx`,
  `src/lib/validation/commaList.ts` (new),
  `src/components/ui/comma-list-input.tsx` (new),
  `tests/unit/commaList.test.ts` (new).
- **What changed:** `thicknessOptions` and each `variantOptions[idx].values`
  field now use a new `<CommaListInput>` component instead of a raw
  `<Input>` that parsed on every keystroke. `CommaListInput` keeps the
  seller's raw text in local state while typing (so a trailing comma, or
  `"3mm,"`, stays exactly as typed) and only calls `parseCommaList(raw)` —
  trim + drop-empty + de-duplicate (first-seen order preserved) — on
  `blur`. Saved data remains the existing `string[]` shape; no schema
  change.
- **Tests added** (`tests/unit/commaList.test.ts`, 8 tests): normal parsing;
  trimming whitespace; trailing comma dropped only at parse time (not
  while typing — that's enforced by the component, not this pure
  function, which is why `ProductImageUploader`'s sibling test file notes
  the manual-testing caveat below); leading comma; consecutive commas;
  blank input variants; de-duplication; single value with no comma.
- **Tests executed:** `npm run test:unit` → 51/51 passed (includes these 8).
- **Needs manual browser testing:** the pure parser is unit-tested, but the
  actual typing experience (does the comma visibly stay while typing in a
  real `<input>`?) was not verified in a browser. **Manual verification
  required:** in the product form, type `3mm, 5mm, 8mm,` into the
  thickness field character-by-character and confirm the comma is never
  stripped mid-typing, then tab away and confirm it parses to
  `['3mm','5mm','8mm']`.

---

## Batch 1 — Final Safety Verification

**Date:** 2026-12-11. **Scope:** Independent re-verification of the six Batch 1 fixes and the emulator/production isolation claims made in that section, performed by re-reading the actual current code (not the prior summary) and by empirically running every relevant test file with no Firebase process running, and separately through the official emulator-wrapped commands. No billing, deployment, production writes, or ADC-based production access were performed. Nothing was committed or pushed. No Batch 2 or Phase 5 work was started.

### 1. Every integration test's fail-closed behavior

Verified with **zero emulator processes listening** (confirmed via `netstat` before and after), running each file directly through `npx vitest run <file>` — i.e. bypassing `firebase emulators:exec` entirely:

| File | Mechanism | Result |
|---|---|---|
| `tests/integration/firebase-client-init.test.ts` | Explicit `assertRunningInsideEmulatorHarness()` guard in `beforeAll`, before the real `src/lib/firebase.ts` is dynamically imported | **Failed closed.** Threw the expected "missing required emulator environment variable(s)" error. 0 tests executed, 3 skipped, 1.05s. |
| `tests/integration/business-flow.test.ts` | Imports `testAdmin.ts`, whose top-level guard throws on module load | **Failed closed.** Threw `testAdmin.ts`'s guard error at import time. 0 tests ran ("no tests"), 3.60s. |
| `tests/integration/custom-request-status.test.ts` | Same — imports `testAdmin.ts` | **Failed closed.** Same guard error, 0 tests ran, 1.34s. |
| `tests/integration/auth-roles.test.ts` | **No explicit guard.** Hardcodes `connectAuthEmulator(auth, 'http://127.0.0.1:9099', ...)` and `connectFunctionsEmulator(functions, '127.0.0.1', 5001)` directly, with no dependency on `testAdmin.ts` or any env var | **Failed, but not by design.** All 7 tests failed in 771ms with `auth/network-request-failed` (`fetch failed`) — fast, no hang — but only because nothing was listening on `127.0.0.1:9099`/`5001` at the time. |

**Residual risk (new finding, not previously reported):** `auth-roles.test.ts` has no explicit safety guard of its own. Its safety today depends entirely on nothing else happening to be listening on ports 9099/5001 — which was exactly the false-negative scenario already encountered once in this project (a stray leftover emulator made this same file pass without proving anything). If a developer's machine has *any* process bound to `127.0.0.1:9099` or `:5001` (another emulator, a different project's dev server, a proxy), this file will silently run against it with no safety check and no warning, and would behave identically if that port ever pointed at a real deployed environment. This is a gap in the same class as EMU-01, in a file EMU-01's remediation did not touch. **Not fixed in this verification pass** — per the task's instruction to report rather than silently patch, and because implementing it is Batch 2-shaped work (would touch a file outside Batch 1's declared scope). Recommended minimal fix for a future batch: add the same `REQUIRED_EMULATOR_ENV_VARS` top-level guard used in `testAdmin.ts` to `auth-roles.test.ts`.

All four files: no hang in any case, no silent skip of a safety guard, no false pass.

### 2. Environment isolation

- `.env.test`: `VITE_FIREBASE_PROJECT_ID=demo-shree-creation` (confirmed by direct read, no secrets involved — these are all non-secret dummy emulator values matching `docs/FIREBASE_SETUP.md` §Path A).
- `.env.example`: still declares `VITE_FIREBASE_PROJECT_ID=shree-creation-2e768` (the real project ID) — unchanged, as this file documents the production-config path, not the test path.
- **`.env.test` Git status: untracked (`??`), NOT committed.** `.gitignore` carries a `!.env.test` exception (alongside the pre-existing `!.env.example`) so it is *eligible* to be tracked, matching the repo's existing policy for non-secret example/dummy env files, but no commit has been made in this session and none will be, per the no-commit restriction.
- **`.env.test` is actually loaded, not merely present** — proven two ways: (a) `src/lib/firebase.ts` reads `import.meta.env.VITE_FIREBASE_PROJECT_ID` via Vite's own env loader, which uses Vitest's default `mode: 'test'` and therefore loads `.env.test` ahead of `.env.local`; (b) empirically, `firebase-client-init.test.ts`'s own `beforeAll` assertion (`app.options.projectId !== EXPECTED_TEST_PROJECT_ID` → throw) passed during the fresh `npm run test:integration` run performed in this verification (part of the 26/26 integration pass below) — had `.env.test` not taken effect, this assertion would have thrown using whatever real project ID sits in `.env.local`.
- Re-ran `npm run test:integration` fresh and grepped the resulting `firestore-debug.log`: **zero occurrences of `shree-creation-2e768`** and no "Multiple projectIds are not recommended" warning — consistent with isolation holding.
- Admin SDK test fixtures (`testAdmin.ts`) explicitly hardcode `projectId: 'demo-shree-creation'` and only initialize at all once the emulator-host guard has passed — no fallback path to a real project.
- No integration test file found that can fall back to a real project ID: `auth-roles.test.ts`, `business-flow.test.ts`, and `custom-request-status.test.ts` all hardcode `demo-shree-creation` and `127.0.0.1` ports directly in their own `initializeApp()`/`connect*Emulator()` calls, independent of any env file.

### 3. The Application Default Credentials (ADC) warning

Re-ran `npm run test:integration` fresh and captured the full emulator output. The warning appears exactly once, printed unconditionally by the Firebase CLI's Functions emulator itself at startup whenever it detects ADC on the host machine:

> `Application Default Credentials detected. Non-emulated services will access production using these credentials. Be careful!`

This is boilerplate the Firebase CLI prints regardless of whether any function code actually calls a non-emulated service — it is not, by itself, evidence of a leak. To determine whether it's a live risk, I audited every Admin SDK usage in `functions/src/`:

- `functions/src/admin.ts` initializes exactly three Admin SDK services: `getAuth`, `getFirestore`, `getStorage` — all three are included in `test:integration`'s `firebase emulators:exec --only auth,firestore,storage,functions`.
- Grepped all of `functions/src/*.ts` for any other network/Admin usage (`fetch`, `axios`, raw `https://` calls, additional `firebase-admin/*` imports): the only `https://` string found is a **constructed public-URL string** in `reviews.ts` (`https://firebasestorage.googleapis.com/v0/b/...`), used to build a download link after a local-emulator Storage copy — not a network call. No Messaging (FCM), Pub/Sub, Secret Manager, or external payment-gateway calls exist anywhere in `functions/src/`.
- Empirical confirmation from this run's log: `moderateReview` and `updateCustomRequestStatus` executed successfully against emulator-seeded Firestore data (visible in the emulator's own function-execution log), confirming in practice — not just by configuration — that this run's Admin SDK traffic reached the local emulators, not production.

**Conclusion: currently, no function code path exists that would route to a non-emulated service, so the ADC warning does not reflect an active leak today.** However, unlike `testAdmin.ts` (which has an explicit fail-closed guard), **`functions/src/admin.ts` has no guard of its own.** It calls bare `initializeApp()` with no emulator-host check. If any function is added in the future that calls an Admin SDK API outside Auth/Firestore/Storage (e.g. `getMessaging()`), or if `test:integration`'s `--only` flag is ever narrowed, that call would silently use ADC against the real project with no warning beyond the CLI's generic startup notice, which is easy to miss. **This is a real, structural residual risk — not fixed in this verification pass** (same reasoning as item 1: out of Batch 1's file scope, and a code change here would start de-facto Batch 2 work without authorization). Recommended minimal fix for a future batch: add the same `REQUIRED_EMULATOR_ENV_VARS`-style guard to `functions/src/admin.ts`.

### 4. Code review of the six Batch 1 fixes

Re-read the current code (not the prior session's summary) for all six fixes:

- **SEC-01 (`firestore.rules` lines 100-109):** Confirmed the customer-update branch requires `unchanged('customerId')`, `unchanged('status')`, `unchanged('quotationId')`, `unchanged('createdAt')`, and an explicit `hasOnly([...])` allowlist of exactly the content fields (`title`, `description`, `dimensions`, `categoryId`, `materialPreference`, `attachments`, `updatedAt`). No bypass found. `tests/rules/firestore.rules.test.ts` has a dedicated `describe` block (lines 434-485) with 7 tests, covering all six required denial cases (status→under_review/quoted/converted, quotationId add, customerId change, createdAt change) plus a legitimate-edit allow case and a "smuggled status change alongside a legitimate edit" denial case. Re-ran via `npm run test:rules`: **63/63 passed.**
- **SEC-02 (`functions/src/reviewPhotoPath.ts` + `functions/src/reviews.ts`):** Confirmed `moderateReview` runs a synchronous `.map()` validation pass over every photo's `storagePath` via `requireReviewOwnedStoragePath` *before* the `Promise.all` copy loop begins — a forged path throws before any Admin SDK copy executes, not merely before the first one. The pure checker correctly rejects non-string/empty, `..`/`\` traversal, wrong-review prefixes, and nested sub-paths. No bypass found.
- **FUNC-01 (`ProductImageUploader.tsx`):** Confirmed `onChange` is now a functional updater (`(prev) => [...prev, path]` / `(prev) => prev.filter(...)`) called from each upload's own `.then()`/`.catch()`, so concurrent completions can never clobber each other regardless of order. Confirmed an unmount-cleanup effect cancels all tracked `UploadHandle`s and a `mountedRef` guard prevents post-unmount state writes. No stale-closure path found.
- **FUNC-05 (`ProductForm.tsx` + `pendingDeletionQueue.ts`):** Confirmed `handleRemove` in the uploader never calls `deleteFile` — it only queues the path via `onImageQueuedForRemoval`. Confirmed `flushPendingDeletions()` (and thus the actual `deleteFile` calls) is invoked **only inside the `try` block, only after** `createProductWithId`/`updateProduct` has already resolved successfully, never in `catch` or `finally`. A failed save therefore cannot delete a Storage object the live product still references. No path found where a failed save deletes an image.
- **FUNC-02 (`comma-list-input.tsx` + `commaList.ts`):** Confirmed `CommaListInput` keeps free-typing local `raw` state and only calls `parseCommaList` on `onBlur`, so a trailing comma is never stripped mid-typing. Confirmed both `ProductForm.tsx` call sites (`thicknessOptions`, `variant.values`) use this component rather than a raw `<Input>`.

All six fixes **withstand this code review** — no regressions or bypasses identified.

### 5. Fresh test run (this verification session)

| Suite | Result |
|---|---|
| `npm run lint` | Clean |
| `npm run build` | Clean (1,197.90 kB JS bundle, pre-existing size warning unrelated to this batch) |
| `npm --prefix functions run build` | Clean |
| `npm run test:unit` | **51/51 passed** |
| `npm run test:rules` | **63/63 passed** |
| `npm run test:integration` | **26/26 passed** |

No emulator processes remained listening after any run (verified via `netstat` after `test:rules` and after `test:integration`).

### 6. Unresolved risks (carried forward + newly identified)

- **New, from this verification:** `tests/integration/auth-roles.test.ts` has no explicit fail-closed guard (relies on nothing being bound to `127.0.0.1:9099`/`:5001`) — see §1 above.
- **New, from this verification:** `functions/src/admin.ts` initializes the Admin SDK with no emulator-host guard — see §3 above. Currently inert (no non-emulated Admin API is called anywhere in `functions/src/`), but structurally unprotected against future additions.
- **Carried forward, unchanged from Batch 1:** no React component/browser testing infrastructure exists, so FUNC-01/FUNC-02/FUNC-05 are verified at the pure-logic level only; the manual browser QA steps documented in the Batch 1 section above have not been executed.
- **Carried forward, unchanged from Batch 1:** FUNC-03/04/06/07/08/09, SEC-03/04/05/06/07, A11Y-01, and PERF-01 remain untouched and open.

### Verdict

**APPROVED FOR BATCH 2**

Rationale: all six Batch 1 fixes are verified correct by direct code re-inspection, all claimed test counts were independently reproduced in this session (51/51 unit, 63/63 rules, 26/26 integration, lint and both builds clean), the fail-closed emulator guards for `testAdmin.ts` and `firebase-client-init.test.ts` were proven to actually fail closed with zero emulators running, environment isolation (`.env.test` → `demo-shree-creation`) was proven to actually take effect rather than merely exist, and the ADC warning was traced to its root cause and confirmed inert against the current codebase. The two residual risks identified in this pass (`auth-roles.test.ts`'s missing guard, `functions/src/admin.ts`'s missing guard) are real but narrow, well-understood, not exploitable by the current code, and are recommended as small, specific items for whichever batch addresses EMU-01's remaining surface — they do not block Batch 2 from proceeding, but should not be forgotten.

Phase 4 is **not** marked complete. Batch 2 has **not** been started.

---

## Emulator Isolation Hardening — Pre-Batch 2

**Date:** 2026-12-11. **Scope:** Closes the two residual risks identified in the preceding "Batch 1 — Final Safety Verification" section: `tests/integration/auth-roles.test.ts`'s missing fail-closed guard, and `functions/src/admin.ts`'s unguarded Admin SDK initialization. No other file was touched. No billing, deployment, production writes, or ADC-based production access occurred. Nothing was committed or pushed. Batch 2 and guest checkout were **not** started.

**Initial state:** branch `main`, commit `5f3380c` ("Version-3"), clean working tree (the Batch 1 work had been committed by the user since the last session). No emulator ports were listening before any change was made.

### Exact files changed

- **New:** `tests/integration/emulatorSafety.ts` — a shared `assertEmulatorSafety(callerLabel, requiredHostVars)` helper, used by all four integration test files below instead of duplicating the same check four times.
- **Modified:** `tests/integration/testAdmin.ts` — delegates its existing guard to the shared helper (same behavior, now also checks `GCLOUD_PROJECT`).
- **Modified:** `tests/integration/firebase-client-init.test.ts` — delegates to the shared helper; now imports `EXPECTED_TEST_PROJECT_ID` from it instead of redeclaring the constant locally.
- **Modified:** `tests/integration/auth-roles.test.ts` — **newly guarded.** Previously had no safety check at all.
- **Modified:** `functions/src/admin.ts` — new `assertAdminSdkEmulatorSafety()`, called before `initializeApp()`.

### Exact guard conditions

**`tests/integration/emulatorSafety.ts`** (shared by all four integration test files):
1. Every host env var the specific caller passes in must be set (`FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` / `FIREBASE_STORAGE_EMULATOR_HOST`, as applicable to what that file actually uses) — else throw an explicit, named error before any Firebase SDK is touched.
2. If `GCLOUD_PROJECT` is set at all, it must equal `demo-shree-creation` — else throw. This was added as a second, independent layer: it is the one signal every `firebase emulators:exec`/`emulators:start` invocation injects regardless of which specific services a given test file happens to use (confirmed empirically — see below), so it catches "the harness is running, but against the wrong project" even for a file whose own required-host-var list wouldn't otherwise detect that.
3. Per-file required host vars: `testAdmin.ts` → Firestore + Auth (unchanged from before); `firebase-client-init.test.ts` → Firestore + Auth + Storage (unchanged); **`auth-roles.test.ts` → Auth (new)** — this file only touches Auth and Functions directly, and there is no official per-service emulator-host env var for Functions, so its Auth requirement plus the shared `GCLOUD_PROJECT` check together close the gap.

**`functions/src/admin.ts`** (`assertAdminSdkEmulatorSafety()`, called before `initializeApp()`):
1. If `process.env.FUNCTIONS_EMULATOR !== 'true'`, return immediately — never blocks a real deployment or any other context. This is the one env var confirmed (see below) to be injected exclusively into the real Cloud Functions runtime process when and only when it is running inside the Functions Emulator — it is never present in a deployed function, so this guard structurally cannot fire in production.
2. If `FUNCTIONS_EMULATOR === 'true'`, require `FIRESTORE_EMULATOR_HOST`, `FIREBASE_AUTH_EMULATOR_HOST`, and `FIREBASE_STORAGE_EMULATOR_HOST` all to be set — else throw before `initializeApp()` runs. This is the actual danger case: the Functions Emulator running (e.g. someone runs `firebase emulators:start --only functions` alone) while Firestore/Auth/Storage are not also emulated, which would otherwise let every Admin SDK call in this file fall back to Application Default Credentials against the real `shree-creation-2e768` project.
3. If `GCLOUD_PROJECT` is set and does not equal `demo-shree-creation`, throw — catches the emulator being pointed at the wrong project even when all three host vars are present.
4. This check is driven entirely by a server-side-only process environment variable set by the Firebase CLI itself — nothing a browser bundle or any client-side flag can set or influence, so it cannot be bypassed from the client.

### How the guard conditions were derived (not assumed)

Before writing the `admin.ts` guard, I measured — rather than guessed — exactly which env vars the Firebase CLI actually injects, in two different places:

1. **Into the wrapper process** (`firebase emulators:exec --only auth,firestore,storage,functions --project demo-shree-creation "node -e ...">`): confirmed `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199`, `GCLOUD_PROJECT=demo-shree-creation`. No Functions-specific host var exists at this layer.
2. **Into the actual Cloud Functions runtime process** (the separate child process the Functions Emulator spawns to execute `admin.ts` and the exported functions — not the wrapper script): temporarily added a one-line debug log to `admin.ts` (`console.log('[DEBUG-ENV]', JSON.stringify({...}))`), rebuilt, triggered a functions-emulator startup via `firebase emulators:exec --only auth,firestore,storage,functions`, captured the output, then **fully reverted the file** before writing the real guard. Result: `FUNCTIONS_EMULATOR=true`, `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `FIREBASE_STORAGE_EMULATOR_HOST=127.0.0.1:9199`, `GCLOUD_PROJECT=demo-shree-creation` — confirming `FUNCTIONS_EMULATOR=true` is real, present, and exactly the signal needed to distinguish "running inside the Functions Emulator" from "running as a real deployed function" without guessing.

### Direct test results without emulators

Confirmed zero emulator ports listening (`netstat`) immediately before this run. Ran each integration test file directly via `npx vitest run <file>`, bypassing `firebase emulators:exec` entirely:

| File | Before this hardening | After this hardening |
|---|---|---|
| `firebase-client-init.test.ts` | Failed closed (pre-existing guard) | Failed closed — same explicit error, now via the shared helper, 992ms, 0 tests run |
| `business-flow.test.ts` | Failed closed (via `testAdmin.ts`) | Failed closed — same, 3.74s, 0 tests run |
| `custom-request-status.test.ts` | Failed closed (via `testAdmin.ts`) | Failed closed — same, 2.73s, 0 tests run |
| `auth-roles.test.ts` | **Failed only by accident** (`auth/network-request-failed` — nothing was listening on the hardcoded ports, not an explicit safety check) | **Now fails closed by design** — explicit `tests/integration/auth-roles.test.ts: required emulator environment variable(s) FIREBASE_AUTH_EMULATOR_HOST not set` error, 716ms, 0 tests run, 0 network activity |

Every refusal was an explicit, named safety error (not an ordinary connection-refused error), and no file initialized any Firebase SDK or made any network request before refusing.

Additionally, the `functions/src/admin.ts` guard was proven directly (not just by absence of failure) using three isolated `node -e "require('./lib/admin.js')"` invocations with hand-set env vars, before any emulator was involved:

1. `FUNCTIONS_EMULATOR=true` with no emulator host vars set → **threw** the expected "Refusing to initialize the Admin SDK" error immediately.
2. `FUNCTIONS_EMULATOR=true` with all three host vars set but `GCLOUD_PROJECT=shree-creation-2e768` → **threw** the expected project-mismatch error immediately.
3. `FUNCTIONS_EMULATOR` unset (simulating a real deployment) → **no error**, confirming the guard does not interfere with legitimate production initialization.

### Emulator-backed test results

Ran the full documented sequence via the official emulator-wrapped commands (nothing invoked directly):

| Command | Result |
|---|---|
| `npm run lint` | Clean |
| `npm --prefix functions run build` | Clean |
| `npm run build` | Clean |
| `npm run test:unit` | **51/51 passed** |
| `npm run test:rules` | **63/63 passed** |
| `npm run test:integration` | **26/26 passed** |

The `admin.ts` guard's `FUNCTIONS_EMULATOR === 'true'` branch is live during every `test:integration` run (confirmed via the debug-log measurement above) and did not block any of the 10 real Cloud Functions this run exercises (`onUserCreated`, `bootstrapInitialAdmin`, `updateUserRole`, `createQuotation`, `acceptQuotation`, `updateOrderStatus`, `recordPayment`, `onReviewCreated`, `moderateReview`, `updateCustomRequestStatus`) — all continued to execute and pass normally, because all three required host vars are present in this environment.

### Environment loading behavior

Unchanged from the prior "Batch 1 — Final Safety Verification" section: `.env.test` (`VITE_FIREBASE_PROJECT_ID=demo-shree-creation`) is loaded by Vite/Vitest's default `'test'` mode ahead of `.env.local`, and this was re-confirmed to still hold in this session — `firebase-client-init.test.ts`'s project-id assertion passed during the fresh `test:integration` run above, and `.env.local`'s real `shree-creation-2e768` project ID never reaches any test.

### `.env.test` tracking status

**Tracked.** `git ls-files .env.test` returns the file — it is committed (part of the `Version-3` commit made since the last session), contains only the non-secret dummy emulator values documented in `docs/FIREBASE_SETUP.md` §Path A (no API secrets, no real credentials), and is explicitly allow-listed in `.gitignore` via `!.env.test` alongside the pre-existing `!.env.example`. This gives the reproducibility the task asked for: anyone who clones the repository gets the same `demo-shree-creation` test configuration without any manual setup step.

### Admin SDK safety behavior

See "Exact guard conditions" above. Net effect: `functions/src/admin.ts`'s Admin SDK initialization is now guarded specifically against the one dangerous configuration it could previously reach silently — Functions Emulator running without its sibling emulators — while remaining a no-op (and therefore zero-risk to) any real deployment, because the guard's trigger condition (`FUNCTIONS_EMULATOR === 'true'`) is a value only the Firebase CLI's own emulator runtime sets, never present in production, and never settable by a browser-side variable.

### ADC warning — analysis and remaining limitations

The warning (`Application Default Credentials detected. Non-emulated services will access production using these credentials. Be careful!`) still appears once per `test:integration` run, unchanged. It is printed unconditionally by the Firebase CLI's Functions Emulator at startup whenever it detects ADC on the host machine — **it fires regardless of whether any function code actually calls a non-emulated service**, so its mere presence was never, by itself, evidence of either a leak or of safety. What changed in this hardening pass is not the warning (which cannot be suppressed without hiding a true statement about the host's credential state, and was never asked to be suppressed) but what happens *if* that warning's scenario ever became real: before this change, a Functions-Emulator-without-Firestore/Auth/Storage misconfiguration, or a future function calling an Admin SDK service outside Auth/Firestore/Storage, would have silently used ADC against the real project; now, for the "misconfigured `--only` flag" case specifically, `admin.ts` throws before any such call can happen. **Remaining limitation, stated plainly:** this guard only checks for the presence of Firestore/Auth/Storage emulator hosts — it does not and cannot detect a function that calls a genuinely different, still-non-emulated Admin SDK service (e.g. `getMessaging()`, Secret Manager) that might be added later; an audit of `functions/src/*.ts` (repeated in this session) still finds no such usage today, so this remains a structural safeguard against a future change, not evidence that no further auditing will ever be needed when new Admin SDK calls are added.

### Final Git status

```
 M functions/src/admin.ts
 M tests/integration/auth-roles.test.ts
 M tests/integration/firebase-client-init.test.ts
 M tests/integration/testAdmin.ts
?? tests/integration/emulatorSafety.ts
```

Nothing committed, nothing pushed, nothing staged.

### Confirmation

No deployment, billing change, Blaze upgrade, production Storage resource creation, or production Firestore/Auth/Storage write occurred at any point in this session. All emulator processes used for verification were stopped afterward and `netstat` confirmed ports 4000/5001/8080/9099/9199/9150 were not listening at the end of the session. No secrets, API keys, or `.env.local` values were printed at any point — only variable names were inspected via `grep -o '^[A-Z_]*='`.

**Phase 4 remains not complete. Batch 2 and guest checkout were not started.**

---

## 11. Recommended Fix Order

1. **Critical / Immediate Production-Data & Emulator Safety**
   - Add fail-closed `FIRESTORE_EMULATOR_HOST` / `FIREBASE_AUTH_EMULATOR_HOST` assertions to `tests/integration/testAdmin.ts` (`EMU-01`).
   - Isolate `firebase-client-init.test.ts` to `demo-shree-creation` so `.env.local`'s `shree-creation-2e768` project ID is never mixed into single-project emulator runs (`EMU-01`).
2. **High Security & Authorization Issues**
   - Lock `customRequests` customer `update` rule in `firestore.rules` so customers cannot mutate `status` or `quotationId`, and add a rules test proving the owner is denied (`SEC-01`).
   - Enforce `reviews/${reviewId}/` prefix validation in `functions/src/reviews.ts` `moderateReview` (`SEC-02`).
3. **Data Integrity & Functional Bugs**
   - Fix stale-closure multi-image upload loss and premature Storage deletion in `ProductImageUploader.tsx` (`FUNC-01`, `FUNC-05`).
   - Fix comma-stripping inputs in `ProductForm.tsx` (`FUNC-02`), `<Link>` navigation, `type` selector, validation gaps (`FUNC-07`), and `ProductEditRoute` keying (`FUNC-06`).
   - Make `updateCustomRequestStatus` transactional, block transitions out of `'quoted'`/`'converted'`, log actual `actorRole`, and validate `requestId` (`SEC-03`).
   - Fix `CustomRequestDetailRoute.tsx` object-URL revocation leak and `application/pdf` attachment rendering (`FUNC-04`).
4. **Medium Issues**
   - Add category image upload UI to `CategoryFormDialog.tsx` (`FUNC-03`).
   - Add `try/catch` to `requestArchive`, reset `ProductList` page on filter changes, exclude `'cancelled'`/`'returned'` from `pendingPayments` (`FUNC-08`).
   - Tighten `firestore.rules` on `reviews` updates (`SEC-05`), `customRequests` seller updates (`SEC-04`), and `products`/`categories`/`users` validation (`SEC-06`).
   - Re-run `npm run test:rules` and `npm run test:integration` locally and perform manual browser QA on all 7 seller screens.
5. **UI, Accessibility, and Performance Improvements**
   - Add `React.lazy()` route code-splitting in `src/App.tsx` to resolve the 1.2 MB Vite chunk warning (`PERF-01`).
   - Add `Dialog` focus trapping/restoration, `focus-visible:opacity-100` on image remove buttons, `color-scheme` CSS tokens, and `ToastProvider` `aria-live` (`A11Y-01`).
   - Fix `firestore.indexes.json` (`FUNC-09`), remove unused `class-variance-authority`, and align `functions` ESLint/Node tooling (`PERF-01`).
