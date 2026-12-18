import { config as loadEnv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase';

// Read keys strictly from .env.local
loadEnv({ path: '.env.local' });

const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL)?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing VITE_SUPABASE_URL (or SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY in .env / .env.local.'
  );
  process.exit(1);
}

const adminClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

async function main() {
  const { data: offersDel, error: offersErr } = await adminClient
    .from('offers')
    .delete()
    .like('name', '[RLS_CHECK_%')
    .select('id');

  const { data: leftoverApps } = await adminClient
    .from('owner_applications')
    .select('id, photo_urls, upload_folder')
    .like('owner_name', '[RLS_CHECK_%');

  const appPhotoPaths = new Set<string>();
  for (const app of leftoverApps ?? []) {
    for (const p of app.photo_urls ?? []) {
      if (p) appPhotoPaths.add(p);
    }
    if (app.upload_folder) {
      const { data: folderFiles } = await adminClient.storage
        .from('owner-photos')
        .list(app.upload_folder, { limit: 100 });
      for (const f of folderFiles ?? []) {
        if (f.name) appPhotoPaths.add(`${app.upload_folder}/${f.name}`);
      }
    }
  }

  const { data: appsDel, error: appsErr } = await adminClient
    .from('owner_applications')
    .delete()
    .like('owner_name', '[RLS_CHECK_%')
    .select('id');

  const { data: contactsDel, error: contactsErr } = await adminClient
    .from('contacts')
    .delete()
    .like('name', '[RLS_CHECK%')
    .select('id');

  const { data: discDel, error: discErr } = await adminClient
    .from('discounts')
    .delete()
    .like('title', '[RLS_CHECK%')
    .select('id');

  const { data: rootFiles } = await adminClient.storage.from('owner-photos').list('', { limit: 200 });
  for (const entry of rootFiles ?? []) {
    if (entry.id && entry.name.startsWith('rls-check-')) {
      appPhotoPaths.add(entry.name);
    } else if (entry.id === null && entry.name) {
      const { data: subFiles } = await adminClient.storage
        .from('owner-photos')
        .list(entry.name, { limit: 100 });
      for (const f of subFiles ?? []) {
        if (f.name && f.name.startsWith('rls-check-')) {
          appPhotoPaths.add(`${entry.name}/${f.name}`);
        }
      }
    }
  }

  const rlsFiles = Array.from(appPhotoPaths);
  if (rlsFiles.length > 0) {
    await adminClient.storage.from('owner-photos').remove(rlsFiles);
  }

  if (offersErr || appsErr || contactsErr || discErr) {
    console.error(
      'Cleanup error:',
      offersErr?.message || appsErr?.message || contactsErr?.message || discErr?.message
    );
    process.exit(1);
  }

  console.log(
    `Cleaned up RLS test data: offers=${offersDel?.length ?? 0}, owner_applications=${
      appsDel?.length ?? 0
    }, contacts=${contactsDel?.length ?? 0}, discounts=${discDel?.length ?? 0}, owner-photos=${
      rlsFiles.length
    }`
  );
}

main();
