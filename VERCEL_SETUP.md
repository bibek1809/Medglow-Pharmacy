# Going live

Orders go straight to the shop's WhatsApp (+977 9763259854). No Meta payment method or token is needed.

## 1. Supabase
SQL Editor -> New query -> paste each file -> Run:
1. `supabase/migrations/20261215000000_create_catalog_products.sql` (only if it was not run before)
2. `supabase/migrations/20261216000000_orders_whatsapp_and_rls.sql`

Until the second file is run, orders still reach WhatsApp, but they have no order number and do not show in `/admin/orders` or `/track`.

Recommended: Authentication -> turn off "Allow new users to sign up".

## 2. Vercel variables
Settings -> Environment Variables -> Import .env -> choose `vercel-import.env` (in the "MedGlow website files" folder, next to this project). Tick Production and Preview, then save.

Keep everything already in Vercel: the Supabase variables, `BLOB_READ_WRITE_TOKEN` and the chatbot keys.

Chatbot: it uses the Vercel AI Gateway (Project -> AI Gateway), then `GEMINI_API_KEY` or `CHAT_GPT_TOKEN` if set. `CHAT_MODEL` changes the gateway model. If no AI service answers, it still replies from the catalogue and built-in answers.

## 3. Deploy
1. Push the branch and wait for the Vercel **preview** build to pass.
2. On the preview: `/shop` -> add a product -> Checkout -> check that WhatsApp opens with the order typed.
3. Merge into `main`. Vercel then deploys to production.
4. Settings -> Domains: make `medglowpharmacy.com.np` the main domain and redirect any others to it.

## 4. Product photos
1. Log in at `/#admin` -> Catalogue tab.
2. If the list is empty, press **Load bundled 839 products**.
3. Press **Link photos from Blob**. It copies the 23 bundled photos to the private Blob store and links them.
4. To add many photos: name each one as listed in `photos-still-needed.csv` (for example `aiwibi-shampoo-300-ml.jpg`). In Vercel Blob, upload them into a folder named exactly `products`, then press **Link photos from Blob** again. JPG, PNG and WebP work.
   Or skip Blob: press **Upload many photos** in the Catalogue tab and choose the same files.
5. To add one photo: Edit a product -> choose a photo -> Save product.

Do not press **Load bundled 839 products** again after adding photos: it resets the photo links. The store is private, so the site serves photos itself at `/product-photo/...`.

## Later: automatic staff alerts with the "Accept order" button
When there is a payment method in Meta:
1. Add it under Business settings -> WhatsApp accounts -> Medglow's Business.
2. Add `WHATSAPP_TOKEN` (System users -> Employee -> Generate token) and `META_APP_SECRET` (App settings -> Basic) in Vercel, then redeploy.
3. In the Meta app, go to WhatsApp -> Configuration. Set the webhook to `https://medglowpharmacy.com.np/api/whatsapp/webhook`, use the `WHATSAPP_WEBHOOK_VERIFY_TOKEN` value as the verify token, and subscribe to **messages**.
4. Open `/admin/whatsapp` and press Check connection, Subscribe, then Send test alert.

## What changed in the code
- **Security:**
  - Deleted `app/api/create-admin`, which held the hard-coded admin password.
  - Admin checks use `app_metadata` (only Supabase can set it) or the e-mail allow-list, never `user_metadata`.
  - Row Level Security is on for `brand_listing`, `news` and `inquiries`.
  - The WhatsApp webhook is exempt from rate limits and checks Meta's signature.
  - Rate limits: admin login 8 per 15 min, orders 5/min, tracking 10/min, chat 20/min. Counts are kept per server instance.
  - Every API request that changes data must come from this website (checked in `middleware.ts`).
  - A Content Security Policy limits where code, styles and connections may come from. If something new from another site does not load, add it in `middleware.ts`.
  - Public pages and login no longer show raw database errors.
- **Home page:** "Available Listing" is removed. "In stock at our store" shows 8 catalogue products. Old listing rows stay unused in `brand_listing`.
- **Chatbot:** finds the exact product (also with spelling mistakes), shows its link, replies in English or Nepali, and gives fixed answers for emergencies and for babies with fever. Skin care advice is in `lib/skin-guide.ts`: ask the pharmacist to review it. Retinoids and hydroquinone are not suggested when pregnancy or breastfeeding is mentioned.
- **Domain:** `siteConfig.url`, canonical URLs, structured data and the sitemap now use `https://medglowpharmacy.com.np`.
- **Products:**
  - 23 clean white-background product photos were added in `public/products/` and linked in `data/products.json`.
  - Products already in the database without a photo fall back to these.
  - Product pages show the CC BY-SA photo credit.
- **Orders:**
  - Shop cart is saved in the browser, with a Checkout drawer (name, mobile, location, landmark, note) → `POST /api/orders`.
  - Prices are recomputed on the server.
  - Each order gets a number like `MG-261216-AB12`; the customer is then sent to WhatsApp with the whole order typed, and presses Send.
- **WhatsApp alerts:**
  - `lib/whatsapp.ts` and `lib/orders.ts` send `order_alert_accept` to all staff. This stays off until `WHATSAPP_TOKEN` is set.
  - The first person to tap **Accept order** wins, atomically, and gets the customer details; the others get `order_taken_notice`.
- **Admin:**
  - `/admin/orders`: list, status updates, resend alert, assign or release, CSV export, auto-refresh every 30 s. There is a "Website orders" link in the old admin tabs.
  - `/admin/whatsapp`: setup checks and test alert.
- **Pages:** `/track` order tracking. `robots.txt` now blocks `/admin` and `/track`.
