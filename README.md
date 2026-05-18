# SP Bot Hosting - Self-Hosted AI Agent Service

## Overview
A web app where clients sign up, configure their AI bot (OpenClaw/Hermes), connect messaging channels (Slack/Telegram/Discord), and pay via Stripe.

## Pricing
- **Basic Bot**: $50/month - OpenClaw/Hermes agent that talks, basic configuration
- **API Tier**: $200/month - Includes API access for integrations (marketed as "top tier frontier model")

## Bot Capabilities (included in $50/mo)
- Basic conversational agent (OpenClaw or Hermes)
- Connected to 1 messaging platform (Slack OR Telegram OR Discord)
- Standard configuration (bot name, persona, response style)
- Deployment on dedicated Railway project

## Add-ons (separate charge, negotiated per client)
- Additional messaging channels
- Custom training / persona building
- API integrations
- Multi-agent setups
- Custom workflows

## Onboarding Flow

### Step 1: Company Sign Up
- Company name
- Contact email
- Password creation
- Plan selection (Basic Bot vs API Tier)

### Step 2: Bot Configuration
- Bot name (client-specified, or default to "COMPANY NAME Bot")
- Channel selection: Slack / Telegram / Discord (or multiple)
- For Slack: OAuth install flow (client installs our Slack app)
- For Telegram: Client pastes BotFather token + their Telegram user ID
- For Discord: Client pastes Discord bot token

### Step 3: Stripe Payment
- Monthly subscription ($50 or $200)
- Payment method via Stripe Checkout

### Step 4: Automated Deployment
- After payment confirmed, trigger Railway deployment
- Bot configured with client's channel credentials
- Confirmation page with bot details and next steps

## Tech Stack
- Frontend: Standalone HTML/CSS/JS (GHL embeddable)
- Backend: Node.js + Express
- Database: Supabase (for client records, bot configs, subscriptions)
- Payments: Stripe (subscriptions)
- Hosting: Railway (per-client deployments)
- Channels: Slack OAuth, Telegram BotFather, Discord Bot Tokens

## File Structure
```
sp-bot-hosting/
  public/
    index.html      -- Main onboarding app
    styles.css      -- Styling
    app.js          -- Frontend logic
  server/
    index.js        -- Express server
    routes/
      auth.js       -- Signup/login
      bot.js        -- Bot creation/config
      stripe.js     -- Stripe webhooks/checkout
      deploy.js     -- Railway deployment trigger
    models/
      client.js     -- Client data model
      bot.js        -- Bot config model
  scripts/
    deploy-bot.sh   -- Railway deployment script
  config/
    stripe.js       -- Stripe config
    supabase.js     -- Supabase config
```

## Data Models

### Client
```
{
  id: uuid,
  company_name: string,
  email: string,
  password_hash: string,
  stripe_customer_id: string,
  stripe_subscription_id: string,
  plan: 'basic' | 'api',
  status: 'active' | 'suspended' | 'cancelled',
  created_at: timestamp
}
```

### Bot
```
{
  id: uuid,
  client_id: uuid (FK),
  name: string,
  agent_type: 'openclaw' | 'hermes',
  channels: {
    slack: { workspace_id, access_token, bot_token } | null,
    telegram: { bot_token, owner_user_id } | null,
    discord: { bot_token, guild_id } | null
  },
  railway_project_id: string,
  railway_url: string,
  status: 'provisioning' | 'live' | 'error',
  created_at: timestamp
}
```