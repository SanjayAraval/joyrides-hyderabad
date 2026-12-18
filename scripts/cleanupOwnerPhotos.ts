import { config as loadEnv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import type { Database } from '../src/lib/supabase';

// Read keys strictly from .env.local; never log or print keys.
loadEnv({ path: '.env.local' });

const supabaseUrl = (process.env.VITE_SUPABASE_URL || process.env.SUPABASE_URL)?.trim();
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

if (!supabaseUrl || !serviceRoleKey) {
  console.error(
    'Missing VITE_SUPABASE_URL (or SUPABASE_URL) or SUPABASE_SERVICE_ROLE_KEY in .env.local.'
  );
  process.exit(1);
}

const applyMode = process.argv.includes('--apply');
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const adminClient = createClient<Database>(supabaseUrl, serviceRoleKey, {
  auth: {
    persistSession: false,
    autoRefreshToken: false,
  },
});

async function listAllRootEntries() {
  const entries: { name: string; id: string | null; created_at: string | null; updated_at: string | null }[] = [];
  let offset = 0;
  const limit = 500;

  while (true) {
    const { data, error } = await adminClient.storage.from('owner-photos').list('', {
      limit,
      offset,
    });
    if (error) {
      throw new Error(`Failed to list owner-photos root: ${error.message}`);
    }
    const batch = data ?? [];
    for (const item of batch) {
      entries.push({
        name: item.name,
        id: item.id ?? null,
        created_at: item.created_at ?? null,
        updated_at: item.updated_at ?? null,
      });
    }
    if (batch.length < limit) break;
    offset += limit;
  }

  return entries;
}

async function listAllFolderFiles(folder: string) {
  const files: { name: string; created_at: string | null; updated_at: string | null }[] = [];
  let offset = 0;
  const limit = 500;

  while (true) {
    const { data, error } = await adminClient.storage.from('owner-photos').list(folder, {
      limit,
      offset,
    });
    if (error) {
      throw new Error(`Failed to list owner-photos/${folder}: ${error.message}`);
    }
    const batch = data ?? [];
    for (const item of batch) {
      if (item.name && item.id) {
        files.push({
          name: item.name,
          created_at: item.created_at ?? null,
          updated_at: item.updated_at ?? null,
        });
      }
    }
    if (batch.length < limit) break;
    offset += limit;
  }

  return files;
}

async function main() {
  const cutoffMs = Date.now() - MAX_AGE_MS;

  // Gather all folder names referenced by any existing owner_applications row
  const { data: apps, error: appsErr } = await adminClient
    .from('owner_applications')
    .select('id, upload_folder, photo_urls');

  if (appsErr) {
    console.error(`Failed to read owner_applications: ${appsErr.message}`);
    process.exit(1);
  }

  const referencedFolders = new Set<string>();
  const referencedRootFiles = new Set<string>();

  for (const app of apps ?? []) {
    if (app.upload_folder) {
      referencedFolders.add(app.upload_folder.trim().toLowerCase());
    }
    for (const path of app.photo_urls ?? []) {
      const clean = path.trim();
      const slashIdx = clean.indexOf('/');
      if (slashIdx > 0) {
        referencedFolders.add(clean.slice(0, slashIdx).toLowerCase());
      } else if (clean) {
        referencedRootFiles.add(clean.toLowerCase());
      }
    }
  }

  const rootEntries = await listAllRootEntries();
  const orphanedFolders: { folder: string; paths: string[] }[] = [];
  const orphanPaths: string[] = [];

  for (const entry of rootEntries) {
    const normalized = entry.name.toLowerCase();

    // Folder entries in Supabase Storage have id === null
    if (entry.id === null) {
      if (referencedFolders.has(normalized)) {
        continue;
      }

      const files = await listAllFolderFiles(entry.name);
      if (files.length === 0) {
        continue;
      }

      const newestTimestamp = Math.max(
        ...files.map((f) => {
          const ts = Date.parse(f.created_at || f.updated_at || '');
          return Number.isFinite(ts) ? ts : Date.now();
        })
      );

      if (newestTimestamp < cutoffMs) {
        const paths = files.map((f) => `${entry.name}/${f.name}`);
        orphanedFolders.push({ folder: entry.name, paths });
        orphanPaths.push(...paths);
      }
    } else if (!referencedRootFiles.has(normalized)) {
      const ts = Date.parse(entry.created_at || entry.updated_at || '');
      if (Number.isFinite(ts) && ts < cutoffMs) {
        orphanedFolders.push({ folder: '(root)', paths: [entry.name] });
        orphanPaths.push(entry.name);
      }
    }
  }

  if (orphanPaths.length === 0) {
    console.log('No orphaned owner-photos folders older than 24 hours found.');
    return;
  }

  console.log(
    `Found ${orphanedFolders.length} orphaned folder(s) (${orphanPaths.length} file(s)) older than 24 hours:`
  );
  for (const item of orphanedFolders) {
    console.log(`  - ${item.folder}: ${item.paths.join(', ')}`);
  }

  if (!applyMode) {
    console.log('\nDry run complete (no files deleted). Pass `--apply` to delete them permanently.');
    return;
  }

  // Delete in batches of 100
  let deletedCount = 0;
  for (let i = 0; i < orphanPaths.length; i += 100) {
    const batch = orphanPaths.slice(i, i + 100);
    const { error: delErr } = await adminClient.storage.from('owner-photos').remove(batch);
    if (delErr) {
      console.error(`Failed to delete batch starting at index ${i}: ${delErr.message}`);
      process.exit(1);
    }
    deletedCount += batch.length;
  }

  console.log(`Deleted ${deletedCount} orphaned file(s) from owner-photos.`);
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : String(err));
  process.exit(1);
});
