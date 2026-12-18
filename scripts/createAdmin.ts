import { config as loadEnv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase';

// Local-only script: reads strictly from .env.local and uses the secret key.
// Never log or print keys, tokens, or passwords.
loadEnv({ path: '.env.local' });

const supabaseUrl = process.env.VITE_SUPABASE_URL?.trim();
const secretKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
const adminEmail = process.env.ADMIN_EMAIL?.trim();
const adminPassword = process.env.ADMIN_PASSWORD;

if (!supabaseUrl || !secretKey || !adminEmail || !adminPassword) {
  console.error(
    'Missing VITE_SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, ADMIN_EMAIL, or ADMIN_PASSWORD in .env.local.'
  );
  process.exit(1);
}

const adminClient = createClient<Database>(supabaseUrl, secretKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

async function main() {
  // Note: public.is_admin() in supabase/migrations/20261217100000_initial_schema.sql
  // currently checks `auth.role() = 'authenticated'` (no separate admin table).
  // We also set app_metadata.role = 'admin' so it remains compatible if is_admin()
  // is tightened to check JWT claims later.
  const { data: listData, error: listErr } = await adminClient.auth.admin.listUsers({
    page: 1,
    perPage: 1000,
  });

  if (listErr) {
    console.error('Failed to list auth users:', listErr.message);
    process.exit(1);
  }

  const existing = listData.users.find(
    (u) => u.email?.toLowerCase() === adminEmail.toLowerCase()
  );

  if (existing) {
    const { data: updated, error: updateErr } = await adminClient.auth.admin.updateUserById(
      existing.id,
      {
        password: adminPassword,
        email_confirm: true,
        app_metadata: { ...(existing.app_metadata ?? {}), role: 'admin' },
      }
    );

    if (updateErr || !updated.user) {
      console.error('Failed to update existing admin user:', updateErr?.message ?? 'Unknown error');
      process.exit(1);
    }

    console.log(`Updated existing admin user (${updated.user.id}) with confirmed email & role=admin.`);
  } else {
    const { data: created, error: createErr } = await adminClient.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true,
      app_metadata: { role: 'admin' },
    });

    if (createErr || !created.user) {
      console.error('Failed to create admin user:', createErr?.message ?? 'Unknown error');
      process.exit(1);
    }

    console.log(`Created admin user (${created.user.id}) with confirmed email & role=admin.`);
  }
}

main();
