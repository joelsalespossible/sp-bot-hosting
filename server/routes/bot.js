// Bot routes - create, configure, list bots
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getClient } = require('../models/client');
const { getBot, createBot, updateBot } = require('../models/bot');
const { requireAuth } = require('./auth');

const router = express.Router();

// All routes require auth
router.use(requireAuth);

// POST /api/bot/create
router.post('/create', async (req, res) => {
  try {
    const { name, agent_type, channel, channel_data } = req.body;
    const clientId = req.clientId;

    if (!name || !agent_type || !channel) {
      return res.status(400).json({ error: 'Name, agent type, and channel are required' });
    }
    if (!['openclaw', 'hermes'].includes(agent_type)) {
      return res.status(400).json({ error: 'Invalid agent type' });
    }
    if (!['slack', 'telegram', 'discord'].includes(channel)) {
      return res.status(400).json({ error: 'Invalid channel' });
    }

    // Validate channel data based on channel type
    if (channel === 'slack' && (!channel_data?.slack?.workspace_id)) {
      return res.status(400).json({ error: 'Slack workspace ID is required' });
    }
    if (channel === 'telegram' && (!channel_data?.telegram?.bot_token || !channel_data?.telegram?.owner_user_id)) {
      return res.status(400).json({ error: 'Telegram bot token and owner user ID are required' });
    }
    if (channel === 'discord' && (!channel_data?.discord?.bot_token || !channel_data?.discord?.guild_id)) {
      return res.status(400).json({ error: 'Discord bot token and guild ID are required' });
    }

    // Check client exists and is in good standing
    const client = await getClient(null, clientId);
    if (!client) return res.status(404).json({ error: 'Client not found' });

    const bot = await createBot({
      id: uuidv4(),
      client_id: clientId,
      name,
      agent_type,
      channels: channel_data || {},
      railway_project_id: null,
      railway_url: null,
      status: 'provisioning',
      created_at: new Date().toISOString(),
    });

    res.json({
      bot_id: bot.id,
      name: bot.name,
      status: bot.status,
      message: 'Bot created. Proceed to payment.',
    });
  } catch(err) {
    console.error('Bot create error:', err);
    res.status(500).json({ error: 'Failed to create bot' });
  }
});

// GET /api/bot/list
router.get('/list', async (req, res) => {
  try {
    const { getBotsByClient } = require('../models/bot');
    const bots = await getBotsByClient(req.clientId);
    res.json({ bots });
  } catch(err) {
    console.error('Bot list error:', err);
    res.status(500).json({ error: 'Failed to list bots' });
  }
});

// GET /api/bot/:id
router.get('/:id', async (req, res) => {
  try {
    const bot = await getBot(req.params.id);
    if (!bot) return res.status(404).json({ error: 'Bot not found' });
    if (bot.client_id !== req.clientId) return res.status(403).json({ error: 'Access denied' });
    res.json({ bot });
  } catch(err) {
    console.error('Bot get error:', err);
    res.status(500).json({ error: 'Failed to get bot' });
  }
});

module.exports = router;