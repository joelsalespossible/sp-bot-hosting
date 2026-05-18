// SP Bot Hosting - Onboarding App

const API_BASE = window.location.origin;

// ── State ──────────────────────────────────────────────────────────────────
let state = {
  step: 1,
  plan: 'basic',
  channel: null,
  botName: '',
  agentType: 'openclaw',
  companyName: '',
  email: '',
  password: '',
  clientId: null,
  botId: null,
  sessionToken: null,
  stripeSessionId: null,
  slackConnected: false,
  slackWorkspaceId: null,
  slackWorkspaceName: null,
};

// ── Init ───────────────────────────────────────────────────────────────────
document.addEventListener('DOMContentLoaded', () => {
  // Restore state from sessionStorage
  const saved = sessionStorage.getItem('sp-onboarding');
  if (saved) {
    try { state = { ...state, ...JSON.parse(saved) }; } catch(e) {}
  }

  // Check for Slack OAuth callback
  const params = new URLSearchParams(window.location.search);
  if (params.get('slack_oauth') === 'success') {
    state.slackConnected = true;
    state.slackWorkspaceId = params.get('workspace_id');
    state.slackWorkspaceName = params.get('workspace');
    window.history.replaceState({}, '', '/');
    showPage(3);
    return;
  }

  // Check for payment success
  if (params.get('payment') === 'success') {
    state.stripeSessionId = params.get('session_id');
    finalizeDeployment();
    return;
  }

  if (params.get('payment') === 'cancelled') {
    showPage(4);
    return;
  }

  // Show landing
  showPage(1);
});

// ── Page Navigation ────────────────────────────────────────────────────────
function showPage(n) {
  // Hide all pages
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));

  if (n === 'success') {
    document.getElementById('page-success').classList.add('active');
    return;
  }

  document.getElementById(`page-${['', 'landing', 'signup', 'configure', 'payment', 'success'][n] || 'landing'}`).classList.add('active');
  state.step = n;
  saveState();
  updateStepIndicators();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

function updateStepIndicators() {
  for (let i = 1; i <= 4; i++) {
    const el = document.getElementById(`step-indicator-${i}`);
    if (!el) continue;
    el.className = 'step-item' + (i < state.step ? ' completed' : i === state.step ? ' active' : '');
  }
}

function saveState() {
  sessionStorage.setItem('sp-onboarding', JSON.stringify(state));
}

// ── Plan Selection ─────────────────────────────────────────────────────────
function selectPlan(plan) {
  state.plan = plan;
  document.querySelectorAll('.plan-option').forEach(el => {
    el.classList.toggle('selected', el.querySelector('input').value === plan);
  });
  saveState();
}

// ── Channel Selection ──────────────────────────────────────────────────────
function selectChannel(channel) {
  state.channel = channel;
  document.querySelectorAll('.channel-option').forEach(el => {
    el.classList.toggle('selected', el.querySelector('input').value === channel);
  });

  // Show relevant connection UI
  document.getElementById('slack-connect-box').classList.toggle('show', channel === 'slack');
  document.getElementById('telegram-fields').classList.toggle('show', channel === 'telegram');
  document.getElementById('discord-fields').classList.toggle('show', channel === 'discord');

  // If Slack and not yet connected, show OAuth btn state
  if (channel === 'slack' && state.slackConnected) {
    document.getElementById('slack-connected-msg').style.display = 'flex';
    document.getElementById('slack-oauth-btn').style.display = 'none';
  }

  saveState();
}

