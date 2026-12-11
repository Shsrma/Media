# Shree Creation — Phase 4 Frontend Architecture & UI/UX Audit

**Project:** Shree Creation (`E:\A\my projects\Media\Media`)  
**Stack:** React 19.3.1, TypeScript ~6.0.3, Vite 8.4.2, Tailwind CSS v4 (`@tailwindcss/vite`), Framer Motion 15.0.2, Lucide React, Firebase 13.5.0  
**Audit Date:** 2026-12-11  
**Audit Scope:** Full inspection of existing routes, pages, components, styling/theme tokens, accessibility, responsiveness, emulator runtime readiness, and architectural roadmap for Administration (God Admin, Super Admin, Staff), Guest Checkout, Customer Account, and Firestore-only Backup/Restore.  
**Constraints Respected:** No application source files, rules, package dependencies, or Firebase production configurations were modified; no production writes, deployments, billing changes, commits, or pushes were performed; Claude's existing work was left untouched.

---

## Executive Summary

The Phase 4 implementation delivers a clean, modular TypeScript codebase for the seller workspace (`/seller/*`), with 14 custom Tailwind UI primitives, a shared `SellerLayout`, pure unit-tested form validators, real Firestore `getCountFromServer` dashboard aggregates, and server-trusted Cloud Function integration (`updateCustomRequestStatus`). Batch 1 remediations (`SEC-01`, `SEC-02`, `EMU-01`, `FUNC-01`, `FUNC-02`, `FUNC-05`) and Pre-Batch 2 emulator safety hardening are intact in the working tree.

However, **the UI is not yet production-ready**, and **live interactive browser verification is currently BLOCKED** by missing Chrome DevTools MCP tooling (`chrome_devtools` MCP server unavailable in the browser subagent). Static and runtime build/emulator checks (`npm run lint`, `npm run build`, `npm run test:unit` 51/51, `npm run emulators`, `vite --mode test`, and local emulator seeding) all succeeded cleanly against `demo-shree-creation`.

Code-level UI/UX inspection identified several high-priority defects that remain open:
- **WCAG AA contrast failure in Light theme** on primary (`#07b6d5` with white text, ~2.43:1) and secondary (`#23a997` with white text, ~2.9:1) buttons, plus flat light-mode glassmorphism (`--glass-bg` identical to `--background`, no ambient backdrop gradients).
- **Variant row state corruption (`ProductForm.tsx`)**: using array index `key={idx}` with stateful `CommaListInput` causes remaining variant rows to display deleted rows' text when removing an earlier row, and pressing `Enter` to submit drops unblurred `CommaListInput` edits.
- **Controlled number input defect (`ProductForm.tsx`)**: typing `0` into `basePricePaise` resets the input to `''`, preventing entry of sub-rupee decimals starting with `0` (e.g., `0.50`).
- **Broken PDF attachment previews & object URL memory leak (`CustomRequestDetailRoute.tsx`)**: `application/pdf` attachments spin indefinitely (`<Loader2 />`), `new Blob([bytes])` omits MIME `contentType`, and `URL.revokeObjectURL` closes over an empty `{}` object.
- **Missing accessibility foundations**: `Dialog` lacks focus trapping and focus restoration; `ToastProvider` lacks `aria-live="polite"` and collides with `SellerMobileNav` on mobile viewports; form validation errors lack `aria-invalid` / `aria-describedby`.
- **Disconnected seller shell & stale Phase 1 auth screens**: `SellerLayout` has no sign-out or storefront link; `Home.tsx` and `Account.tsx` remain Phase 1 placeholders; public storefront and guest checkout do not exist yet.

---

## 1. Existing Pages and Routes

