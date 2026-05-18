// Stripe routes - checkout, webhooks, customer portal
const express = require('express');
const { requireAuth } = require('./auth');
const { getBot, updateBot } = require('../models/bot');

const router = express.Router();

// All routes require auth
router.use(requireAuth);

// POST /api/stripe/checkout - create Stripe Checkout session
router.post('/checkout', async (req, res) => {
  try {
    const { bot_id, plan, bot_name, company_name, email } = req.body;
    const clientId = req.clientId;

    if (!bot_id || !plan) {
      return res.status(400).json({ error: 'Bot ID and plan are required' });
    }

    const bot = await getBot(bot_id);
    if (!bot) return res.status(404).json({ error: 'Bot not found' });
    if (bot.client_id !== clientId) return res.status(403).json({ error: 'Access denied' });

    const priceId = plan === 'api'
      ? process.env.STRIPE_PRICE_API
      : process.env.STRIPE_PRICE_BASIC;

    if (!priceId) {
      return res.status(500).json({ error: 'Stripe price not configured' });
    }

    const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);

    // Create or retrieve Stripe customer
    let customerId = null;
    // In production, look up by email and reuse customer

    const session = await stripe.checkout.sessions.create({
      mode: 'subscription',
      customer_email: email,
      line_items: [
        {
          price: priceId,
          quantity: 1,
        },
      ],
      metadata: {
        bot_id,
        client_id: clientId,
        plan,
        bot_name: bot_name || bot.name,
        company_name,
      },
      success_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}?payment=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${process.env.FRONTEND_URL || 'http://localhost:3000'}?payment=cancelled`,
    });

    // Store session ID on bot record
    await updateBot(bot_id, { stripe_session_id: session.id });

    res.json({ checkout_url: session.url, session_id: session.id });
  } catch(err) {
    console.error('Stripe checkout error:', err);
    res.status(500).json({ error: 'Failed to create checkout session: ' + err.message });
  }
});

// POST /api/stripe/webhook - Stripe webhook handler
router.post('/webhook', express.raw({ type: 'application/json' }), async (req, res) => {
  const stripe = require('stripe')(process.env.STRIPE_SECRET_KEY);
  const sig = req.headers['stripe-signature'];
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  let event;
  try {
    event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret);
  } catch(err) {
    console.error('Webhook signature error:', err);
    return res.status(400).json({ error: 'Invalid signature' });
  }

  // Handle events
  switch (event.type) {
    case 'checkout.session.completed': {
      const session = event.data.object;
      const { bot_id, client_id, plan } = session.metadata;

      if (bot_id) {
        // Update bot status to indicate payment received
        await updateBot(bot_id, {
          stripe_subscription_id: session.subscription,
          stripe_customer_id: session.customer,
          status: 'provisioning',
          paid_at: new Date().toISOString(),
        });

        // Trigger deployment
        const { triggerDeployment } = require('./deploy');
        triggerDeployment(bot_id).catch(console.error);
      }
      break;
    }

    case 'customer.subscription.deleted': {
      const sub = event.data.object;
      // Find and suspend bot
      const { getBotBySubscription } = require('../models/bot');
      const bot = await getBotBySubscription(sub.id);
      if (bot) {
        await updateBot(bot.id, { status: 'cancelled' });
        // Trigger teardown
        const { teardownDeployment } = require('./deploy');
        teardownDeployment(bot.id).catch(console.error);
      }
      break;
    }

    case 'invoice.payment_failed': {
      const invoice = event.data.object;
      const { getBotBySubscription } = require('../models/bot');
      const bot = await getBotBySubscription(invoice.subscription);
      if (bot) {
        await updateBot(bot.id, { status: 'payment_failed' });
      }
      break;
    }
  }

  res.json({ received: true });
});

module.exports = router;