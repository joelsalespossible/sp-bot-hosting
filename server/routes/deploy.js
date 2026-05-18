// Deploy routes - trigger Railway deployment
const express = require('express');
const { requireAuth } = require('./auth');
const { getBot, updateBot } = require('../models/bot');

const router = express.Router();
router.use(requireAuth);

// POST /api/deploy/trigger - manually trigger deployment
router.post('/trigger', async (req, res) => {
  try {
    const { bot_id } = req.body;
    if (!bot_id) return res.status(400).json({ error: 'Bot ID required' });

    const bot = await getBot(bot_id);
    if (!bot) return res.status(404).json({ error: 'Bot not found' });
    if (bot.client_id !== req.clientId) return res.status(403).json({ error: 'Access denied' });

    const result = await triggerDeployment(bot_id);
    res.json(result);
  } catch(err) {
    console.error('Deploy trigger error:', err);
    res.status(500).json({ error: 'Deployment failed: ' + err.message });
  }
});

// POST /api/deploy/teardown - teardown deployment
router.post('/teardown', async (req, res) => {
  try {
    const { bot_id } = req.body;
    if (!bot_id) return res.status(400).json({ error: 'Bot ID required' });

    const bot = await getBot(bot_id);
    if (!bot) return res.status(404).json({ error: 'Bot not found' });
    if (bot.client_id !== req.clientId) return res.status(403).json({ error: 'Access denied' });

    const result = await teardownDeployment(bot_id);
    res.json(result);
  } catch(err) {
    console.error('Deploy teardown error:', err);
    res.status(500).json({ error: 'Teardown failed: ' + err.message });
  }
});

// ── Core deployment logic ───────────────────────────────────────────────────

async function triggerDeployment(botId) {
  const bot = await getBot(botId);
  if (!bot) throw new Error('Bot not found');

  // Update status to provisioning
  await updateBot(botId, { status: 'provisioning' });

  // Call Railway API to create project + deploy
  const railwayToken = process.env.RAILWAY_TOKEN;
  const railwayAccountId = process.env.RAILWAY_ACCOUNT_ID;

  // 1. Create Railway project
  const projectRes = await fetch('https://backboard.railway.app/api/v2/projects', {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${railwayToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: `sp-bot-${bot.id.slice(0, 8)}`,
      description: `${bot.name} - Scale Possible Bot Hosting`,
      accountId: railwayAccountId,
    }),
  });

  const projectData = await projectRes.json();
  if (!projectRes.ok) {
    throw new Error('Failed to create Railway project: ' + (projectData.message || projectData.error));
  }

  const projectId = projectData.project?.id || projectData.id;

  // 2. Create service (OpenClaw bot)
  const serviceRes = await fetch(`https://backboard.railway.app/api/v2/projects/${projectId}/services`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${railwayToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: bot.name,
      repo: 'https://github.com/joelsalespossible/openclaw-agent-template',
    }),
  });

  const serviceData = await serviceRes.json();
  const serviceId = serviceData.service?.id || serviceData.id;

  // 3. Configure environment variables
  const envRes = await fetch(`https://backboard.railway.app/api/v2/services/${serviceId}/environments/${projectId}/variables`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${railwayToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      BOT_ID: bot.id,
      BOT_NAME: bot.name,
      AGENT_TYPE: bot.agent_type,
      CHANNEL: Object.keys(bot.channels || {})[0] || 'slack',
      CHANNEL_CONFIG: JSON.stringify(bot.channels),
      MINIMAX_API_KEY: process.env.MINIMAX_DEFAULT_KEY,
      OPENCLAW_LICENSE_KEY: process.env.OPENCLAW_LICENSE_KEY,
      SUPABASE_URL: process.env.SUPABASE_URL,
      SUPABASE_SERVICE_KEY: process.env.SUPABASE_SERVICE_KEY,
      RAILWAY_TOKEN: railwayToken,
    }),
  });

  if (!envRes.ok) {
    console.error('Failed to set env vars:', await envRes.text());
  }

  // 4. Deploy
  const deployRes = await fetch(`https://backboard.railway.app/api/v2/services/${serviceId}/deployments`, {
    method: 'POST',
    headers: {
      'Authorization': `Bearer ${railwayToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ environmentId: projectId }),
  });

  const deployData = await deployRes.json();
  const deploymentId = deployData.deployment?.id || deployData.id;

  // 5. Update bot record
  const railwayUrl = `https://sp-bot-${bot.id.slice(0, 8)}.up.railway.app`;
  await updateBot(botId, {
    railway_project_id: projectId,
    railway_service_id: serviceId,
    railway_deployment_id: deploymentId,
    railway_url: railwayUrl,
    status: 'deploying',
  });

  return {
    success: true,
    project_id: projectId,
    service_id: serviceId,
    deployment_id: deploymentId,
    url: railwayUrl,
  };
}

async function teardownDeployment(botId) {
  const bot = await getBot(botId);
  if (!bot) return { success: false, error: 'Bot not found' };

  const railwayToken = process.env.RAILWAY_TOKEN;

  if (bot.railway_project_id) {
    try {
      await fetch(`https://backboard.railway.app/api/v2/projects/${bot.railway_project_id}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${railwayToken}` },
      });
    } catch(e) {
      console.error('Failed to delete Railway project:', e);
    }
  }

  await updateBot(botId, {
    railway_project_id: null,
    railway_service_id: null,
    railway_deployment_id: null,
    railway_url: null,
    status: 'cancelled',
  });

  return { success: true };
}

module.exports = { router, triggerDeployment, teardownDeployment };