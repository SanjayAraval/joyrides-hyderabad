import type { Session } from '@supabase/supabase-js';
import { compressCarPhoto, deriveCarThumbStoragePath } from './imageCompression';
import {
  CarFaqJson,
  CarRow,
  ContactRow,
  DiscountAppliesTo,
  DiscountRow,
  DiscountType,
  OfferRow,
  OfferStatus,
  OwnerApplicationRow,
  OwnerApplicationStatus,
  supabase,
} from './supabase';

export const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024; // 15 MB pre-compression limit

export interface AdminCarRecord extends CarRow {
  min_price_daily: number;
}

export interface SaveAdminCarInput {
  existingId?: string;
  name: string;
  slug: string;
  category: string;
  tagline: string;
  seats: number;
  transmission: string;
  fuel_type: string;
  mileage: string;
  kilometer_limit: string;
  pickup: string;
  hourly_rate: number;
  price_daily: number;
  price_weekly: number;
  price_monthly: number;
  min_price_daily: number;
  available: boolean;
  self_drive_available: boolean;
  driver_available: boolean;
  driver_price_daily: number | null;
  driver_price_weekly: number | null;
  driver_price_monthly: number | null;
  sort_order: number;
  image_url: string;
  gallery_urls: string[];
  included: string[];
  faqs: CarFaqJson[];
}

export function isAdminSession(session: Session | null | undefined): boolean {
  const role = (session?.user?.app_metadata as Record<string, unknown> | undefined)?.role;
  return Boolean(session?.user && role === 'admin');
}

export function isSessionError(message: string): boolean {
  const lower = message.toLowerCase();
  return (
    lower.includes('jwt') ||
    lower.includes('token') ||
    lower.includes('not authenticated') ||
    lower.includes('unauthorized')
  );
}

export function slugifyCarName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export async function fetchAdminCars(): Promise<AdminCarRecord[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const [carsRes, floorsRes] = await Promise.all([
    supabase
      .from('cars')
      .select('*')
      .order('sort_order', { ascending: true })
      .order('name', { ascending: true }),
    supabase.from('car_floor_prices').select('car_id, min_price_daily'),
  ]);

  if (carsRes.error) throw new Error(carsRes.error.message);
  if (floorsRes.error) throw new Error(floorsRes.error.message);

  const floorMap = new Map<string, number>();
  for (const floor of floorsRes.data ?? []) {
    floorMap.set(floor.car_id, floor.min_price_daily);
  }

  return (carsRes.data ?? []).map((car) => ({
    ...car,
    min_price_daily:
      floorMap.get(car.id) ?? Math.min(car.price_daily, Math.max(999, Math.round(car.price_daily * 0.85))),
  }));
}