// ── Slack OAuth ─────────────────────────────────────────────────────────────
function startSlackOAuth() {
  // Generate a state param for CSRF protection
  const oauthState = btoa(JSON.stringify({ clientId: state.clientId, ts: Date.now() }));
  const redirectUri = `${API_BASE}/api/auth/slack/callback`;
  const slackAuthUrl = `https://slack.com/oauth/v2/authorize?client_id=${SLACK_CLIENT_ID}&scope=bot,chat:write,channels:history,groups:history,im:history,mpim:history&redirect_uri=${encodeURIComponent(redirectUri)}&state=${oauthState}`;

  // For now, simulate OAuth success in dev mode
  // In production, this redirects to Slack
  if (API_BASE.includes('localhost')) {
    // Simulate connected state for dev
    state.slackConnected = true;
    state.slackWorkspaceId = 'T1234567';
    state.slackWorkspaceName = 'Test Workspace';
    document.getElementById('slack-connected-msg').style.display = 'flex';
    document.getElementById('slack-oauth-btn').style.display = 'none';
    saveState();
    return;
  }

  window.location.href = slackAuthUrl;
}

// ── Signup Form ─────────────────────────────────────────────────────────────
async function handleSignup(e) {
  e.preventDefault();
  const btn = document.getElementById('signup-btn');
  const btnText = document.getElementById('signup-btn-text');
  const spinner = document.getElementById('signup-spinner');

  btn.disabled = true;
  btnText.style.display = 'none';
  spinner.style.display = 'inline-block';

  state.companyName = document.getElementById('company-name').value.trim();
  state.email = document.getElementById('email').value.trim();
  state.password = document.getElementById('password').value;
  state.plan = document.querySelector('input[name="plan"]:checked').value;

  if (!state.companyName || !state.email || !state.password) {
    showSignupError('Please fill in all fields');
    resetSignupBtn();
    return;
  }

  if (state.password.length < 8) {
    showSignupError('Password must be at least 8 characters');
    resetSignupBtn();
    return;
  }

  try {
    const res = await fetch(`${API_BASE}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        company_name: state.companyName,
        email: state.email,
        password: state.password,
        plan: state.plan,
      }),
    });

    const data = await res.json();

    if (!res.ok) {
      showSignupError(data.error || 'Signup failed. Please try again.');
      resetSignupBtn();
      return;
    }

    state.clientId = data.client_id;
    state.sessionToken = data.token;
    saveState();
    showPage(3);
  } catch(err) {
    showSignupError('Network error. Please check your connection.');
    resetSignupBtn();
  }
}

function showSignupError(msg) {
  const errEl = document.getElementById('signup-error') || createSignupErrorEl();
  errEl.textContent = msg;
  errEl.classList.add('show');
}

function createSignupErrorEl() {
  const el = document.createElement('div');
  el.id = 'signup-error';
  el.className = 'form-error show';
  el.style.textAlign = 'center';
  el.style.marginTop = '1rem';
  document.getElementById('signup-form').appendChild(el);
  return el;
}

function resetSignupBtn() {
  const btn = document.getElementById('signup-btn');
  const btnText = document.getElementById('signup-btn-text');
  const spinner = document.getElementById('signup-spinner');
  btn.disabled = false;
  btnText.style.display = 'inline';
  spinner.style.display = 'none';
}

// ── Configure Form ──────────────────────────────────────────────────────────
async function handleConfigure(e) {
  e.preventDefault();

  if (!state.channel) {
    alert('Please select a messaging channel');
    return;
  }

  const btn = document.getElementById('configure-btn');
  const btnText = document.getElementById('configure-btn-text');
  const spinner = document.getElementById('configure-spinner');

  btn.disabled = true;
  btnText.style.display = 'none';
  spinner.style.display = 'inline-block';

  state.botName = document.getElementById('bot-name').value.trim() || `${state.companyName} Bot`;
  state.agentType = document.getElementById('agent-type').value;

  const channelData = {};
  if (state.channel === 'slack') {
    if (!state.slackConnected) {
      alert('Please connect your Slack workspace first');
      resetConfigureBtn();
      return;
    }
    channelData.slack = { workspace_id: state.slackWorkspaceId, workspace_name: state.slackWorkspaceName };
  } else if (state.channel === 'telegram') {
    const token = document.getElementById('telegram-token').value.trim();
    const userId = document.getElementById('telegram-user-id').value.trim();
    if (!token || !userId) {
      alert('Please fill in both the BotFather token and your Telegram User ID');
      resetConfigureBtn();
      return;
    }
    channelData.telegram = { bot_token: token, owner_user_id: userId };
  } else if (state.channel === 'discord') {
    const token = document.getElementById('discord-token').value.trim();
    const serverId = document.getElementById('discord-server-id').value.trim();
    if (!token || !serverId) {
      alert('Please fill in both the Discord bot token and server ID');
      resetConfigureBtn();
      return;
    }
    channelData.discord = { bot_token: token, guild_id: serverId };
  }

  try {
    // Save bot config first
    const saveRes = await fetch(`${API_BASE}/api/bot/create`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.sessionToken}`,
      },
      body: JSON.stringify({
        name: state.botName,
        agent_type: state.agentType,
        channel: state.channel,
        channel_data: channelData,
      }),
    });

    const saveData = await saveRes.json();
    if (!saveRes.ok) {
      alert(saveData.error || 'Failed to save bot config');
      resetConfigureBtn();
      return;
    }

    state.botId = saveData.bot_id;
    saveState();

    // Redirect to Stripe Checkout
    await redirectToStripe();
  } catch(err) {
    alert('Network error. Please try again.');
    resetConfigureBtn();
  }
}

