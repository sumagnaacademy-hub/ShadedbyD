# Shaded by D — income calendar

A phone-friendly web app for logging what the business makes each day, what's spent on products, savings and clients, with monthly and yearly reports, other currencies, and staff accounts.

- **React** (Vite) for the app
- **Supabase** for sign-in and the database
- **Cloudflare Pages** for hosting

Staff see only their own entries. The owner sees everyone's, plus the Team tab.

---

## 1. Set up Supabase (about 10 minutes)

1. Go to <https://supabase.com>, sign up, and click **New project**. Choose a name, a database password (save it somewhere) and the region closest to you, for example **West EU (London)**.
2. When it's ready, open **SQL Editor → New query**.
3. Open `supabase/schema.sql` from this folder. Near the bottom, replace `owner@example.com` with **the email you'll sign in with**. Paste the whole file into the editor and click **Run**. You should see "Success".
4. Go to **Project Settings → API** and copy two values:
   - **Project URL** (looks like `https://abcd1234.supabase.co`)
   - **anon public** key (a long string; it's safe to put in the app)
5. Go to **Authentication → URL Configuration**. You'll come back here after step 2 to set **Site URL** to your app's address.

> **Email confirmation:** by default Supabase sends a "confirm your email" link when someone signs up. Keep it on. Its free email service only sends a few emails an hour; if staff don't get theirs, set up your own email sender under **Authentication → Emails → SMTP Settings**, or switch **Confirm email** off under **Authentication → Sign In / Providers → Email**.

## 2. Put it online with Cloudflare Pages

### Option A — through GitHub (updates go live automatically)
1. Create a free GitHub account and a new **private** repository. Upload everything in this folder (not the `node_modules` or `dist` folders if you have them).
2. In Cloudflare: **Workers & Pages → Create → Pages → Connect to Git**, and choose the repository.
3. Build settings:
   - Framework preset: **React (Vite)**
   - Build command: `npm run build`
   - Build output directory: `dist`
4. Under **Environment variables**, add:
   - `VITE_SUPABASE_URL` = your Project URL
   - `VITE_SUPABASE_ANON_KEY` = your anon public key
5. Click **Save and Deploy**. You'll get an address like `https://shaded-by-d.pages.dev`.

### Option B — from your computer
You need [Node.js](https://nodejs.org) 18 or newer.
```bash
cp .env.example .env        # then put your two Supabase values in .env
npm install
npm run build
npx wrangler pages deploy dist --project-name shaded-by-d
```

### Then
- Back in Supabase **Authentication → URL Configuration**, set **Site URL** to your Cloudflare address, and add the same address under **Redirect URLs**.
- If you add your own domain in Cloudflare (for example `app.shadedbyd.com`), add that to Supabase's Redirect URLs too.

## 3. First sign-in
1. Open your app's address and tap **New here? Create account**. Use the owner email you put in `schema.sql`.
2. Confirm your email, then sign in. You'll see the **Team** tab.

## 4. Adding staff
1. In the **Team** tab, type the staff member's email and tap **Add staff**.
2. Send them the app's address. They tap **Create account** and sign up with **that same email**.
3. They'll only ever see their own entries. **Remove access** stops them signing in; what they already logged stays in your totals.

## 5. Install on a phone
- **iPhone (Safari):** open the app → Share → **Add to Home Screen**.
- **Android (Chrome):** open the app → ⋮ menu → **Install app** / **Add to Home screen**.

---

## Offline use
- **Sign in once with a connection.** After that the phone keeps you signed in and opens the app without one.
- **Adding, editing and deleting entries works offline.** Changes are saved on the phone and sent automatically when it's back online. The header shows how many changes are waiting.
- **Viewing works offline** using the copy saved on the phone from the last time it was online.
- **Settings, adding staff and removing access need a connection,** so the app asks you to go online first.
- **Signing out deletes the saved copy and any unsent changes from that phone.** The app asks you to confirm first if changes are waiting.
- A phone can hold a few years of entries before its storage fills up. If you see a storage warning, let me know and I'll move the copy to a larger store.

## Good to know
- **Exchange rates** are built in from `src/fx.json` (Wise mid-market rate, 12 Dec 2026). The owner can type their own rate on any card in the Currency tab, and that's saved for everyone. To update the built-in rates, edit `src/fx.json` and redeploy.
- **Backups:** Supabase's free plan doesn't include automatic backups you can restore yourself. Once a month, use **Report → Copy entries as CSV** and save it somewhere, or download the tables from the Supabase dashboard (**Table Editor → entries → Export**).
- **Free plan limits:** Supabase pauses free projects after a week with no activity at all. Daily use keeps it awake; if it does pause, click **Restore** in the dashboard.
- **Making changes:** run `npm run dev` to try the app on your computer at <http://localhost:5173>. It uses the same Supabase project, so be careful with test entries.

## What's in the folder
| Path | What it is |
| --- | --- |
| `supabase/schema.sql` | Database tables and the rules for who can see what |
| `src/App.jsx` | Sign-in check, loading and saving data, tabs |
| `src/CalendarTab.jsx` | Month summary, calendar and the day panel |
| `src/ReportTab.jsx` | Chart, month table, yearly report, copy buttons |
| `src/CurrencyTab.jsx` | Other currencies and converter |
| `src/TeamTab.jsx` | Per-person totals and the staff list (owner only) |
| `src/Login.jsx` | Sign in, create account, reset password |
| `src/lib.js` | Calculations, categories, formatting |
| `src/styles.css` | All the styling |
| `public/` | Logo, phone icons, install settings, offline support |
