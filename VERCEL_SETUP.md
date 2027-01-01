# Going live

Orders go straight to the shop's WhatsApp (+977 9763259854). No Meta payment method or token is needed.

## 1. Supabase
Quick way: SQL Editor -> New query -> paste all of `supabase/medglow-all.sql` -> Run. It contains every file below.

Or run them one by one:
1. `supabase/migrations/20261215000000_create_catalog_products.sql` (only if it was not run before)
2. `supabase/migrations/20261216000000_orders_whatsapp_and_rls.sql`

Until the second file is run, orders still reach WhatsApp, but they have no order number and do not show in `/admin/orders`.

3. `supabase/migrations/20261217000000_customer_accounts.sql` (saved carts for customers who sign in)
4. `supabase/migrations/20261218000000_camps.sql` (camp dates and camp bookings)

5. `supabase/migrations/20261219000000_news_brands_inquiries.sql` (notices, brand logos, contact messages)

**Use the right project:** the website uses only the Supabase project connected in Vercel -> Storage (`supabase-amber-jacket`, ref `nfynzpepzjisizshjjnj`), set in `lib/supabase/env.ts`. Vercel also holds older variables ending in `_2` and `_3` for other databases; the code no longer reads them. Until December 2026 the live website used the `_2` database: notices, messages, logos and daily reports from before are still there.

Keep Authentication -> Providers -> Email -> **Confirm email** switched ON. Admin access is given by email address, so nobody may be able to register an address they do not own.

## 2. Vercel variables
Settings -> Environment Variables -> Import .env -> choose `vercel-import.env` (in the "MedGlow website files" folder, next to this project). Tick Production and Preview, then save.

Keep everything already in Vercel: the Supabase variables, `BLOB_READ_WRITE_TOKEN` and the chatbot keys.

Chatbot: it asks Google Gemini first (`GEMINI_API_KEY` or `GEMINI_KEY`, free key from Google AI Studio), then Groq (`GROQ_API_KEY`, free key from console.groq.com), then ChatGPT (`CHAT_GPT_API_KEY`, paid), then the Vercel AI Gateway. Only short, simple questions about the shop get a fixed answer. Google does not allow Gemini for medical advice, so illness and medicine questions go to Groq or ChatGPT; without one of those keys they get the checked answers in `lib/skin-guide.ts`. After adding a key, redeploy, open the chat and ask "Can I use niacinamide with vitamin C?".

## 3. Deploy
1. Push the branch and wait for the Vercel **preview** build to pass.
2. On the preview: `/shop` -> add a product -> Checkout -> check that WhatsApp opens with the order typed.
3. Merge into `main`. Vercel then deploys to production.
4. Settings -> Domains: make `medglowpharmacy.com.np` the main domain and redirect any others to it.

## 4. Product photos
1. Log in at `/admin` -> Products.
2. If the list is empty, press **Add the MedGlow product list**.
3. Open **Change many products at once** -> **Find photos in storage**. It links every photo in the Blob folder `products` to its product. The product photos live only in Blob, not in Git; `public/products` on the shop PC is a private copy that Git ignores.
4. To add many photos: name each one as listed in `photos-still-needed.csv` (for example `aiwibi-shampoo-300-ml.jpg`). Press **Upload many photos** and choose them. Or upload them in Vercel Blob into a folder named exactly `products`, then press **Find photos in storage**. JPG, PNG and WebP work.
5. To add one photo: press Edit on a product -> Choose photo -> Save product.

Photos in Blob are used by themselves: a file in `products/` named like the product (`Aiwibi Shampoo-300 ML.jpg` or `aiwibi-shampoo-300-ml.jpg`) shows on that product after **Find photos in storage**. A photo chosen in Admin for a product always wins. The 36 first photos (hands, shelves) are still in the store but are skipped (`data/retired-photos.json`); you can delete them in Vercel.