function resetConfigureBtn() {
  const btn = document.getElementById('configure-btn');
  const btnText = document.getElementById('configure-btn-text');
  const spinner = document.getElementById('configure-spinner');
  btn.disabled = false;
  btnText.style.display = 'inline';
  spinner.style.display = 'none';
}

// ── Stripe Checkout ─────────────────────────────────────────────────────────
async function redirectToStripe() {
  const spinner = document.getElementById('configure-spinner');
  const btnText = document.getElementById('configure-btn-text');

  try {
    const res = await fetch(`${API_BASE}/api/stripe/checkout`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.sessionToken}`,
      },
      body: JSON.stringify({
        bot_id: state.botId,
        plan: state.plan,
        bot_name: state.botName,
        company_name: state.companyName,
        email: state.email,
      }),
    });

    const data = await res.json();
    if (!res.ok) throw new Error(data.error);

    // Redirect to Stripe
    window.location.href = data.checkout_url;
  } catch(err) {
    alert('Failed to create payment session: ' + err.message);
    resetConfigureBtn();
  }
}

// ── Payment Page ────────────────────────────────────────────────────────────
function showPaymentPage() {
  showPage(4);
  document.getElementById('summary-bot-name').textContent = state.botName;
  document.getElementById('summary-agent').textContent = state.agentType === 'openclaw' ? 'OpenClaw' : 'Hermes';
  document.getElementById('summary-channel').textContent = state.channel.charAt(0).toUpperCase() + state.channel.slice(1);
  document.getElementById('summary-plan').textContent = state.plan === 'api' ? 'API Tier' : 'Basic Bot';
  document.getElementById('summary-price').textContent = state.plan === 'api' ? '$200/mo' : '$50/mo';
}

// ── Finalize after payment ──────────────────────────────────────────────────
async function finalizeDeployment() {
  showPage('success');

  // Update success page with details
  document.getElementById('success-bot-name').textContent = state.botName;
  document.getElementById('success-price').textContent = state.plan === 'api' ? '$200/mo' : '$50/mo';
  document.getElementById('success-endpoint').textContent = `${state.botName.toLowerCase().replace(/\s+/g, '-')}.railway.app`;

  // Trigger bot deployment in background
  try {
    await fetch(`${API_BASE}/api/deploy/trigger`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${state.sessionToken}`,
      },
      body: JSON.stringify({ bot_id: state.botId }),
    });
  } catch(e) {
    console.log('Deployment trigger queued');
  }
}

// ── Smooth scroll for anchor links ─────────────────────────────────────────
document.querySelectorAll('a[href^="#"]').forEach(a => {
  a.addEventListener('click', e => {
    const target = document.querySelector(a.getAttribute('href'));
    if (target) {
      e.preventDefault();
      target.scrollIntoView({ behavior: 'smooth' });
    }
  });
});