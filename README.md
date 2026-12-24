# eKYB merchant onboarding (prototype)

A clickable, end-to-end prototype of the eKYB PRD: a Cambodian shop owner opens a merchant account on their phone in about 5 minutes, and the bank only looks at the cases where something doesn't add up.

- **Merchant app** (`/apply`): phone-first flow. SMS code sign-in → business type → documents (read automatically) → check details → about the business → ID scan → live selfie → co-owner invites (companies) → shop photo with GPS → review → KHQR code or "application submitted". Stop at any point and come back with the same phone number.
- **Co-owner link** (`/co/<token>`): anyone with 25% or more confirms their ID and selfie on their own phone.
- **Ops console** (`/ops`): dashboard, queue, one page per merchant (ID, selfie and live-check frames, documents, Ministry of Commerce record, owners, shop photo on a map, activity log), plain-language issues, and Approve / Reject / Ask for more info. Every action is logged with the officer and time.
- **SMS outbox** (`/dev/sms`): the pretend text messages. Needs an ops sign-in.

## Run it

Needs Node.js 20.9 or newer.

```bash
npm install
cp .env.example .env.local   # then open .env.local and type a password after OPS_PASSWORD=
npm run build
npm start          # http://localhost:3000
```

Or `npm run dev` while changing things. Data lives in `./data` (SQLite + uploaded photos). `npm run reset` wipes it; two weeks of sample history is re-created the next time someone signs in to the ops console.

Ops sign-in: username **sokny** or **naro**, with the `OPS_PASSWORD` you put in `.env.local`. There is no default password: until it's set, ops sign-in is off. Restart the app after changing it.

### Try it on your phone

The camera and location only work on **HTTPS** (or `localhost`). The easiest way is a free Cloudflare tunnel:

```bash
npm start
npx cloudflared tunnel --url http://localhost:3000
```

Open the `https://….trycloudflare.com` link it prints on your phone, and go to `/apply`. Open `/ops` on your laptop with the same link to watch applications land.

On plain `http://192.168.x.x:3000` the flow still works, but it falls back to the phone's camera app and can't read location (the case then goes to ops with "no location").

## Put it online (Railway)

So it runs without your computer. The `Dockerfile` is picked up automatically.

