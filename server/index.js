// SP Bot Hosting - Express Server
require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const authRoutes = require('./routes/auth');
const botRoutes = require('./routes/bot');
const stripeRoutes = require('./routes/stripe');
const deployRoutes = require('./routes/deploy');

const app = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ─────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// Serve static files
app.use(express.static(path.join(__dirname, '../public')));

// ── Routes ──────────────────────────────────────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/bot', botRoutes);
app.use('/api/stripe', stripeRoutes);
app.use('/api/deploy', deployRoutes);

// Health check
app.get('/api/health', (req, res) => res.json({ status: 'ok', ts: Date.now() }));

// ── Slack OAuth Callback ────────────────────────────────────────────────────
app.get('/api/auth/slack/callback', async (req, res) => {
  const { code, state } = req.query;
  if (!code) return res.status(400).json({ error: 'Missing code' });

  try {
    // Exchange code for token
    const tokenRes = await fetch('https://slack.com/api/oauth.v2.access', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: process.env.SLACK_CLIENT_ID,
        client_secret: process.env.SLACK_CLIENT_SECRET,
        code,
        redirect_uri: `${process.env.API_BASE_URL}/api/auth/slack/callback`,
      }),
    });

    const tokenData = await tokenRes.json();
    if (!tokenData.ok) return res.status(400).json({ error: tokenData.error });

    // Decode state to get clientId
    let clientId = null;
    try { clientId = JSON.parse(atob(state)).clientId; } catch(e) {}

    // Redirect to frontend with OAuth result
    const redirectUrl = new URL(`${process.env.FRONTEND_URL || 'http://localhost:3000'}/`);
    redirectUrl.searchParams.set('slack_oauth', 'success');
    redirectUrl.searchParams.set('workspace_id', tokenData.team?.id || '');
    redirectUrl.searchParams.set('workspace', tokenData.team?.name || '');
    if (clientId) redirectUrl.searchParams.set('client_id', clientId);

    res.redirect(redirectUrl.toString());
  } catch(err) {
    console.error('Slack OAuth error:', err);
    res.status(500).json({ error: 'OAuth failed' });
  }
});

// ── SPA fallback ────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

// ── Start ────────────────────────────────────────────────────────────────────
app.listen(PORT, () => {
  console.log(`SP Bot Hosting server running on port ${PORT}`);
});

module.exports = app;