export async function saveAdminCar(input: SaveAdminCarInput): Promise<AdminCarRecord> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const cleanSlug = slugifyCarName(input.slug || input.name);
  if (!cleanSlug) {
    throw new Error('Please provide a valid car name and slug.');
  }
  if (input.min_price_daily <= 0 || input.min_price_daily > input.price_daily) {
    throw new Error('Minimum daily floor price must be greater than 0 and no higher than the daily price.');
  }
  if (!input.self_drive_available && !input.driver_available) {
    throw new Error('Enable at least one option: Self-drive available or Driver available.');
  }
  if (input.driver_available) {
    if (!input.driver_price_daily || input.driver_price_daily <= 0) {
      throw new Error('Driver daily rate is required and must be greater than ₹0 when driver option is enabled.');
    }
    if (input.driver_price_weekly !== null && input.driver_price_weekly <= 0) {
      throw new Error('Driver weekly rate must be greater than ₹0 when provided.');
    }
    if (input.driver_price_monthly !== null && input.driver_price_monthly <= 0) {
      throw new Error('Driver monthly rate must be greater than ₹0 when provided.');
    }
  }

  const carId = input.existingId ?? cleanSlug;
  const payload = {
    slug: cleanSlug,
    name: input.name.trim(),
    category: input.category,
    tagline: input.tagline.trim(),
    seats: Math.max(1, Math.round(input.seats)),
    transmission: input.transmission.trim(),
    gearbox: input.transmission.trim(),
    fuel_type: input.fuel_type.trim(),
    fuel: input.fuel_type.trim(),
    mileage: input.mileage.trim(),
    kilometer_limit: input.kilometer_limit.trim() || 'Unlimited Kms',
    pickup: input.pickup.trim() || '24/7 Nizampet Hub / Doorstep',
    hourly_rate: Math.max(1, Math.round(input.hourly_rate)),
    price_daily: Math.max(1, Math.round(input.price_daily)),
    price_weekly: Math.max(1, Math.round(input.price_weekly)),
    price_monthly: Math.max(1, Math.round(input.price_monthly)),
    available: input.available,
    self_drive_available: input.self_drive_available,
    driver_available: input.driver_available,
    driver_price_daily:
      input.driver_available && input.driver_price_daily
        ? Math.round(input.driver_price_daily)
        : null,
    driver_price_weekly:
      input.driver_available && input.driver_price_weekly
        ? Math.round(input.driver_price_weekly)
        : null,
    driver_price_monthly:
      input.driver_available && input.driver_price_monthly
        ? Math.round(input.driver_price_monthly)
        : null,
    sort_order: Math.round(input.sort_order),
    image_url: input.image_url.trim(),
    gallery_urls: input.gallery_urls.filter(Boolean),
    included: input.included.map((s) => s.trim()).filter(Boolean),
    faqs: input.faqs
      .map((f) => ({ question: f.question.trim(), answer: f.answer.trim() }))
      .filter((f) => f.question && f.answer),
  };

  const { data: savedCar, error: carErr } = input.existingId
    ? await supabase
        .from('cars')
        .update(payload)
        .eq('id', input.existingId)
        .select('*')
        .single()
    : await supabase
        .from('cars')
        .insert({ id: carId, ...payload })
        .select('*')
        .single();

  if (carErr || !savedCar) {
    if (carErr?.code === '23505') {
      throw new Error(`A car with slug "${cleanSlug}" already exists. Choose a unique slug.`);
    }
    throw new Error(carErr?.message ?? 'Failed to save car.');
  }

  const { error: floorErr } = await supabase
    .from('car_floor_prices')
    .upsert(
      { car_id: savedCar.id, min_price_daily: Math.round(input.min_price_daily) },
      { onConflict: 'car_id' }
    );

  if (floorErr) {
    throw new Error(`Car saved, but floor price update failed: ${floorErr.message}`);
  }

  return {
    ...savedCar,
    min_price_daily: Math.round(input.min_price_daily),
  };
}

export async function toggleCarAvailability(
  carId: string,
  available: boolean
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase
    .from('cars')
    .update({ available })
    .eq('id', carId);

  if (error) throw new Error(error.message);
}

export function extractCarPhotosStoragePath(publicUrl: string): string | null {
  const marker = '/storage/v1/object/public/car-photos/';
  const idx = publicUrl.indexOf(marker);
  if (idx === -1) return null;
  const raw = publicUrl.slice(idx + marker.length).split('?')[0];
  return raw ? decodeURIComponent(raw) : null;
}

export async function deleteCarPhotoByUrl(url: string): Promise<void> {
  if (!supabase) return;
  const path = extractCarPhotosStoragePath(url);
  if (!path) return;

  const paths = [path];
  const thumbPath = deriveCarThumbStoragePath(path);
  if (thumbPath) paths.push(thumbPath);

  const { error } = await supabase.storage.from('car-photos').remove(paths);
  if (error) {
    console.warn('[admin] Failed to remove car-photos object:', error.message);
  }
}

export async function deleteAdminCar(
  carId: string,
  urlsToClean: string[] = []
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase.from('cars').delete().eq('id', carId);
  if (error) throw new Error(error.message);

  const pathSet = new Set<string>();
  for (const url of urlsToClean) {
    const p = extractCarPhotosStoragePath(url);
    if (p) {
      pathSet.add(p);
      const thumbPath = deriveCarThumbStoragePath(p);
      if (thumbPath) pathSet.add(thumbPath);
    }
  }
  const paths = Array.from(pathSet);
  if (paths.length > 0) {
    await supabase.storage.from('car-photos').remove(paths);
  }
}

