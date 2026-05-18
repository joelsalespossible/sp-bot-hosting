// Supabase bot model
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function getBot(id) {
  const { data, error } = await supabase
    .from('bots')
    .select('*')
    .eq('id', id)
    .single();
  if (error) return null;
  return data;
}

async function createBot(bot) {
  const { data, error } = await supabase
    .from('bots')
    .insert([bot])
    .select()
    .single();

  if (error) throw new Error('Failed to create bot: ' + error.message);
  return data;
}

async function updateBot(id, updates) {
  const { data, error } = await supabase
    .from('bots')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new Error('Failed to update bot: ' + error.message);
  return data;
}

async function getBotsByClient(clientId) {
  const { data, error } = await supabase
    .from('bots')
    .select('*')
    .eq('client_id', clientId)
    .order('created_at', { ascending: false });
  if (error) throw new Error('Failed to get bots: ' + error.message);
  return data;
}

async function getBotBySubscription(subscriptionId) {
  const { data, error } = await supabase
    .from('bots')
    .select('*')
    .eq('stripe_subscription_id', subscriptionId)
    .single();
  if (error) return null;
  return data;
}

module.exports = { getBot, createBot, updateBot, getBotsByClient, getBotBySubscription };