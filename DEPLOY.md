# SP Bot Hosting — Railway Deployment

## One-Time Setup (you do once in browser)

1. Go to https://railway.app and log in
2. Click **"New Project"** → **"Deploy from GitHub repo"**
3. Search for and select: `joelsalespossible/sp-bot-hosting`
4. Railway will auto-detect the `railway.toml` and deploy

## Add Environment Variables

In your Railway project dashboard, go to **Variables** and add:

```
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_ID_BASIC=price_...
STRIPE_PRICE_ID_API=price_...
PORT=3000
NODE_ENV=production
```

## After Deploy

Railway gives you a `*.up.railway.app` URL. That's your live demo URL.

## Auto-Deploys

Every push to `master` on GitHub triggers Railway to rebuild automatically.

## Local Dev

```bash
cd sp-bot-hosting
cp .env.example .env  # fill in your values
npm install
npm run dev
```