Verified from [`src/App.tsx`](file:///e:/A/my%20projects/Media/Media/src/App.tsx) and compared against [`docs/ROUTE_MAP.md`](file:///e:/A/my%20projects/Media/Media/docs/ROUTE_MAP.md):

| Path | Component | Access Guard | Status & Observations |
|---|---|---|---|
| `/` | `Home` (`src/routes/Home.tsx`) | Public | **Phase 1 stub.** Displays "Phase 1: Firebase backend foundation", auth links, and theme toggle. No storefront, product catalogue, categories, or custom-request entry. |
| `/login` | `Login` (`src/routes/Login.tsx`) | Public | Functional email/password login via `loginWithEmail`. Redirects to `location.state.from` or `/account`. Uses raw `<input>`/`<button>` instead of UI kit. |
| `/register` | `Register` (`src/routes/Register.tsx`) | Public | Functional registration (name, email, optional E.164 phone, password) -> navigates to `/verify-email`. Raw HTML controls. |
| `/forgot-password` | `ForgotPassword` (`src/routes/ForgotPassword.tsx`) | Public | Functional password reset email form. Raw HTML controls. |
| `/403` | `Forbidden` (`src/routes/Forbidden.tsx`) | Public | Minimal 403 card with link back to `/`. |
| `/verify-email` | `VerifyEmail` (`src/routes/VerifyEmail.tsx`) | `ProtectedRoute` (any signed-in user) | Resends verification email via `resendVerificationEmail`. No auto-refresh/redirect once verified. |
| `/account` | `Account` (`src/routes/Account.tsx`) | `ProtectedRoute` (any signed-in user) | **Phase 1 stub.** Shows email, verified flag, role, and Sign out button. Still displays `"Phase 1 placeholder — full profile UI comes later."` |
| `/seller` | `SellerHome` (`src/routes/SellerHome.tsx`) | `ProtectedRoute roles={['seller', 'superAdmin']}` + `SellerLayout` | **Implemented (Phase 4).** 8 `StatCard` metrics from `getCountFromServer`, loading skeletons, error + retry, empty-activity alert. |
| `/seller/products` | `ProductList` (`src/features/products/ProductList.tsx`) | Same | **Implemented (Phase 4).** Search, category filter, Active/Archived filter, client-side pagination (`PAGE_SIZE = 10`), archive/restore. |
| `/seller/products/new` | `ProductNewRoute` (`src/routes/seller/ProductNewRoute.tsx`) | Same | **Implemented (Phase 4).** Wraps `ProductForm mode="create"`. |
| `/seller/products/:id/edit` | `ProductEditRoute` (`src/routes/seller/ProductEditRoute.tsx`) | Same | **Implemented (Phase 4).** Fetches product by `id`, renders `ProductForm mode="edit"`. |
| `/seller/categories` | `CategoryManagementRoute` (`src/routes/seller/CategoryManagementRoute.tsx`) | Same | **Implemented (Phase 4).** List table, `CategoryFormDialog`, live product-count archive confirmation dialog, restore. |
| `/seller/materials` | `MaterialManagementRoute` (`src/routes/seller/MaterialManagementRoute.tsx`) | Same | **Implemented (Phase 4).** List table, `MaterialFormDialog`, archive/restore. |
| `/seller/custom-requests` | `CustomRequestListRoute` (`src/routes/seller/CustomRequestListRoute.tsx`) | Same | **Implemented (Phase 4).** Search by title, status filter, unpaginated table (capped at 300 docs). |
| `/seller/custom-requests/:id` | `CustomRequestDetailRoute` (`src/routes/seller/CustomRequestDetailRoute.tsx`) | Same | **Implemented (Phase 4).** Request specs, customer join (`users/{uid}`), private attachments via `getPrivateFileObjectUrl`, `updateCustomRequestStatusFn` caller. |
| `*` | `<Navigate to="/" replace />` | Public | Silently redirects unknown routes to `/` instead of a 404 page. |

**Planned routes in `docs/ROUTE_MAP.md` not yet implemented:**
- Public storefront: `/products`, `/products/:slug`, `/categories/:slug`, `/about`, `/contact`.
- Customer workflows: `/cart`, `/checkout`, `/custom-requests/new`, `/custom-requests`, `/custom-requests/:id`, `/quotations/:id`, `/orders`, `/orders/:id`, `/orders/:id/review/:productId`, `/notifications`.
- Seller workflows: `/seller/inventory`, `/seller/quotations`, `/seller/quotations/:id/edit`, `/seller/orders`, `/seller/orders/:id`, `/seller/returns`, `/seller/reviews`, `/seller/coupons`, `/seller/reports`.
- Admin workflows: `/admin/users`, `/admin/settings`, `/admin/audit-logs` (plus future God Admin & Staff permissions routes).

---

## 2. Existing Components and Reusable UI Patterns

### 2.1 UI Primitive Kit (`src/components/ui/`)

| File | Component(s) | Pattern & Notes |
|---|---|---|
| `button.tsx` | `Button` | 5 variants (`primary`, `secondary`, `outline`, `ghost`, `destructive`), 4 sizes (`sm`, `md`, `lg`, `icon`), `loading` spinner state. Note: `class-variance-authority` is installed in `package.json` but unused; variants are plain record maps. |
| `input.tsx` | `Input` | `forwardRef`, `h-10`, `bg-surface`, `focus-visible:ring-2`. |
| `textarea.tsx` | `Textarea` | `forwardRef`, `min-h-24`, `bg-surface`. |
| `select.tsx` | `Select` | Native `<select>` wrapped with custom `ChevronDown` icon. |
| `label.tsx` | `Label` | Block label (`mb-1.5 text-sm font-medium`). |
| `checkbox.tsx` | `Checkbox` | Styled native `<input type="checkbox">` (`h-4 w-4`). |
| `comma-list-input.tsx` | `CommaListInput` | Holds local `raw` string state and parses via `parseCommaList` on `onBlur`. |
| `card.tsx` | `Card`, `CardHeader`, `CardTitle`, `CardContent` | Uses `.glass-panel rounded-xl shadow-sm`. |
| `badge.tsx` | `Badge` | 5 variants (`default`, `success`, `warning`, `danger`, `muted`). |
| `alert.tsx` | `Alert` | 3 variants (`info`, `error`, `success`) with Lucide icons; sets `role="alert"` for `error`. |
| `dialog.tsx` | `Dialog` | Portal to `document.body`, `AnimatePresence` backdrop + panel, `Escape` key handler, backdrop click-to-close. |
| `empty-state.tsx` | `EmptyState` | Centered icon badge, title, optional description, optional CTA `action` slot. |
| `skeleton.tsx` | `Skeleton` | `animate-pulse rounded-md bg-muted`. |
| `ToastProvider.tsx` + `toast-context.ts` | `ToastProvider`, `useToast` | Portal toast stack (`success`, `error`, `info`) with 5s auto-dismiss and manual close button. |

### 2.2 Layout, Routing & Feature Components

- **Layout (`src/components/layout/`):** `SellerLayout`, `SellerSidebar` (desktop `lg:flex`), `SellerMobileNav` (fixed bottom bar `< lg`), `sellerNavItems.ts` (5 navigation items).
- **Routing (`src/components/routing/`):** `ProtectedRoute` checks `initializing`, `!user`, and `roles` against Firebase Auth custom claim `role` from `AuthProvider`.
- **Dashboard (`src/features/dashboard/`):** `StatCard`, `useSellerDashboardStats`.
- **Products (`src/features/products/`):** `ProductList`, `ProductForm`, `ProductImageUploader`.
- **Categories (`src/features/categories/`):** `CategoryFormDialog` (uses keyed inner `CategoryFormFields` remount pattern).
- **Materials (`src/features/materials/`):** `MaterialFormDialog` (uses keyed inner `MaterialFormFields` remount pattern).

### 2.3 Key Reusable Patterns Observed

- **Discriminated-union async state:** Routes consistently model `loading | error | not-found | ready` states with `Skeleton`, `Alert` + `Retry`, and `EmptyState`.
- **Keyed dialog form remounting:** `CategoryFormDialog` and `MaterialFormDialog` conditionally render inner `*FormFields` keyed by `id ?? 'new'` when `open` is true, avoiding `useEffect` state-sync bugs.
- **Pre-allocated Firestore IDs for Storage uploads:** `ProductForm` allocates `doc(typedCollection('products')).id` on mount so `ProductImageUploader` can upload to `catalogue/{productId}/...` before saving, paired with `pendingDeletionQueue` to defer Storage deletion until save succeeds.
- **Auth/Home divergence:** `Login`, `Register`, `ForgotPassword`, `VerifyEmail`, `Account`, `Forbidden`, and `Home` do **not** use the UI primitive kit (`Button`, `Input`, `Label`, `Card`, `Alert`), creating visual and behavioral inconsistency.

---

## 3. Responsive Design Problems

1. **Toast stack overlaps `SellerMobileNav` and risks horizontal clipping on mobile (`ToastProvider.tsx` L35):**
   - Container uses `fixed bottom-4 right-4 z-[100] flex w-full max-w-sm flex-col gap-2`.
   - Below `lg` (`1024px`), `SellerMobileNav` is `fixed inset-x-0 bottom-0 z-40` (~60px tall). A toast at `bottom-4` covers the bottom navigation bar and sits partly off-screen on 320px–375px screens because `left-4` is not set alongside `w-full max-w-sm`.
   - **Fix:** Use `fixed bottom-20 left-4 right-4 sm:left-auto sm:bottom-4 sm:right-4 lg:bottom-4` (or `top-4` on mobile).

2. **5-item `SellerMobileNav` label truncation on narrow phones (`SellerMobileNav.tsx` L7-23):**
   - Renders 5 equal `flex-1` items (`Dashboard`, `Products`, `Categories`, `Materials`, `Custom requests`) in a single bottom row. On 320px–375px viewports (`~64–75px` per item), `"Custom requests"` and `"Categories"` truncate (`truncate` span) or crowd adjacent icons.
   - **Fix:** Shorten mobile label (`Requests`) or move secondary links (`Categories`, `Materials`) into a mobile drawer / "More" sheet, keeping <= 4 primary bottom-bar destinations.

3. **Data tables force horizontal scrolling on mobile (`ProductList.tsx` L173, `CategoryManagementRoute.tsx` L135, `MaterialManagementRoute.tsx` L114, `CustomRequestListRoute.tsx` L115):**
   - All four management lists render 5-column `<table>` layouts inside `overflow-x-auto`. While page-level overflow is prevented, mobile sellers must horizontally pan to reach `Edit` / `Archive` / `View` action buttons.
   - **Fix:** Render stacked glass cards on `< md` (`md:hidden`) and keep the table for `md:block`.

4. **`SellerSidebar` is not sticky on tall pages (`SellerSidebar.tsx` L8):**
   - `aside` uses `h-svh` inside `flex min-h-svh`, without `sticky top-0`. On long pages like `/seller/products/new`, scrolling down scrolls the sidebar off the viewport, leaving blank background in the left 256px column below `100svh`.
   - **Fix:** Add `sticky top-0` (and `overflow-y-auto`) to `SellerSidebar`.

5. **Small-screen tightness in `MaterialFormDialog` & `ProductImageUploader`:**
   - `MaterialFormDialog.tsx` L107 uses `grid-cols-2` unconditionally (no `grid-cols-1 sm:grid-cols-2`), which is tight on 320px devices inside a `p-4` modal.
   - `ProductImageUploader.tsx` L153 hides the remove button at `opacity-0` until hover (`group-hover:opacity-100 focus-visible:opacity-100`). On touch phones/tablets, hover does not exist, so touch users see no visible delete affordance on uploaded product thumbnails unless focused.

---

## 4. Light / Dark Theme Problems

1. **WCAG AA contrast failures in Light theme (`src/index.css` L17-20, `button.tsx` L15-17):**
   - Light `:root` defines `--primary: 189 94% 43%` (`#07b6d5` cyan) and `--primary-foreground: 0 0% 100%` (white). White text on `#07b6d5` yields a contrast ratio of **~2.43:1** (fails WCAG AA 4.5:1 for normal text and 3:1 for large text).
   - Light `--secondary: 172 66% 40%` (`#23a997` turquoise) with `text-primary-foreground` (`#ffffff` in `Button` `secondary`) yields **~2.9:1** (also fails AA).
   - **Fix:** Either darken light-mode primary/secondary fills (e.g., deep cyan/teal `189 94% 28%` or electric navy-blue) or use dark foreground text (`230 35% 12%`) on bright cyan surfaces.

2. **Flat light-mode glassmorphism (`src/index.css` L7, L14-15, L78-83):**
   - In light mode, `--background` is `210 60% 98%` and `--glass-bg` is ALSO `210 60% 98%` mixed at 65% opacity over a plain solid `body` background. Without ambient radial gradients (ice blue, cyan, soft purple/magenta orbs) behind `.glass-panel`, `backdrop-filter: blur(16px)` has nothing to refract, making cards nearly indistinguishable from the page background except for a faint border.
   - Dark mode has the same lack of ambient depth: `--background` (`230 45% 7%`) and `--glass-bg` (`230 45% 10%`) over a flat canvas underutilize the target Liquid Glass direction (midnight navy + cyan/turquoise/electric blue/purple/magenta glows).
   - **Fix:** Add subtle, theme-aware ambient mesh gradients on the app shell background, differentiate `--glass-bg` luminosity from `--background` (e.g., frosted white `0 0% 100% / 72%` in light mode with specular top highlight border), and add crisp inner/outer elevation shadows.

3. **Missing `color-scheme` CSS property (`src/index.css` L5-46):**
   - Neither `:root` nor `.dark` sets `color-scheme: light;` / `color-scheme: dark;`. On Windows Chromium, native `<select>` `<option>` dropdown popups and native scrollbars can render light-theme system popups with inherited light text in dark mode (unreadable options), and date/number spin buttons follow OS theme rather than app theme.

4. **Hardcoded color classes and missing dark-mode consistency:**
   - `Login.tsx`, `Register.tsx`, `ForgotPassword.tsx`, and `VerifyEmail.tsx` use raw `text-red-500` / `text-emerald-500` instead of semantic `Alert` or `text-red-600 dark:text-red-400`.
   - `Home.tsx`, `Login.tsx`, `Register.tsx`, `ForgotPassword.tsx`, `VerifyEmail.tsx`, `Account.tsx`, and `Forbidden.tsx` use `rounded-lg` on `.glass-panel` while `Card` uses `rounded-xl`, and none of the auth/account pages offer a theme toggle.
   - `badge.tsx` uses Tailwind `amber` (`text-amber-600 dark:text-amber-400`) and `red`, while `--emerald` defined in `.dark` (`src/index.css` L44) is never wired into `@theme inline` (`--color-emerald` is missing, so components fall back to Tailwind's default `emerald-500`/`emerald-600`).

---

## 5. Accessibility Issues

1. **No focus trap or focus restoration in `Dialog.tsx`:**
   - Sets `role="dialog"` and `aria-modal="true"`, handles `Escape`, and closes on backdrop click, **but** does not move initial focus into the dialog on open, does not trap `Tab`/`Shift+Tab` inside the modal (keyboard focus escapes into background controls), and does not restore focus to the trigger element on close.
   - `description` is rendered as `<p>` without an `id` wired to `aria-describedby`.
   - Note: `title` uses `aria-label={title}` on the wrapper instead of `aria-labelledby` pointing to the `<h2>`.

2. **Missing live-region announcements in `ToastProvider.tsx`:**
   - The toast portal container has no `aria-live="polite"` or `role="status"` (and error toasts do not use `role="alert"`), so screen readers do not announce save/validation/upload feedback.
   - `showToast` creates 5s `setTimeout`s without cleanup on provider unmount.

3. **Unlinked form validation errors (`ProductForm.tsx`, `CategoryFormDialog.tsx`, `MaterialFormDialog.tsx`, Auth routes):**
   - Inline validation `<p>` tags (e.g., `ProductForm.tsx` L209, L221, L242, L247, L267, L279) have no `id`, and corresponding inputs do not set `aria-invalid={Boolean(errors.field)}` or `aria-describedby`.
   - `Login`, `Register`, and `ForgotPassword` rely on browser native `required` / `minLength` bubbles instead of accessible inline validation.

4. **Missing navigation landmarks (`SellerSidebar.tsx` L13, `SellerMobileNav.tsx` L7):**
   - Both `<nav>` elements lack `aria-label` (e.g., `aria-label="Seller desktop navigation"` and `aria-label="Seller mobile navigation"`), making landmark navigation ambiguous for assistive technologies.

5. **Touch & keyboard issues on `ProductImageUploader.tsx` and `ProductList` / tables:**
   - Remove image button (`ProductImageUploader.tsx` L153) is invisible (`opacity-0`) until hover/focus-visible, making it invisible on touchscreens.
   - Uploaded `<img>` previews (`ProductImageUploader.tsx` L143, `ProductForm.tsx` L507) use `alt=""` with no index or filename context.
   - `ProductList.tsx` L191 renders `<Star />` for featured products with no `aria-label` or screen-reader text.
   - No "Skip to main content" link exists in `SellerLayout.tsx` or public pages.

---

## 6. Browser Testing Results (and Emulator Test-Readiness)

### 6.1 Checks Executed and Verified

| Check | Command / Environment | Result | Evidence |
|---|---|---|---|
| ESLint | `npm run lint` | **Passed** (0 errors, 0 warnings) | Verified in sandbox |
| TypeScript + Vite Build | `npm run build` (`tsc -b && vite build`) | **Passed** (`1,197.90 kB` JS / `367.39 kB` gzip; chunk >500 kB warning) | Verified in sandbox |
| Unit Tests | `npm run test:unit` (`vitest run tests/unit`) | **51/51 passed** across 7 files | Verified in sandbox |
| Firebase Emulator Suite | `npm run emulators` (`--project demo-shree-creation`, `BypassSandbox: true`) | **Started cleanly** — Auth (`9099`), Firestore (`8080`), Storage (`9199`), Functions (`5001`, all 10 functions loaded, `assertAdminSdkEmulatorSafety()` active), Hosting (`5000`), UI (`4000`) | Emulator hub + function initialization logs verified |
| Vite Dev Server (Emulator-isolated) | `npx vite --mode test --port 5173` (`BypassSandbox: true`) | **Started cleanly** in 300ms using `.env.test` (`VITE_FIREBASE_PROJECT_ID=demo-shree-creation`, `VITE_USE_FIREBASE_EMULATORS=true`); HTTP `200` on `http://localhost:5173/` | `Invoke-WebRequest` status `200` |
| Emulator Fixture Seeding | `seed-emulator.mjs` (scratch Admin SDK script targeting `127.0.0.1:8080/9099/9199`, `demo-shree-creation`) | **Succeeded** — seeded `seller-audit@example.test`, `customer-audit@example.test`, `req-audit-1` (with PNG + PDF attachments), and `req-audit-quoted` | Script exit 0 |
| Cleanup Verification | Cancelled emulator/Vite tasks + `netstat` + `git status -s` | **Clean** — all ports closed, zero repo files modified | Verified in sandbox |

*(Note: `npm run test:rules` and `npm run test:integration` were not re-run in this UI audit session; `firebase --version` inside the default sandbox fails with `EPERM` reading `C:\Users\ankur\.config\configstore\firebase-tools.json`, which is expected for sandboxed CLI isolation and resolved when running emulator commands with elevated user permission.)*

### 6.2 Live Browser Inspection — **BLOCKED**

Live interactive browser testing via the `browser` subagent could **not** execute because the `chrome_devtools` MCP server / browser tools were unavailable in the browser subagent's environment.

**Exact error returned by the `browser` subagent:**
> `Cannot perform the browser audit because the chrome_devtools MCP server / browser tools are not available in my toolset (only read_file, send_message, list_resources, read_resource, and manage_task are exposed).`
> `Troubleshooting steps: 1. Check the DevToolsActivePort file of the user's default Chrome profile. 2. Check that the remote debugging port is open (chrome://inspect/#remote-debugging). 3. Verify if multiple processes are listening for the port and reconnect the chrome_devtools MCP server.`

No Playwright, Puppeteer, or `@testing-library/react` / `jsdom` test harness exists in `package.json`.

### 6.3 Browser Test-Readiness Checklist (Ready to Execute Once Chrome DevTools MCP Is Connected)

Launch with `npm run emulators` and `npx vite --mode test --port 5173` (ensuring `.env.test` isolates `projectId` to `demo-shree-creation`), then verify:
1. **Viewports & Themes:** Desktop (`1440x900`), Tablet (`768x1024`), Mobile (`375x812` & `320x568`) in both Dark and Light themes (`scrollWidth <= innerWidth`, native `<select>` contrast in dark mode, mobile bottom nav label fit, toast vs bottom nav overlap).
2. **Auth & Role Guard:** `/`, `/login`, `/register`, `/forgot-password`, `/verify-email`, `/account`, and `/403` when signed in as a `customer` visiting `/seller`.
3. **Dashboard (`/seller`):** Loading skeletons, 8 stat cards, empty-activity alert at all-zeros, error + Retry on stopped emulator.
4. **Categories (`/seller/categories`):** Empty state, create/edit validation, `Escape` / backdrop / `Tab` focus escape in `Dialog`, archive confirmation with live `countProductsInCategory`, restore.
5. **Materials (`/seller/materials`):** Empty state, create/edit validation, `0` cost handling, thicknesses comma list, archive/restore.
6. **Product List & Form (`/seller/products`, `/new`, `/:id/edit`):** Empty state, validation errors, `0` / `0.50` price input behavior, `CommaListInput` trailing comma + Enter-submit, variant row deletion index-key bug, multi-image concurrent upload + pending deletion queue on cancel vs save, live preview toggle, search/category/status filters + pagination page reset.
7. **Custom Requests (`/seller/custom-requests`, `/:id`):** Search/status filter, customer join, PNG preview vs PDF infinite spinner, `updateCustomRequestStatus` on `submitted` vs `quoted`/`converted` requests, not-found route errors.

---

## 7. Screenshots

**No screenshots could be captured** in this session because the `chrome_devtools` MCP server was unavailable in the `browser` subagent.

Recommended screenshot capture set once `chrome_devtools` is reconnected:
- `audit-home-dark.png` & `audit-home-light.png` (`1440x900`)
- `audit-seller-dashboard-dark.png` & `audit-seller-dashboard-light.png` (`1440x900`)
- `audit-seller-mobile-375.png` & `audit-seller-mobile-320.png` (capturing `SellerMobileNav` truncation & `ToastProvider` overlap)
- `audit-product-form-desktop.png` (showing `<select>` dark-mode dropdown & preview panel)
- `audit-custom-request-pdf.png` (confirming PDF `<Loader2 />` infinite spinner)

---

## 8. Broken or Incomplete Interactions (Code-Verified)

*Note: Batch 1 fixes (`EMU-01`, `SEC-01`, `SEC-02`, `FUNC-01` concurrent image upload updater, `FUNC-02` `CommaListInput` blur parsing, `FUNC-05` deferred Storage deletion) were verified present in the code. The following defects remain broken or incomplete:*

1. **Variant row deletion corrupts `CommaListInput` UI state (`ProductForm.tsx` L382-414, `comma-list-input.tsx` L23):**
   - `variantOptions.map((variant, idx) => <div key={idx} ...>)` uses array index `idx` as the React key, while `CommaListInput` stores `raw` in local `useState(() => value.join(', '))` with no prop sync. Deleting row `0` shifts row `1` into index `0`; React reuses the deleted row's `CommaListInput` instance, so the UI keeps displaying the deleted row's comma list even though `form.variantOptions` holds the remaining row's values.
2. **Pressing `Enter` inside `CommaListInput` drops unblurred edits (`comma-list-input.tsx` L30-31):**
   - Because `onChange` only updates `raw` and `parseCommaList` runs only on `onBlur`, pressing `Enter` to submit the form while focused inside Thickness options or Variant values submits stale state before `onBlur` runs.
3. **Price input clears `0` immediately (`ProductForm.tsx` L135, L264-265):**
   - `const priceRupees = form.basePricePaise ? (form.basePricePaise / 100).toString() : ''`. Typing `0` sets `basePricePaise = 0`, which immediately resets `priceRupees` to `''`, preventing sellers from typing `0.50` starting with `0`.
4. **`ProductEditRoute` fails to reset state on `:id` route changes (`ProductEditRoute.tsx` L19-58):**
   - Navigating from `/seller/products/idA/edit` to `/seller/products/idB/edit` keeps the old `ProductForm` mounted with `idA`'s `useState` values (`key={state.product.id}` is missing and `state` is not reset to `'loading'`).
5. **Incomplete `ProductForm` fields, validation, and full-page reload links (`ProductForm.tsx` L229, L314, L495-507; `productValidation.ts`):**
   - Empty-state `<a href="/seller/categories">` and `<a href="/seller/materials">` trigger full-page reloads, discarding unsaved form edits instead of using `<Link>`.
   - `ProductDoc.type` (`'catalogue' | 'custom_template'`) is hardcoded to `'catalogue'` with no UI selector.
   - `dimensions` (allows negative numbers / `NaN`), `variantOptions` (allows blank option names / empty values), and `slug` uniqueness are unvalidated.
   - `ProductPreviewImage` calls `getPublicFileUrl(path).then(...)` with no `.catch()`, risking unhandled promise rejections.
6. **Broken PDF previews & unrevoked object URLs in `CustomRequestDetailRoute.tsx` (L48-50, L65-87, L193-199, L237-246) & `firebase-storage.ts` (L120-124):**
   - `application/pdf` attachments pass `validateDesignFile`, yet lines 193-199 only render `<img>` for `image/*` or an icon on `attachmentErrors`, leaving PDFs spinning `<Loader2 />` forever.
   - `getPrivateFileObjectUrl` constructs `new Blob([bytes])` without `{ type: contentType }`.
   - `useEffect` cleanup closes over the initial empty `{}` `attachmentUrls` state, so `URL.revokeObjectURL` never revokes any blob URL on unmount.
   - If the customer's `users/{customerId}` document is missing or fails to load, the entire detail view errors out instead of gracefully showing `customer: null`.
   - The `Update status` `<Select>` and button remain enabled even when `request.status` is `'quoted'` or `'converted'`, and the backend `note` parameter is not exposed in the UI.
7. **Missing category image uploader & unhandled archive errors (`CategoryFormDialog.tsx` L79, `CategoryManagementRoute.tsx` L47-66):**
   - `CategoryFormDialog` hardcodes `imageUrl: ''` on create and omits image management despite `storage.rules` (`categories/{categoryId}/{fileName}`) and `storagePaths.categoryImage` existing.
   - `requestArchive` awaits `countProductsInCategory(category.id)` with no `try/catch` and no loading state; `confirmArchive` has no loading state on the destructive button; `sortOrder` is not validated against negative/`NaN` values.
8. **Product list filter/pagination bugs (`ProductList.tsx` L27, L107-130):**
   - Changing `search`, `categoryFilter`, or `availabilityFilter` does not reset `page` to `0`.
   - `availabilityFilter` filters `isActive` (`Active`/`Archived`) rather than `availabilityStatus` (`in_stock`/`made_to_order`/`out_of_stock`).
   - Client-side truncation caps (`500` products, `200` categories/materials, `300` custom requests) show no UI warning if exceeded, and `CustomRequestListRoute` has no pagination.
9. **Dashboard pending payment count includes cancelled/returned orders (`useSellerDashboardStats.ts` L36):**
   - `countOrdersByPaymentStatusIn(['unpaid', 'partial'])` counts all orders regardless of `status`, inflating pending payments with `cancelled` and `returned` orders.
10. **Disconnected Seller Navigation & No Code Splitting (`SellerLayout.tsx`, `src/App.tsx`):**
    - `SellerLayout` provides no Sign Out button, no user profile link (`/account`), and no link back to Storefront (`/`).
    - `src/App.tsx` eagerly imports every route and Firebase module into a single `1,197.90 kB` JS bundle.

---

## 9. UI Improvements Ranked by Severity

| Rank | Severity | Area | Issue | Files | Recommended Fix |
|---|---|---|---|---|---|
| 1 | **Critical** | Data Integrity / Forms | Variant `key={idx}` + stateful `CommaListInput` corrupts UI on row removal; `Enter` submit drops unblurred edits; price `0` resets to `''` | `ProductForm.tsx`, `comma-list-input.tsx` | Use stable variant IDs as React keys (or lift `raw` / sync `value` safely + parse on submit); keep raw `priceRupees` string state |
| 2 | **High** | Accessibility / Theme | Light-mode `--primary` (`2.43:1`) and `--secondary` (`2.9:1`) fail WCAG AA contrast with white text | `src/index.css`, `button.tsx` | Darken light-mode primary/secondary fills or adjust `--primary-foreground` to meet >= 4.5:1 |
| 3 | **High** | Functional / Memory | PDF custom-request attachments spin forever; object URLs never revoked; missing `Blob` MIME type; customer fetch failure breaks whole page | `CustomRequestDetailRoute.tsx`, `firebase-storage.ts` | Pass `contentType` to `Blob`, render PDF open/download card, track object URLs in `useRef` for revocation, isolate customer lookup failure |
| 4 | **High** | Responsive / Mobile | `ToastProvider` (`bottom-4 right-4`) overlaps `SellerMobileNav`; 5-item bottom bar truncates on 320–375px; tables require horizontal pan | `ToastProvider.tsx`, `SellerMobileNav.tsx`, `ProductList.tsx`, `*ManagementRoute.tsx` | Reposition mobile toasts (`bottom-20` or `top-4`), streamline bottom bar + "More" sheet, add mobile card views (`md:hidden`) |
| 5 | **High** | Accessibility | `Dialog` lacks focus trap/restoration and `aria-describedby`; `ToastProvider` lacks `aria-live="polite"`; form errors lack `aria-invalid`/`aria-describedby` | `dialog.tsx`, `ToastProvider.tsx`, `ProductForm.tsx`, `*FormDialog.tsx` | Implement focus trap + return-focus in `Dialog` (or adopt Radix Dialog), add `aria-live="polite"`, wire error IDs to inputs |
| 6 | **Medium** | Functional | `ProductEditRoute` missing `key={id}`; `<a href>` full reloads; missing `type` selector & dimension/variant validation; `ProductList` stale `page`; dashboard `pendingPayments` includes cancelled orders | `ProductEditRoute.tsx`, `ProductForm.tsx`, `ProductList.tsx`, `useSellerDashboardStats.ts` | Key `ProductForm`, switch to `<Link>`, add validation + `setPage(0)`, exclude terminal statuses from pending payments |
| 7 | **Medium** | Theme / Dark Mode | Missing `color-scheme: light/dark` breaks Windows native `<select>` popups; flat light-mode glassmorphism (`--glass-bg` == `--background`) | `src/index.css` | Set `color-scheme` per theme, add ambient Liquid Glass mesh backdrop + higher-contrast frosted surface tokens |
| 8 | **Medium** | Navigation / UX | `SellerLayout` lacks Sign Out, `/account`, and `/` links; `SellerSidebar` lacks `sticky top-0`; `CategoryFormDialog` omits image upload UI & archive loading/try-catch | `SellerLayout.tsx`, `SellerSidebar.tsx`, `CategoryFormDialog.tsx`, `CategoryManagementRoute.tsx` | Add account/sign-out footer menu in sidebar + header, add `sticky top-0`, wire `storagePaths.categoryImage` uploader |
| 9 | **Low** | Consistency / Perf | Auth/Home routes bypass UI primitive kit and show stale Phase 1 copy; 1.2 MB single JS bundle; unused `class-variance-authority` | `Home.tsx`, `Login.tsx`, `Register.tsx`, `Account.tsx`, `App.tsx`, `package.json` | Refactor Auth/Account onto UI primitives, add `React.lazy()` route splitting, remove unused `cva` or use it cleanly |

---

## 10. Recommended Component Architecture for Future Administration Dashboards

To support **God Admin** (technical administrator), **Super Admin** (business owner), **Staff** (up to 5 additional accounts with granular permissions), and **Audit Log / Security Events** cleanly alongside the existing Seller workspace:

### 10.1 RBAC & Permission Model (Frontend Mirror of Server-Trusted Claims)

- **Auth Custom Claims (`src/types/auth.ts`):**
  - Extend `Role` from `'customer' | 'seller' | 'superAdmin'` to `'customer' | 'staff' | 'seller' | 'superAdmin' | 'godAdmin'` (or keep `'seller'` mapped/deprecated cleanly if `staff` replaces/refines it).
  - Add granular `StaffPermissions` claim/profile map (enforced server-side by Cloud Functions + Firestore rules, read on the client via a `usePermissions()` hook):
    - `catalogue.read`, `catalogue.write`, `categories.manage`, `materials.manage`, `customRequests.read`, `customRequests.quote`, `orders.read`, `orders.production`, `payments.record`, `reviews.moderate`, `coupons.manage`, `reports.view`.
  - Enforce the **maximum 5 active staff accounts** cap atomically inside a Cloud Function transaction (checking a `settings/staffQuota` or `users` staff count), surfaced in the Staff UI as a live quota meter (`3 / 5 staff seats used`).
- **Route Guards:**
  - Upgrade `ProtectedRoute` to accept `roles?: Role[]` and `requiredPermission?: StaffPermission` (bypassed automatically for `superAdmin` and `godAdmin` as defined by business rules).

### 10.2 Layout & Shell Architecture

Refactor `SellerLayout` into a generalized, role-aware **`WorkspaceShell`** (`src/components/layout/WorkspaceShell.tsx`):
- `WorkspaceSidebar` (sticky, collapsible on tablet, role badge + workspace switcher for `superAdmin`/`godAdmin`, user profile + sign-out footer).
- `WorkspaceHeader` (breadcrumbs, global command/search trigger, notification bell, theme toggle).
- `WorkspaceMobileNav` (max 4 primary tabs + "More" `Sheet` drawer so 8–12 admin/seller routes never overflow on 320px phones).
- Separate lazy-loaded route prefixes in `src/App.tsx`:
  - `/seller/*` (Operations: Dashboard, Catalogue, Categories, Materials, Custom Requests, Quotations, Orders, Production, Reviews)
  - `/admin/*` (**Super Admin**: Business overview, Staff Management [<=5 seats], Granular Permission Matrix, Store Settings [tax/delivery/UPI details], Coupons, Sales Reports, Business Audit Logs)
  - `/god/*` (**God Admin**: System Health & Telemetry, Firebase/App Check & Config Diagnostics, Security Events & Failed Auth/Rule Denials, Backup & Restore Console [Firestore-only export/restore workflow], Role Escalation / Emergency Account Lockout)

### 10.3 Shared Admin UI Modules (`src/features/admin/` & `src/features/god/`)

- **`DataTableShell`**: Responsive table (`md+`) + stacked glass card list (`< md`), server-cursor pagination (`queryPage`), search, filter chips, empty/error states.
- **`StaffManagementView` + `StaffInviteDialog` + `PermissionMatrixEditor`**: Displays active/disabled staff seats (`X / 5`), grouped permission toggles with preset templates (e.g., *Catalogue Editor*, *Production & Dispatch*, *Support & Quotations*), and confirmation dialog on role/seat revocation (calling a Cloud Function that revokes refresh tokens + writes `auditLogs`).
- **`AuditLogViewer` + `AuditDiffDrawer`**: Filterable by `actorRole`, `action`, `targetType`, and date range; clicking a row opens a frosted glass side-drawer rendering `before` vs `after` JSON diffs. Accessed via an admin-only callable Cloud Function (matching `docs/SECURITY_PLAN.md` §2, since `auditLogs` denies direct client reads).
- **`SecurityEventsPanel` & `BackupRestoreConsole` (God Admin)**:
  - Security events feed (failed bootstrap attempts, role changes, privilege-denial spikes, suspended accounts).
  - Separate Backup & Restore workflow UI triggering server-side Firestore export/restore operations (Cloud Storage export buckets / scheduled backup status, point-in-time snapshot metadata, restore dry-run confirmation modal with typed confirmation guard — strictly Firestore-only, no MongoDB/dual-write).

---

## 11. Recommended Guest Checkout & Customer Account Screen Flow

### 11.1 Guest Checkout Flow (No Mandatory Login)

Designed to keep conversion friction low while preserving server-trusted pricing, order integrity, and secure guest tracking:

```text
[Catalogue / Product Detail]
        │ (Add to Cart -> Guest Cart persisted in localStorage)
        ▼
1. Cart Drawer / Page (/cart)
   - Line items (variant, thickness, material, customization note), qty +/-
   - Coupon code input (server-validated preview)
   - Order summary (subtotal, estimated delivery, tax)
   - Primary CTA: "Proceed to Checkout" (no login wall; optional "Sign in for saved addresses")
        │
        ▼
2. Contact & Verification Step (/checkout — Step 1)
   - Customer Name + Mobile Number (+91) or Email
   - Contact Verification: OTP / 6-digit verification code sent via Cloud Function
     (or Firebase Phone/Email Link / signed verification token) before order placement
   - Prevents spam/fake COD or manual-UPI orders without forcing full registration
        │
        ▼
3. Delivery Details Step (/checkout — Step 2)
   - Shipping address (Line 1, Line 2, City, State, PIN code, Delivery instructions)
   - Serviceability & delivery fee calculation (from `settings` / Cloud Function)
   - Manual payment method selection (UPI / Bank Transfer / Cash on Delivery or Advance)
        │
        ▼
4. Review & Place Order (/checkout — Step 3)
   - Calls `createGuestOrder` Cloud Function with cart items + verification token + address
   - Server recomputes prices/totals from live `products` docs and freezes `itemsSnapshot`
        │
        ▼
5. Order Confirmation & Optional Account Creation (/order-confirmed/:orderId)
   - Order ID, total, manual payment instructions (UPI QR/ID or bank details)
   - Secure Guest Tracking Link (contains a high-entropy `trackingToken` or signed lookup key)
   - Optional 1-click "Save your details for faster tracking & future orders" password card
     (links this guest order's verified email/phone to a newly created customer account)
        │
        ▼
6. Secure Guest Order Tracking (/track or /track/:orderId)
   - Requires Order ID + verified Mobile/Email (or signed tracking token from confirmation/SMS/email)
   - Displays 22-state timeline (`orderEvents`), design approval proofs (if customizable),
     payment status, and shipment tracking
```

### 11.2 Customer Account Screens (Optional Registration)

Accessible under `/account/*` for registered `customer` accounts (and linked seamlessly after post-order signup):
- **`/account` (Profile & Overview):** Name, verified email/phone badges, quick links to active orders/quotations, theme toggle, sign out.
- **`/account/addresses`:** CRUD for multiple saved delivery addresses + default address selector (reused automatically in Checkout).
- **`/account/orders` & `/account/orders/:id`:** Filterable order history, 22-state status timeline, manufacturing/QC photo gallery (via `getPrivateFileObjectUrl`), design proof approval/revision request action, shipment tracking, and "Request Return" / "Write Verified Review" triggers once `delivered`/`received`.
- **`/account/quotations` & `/account/quotations/:id`:** Custom request quotations list, itemized `costBreakdown`, `Accept` (via `acceptQuotationFn`), `Request Revision`, or `Reject`.
- **`/account/returns`:** Submit return/damage claim with photo upload and track return resolution status.
- **`/account/reviews`:** Pending/approved/rejected reviews submitted by the customer, plus eligible delivered items awaiting review.

---

## 12. Prioritized UI Implementation Plan

### Phase A — Phase 4 Stabilization & Accessibility Fixes (Immediate, 1–2 days)
1. Fix `ProductForm.tsx` data-corruption & input bugs: stable variant row keys, `CommaListInput` commit-on-submit/sync, raw `priceRupees` string state, `<Link>` empty-state links, `ProductEditRoute` `key={state.product.id}`, `ProductDoc.type` selector, `dimensions`/`variantOptions` validation, and `ProductPreviewImage` `.catch()`.
2. Fix `CustomRequestDetailRoute.tsx` & `firebase-storage.ts`: PDF preview/download card, `contentType` passed to `Blob`, `useRef` object-URL revocation, graceful missing-customer fallback, disabled status controls on `quoted`/`converted` requests.
3. Fix `CategoryManagementRoute.tsx` / `CategoryFormDialog.tsx` / `ProductList.tsx` / `useSellerDashboardStats.ts`: `try/catch` + loading on archive, category image upload UI, `setPage(0)` on filter change, exclude cancelled/returned orders from `pendingPayments`.
4. Fix critical UI/A11y defects: `Dialog` focus trap & restoration, `ToastProvider` `aria-live="polite"` + mobile positioning above bottom nav, `aria-invalid`/`aria-describedby` on form errors, `aria-label` on `<nav>`, `SellerSidebar` `sticky top-0` + Sign Out / Home links.

### Phase B — Liquid Glass Design System & Responsive Polish (2–3 days)
1. Fix Light-theme WCAG AA contrast (`--primary`, `--secondary`, `--primary-foreground`) and add `color-scheme: light/dark` to `src/index.css`.
2. Upgrade `.glass-panel` and shell background with theme-aware ambient radial mesh gradients (midnight navy/cyan/turquoise/purple/magenta in dark; white/ice-blue/frosted-cyan/purple in light).
3. Add mobile stacked card views (`md:hidden`) for Seller tables and condense `SellerMobileNav` to <= 4 tabs + "More" sheet.
4. Refactor `Home`, `Login`, `Register`, `ForgotPassword`, `VerifyEmail`, `Account`, and `Forbidden` to use the UI primitive kit + shared `ThemeProvider` toggle.
5. Add route-level `React.lazy()` + `Suspense` splitting in `src/App.tsx` to eliminate the 1.2 MB single-chunk build warning.

### Phase C — Public Storefront & Guest Checkout (4–6 days)
1. Build public storefront shell (`PublicHeader`, `PublicFooter`, `MobileBottomBar`) + `/` Home (hero, featured products, category showcase, custom manufacturing CTA).
2. Build `/products`, `/products/:slug`, `/categories/:slug`, `/about`, `/contact` (WhatsApp click-to-chat).
3. Build Guest Cart (`CartContext` + `localStorage` persistence) and multi-step Guest Checkout (`/cart`, `/checkout`, contact verification, delivery details, manual payment instructions, `/order-confirmed/:id`, `/track`).
4. Build optional post-order registration + guest-order linking flow.

### Phase D — Customer Account & Custom Manufacturing Flow (4–5 days)
1. Build `/custom-requests/new` (multi-file private attachment uploader with progress & cancel), `/custom-requests`, `/custom-requests/:id`.
2. Build Customer `/quotations/:id` (cost breakdown view, `acceptQuotationFn`, reject/revision request).
3. Build `/account/*` suite: profile, saved addresses, order history & detail timeline, production proof approval, returns, and verified-purchase reviews with photo upload.

### Phase E — Seller Operations Completion & Admin / God Admin Suites (5–7 days)
1. Complete remaining `/seller/*` screens: Quotations editor/list, Orders workspace (status transitions, production/QC/packaging uploads, payment recording, shipment entry), Review moderation queue, Coupons, Returns, Reports.
2. Refactor `SellerLayout` into `WorkspaceShell` and implement `/admin/*` (**Super Admin**: Staff Management up to 5 accounts, Granular Permission Matrix, Store Settings, Business Audit Logs).
3. Implement `/god/*` (**God Admin**: System Diagnostics, Security Events, Firestore-only Backup & Restore Console).

### Phase F — Automated Component/E2E Testing & PWA Readiness (2–3 days)
1. Add `@testing-library/react` + `jsdom` (or Playwright against `firebase emulators:exec` + `vite --mode test`) to cover dialogs, forms, `ProductImageUploader`, mobile viewports, and guest checkout E2E.
2. Supply real SVG/PNG PWA icons in `public/` and `vite.config.ts`, replace placeholder `favicon.svg`, and run a full cross-device Light/Dark browser QA pass once `chrome_devtools` MCP is connected.

---

## Audit Verdict

**UI AUDIT BLOCKED — EXPLAIN WHY**

### Evidence
1. **Browser-testing tool unavailability (blocking live visual/interactive audit):** Invoking the `browser` subagent to inspect `http://localhost:5173/` across Desktop (`1440x900`), Tablet (`768x1024`), and Mobile (`375x812`/`320x568`) viewports, Light/Dark themes, interactive forms, dialogs, image uploads, and screenshot capture returned:
   > `Cannot perform the browser audit because the chrome_devtools MCP server / browser tools are not available in my toolset (only read_file, send_message, list_resources, read_resource, and manage_task are exposed).`
   Because `package.json` also has no Playwright, Puppeteer, or `@testing-library/react` DOM test harness, live browser rendering and screenshots could not be verified.
2. **All non-browser verification and emulator readiness checks succeeded:**
   - `npm run lint` passed (exit 0).
   - `npm run build` passed (exit 0; `dist/assets/index-Ct15b-mu.js` `1,197.90 kB` with >500 kB chunk warning).
   - `npm run test:unit` passed **51/51** tests across 7 test files.
   - `npm run emulators` (`firebase emulators:start --project demo-shree-creation`) started Auth (`9099`), Firestore (`8080`), Storage (`9199`), Functions (`5001` with all 10 functions loaded and `assertAdminSdkEmulatorSafety()` verified), Hosting (`5000`), and UI (`4000`).
   - `npx vite --mode test --port 5173` booted in 300ms using `.env.test` (`demo-shree-creation`) and returned HTTP `200`, and local emulator seeding (`seller-audit@example.test`, `customer-audit@example.test`, `req-audit-1` with PNG/PDF, `req-audit-quoted`) succeeded without touching production `shree-creation-2e768`.
   - All temporary emulator and dev server tasks were stopped and `netstat` confirmed all ports closed with zero unintended modifications to source files.