**Brand logos** work the same way: put them in a Blob folder named `logos`, one file per brand (`cerave.png`, `dot-key.png`), or add them in Admin -> Brands. Real logos for 30 brands come with the website (`public/logos/official`, from the brands' own websites and Wikimedia Commons; the list is in `lib/site-content.ts`). Brands without a logo show their name.

**Reload MedGlow list** replaces your own changes and photo links, so use it only to start again. The store is private, so the site serves photos itself at `/product-photo/...`.

## 5. Google
1. Open Google Search Console and add `medglowpharmacy.com.np`.
2. Verify with the DNS record. Or choose "HTML tag", copy only the `content` value into a Vercel variable named `GOOGLE_SITE_VERIFICATION`, and redeploy.
3. Sitemaps -> add `https://medglowpharmacy.com.np/sitemap.xml`.
4. Keep the Google Business Profile up to date: same name, address, phone and hours as `lib/site-config.ts`.

## 6. Google sign-in for customers
The "Sign in" button appears by itself after step 2 is done and something was saved in Admin. Ordering works without it.
1. Google Cloud Console -> new project "MedGlow" -> Google Auth Platform: fill in the app name, support email and `medglowpharmacy.com.np`, and choose **External**. Then Clients -> Create client -> **Web application**.
   - Authorised JavaScript origin: `https://medglowpharmacy.com.np`
   - Authorised redirect URI 1: `https://medglowpharmacy.com.np/auth/google/callback` (the live website; without it Google shows "redirect_uri_mismatch")
   - Authorised redirect URI 2, for previews: the **Callback URL** shown in Supabase -> Authentication -> Providers -> Google (`https://<project>.supabase.co/auth/v1/callback`)
2. Supabase -> Authentication -> Providers -> Google: switch on and paste the client ID and client secret. "Allow new users to sign up" must be on.
3. Supabase -> Authentication -> URL Configuration. Site URL: `https://medglowpharmacy.com.np`. Redirect URLs: add `https://medglowpharmacy.com.np/auth/callback**` and, to test previews, `https://*.vercel.app/auth/callback**`.
4. Nothing is needed in Vercel. Optional: `GOOGLE_LOGIN` = `on` always shows the button, `off` always hides it (redeploy after a change).
5. Google Auth Platform -> Audience -> **Publish app**. Until then only listed test users can sign in.
6. The name on Google's page: the live website shows `medglowpharmacy.com.np`. To show **MedGlow Pharmacy** instead, verify the domain in Search Console (step 5 above) and press Branding -> **Verify branding**. Previews show the Supabase address. If the Google client is ever replaced, put the new ID in Supabase and in a Vercel variable named `GOOGLE_CLIENT_ID`.

Customers can always choose "Continue without signing in" for an order. Signed-in customers see their orders and camp bookings at `/account` and can order again there. Booking a camp needs this sign-in; until it is on, `/camps` offers WhatsApp only. Google blocks its sign-in page inside the TikTok and Instagram apps, so people who open the site there order as guests.

## 7. Health camps
1. Run the SQL file from step 1 and switch on Google sign-in (step 6).
2. Admin -> Camps: set the date, time and place of each camp. Without a date the page says "Date coming soon". A camp closes by itself the day after its date, or when you untick **People can book**.
3. Each booking is saved, then WhatsApp opens with the details typed, the same as an order. The customer presses Send. The booking is in Admin -> Camps even if they do not.
4. When WhatsApp is connected, everybody with alerts switched on (HRIS -> Notifications) also gets the booking with the Accept button.

## 8. Team members in Admin
Anyone on the list can handle orders and camp bookings. For each person: Supabase -> Authentication -> Users -> Add user (email and password), then add the email to `ADMIN_EMAILS` in Vercel (separate emails with commas) and redeploy. They log in at `/admin` and can also see products and reports.

With Google: anyone whose Google email is in `ADMIN_EMAILS` goes straight to `/admin` after "Continue with Google". No Supabase user or password is needed for them. `pharmacymedglow@gmail.com` is on the list unless `SUPABASE_ADMIN_EMAIL` says another address; any other address must be added. Everyone else returns to the shop as a customer.

## 9. Emails (contact questions, leave, schedules)
Emails go out through the shop's own Gmail, free, about 500 a day. Google sign-in keys cannot send email, so it needs its own app password:
1. Sign in to Google as `pharmacymedglow@gmail.com` and switch on 2-Step Verification (myaccount.google.com/security).
2. Open myaccount.google.com/apppasswords, write the name `MedGlow website` and press Create. Google shows 16 letters once.
3. Vercel -> Environment Variables: add `GMAIL_APP_PASSWORD` as a Secret, for Production only, and redeploy. Never send it to anybody.
4. Send a test question on `/contact` and check the inbox and the spam folder.

If the Google password is changed, Google removes the app password: make a new one. Another sender: `GMAIL_USER`. Other people for the shop's emails: `MAIL_TO` (separated by commas). Without the app password nothing is lost: questions are in Admin -> Messages and leave requests on the Approvals page. The code is in `lib/mail.ts`.

Every order is emailed to the customer. When an order does not go to WhatsApp, the head gets an email at once, with all other active employees in CC (not the admin email). A WhatsApp order is emailed to them only when nobody accepted it for one hour. For that reminder, and for a second try when an email failed, run `supabase/migrations/20261230000000_order_mail_event.sql` once. In Orders, the tag WhatsApp or Website says where to answer; the website only sees that WhatsApp was opened, so the team can change the tag. When a weekly staff email or an order email fails, the Today page in Admin says so (`lib/notices.ts`).

**Website numbers** (super admin only): run `supabase/migrations/20261230100000_website_numbers.sql` once, before the code goes live. It counts visitors and page views without saving who they are, and keeps a short record of every order without customer details, also when the order is deleted forever.

Every Saturday the website moves its own sent emails older than 30 days to the Gmail Trash (`lib/mail-clean.ts`), with the same app password. It only touches emails with its invisible mark `X-MedGlow`. Star an email in Gmail to keep it.

Run `20261229000000_part_time_and_wishes.sql`, `20261229100000_sales_record.sql` and `20261229200000_pack_details.sql` (maker, distributor, expiry date and other pack details) in Supabase before this version goes live. The delivery places in `public/delivery-places.json` are a saved copy of the public list on nepalcanmove.com/locations. Everybody in the team can add places and set delivery charges in Admin, Delivery places. They are kept in `settings/delivery.json` in the private storage.

## 10. What is saved for signed-in customers
- Cart: Supabase, table `customer_carts`.
- Last GlowMaya chat and delivery details: the private Blob store that also holds the product photos, in `customers/<customer id>/`. Only that customer's login can read them through the website. To remove a customer, also delete this folder.

**Blob limit:** the Vercel Hobby plan allows 2,000 saves and 1 GB a month, shared with photo uploads. Over the limit, Vercel blocks the store, **product photos included**, until 30 days have passed. So a chat is saved only when the customer leaves the page or signs out, and only if it changed. Look at Vercel -> Storage now and then. To stop saving chats and details, set `CUSTOMER_CACHE` to `off` and redeploy.

## Notifications on the phones of the team
Free, without another app, a key or a script. Each employee opens the staff page on their own phone once and presses "Turn on notifications". iPhone (iOS 16.4 or newer): first Share -> Add to Home Screen, then open it from there. New and cancelled orders, accepted orders and messages for the team pop up. They never show the name or phone number of a customer, because a locked phone shows them too. Logging out switches them off on that phone. The page asks for this once after each login. The super admin can switch it on for their own login too, also in Chrome on a computer; the shop login cannot.
A head or an admin switches Email, Phone and WhatsApp for each person in HRIS -> Notifications. Whoever has no email switched on and is not reached any other way gets the email. Messages to "MedGlow team" can be read there by everybody for 30 days, and a head and the admins see who has seen them.
The website makes its own key pair for this the first time and keeps it in the table `whatsapp_events` (row `push-keys`). Deleting that row switches off all phones: everybody then has to turn them on again. Code: `lib/push.ts`, `lib/phone-alerts.ts`, `public/staff-sw.js`.

## Order alerts on the team's WhatsApp
New orders, cancelled orders and notifications go to the team from a separate WhatsApp number of the shop. A head or an admin switches email and WhatsApp on or off for each person in HRIS -> Notifications. A person with only WhatsApp gets the email when WhatsApp does not reach them, and an order that nobody accepts within one hour is emailed to everybody who has one of the two switched on. When nobody can be told, the shop's email gets it.
1. In Vercel: `WHATSAPP_TOKEN`, `WHATSAPP_PHONE_NUMBER_ID` (Meta's id of the alert number), `WHATSAPP_ALERT_NUMBER` (the alert number itself, with 977), `WHATSAPP_BUSINESS_ACCOUNT_ID`, `META_APP_SECRET` and `WHATSAPP_WEBHOOK_VERIFY_TOKEN`. Then redeploy.
   - Without the app secret: save `WHATSAPP_WEBHOOK_KEY` instead, 40 to 128 letters and numbers made at random (Secret). Do not use the verify password for it. It is a little less safe, because the key is part of an address and can appear in Vercel's logs. As soon as `META_APP_SECRET` is saved, only Meta's signature counts and the key is not used any more.
2. In the Meta app, WhatsApp -> Configuration: the webhook is `https://medglowpharmacy.com.np/api/whatsapp/webhook`. Without the app secret it is `https://medglowpharmacy.com.np/api/whatsapp/webhook?key=` followed by the private key. Subscribe to **messages**.
3. The super admin writes the mobile number of each employee under Staff. In HRIS -> Notifications the alerts are switched on.
4. Nobody has to do anything each day: a person who is switched on stays on. Meta charges messages to a person who did not write or press Accept in the last 24 hours, and they need a payment method in Meta and two approved templates (category Utility, English). Without them these people get the email.
   - `team_order_alert`, with a quick reply button "Accept": `MedGlow: {{1}}. Order: {{2}}. Name: {{3}}. Phone: {{4}}. Deliver to: {{5}}. Products: {{6}}. Total: {{7}}. Accept it first, then call the customer.`
   - `team_notice`: `Namaste {{1}}, a message for the MedGlow team: {{2}} Please ask your head if something is not clear.`

## What changed in the code
- **Look:** the real logo (`public/logo-mark.webp`, `icon-*.png`), navy and gold from the logo, and slate grey from the shop shelves. The shelf on the home page (`components/ShelfWalk.tsx`) shows real product photos with live prices. It moves by itself and can be dragged. Tapping a product opens it in a pop-up; holding it (or dragging it with the mouse) lets people carry it into a MedGlow bag, which adds it to the cart. Choose its products in `lib/shelf.ts`; a product that is out of stock leaves the shelf by itself. The scrolling routine with gold particles is `components/RoutineStory.tsx` and `lib/particles.ts`; its words and products are in `STORY` in `app/page.tsx`. The baby care stickers are `components/BabyPlay.tsx`; choose them in `BABY` in `app/page.tsx`. The 3D store animation is an original render in `public/scenes/` (`components/SceneVideo.tsx`), on the home and contact pages. TikTok videos on `/videos` are listed in `lib/videos.ts` and open on TikTok.
- **One page for each thing:** `/routine`, `/camps`, `/services`, `/videos`, `/how-to-order`, `/contact`, `/career`. Old addresses such as `/#store` and `/careers` go to the new page.
- **Camps:** `app/camps`, `components/CampBooking.tsx`, `app/api/camps`, `lib/camps.ts`, `lib/camp-bookings.ts`, and Admin -> Camps.
- **Find my routine:** `lib/routine.ts` builds a full morning and night plan from products in stock. It does not need AI.
- **GlowMaya:** explains first and adds products only when they help. Skin, ingredient and everyday health answers are in `lib/skin-guide.ts`. Please let the pharmacist read that file.
- **Career:** `/career` writes a job application email to the address in `lib/site-config.ts`. Change the jobs in `lib/careers.ts`; set `open` to `false` to hide one.
- **Notices:** active notices from Admin -> Notices show in the top line and in a pop-up, once a day per visitor and again when something new is posted.
- **Accounts:** `app/auth/*`, `app/api/account`, `components/AccountMenu.tsx`, `lib/account.ts`. The login is kept in a cookie that scripts cannot read, and each customer can only reach their own cart.
- **One design:** colours and shared styles are in `app/globals.css`. The header, menu and footer are in `components/SiteShell.tsx`. Shop phone, address and hours are in `lib/site-config.ts`.
- **Admin:** everything is at `/admin` (Today, Orders, Camps, Messages, Products, Notices, Brands, Reports, WhatsApp alerts). The old `/#admin` link goes there. Every admin API uses the same check in `lib/admin-auth.ts`, and the login cookie cannot be read by scripts.
- **SEO:** pages for product types (`/shop/sunscreen`) and brands (`/brands/cerave`), one title, description and canonical address per page, structured data, and a sitemap. Admin pages are set to noindex.

Earlier changes:
- **Security:**
  - Deleted `app/api/create-admin`, which held the hard-coded admin password.
  - Admin checks use `app_metadata` (only Supabase can set it) or the e-mail allow-list, never `user_metadata`.
  - Row Level Security is on for `brand_listing`, `news` and `inquiries`.
  - The WhatsApp webhook is exempt from rate limits and checks Meta's signature.
  - Rate limits for one address: admin login 8 per 15 min, orders 15/min, messages 5/min, chat 20/min. Only 6 chat answers a minute (40 an hour, 120 a day) come from the AI; after that the built-in answers reply. ChatGPT, the spare, answers at most 60 an hour. Orders (10 a day), camp bookings (15 a day) and saved chats are limited for each account. Counts are kept per server instance, so also set a monthly budget at OpenAI.
  - Every API request that changes data must come from this website (checked in `middleware.ts`).
  - A Content Security Policy limits where code, styles and connections may come from. If something new from another site does not load, add it in `middleware.ts`.
  - Public pages and login no longer show raw database errors.
- **Home page:** "Available Listing" is removed. "In stock now" shows catalogue products. Old listing rows stay unused in `brand_listing`.
- **Chatbot:** finds the exact product (also with spelling mistakes), shows its link, replies in English or Nepali, and gives fixed answers for emergencies and for babies with fever. Skin care advice is in `lib/skin-guide.ts`: ask the pharmacist to review it. Retinoids and hydroquinone are not suggested when pregnancy or breastfeeding is mentioned.
- **Domain:** `siteConfig.url`, canonical URLs, structured data and the sitemap now use `https://medglowpharmacy.com.np`.
- **Products:**
  - `data/products.json` says which products have a photo. The files are in Blob. If one is missing there, the page shows the drawn pack.
  - Products already in the database without a photo fall back to these.
  - Product pages show the CC BY-SA photo credit.
- **Orders:**
  - Shop cart is saved in the browser, with a Checkout drawer (name, mobile, location, landmark, note) → `POST /api/orders`.
  - Prices are recomputed on the server.
  - Each order gets a number like `MG-261216-AB12`; the customer is then sent to WhatsApp with the whole order typed, and presses Send.
- **WhatsApp alerts:**
  - `lib/whatsapp.ts` and `lib/orders.ts` together with `lib/team-alerts.ts` send new orders to the team. This stays off until WhatsApp is connected.
  - The first person to tap **Accept order** wins, atomically, and gets the customer details; the others get `order_taken_notice`.
- **Admin:**
  - `/admin/orders`: list, status updates, resend alert, assign or release, CSV export, auto-refresh every 30 s.
  - `/admin/whatsapp`: setup checks and test alert.

## Staff portal (check-in, schedule, leave)
Pages: `/staff` for employees, and Admin -> Staff, Schedule, Leave and check-ins, Attendance, Users and roles.
1. Supabase -> SQL Editor: run `supabase/migrations/20261228000000_staff.sql`. It only adds new tables.
2. Vercel -> Environment Variables: add `SUPER_ADMIN_EMAILS` (separate several with commas), Production and Preview, and redeploy. Only these people see all users and give roles. Nobody can become a super admin on the website.
3. Emails to heads and employees need `GMAIL_APP_PASSWORD` (section 9). Without it, requests still show on the Approvals page. A leave request goes: associate -> seniors, heads, admins; senior -> heads, admins; head -> admins. It is one email: who answers it is in To, all others in CC.
   A second step for part-time staff: run `supabase/migrations/20261229000000_part_time_and_wishes.sql` before the version with part-time employees goes live.
4. On the shop Wi-Fi: Admin -> Staff -> **This is the shop Wi-Fi**. A website cannot read the name of a Wi-Fi, so it compares the internet address. Press it again when the internet company changes the address.

5. **Where things are stored:** photos in Backblaze; staff list, check-ins, leave, wishes and schedules in Neon (`neon-violet-island`); orders, products, customers and the Google sign-in in Supabase (`supabase-amber-jacket`). The shop keeps working when Neon has a problem.
   Neon is connected in Vercel -> Storage with the connection name `STAFF`, which adds `STAFF_DATABASE_URL`. `lib/staff-db.ts` uses it. Without that variable the staff tables are read from Supabase. The tables come from `neon/staff.sql`. The query page in Vercel runs one command at a time: switch "Read-only" off, replace `begin;` with `do $mig$ begin` and `commit;` with `end $mig$;`.

Two sections: **HRIS** (staff, schedule, wishes, leave, attendance) and **Website** (orders and everything on the website). All staff can look at the Website section, only admins change something there: reading uses `getViewer()`, changing uses `getAdminUser()`, and `data-edit` hides the buttons. The admin login stays open on the shop computer, where everybody can use it, so in the HRIS section it only looks, and changes the schedule (from today on) and the wishes. Only the super admin adds, changes and removes staff, switches roles, writes check-in times, answers leave and check-ins (with the heads) and changes the shop Wi-Fi, the hours a day and the holidays (`person.roles` in `lib/staff.ts`). Part-time employees (`part_time`) check in and ask for leave, but are not on the schedule, send no wishes, get no schedule emails and are never absent. They are the only employees who change something in the Website section: photos, details and stock of products, but not prices, new products or deleting (`getProductEditor()`).

Leave approved after the schedule is made: the website fills only the shifts that would be empty (somebody from the fuller shift moves, or a day off is swapped within the week), emails those people if the Saturday email is already out, and tells the approver what is still empty. Today never changes.

Rules: the week starts on Sunday. Employees send and change wishes until Friday night, or until a head, an admin or the super admin publishes the schedule: then nobody can change a wish of that week, only those three can change the schedule, and the Friday emails are not sent for it. An admin can enter and change everybody's wish, a head their own and those of seniors and associates, a senior their own and those of associates (`mayWish`). The website never chooses two free days in a row (day off beside the day off of the week before or after, approved leave or a public holiday) unless a shift would be empty. Somebody who wishes for it gets it when nobody else wants that day off (`besideFreeDay`). A head can have a day off when there are at least 2 other employees who are not on probation: Saturday or Sunday when the website chooses, everybody else gets another day. With fewer employees the head is at the shop from 7 am to 8 pm, so an empty shift is not reported (`coveringHead`). An associate can be "In probation" (Admin -> Staff -> Edit) and is then never put in a shift without a colleague who is not on probation (column `on_probation`, `supabase/migrations/20261228210000_probation_and_friday_event.sql`). When the super admin removes an employee (Admin -> Staff -> Remove, or another role under Users and roles), their place in all schedules, check-ins, leave, wishes and staff details are deleted forever (`deleteEmployee`). A new employee gets a welcome email with the sign-in link. Somebody who is added after a schedule was made gets their own row in it; nobody else's days change. Heads can make and change a schedule until that Friday, from Saturday only admins. Every Friday at 8 am the website asks all employees by email to send their wishes by 8 pm (they can still be changed until midnight). When wishes clash (too many people want the same day off, or everybody who works that day wants the same shift), the super admin (`SUPER_ADMIN_EMAILS`) gets an email at once, and again on Friday at 9 pm if it is still open. Every Saturday at 10 am all employees get the schedule of the next week by email, also when it was published earlier. Publishing or changing a schedule never sends an email; if an email fails, it is tried again half an hour later. Only last, this and next Nepali month are kept: `staff_clean_old` in the database deletes older staff records once a day, never orders, customers or reports. Download the attendance list each month if you need it longer. Admins do not check in and are not on the staff list. Leave has no types or balances for now: people ask, a head or an admin answers. If there is no schedule after Friday, the website makes one on Saturday at 10 am (three events in Supabase open `/api/timer`; run `supabase/migrations/20261228220000_event_times.sql` once), or earlier if somebody opens the staff page (`ensureSchedules` in `lib/staff.ts`, the sums are in `lib/staff-schedule.ts`). Shifts are in `SHIFTS` in `lib/staff-types.ts`. Salaries are not part of this yet.

Test on the shop computer: `Start MedGlow on localhost.cmd`, one folder above this project. It uses made-up people and its own database.
