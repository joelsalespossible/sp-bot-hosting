// Supabase client model
const { createClient } = require('@supabase/supabase-js');

const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_KEY
);

async function getClient(email = null, id = null) {
  if (!email && !id) return null;

  let query = supabase.from('clients').select('*');
  if (id) query = query.eq('id', id);
  else query = query.eq('email', email);

  const { data, error } = await query.single();
  if (error) return null;
  return data;
}

async function createClient(client) {
  const { data, error } = await supabase
    .from('clients')
    .insert([client])
    .select()
    .single();

  if (error) throw new Error('Failed to create client: ' + error.message);
  return data;
}

async function updateClient(id, updates) {
  const { data, error } = await supabase
    .from('clients')
    .update(updates)
    .eq('id', id)
    .select()
    .single();

  if (error) throw new Error('Failed to update client: ' + error.message);
  return data;
}

async function getClientByStripeCustomer(customerId) {
  const { data, error } = await supabase
    .from('clients')
    .select('*')
    .eq('stripe_customer_id', customerId)
    .single();
  if (error) return null;
  return data;
}

module.exports = { getClient, createClient, updateClient, getClientByStripeCustomer };