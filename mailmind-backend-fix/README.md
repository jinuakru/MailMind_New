# MailMind Backend

Node.js + Express backend for the MailMind Chrome Extension.
Handles auth, Anthropic API proxying, and Stripe subscriptions.

---

## Stack
- **Runtime**: Node.js 18+
- **Framework**: Express
- **Database**: Supabase (Postgres)
- **Auth**: JWT (jsonwebtoken + bcrypt)
- **Payments**: Stripe
- **Hosting**: Railway (free tier available)

---

## File Structure

```
mailmind-backend/
├── src/
│   ├── index.js              ← Express app entry point
│   ├── lib/
│   │   └── supabase.js       ← Supabase client
│   ├── middleware/
│   │   └── auth.js           ← JWT + subscription check
│   └── routes/
│       ├── auth.js           ← POST /auth/signup, /auth/login, GET /auth/me
│       ├── generate.js       ← POST /generate (Anthropic proxy)
│       ├── billing.js        ← POST /billing/create-checkout, /billing/cancel
│       └── webhook.js        ← POST /webhook (Stripe events)
├── schema.sql                ← Run this in Supabase SQL Editor
├── .env.example              ← Copy to .env and fill in values
├── railway.toml              ← Railway deployment config
└── package.json
```

---

## Step-by-Step Setup

### Step 1 — Supabase (database, free)

1. Go to https://supabase.com → create a new project
2. Go to **SQL Editor** → New query
3. Paste the contents of `schema.sql` → click Run
4. Go to **Settings → API** → copy:
   - `Project URL` → `SUPABASE_URL`
   - `service_role` key (secret) → `SUPABASE_SERVICE_KEY`

### Step 2 — Stripe (payments)

1. Go to https://dashboard.stripe.com → create account
2. Go to **Products** → Add product:
   - Name: "MailMind Pro"
   - Price: $10.00 / month recurring
   - Copy the **Price ID** (starts with `price_`) → `STRIPE_PRICE_ID`
3. Go to **Developers → API keys** → copy **Secret key** → `STRIPE_SECRET_KEY`
4. Webhooks (set up AFTER deploying — see Step 4)

### Step 3 — Local development

```bash
# Clone and install
npm install

# Copy env file and fill in your values
cp .env.example .env
# Edit .env with your keys

# Start server
npm run dev
# → Server running on http://localhost:3000
```

### Step 4 — Deploy to Railway

1. Go to https://railway.app → New Project → Deploy from GitHub
2. Connect your GitHub repo (push this folder first)
3. Railway auto-detects Node.js and deploys
4. Go to **Variables** → add all your `.env` values
5. Railway gives you a public URL like `https://mailmind-backend.railway.app`

**Free tier**: Railway gives $5/month free credit — enough for ~500k requests.

### Step 5 — Set up Stripe Webhook

1. Go to Stripe Dashboard → **Developers → Webhooks** → Add endpoint
2. Endpoint URL: `https://your-app.railway.app/webhook`
3. Select events to listen to:
   - `checkout.session.completed`
   - `invoice.payment_succeeded`
   - `invoice.payment_failed`
   - `customer.subscription.deleted`
   - `customer.subscription.updated`
4. Copy **Signing secret** → `STRIPE_WEBHOOK_SECRET` in Railway Variables

### Step 6 — Update Chrome Extension

1. Open `extension-popup-updated.js`
2. Replace `https://your-backend.railway.app` with your actual Railway URL
3. Rename it to `popup.js` and replace the old one in your extension folder
4. Reload the extension in `chrome://extensions`

---

## API Reference

### Auth
```
POST /auth/signup   { email, password }  → { token, user }
POST /auth/login    { email, password }  → { token, user }
GET  /auth/me       Authorization: Bearer <token>  → { user }
```

### Generate
```
POST /generate
Authorization: Bearer <token>
{ recipient, tone, goal, length, notes }
→ { subject, body, tips, usage }

Errors:
403 → Free tier limit reached (upgrade_required: true)
401 → Not authenticated
```

### Billing
```
POST /billing/create-checkout   → { checkout_url }
POST /billing/cancel            → { message }
GET  /billing/status            → { is_subscribed, status, usage_count }
```

### Webhook
```
POST /webhook   (Stripe only, verified by signature)
```

---

## Pricing Math

| Users | Monthly Revenue | Anthropic Cost* | Profit |
|-------|----------------|-----------------|--------|
| 10    | $100           | ~$2.50          | $97.50 |
| 50    | $500           | ~$12.50         | $487.50|
| 100   | $1,000         | ~$25.00         | $975   |
| 500   | $5,000         | ~$125           | $4,875 |

*Assumes 50 emails/user/month × $0.005/email

---

## Launch Checklist

- [ ] Supabase project created + schema.sql run
- [ ] Stripe account + product created
- [ ] Backend deployed to Railway
- [ ] All environment variables set in Railway
- [ ] Stripe webhook configured with Railway URL
- [ ] Extension popup.js updated with Railway URL
- [ ] Tested: signup → generate (free tier) → upgrade → generate (paid)
- [ ] Landing page live with email capture
- [ ] Chrome Web Store submission
