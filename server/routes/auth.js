// Auth routes - signup, login, session management
const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getClient, createClient } = require('../models/client');

const router = express.Router();

// POST /api/auth/signup
router.post('/signup', async (req, res) => {
  try {
    const { company_name, email, password, plan } = req.body;

    if (!company_name || !email || !password) {
      return res.status(400).json({ error: 'All fields are required' });
    }
    if (password.length < 8) {
      return res.status(400).json({ error: 'Password must be at least 8 characters' });
    }
    if (!['basic', 'api'].includes(plan)) {
      return res.status(400).json({ error: 'Invalid plan' });
    }

    // Check if email already exists
    const existing = await getClient(email);
    if (existing) {
      return res.status(409).json({ error: 'An account with this email already exists' });
    }

    // Hash password
    const password_hash = await bcrypt.hash(password, 12);

    // Create client record
    const client = await createClient({
      id: uuidv4(),
      company_name,
      email,
      password_hash,
      plan,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      status: 'pending',
      created_at: new Date().toISOString(),
    });

    // Generate a simple JWT-like token (in production use proper JWT)
    const token = Buffer.from(JSON.stringify({ clientId: client.id, email, ts: Date.now() })).toString('base64');

    res.json({
      client_id: client.id,
      token,
      message: 'Account created successfully',
    });
  } catch(err) {
    console.error('Signup error:', err);
    res.status(500).json({ error: 'Failed to create account' });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ error: 'Email and password are required' });
    }

    const client = await getClient(email);
    if (!client) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const valid = await bcrypt.compare(password, client.password_hash);
    if (!valid) {
      return res.status(401).json({ error: 'Invalid email or password' });
    }

    const token = Buffer.from(JSON.stringify({ clientId: client.id, email, ts: Date.now() })).toString('base64');

    res.json({
      client_id: client.id,
      token,
      company_name: client.company_name,
      plan: client.plan,
    });
  } catch(err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed' });
  }
});

// Middleware: validate session token
function requireAuth(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return res.status(401).json({ error: 'Unauthorized' });
  }

  try {
    const payload = JSON.parse(Buffer.from(authHeader.slice(7), 'base64').toString());
    if (!payload.clientId || !payload.email) {
      return res.status(401).json({ error: 'Invalid token' });
    }
    req.clientId = payload.clientId;
    req.clientEmail = payload.email;
    next();
  } catch(e) {
    return res.status(401).json({ error: 'Invalid token' });
  }
}

module.exports = { router, requireAuth };