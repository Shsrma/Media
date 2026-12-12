# Shree Creation — Business Owner Demo & Handover Guide

Welcome! This guide explains in plain, everyday language what the **Shree Creation** software is, what already works today, what is still being built, and how the local preview works on your own computer.

---

## 1. What Is the Shree Creation Software?

Shree Creation is a custom-built website and workshop management platform designed specifically for your business in Jaipur—covering acrylic, MDF, and sunboard cutting, nameplates, LED boards, neon signs, and custom décor.

It aims to replace scattered WhatsApp messages, spreadsheets, and manual price notes with one organized system.

### What problem does it solve?
- **For standard items:** Customers will be able to browse ready-made designs, choose sizes/materials/thicknesses, and place orders online.
- **For custom laser-cutting jobs:** Customers can send measurements, material preferences, and reference sketches/PDFs in one place, receive a clear itemised quotation, approve it, and follow production updates step by step.
- **For your workshop team:** You and up to 5 staff members can manage your product catalogue, material costs, custom enquiries, quotations, production photos, manual payments (cash, UPI, bank transfer), and shipping from one dashboard.

---

## 2. What Customers Will Eventually Be Able to Do

When all phases are complete, a customer will be able to:
1. Browse your public product catalogue and categories without even creating an account.
2. Create an account, save delivery addresses, add items to a cart, and submit an order (with manual payment options such as cash, UPI, or bank transfer—no online card gateway required unless you ask for one later).
3. Submit a **Custom Design Request** with dimensions (width, height, depth), material preference, and private reference photos or PDFs.
4. Receive a formal **Quotation** showing material, cutting, design, LED/electrical, finishing, installation, packaging, delivery, discount, and tax, and accept or reject it.
5. Track their order through every workshop stage (from design approval and cutting to quality check, packing, and delivery) and leave verified-purchase reviews with photos.

---

## 3. What You (the Seller / Owner) Will Be Able to Manage

Your team has access levels designed to keep business records safe:
- **Owner (God Admin) & Super Admin:** Full control over the business, staff seats (strictly capped at **5 active staff accounts**), permissions, and audit history.
- **Staff (e.g., Seller Operations):** Access only to the tasks you assign (such as managing products, handling orders, or checking customer enquiries).
- **Catalogue & Workshop Tools:** Manage products, categories, raw materials (MDF, Acrylic, Sunboard, or any new material you add later), thicknesses, custom enquiries, quotations, order progress/QC photos, manual payment recording, review approvals, and reports.

---

## 4. Honest Status: What Works Today vs. What Is Still Under Development

### What is built right now
- **User login & security foundation:** Email sign-up, login, password reset, email verification, and secure role rules so customers can never view another customer's private designs or orders, nor change prices or payment totals.
- **Staff seat & permission backend:** Server rules that enforce the 5-staff limit, allow you to deactivate a staff member immediately, and keep a permanent audit log of role changes.
- **Seller Catalogue & Enquiry Screens (in progress):**
  - **Dashboard:** Shows 8 live business counts (products, new custom requests, pending quotes, active orders, in-production, ready-to-ship, and pending payments).
  - **Products:** Create, edit, archive/restore products with pricing, inventory, material checkboxes, thickness options, dimensions, variants, and multiple images.
  - **Categories & Materials:** Add, edit, archive, and restore categories and materials (with a warning if you archive a category that still has products).
  - **Custom Requests Queue:** View customer enquiries, dimensions, and private reference attachments (images/PDFs), and update status (`under review` / `rejected`).
- **Backend logic for Quotations, Orders, Payments & Reviews:** Tested behind the scenes by automated software checks, waiting for their screens to be built.

### What is still under development (not ready for live demo yet)
- **Public storefront & customer pages:** The home page is still a simple welcome screen—customers cannot browse products, use a cart, submit custom requests, view quotes, or track orders on screen yet.
- **Seller screens for Quotations, Orders, Payments, Reviews, Shipping & Staff Management:** Only the backend rules exist; the screens themselves are not built yet.
- **Sample products & smooth demo sign-in:** Two technical setups are currently disconnected—new demo accounts created by the seed tool store roles in the new MongoDB database, while the seller screens still check the older Firebase login tag, so the seeded seller account currently sees an `"Access Denied (403)"` screen until a developer connects them. Also, no sample products are pre-loaded yet.
- **Visual browser check:** A full click-through check in Google Chrome has not been completed yet.

---

## 5. How the Local Demo Works (And Why Nothing Costs Money Yet)

When a developer runs this project for you on a laptop:
- Everything runs **locally on that computer** using a temporary local database (**MongoDB**) and **Firebase Emulators** (a local simulator of login, database, and file storage).
- **Zero cost / Free Spark plan:** Because everything runs locally on the laptop, you do **not** need paid web hosting, a paid cloud database, or a Firebase Blaze billing upgrade during development and demonstrations.
- **No real customer data at risk:** Nothing is published on the internet, and test accounts exist only inside that local simulator.

---

## 6. Suggested Demo Walkthrough Order (Once Developer Connects Demo Login & Sample Data)

1. **Welcome & Theme Check (`/`):** See the light and dark glass design and sign-in flow.
2. **Seller Dashboard (`/seller`):** View the 8 live summary counters.
3. **Materials (`/seller/materials`):** Add a material (for example, `Acrylic` or `MDF`), thicknesses (`3mm, 5mm`), and unit cost.
4. **Categories (`/seller/categories`):** Create a category (for example, `Name Plates` or `LED Boards`) and check the archive safety warning.
5. **Products (`/seller/products`):** Create a new product with price, dimensions, variants, and photos, preview how it looks, and test archiving/restoring it.
6. **Custom Requests (`/seller/custom-requests`):** Open an enquiry, inspect the customer's dimensions and private design file, and change its status.

---

## 7. What Is Needed Before Launching to Real Customers

1. **Finish migrating business records to MongoDB** and connect the login roles so staff/seller logins work seamlessly.
2. **Build the customer-facing storefront** (home page, product pages, cart, checkout, custom request form, quote approval, and order tracking).
3. **Build the remaining seller & admin screens** (quotation builder, order/production workspace, manual payment entry, review moderation, and staff management).
4. **Add sample/real initial catalogue data and branding** (replace the temporary `"SC"` placeholder logo and add real product photos).
5. **Complete live browser & mobile testing** across phones, tablets, and desktops in light and dark modes.
6. **Set up real cloud hosting & backups** (MongoDB Atlas cluster with automated backups, Firebase production setup, and final security checks) only when you approve going live.