export function validateCarImageFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
    return `Unsupported file type (${file.type || 'unknown'}). Upload JPG, PNG, WebP, or AVIF.`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `File "${file.name}" exceeds 15 MB (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

export interface CarPhotoUploadProgress {
  stage: 'compressing' | 'uploading';
  percent: number;
}

export interface UploadedCarPhotoResult {
  fullUrl: string;
  thumbUrl: string;
  originalBytes: number;
  fullBytes: number;
  thumbBytes: number;
}

function uploadBlobWithXhr(
  bucket: string,
  objectPath: string,
  blob: Blob,
  accessToken: string,
  onProgress: (fraction: number) => void
): Promise<void> {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL?.trim();
  const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();

  if (!supabaseUrl || !anonKey) {
    return Promise.reject(new Error('Supabase is not configured.'));
  }

  const encodedPath = objectPath
    .split('/')
    .map((seg) => encodeURIComponent(seg))
    .join('/');
  const endpoint = `${supabaseUrl.replace(/\/+$/, '')}/storage/v1/object/${bucket}/${encodedPath}`;

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', endpoint, true);
    xhr.setRequestHeader('apikey', anonKey);
    xhr.setRequestHeader('Authorization', `Bearer ${accessToken}`);
    xhr.setRequestHeader('x-upsert', 'false');
    xhr.setRequestHeader('Content-Type', blob.type || 'image/webp');

    xhr.upload.onprogress = (ev) => {
      if (ev.lengthComputable && ev.total > 0) {
        onProgress(Math.min(1, Math.max(0, ev.loaded / ev.total)));
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(1);
        resolve();
        return;
      }
      let message = `Upload failed (HTTP ${xhr.status}).`;
      try {
        const parsed = JSON.parse(xhr.responseText) as { message?: string; error?: string };
        if (parsed?.message) message = parsed.message;
        else if (parsed?.error) message = parsed.error;
      } catch {
        // Use HTTP status fallback message
      }
      reject(new Error(message));
    };

    xhr.onerror = () => {
      reject(new Error('Network error while uploading compressed photo. Check connection and retry.'));
    };

    xhr.onabort = () => {
      reject(new Error('Upload was cancelled.'));
    };

    xhr.send(blob);
  });
}

/**
 * Compresses a raw phone photo in the browser (1600px full WebP + 600px thumb WebP @ q80)
 * and uploads ONLY the compressed WebP files to `car-photos` with real XHR progress events.
 */
export async function uploadCompressedCarPhoto(
  slug: string,
  file: File,
  onProgress?: (progress: CarPhotoUploadProgress) => void
): Promise<UploadedCarPhotoResult> {
  if (!supabase) throw new Error('Supabase is not configured.');

  onProgress?.({ stage: 'compressing', percent: 10 });
  const compressed = await compressCarPhoto(file);
  onProgress?.({ stage: 'uploading', percent: 20 });

  const { data: sessionData, error: sessionErr } = await supabase.auth.getSession();
  const accessToken = sessionData.session?.access_token;
  if (sessionErr || !accessToken) {
    throw new Error('Your admin session expired. Please sign in again.');
  }

  const cleanSlug = slugifyCarName(slug) || 'car';
  const uniqueSuffix = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const thumbPath = `cars/${cleanSlug}/photo-${uniqueSuffix}-thumb.webp`;
  const fullPath = `cars/${cleanSlug}/photo-${uniqueSuffix}-full.webp`;

  // Upload 600px thumbnail (20% -> 45% of bar)
  await uploadBlobWithXhr('car-photos', thumbPath, compressed.thumbBlob, accessToken, (fraction) => {
    onProgress?.({ stage: 'uploading', percent: Math.round(20 + fraction * 25) });
  });

  // Upload 1600px full WebP (45% -> 100% of bar)
  try {
    await uploadBlobWithXhr('car-photos', fullPath, compressed.fullBlob, accessToken, (fraction) => {
      onProgress?.({ stage: 'uploading', percent: Math.round(45 + fraction * 55) });
    });
  } catch (err) {
    // Best-effort cleanup of orphan thumbnail if full upload fails
    await supabase.storage.from('car-photos').remove([thumbPath]);
    throw err;
  }

  const fullUrl = supabase.storage.from('car-photos').getPublicUrl(fullPath).data.publicUrl;
  const thumbUrl = supabase.storage.from('car-photos').getPublicUrl(thumbPath).data.publicUrl;

  return {
    fullUrl,
    thumbUrl,
    originalBytes: compressed.originalBytes,
    fullBytes: compressed.fullBytes,
    thumbBytes: compressed.thumbBytes,
  };
}

export async function uploadCarPhoto(
  slug: string,
  file: File,
  _kind: 'main' | 'gallery'
): Promise<string> {
  const res = await uploadCompressedCarPhoto(slug, file);
  return res.fullUrl;
}

export interface SaveAdminDiscountInput {
  existingId?: string;
  title: string;
  code: string;
  type: DiscountType;
  value: number;
  applies_to: DiscountAppliesTo;
  target: string | null;
  starts_at: string | null;
  ends_at: string | null;
  active: boolean;
}

export async function fetchAdminDiscounts(): Promise<DiscountRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('discounts')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function saveAdminDiscount(
  input: SaveAdminDiscountInput
): Promise<DiscountRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const normalizedCode = input.code.trim().toUpperCase();
  const payload = {
    title: input.title.trim(),
    code: normalizedCode || null,
    type: input.type,
    value: Number(input.value),
    applies_to: input.applies_to,
    target: input.applies_to === 'all' ? null : input.target?.trim() || null,
    starts_at: input.starts_at,
    ends_at: input.ends_at,
    active: input.active,
  };

  const { data, error } = input.existingId
    ? await supabase
        .from('discounts')
        .update(payload)
        .eq('id', input.existingId)
        .select('*')
        .single()
    : await supabase.from('discounts').insert(payload).select('*').single();

  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error(`Coupon code "${normalizedCode}" already exists.`);
    }
    throw new Error(error?.message ?? 'Failed to save discount.');
  }

  return data;
}

export async function toggleDiscountActive(id: string, active: boolean): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase
    .from('discounts')
    .update({ active })
    .eq('id', id);

  if (error) throw new Error(error.message);
}

export async function deleteAdminDiscount(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase.from('discounts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}

export interface AdminOfferRecord extends OfferRow {
  car_name: string;
  car_slug: string;
  car_price_daily: number | null;
  floor_price_daily: number | null;
}

export async function fetchPendingOffersCount(): Promise<number> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { count, error } = await supabase
    .from('offers')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');

  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function fetchAdminOffers(): Promise<AdminOfferRecord[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const [offersRes, carsRes, floorsRes] = await Promise.all([
    supabase.from('offers').select('*').order('created_at', { ascending: false }),
    supabase.from('cars').select('id, name, slug, price_daily'),
    supabase.from('car_floor_prices').select('car_id, min_price_daily'),
  ]);

  if (offersRes.error) throw new Error(offersRes.error.message);
  if (carsRes.error) throw new Error(carsRes.error.message);
  if (floorsRes.error) throw new Error(floorsRes.error.message);

  const carMap = new Map(
    (carsRes.data ?? []).map((c) => [c.id, c])
  );
  const floorMap = new Map(
    (floorsRes.data ?? []).map((f) => [f.car_id, f.min_price_daily])
  );

  return (offersRes.data ?? []).map((offer) => {
    const car = carMap.get(offer.car_id);
    return {
      ...offer,
      car_name: car?.name ?? offer.car_id,
      car_slug: car?.slug ?? offer.car_id,
      car_price_daily: car?.price_daily ?? null,
      floor_price_daily: floorMap.get(offer.car_id) ?? null,
    };
  });
}

export async function updateAdminOffer(
  id: string,
  updates: { status?: OfferStatus; admin_note?: string }
): Promise<OfferRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('offers')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update offer.');
  }
  return data;
}

export async function fetchPendingApplicationsCount(): Promise<number> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { count, error } = await supabase
    .from('owner_applications')
    .select('id', { count: 'exact', head: true })
    .eq('status', 'pending');

  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function fetchAdminOwnerApplications(): Promise<OwnerApplicationRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('owner_applications')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

export async function fetchOwnerPhotoSignedUrls(
  paths: string[]
): Promise<Record<string, string>> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const relativePaths = Array.from(
    new Set(paths.map((p) => p.trim()).filter((p) => p && !/^https?:\/\//i.test(p)))
  );
  if (relativePaths.length === 0) return {};

  const { data, error } = await supabase.storage
    .from('owner-photos')
    .createSignedUrls(relativePaths, 60);

  if (error) {
    throw new Error(error.message);
  }

  const map: Record<string, string> = {};
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) {
      map[item.path] = item.signedUrl;
    }
  }
  return map;
}

export async function updateAdminOwnerApplication(
  id: string,
  updates: { status?: OwnerApplicationStatus; admin_note?: string }
): Promise<OwnerApplicationRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('owner_applications')
    .update(updates)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update owner application.');
  }
  return data;
}

export async function deleteAdminOwnerApplication(
  app: Pick<OwnerApplicationRow, 'id' | 'photo_urls' | 'upload_folder'>
): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const pathSet = new Set<string>(
    (app.photo_urls ?? []).map((p) => p.trim()).filter((p) => p && !/^https?:\/\//i.test(p))
  );

  if (app.upload_folder) {
    const { data: listed } = await supabase.storage
      .from('owner-photos')
      .list(app.upload_folder, { limit: 100 });
    for (const file of listed ?? []) {
      if (file.name) {
        pathSet.add(`${app.upload_folder}/${file.name}`);
      }
    }
  }

  const pathsToDelete = Array.from(pathSet);
  if (pathsToDelete.length > 0) {
    const { error: removeErr } = await supabase.storage
      .from('owner-photos')
      .remove(pathsToDelete);
    if (removeErr) {
      throw new Error(`Failed to delete stored photos: ${removeErr.message}`);
    }
  }

  const { error } = await supabase.from('owner_applications').delete().eq('id', app.id);
  if (error) {
    throw new Error(error.message);
  }
}

export async function fetchOptOutRequestedCount(): Promise<number> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { count, error } = await supabase
    .from('contacts')
    .select('id', { count: 'exact', head: true })
    .eq('optout_requested', true)
    .eq('opted_out', false);

  if (error) throw new Error(error.message);
  return count ?? 0;
}

export async function fetchAdminContacts(): Promise<ContactRow[]> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('contacts')
    .select('*')
    .order('consent_at', { ascending: false });

  if (error) throw new Error(error.message);
  return data ?? [];
}

function normalizeManualPhone10(raw: string): string {
  const digits = raw.replace(/\D/g, '');
  let phone10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    phone10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    phone10 = digits.slice(1);
  }
  if (!/^[6-9][0-9]{9}$/.test(phone10)) {
    throw new Error('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
  }
  return phone10;
}

export async function createAdminContact(input: {
  name: string;
  phone: string;
  sourceNote: string;
}): Promise<ContactRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const trimmedName = input.name.trim();
  if (trimmedName.length < 2 || trimmedName.length > 100) {
    throw new Error('Name must be between 2 and 100 characters.');
  }
  const phone10 = normalizeManualPhone10(input.phone);
  const trimmedSource = input.sourceNote.trim();
  if (trimmedSource.length < 2 || trimmedSource.length > 120) {
    throw new Error('Please enter a consent source note (e.g. "Walk-in verbal consent").');
  }

  const { data, error } = await supabase
    .from('contacts')
    .insert({
      name: trimmedName,
      phone: phone10,
      source: trimmedSource,
      consent: true,
      consent_at: new Date().toISOString(),
      opted_out: false,
      optout_requested: false,
    })
    .select('*')
    .single();

  if (error || !data) {
    if (error?.code === '23505') {
      throw new Error(`A contact for +91 ${phone10} already exists in Contacts.`);
    }
    throw new Error(error?.message ?? 'Failed to add contact.');
  }
  return data;
}

export async function toggleAdminContactOptOut(
  id: string,
  nextOptedOut: boolean
): Promise<ContactRow> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { data, error } = await supabase
    .from('contacts')
    .update({
      opted_out: nextOptedOut,
      opted_out_at: nextOptedOut ? new Date().toISOString() : null,
      optout_requested: false,
    })
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message ?? 'Failed to update contact opt-out state.');
  }
  return data;
}

export async function deleteAdminContact(id: string): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured.');

  const { error } = await supabase.from('contacts').delete().eq('id', id);
  if (error) throw new Error(error.message);
}