1. On [railway.com](https://railway.com), sign in with GitHub, then **New Project → Deploy from GitHub repo** and pick this repo.
2. In the service's **Variables**, add `OPS_PASSWORD`. Use a strong one: the site is public.
3. Right-click the project canvas → **Volume**, connect it to the service, mount path `/data`. The database and photos live there; without it they are lost on every new version.
4. In the service's **Settings → Networking**, choose **Generate Domain**. That's the link to share.

Keep it to one instance (SQLite is a single file). It needs about 320 MB of memory at its busiest.

## Demo script (about 7 minutes)

The sample IDs and certificates are made up and marked SAMPLE. Upload them from `public/samples` with *Upload a photo instead*. An instant approval needs the live selfie: an uploaded selfie always goes to an officer.

1. **Clean café, approved instantly.** On the phone: `/apply`, any new number (e.g. `012 000 101`), *Fill in code* on the simulated SMS. Pick *Registered shop* and upload `patent-kampot-pepper-cafe.png`. Fill in the business (pick the province you're really in: the shop photo's location is checked against it). ID: switch to *Passport* and upload `passport-phan-rithy.png`. Take the live selfie and the shop photo, then submit. You get a KHQR code.
2. **Company with a co-owner.** New number, *Company*, `moc-angkor-fresh-mart.png` and `patent-angkor-fresh-mart.png`, ID `id-keo-vannak.png`. Lim Sreymom (40%) comes from the pretend Ministry of Commerce record: enter any other number and *Send link*. Finish and submit: "Almost there". Open the link from `/dev/sms` in another tab (sign in to `/ops` first), use `id-lim-sreymom.png`, take the selfie and confirm. The first phone updates by itself.
3. **Applicant isn't a director.** New number, *Company*, the two `mekong-trading` certificates, ID `id-keo-vannak.png`. The merchant just sees "Application submitted". In `/ops` the case says "The applicant isn't listed as a director at the Ministry of Commerce". Click *Ask for more info* and the merchant sees "We need one more thing".
4. **Fraud catches.** Edited ID (`id-sok-dara.png`), edited patent (`patent-phone-fix-plus.png`), expired patent (`patent-glow-beauty-salon.png`), watchlist (`id-nguon-bopha.png`), struck-off company (`golden-lotus`).

## What's real and what's pretend

| Part | In this prototype | To make it real |
|---|---|---|
| SMS (sign-in codes, co-owner links, decisions) | Real codes (hashed, 5-minute expiry, 5 tries, 30 s resend), but messages go to an outbox shown on screen | Plug an SMS gateway into `src/lib/sms.ts` |
| Reading documents (OCR) | Bundled samples are recognised by hash. For other photos, the server reads the ID's machine-readable lines and the English text on patent and MOC certificates; the merchant checks every field, and certificates read this way always go to an officer | KYC/OCR vendor in `src/lib/services/ocr.ts` |
| Photo quality | Real: glare, blur, darkness and cut-off edges are checked on the phone, and a clear photo is required | Vendor capture SDK |
| Spotting edited IDs and certificates | Sample files carry a "tampered" flag | Vendor document-forensics result |
| Live selfie | Real on-device face check (MediaPipe): one face, head turns and a smile. The result is trusted from the browser, so it isn't fraud-proof | Certified liveness SDK |
| Face match | Simulated score (86–97%) | Vendor 1:1 face match |
| Ministry of Commerce lookup | Pretend company list in `src/lib/demo-data.json` | MOC online registration API |
| Watchlist / sanctions | One pretend entry | Screening provider |
| Location check | Real GPS from the phone, compared with the province the merchant chose | Geocode the full address |
| KHQR | Real EMVCo/KHQR payload format with a valid CRC, but a demo account ID, so it won't move money | Bakong merchant account registration |
| Rules | `src/lib/risk.ts`: every check produces a plain-language pass / to check / failed line. Clean applications are approved with no human. | Tune thresholds with the risk team |

## Where things are

```
src/app/apply             merchant app            src/lib/risk.ts        rules engine (plain-language checks)
src/app/co/[token]        co-owner link           src/lib/apps.ts        applications, decisions, audit log
src/app/ops               ops console             src/lib/services/*     pretend OCR, MOC registry, face, screening, geo
src/app/api/*             API routes              src/lib/khqr.ts        KHQR payload builder
src/components/merchant   phone screens           src/lib/seed.ts        two weeks of sample history
src/components/ops        console screens         scripts/make_samples.py  generates the sample IDs and certificates
```

Stack: Next.js 16 (App Router), React 19, Tailwind 4, SQLite (better-sqlite3), Leaflet + OpenStreetMap for the map, `qrcode` for KHQR.

## Tests

With the app running on port 3000:

- `npm run test:e2e` clicks through the main scenarios in a phone-sized Chrome (it uses your installed Chrome; set `CHROME_PATH` if it isn't found): clean seller, café, company with a co-owner, not a director, edited ID, watchlist, expired patent, resume and back navigation, unclear photo, no-HTTPS fallback, company that isn't in the registry, and the ops ask-for-info loop. Run it on fresh data (`npm run reset` first), because re-using the same sample ID with a new phone is flagged as a duplicate.
- `npm run smoke` runs a quicker API-only test.

## Turning the demo helpers off

Build with `NEXT_PUBLIC_DEMO_MODE=0` to hide the on-screen SMS and close the `/api/sms` outbox. Real SMS isn't connected, so sign-in codes only show in demo mode. While it's on, anyone who knows a phone number can read its simulated SMS, including sign-in codes, so use made-up documents on a public site. The full `/dev/sms` list needs an ops sign-in.
