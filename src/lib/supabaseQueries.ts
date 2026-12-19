import {
  AVAILABLE_FALLBACK_CARS,
  CarItem,
  FLEET_CATEGORIES,
  FleetCategory,
  getCarBySlug as getLocalCarBySlug,
} from '../data/fleetData';
import {
  CarRow,
  ContactSource,
  DiscountRow,
  isSupabaseConfigured,
  supabase,
} from './supabase';

const isFleetCategory = (
  value: string
): value is Exclude<FleetCategory, 'All Fleet'> =>
  (FLEET_CATEGORIES as string[]).includes(value);

function mapCarRowToCarItem(row: CarRow): CarItem {
  const local = getLocalCarBySlug(row.slug) ?? getLocalCarBySlug(row.id);

  const category: Exclude<FleetCategory, 'All Fleet'> = isFleetCategory(row.category)
    ? row.category
    : local?.category ?? 'Hatchbacks';

  const transmission = row.transmission || row.gearbox || local?.specDetails.transmission || 'Manual & Automatic';
  const fuelType = row.fuel_type || row.fuel || local?.specDetails.fuelType || 'Petrol';
  const seatsLabel = row.seats ? `${row.seats} Seats` : local?.specDetails.seats ?? '5 Seats';
  const kilometerLimit = row.kilometer_limit || local?.specDetails.kilometerLimit || 'Unlimited Kms';

  const gallery =
    Array.isArray(row.gallery_urls) && row.gallery_urls.length > 0
      ? row.gallery_urls.map((src, idx) => ({
          src,
          alt: `${row.name} photo ${idx + 1}`,
        }))
      : row.image_url
        ? [{ src: row.image_url, alt: `${row.name} self-drive rental` }]
        : local?.gallery ?? [];

  const faqs = Array.isArray(row.faqs) ? row.faqs : local?.faqs ?? [];

  const included = Array.isArray(row.included) ? row.included : local?.included ?? [];

  return {
    id: row.slug || row.id,
    name: row.name,
    category,
    specs: `${seatsLabel} • ${transmission} • ${kilometerLimit}`,
    tagline: row.tagline ?? local?.tagline ?? '',
    hourlyRate: row.hourly_rate || local?.hourlyRate || 149,
    prices: {
      daily: row.price_daily,
      weekly: row.price_weekly,
      monthly: row.price_monthly,
    },
    available: row.available,
    selfDriveAvailable: row.self_drive_available ?? local?.selfDriveAvailable ?? true,
    driverAvailable: row.driver_available ?? local?.driverAvailable ?? false,
    driverPrices:
      (row.driver_available ?? false) && row.driver_price_daily
        ? {
            daily: row.driver_price_daily,
            weekly: row.driver_price_weekly ?? null,
            monthly: row.driver_price_monthly ?? null,
          }
        : local?.driverPrices,
    image: row.image_url || local?.image || '',
    gallery,
    specDetails: {
      seats: row.seats === 6 ? '6 Captain Seats' : `${row.seats} Seater`,
      transmission,
      fuelType,
      mileage: row.mileage || local?.specDetails.mileage || '20 km/l',
      kilometerLimit,
      pickup: row.pickup || local?.specDetails.pickup || '24/7 Nizampet Hub / Doorstep',
    },
    included,
    faqs,
  };
}

export async function getCars(): Promise<CarItem[]> {
  if (!isSupabaseConfigured || !supabase) {
    return AVAILABLE_FALLBACK_CARS;
  }

  try {
    const { data, error } = await supabase
      .from('cars')
      .select('*')
      .eq('available', true)
      .order('sort_order', { ascending: true });

    if (error || !data) {
      if (error) {
        console.warn('[supabase] getCars failed, falling back to fleetData.ts:', error.message);
      }
      return AVAILABLE_FALLBACK_CARS;
    }

    return data.map(mapCarRowToCarItem);
  } catch (err) {
    console.warn('[supabase] getCars error, falling back to fleetData.ts:', err);
    return AVAILABLE_FALLBACK_CARS;
  }
}

export async function getCarBySlug(slug: string): Promise<CarItem | undefined> {
  if (!isSupabaseConfigured || !supabase) {
    return getLocalCarBySlug(slug);
  }

  try {
    const { data, error } = await supabase
      .from('cars')
      .select('*')
      .eq('slug', slug)
      .eq('available', true)
      .maybeSingle();

    if (error) {
      console.warn('[supabase] getCarBySlug failed, falling back to fleetData.ts:', error.message);
      return getLocalCarBySlug(slug);
    }

    if (!data) {
      return undefined;
    }

    return mapCarRowToCarItem(data);
  } catch (err) {
    console.warn('[supabase] getCarBySlug error, falling back to fleetData.ts:', err);
    return getLocalCarBySlug(slug);
  }
}

export async function getActiveAutoDiscounts(): Promise<DiscountRow[]> {
  if (!isSupabaseConfigured || !supabase) return [];

  try {
    const { data, error } = await supabase
      .from('discounts')
      .select('*')
      .is('code', null)
      .eq('active', true)
      .order('created_at', { ascending: false });

    if (error) {
      console.warn('[supabase] getActiveAutoDiscounts failed:', error.message);
      return [];
    }
    return data ?? [];
  } catch (err) {
    console.warn('[supabase] getActiveAutoDiscounts error:', err);
    return [];
  }
}

export interface ValidatedCouponResponse {
  code: string;
  title: string;
  type: 'percent' | 'amount';
  value: number;
}

export async function validateCoupon(
  code: string,
  carSlug: string
): Promise<ValidatedCouponResponse | null> {
  const normalized = code.trim().toUpperCase();
  if (!normalized || !isSupabaseConfigured || !supabase) return null;

  const { data, error } = await supabase.rpc('validate_coupon', {
    p_code: normalized,
    p_car_slug: carSlug.trim(),
  });

  if (error || !data || data.length === 0) {
    if (error) {
      console.warn('[supabase] validateCoupon failed:', error.message);
    }
    return null;
  }

  const row = data[0];
  return {
    code: normalized,
    title: row.title,
    type: row.type,
    value: Number(row.value),
  };
}

export interface SubmitOfferInput {
  carSlug: string;
  name: string;
  phone: string;
  startDate: string;
  endDate: string;
  offeredPrice: number;
  honeypot?: string;
  couponCode?: string | null;
}

export interface SubmitOfferResult {
  offerId: string;
  carName: string;
  listedPrice: number;
  offeredPrice: number;
  startDate: string;
  endDate: string;
}

export async function submitOffer(input: SubmitOfferInput): Promise<SubmitOfferResult> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Online offer submissions are currently unavailable. Please contact us on WhatsApp.');
  }

  const { data, error } = await supabase.rpc('submit_offer', {
    p_car_slug: input.carSlug.trim(),
    p_name: input.name.trim(),
    p_phone: input.phone.trim(),
    p_start_date: input.startDate,
    p_end_date: input.endDate,
    p_offered_price: Math.trunc(input.offeredPrice),
    p_honeypot: input.honeypot ?? '',
    p_coupon_code: input.couponCode?.trim() || null,
  });

  if (error) {
    throw new Error(error.message || 'Unable to submit offer right now. Please try again.');
  }

  const row = Array.isArray(data) ? data[0] : data;
  if (!row || !row.offer_id) {
    throw new Error('Unable to submit offer right now. Please try again.');
  }

  return {
    offerId: row.offer_id,
    carName: row.car_name,
    listedPrice: row.listed_price,
    offeredPrice: row.offered_price,
    startDate: row.start_date,
    endDate: row.end_date,
  };
}

export const MAX_OWNER_PHOTOS = 5;
export const MAX_OWNER_PHOTO_BYTES = 5 * 1024 * 1024; // 5 MB
export const ALLOWED_OWNER_PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

const OWNER_MIME_TO_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

export function validateOwnerPhotoFile(file: File): string | null {
  const extMatch = file.name.toLowerCase().match(/\.(jpe?g|png|webp)$/);
  if (!ALLOWED_OWNER_PHOTO_TYPES.includes(file.type as (typeof ALLOWED_OWNER_PHOTO_TYPES)[number]) || !extMatch) {
    return `File "${file.name}" must be a JPEG, PNG, or WebP image.`;
  }
  if (file.size <= 0) {
    return `File "${file.name}" appears to be empty.`;
  }
  if (file.size > MAX_OWNER_PHOTO_BYTES) {
    return `File "${file.name}" exceeds the 5 MB limit (${(file.size / (1024 * 1024)).toFixed(1)} MB).`;
  }
  return null;
}

function generateUploadUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID().toLowerCase();
  }
  const bytes = new Uint8Array(16);
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < 16; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export interface SubmitOwnerApplicationInput {
  ownerName: string;
  phone: string;
  carModel: string;
  year: number;
  expectedPrice: number;
  city: string;
  note?: string;
  photos?: File[];
  consent: boolean;
  honeypot?: string;
}

export async function submitOwnerApplication(
  input: SubmitOwnerApplicationInput
): Promise<string> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Online owner applications are currently unavailable. Please contact us on WhatsApp.');
  }

  const files = input.photos ?? [];
  if (files.length > MAX_OWNER_PHOTOS) {
    throw new Error(`You can upload up to ${MAX_OWNER_PHOTOS} photos maximum.`);
  }
  for (const file of files) {
    const fileErr = validateOwnerPhotoFile(file);
    if (fileErr) {
      throw new Error(fileErr);
    }
  }

  const uploadFolder = generateUploadUuid();
  const uploadedPaths: string[] = [];

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i];
    const ext = OWNER_MIME_TO_EXT[file.type] ?? 'jpg';
    const rand = Math.random().toString(36).slice(2, 8);
    const objectPath = `${uploadFolder}/photo-${i + 1}-${rand}.${ext}`;

    const { error: uploadErr } = await supabase.storage
      .from('owner-photos')
      .upload(objectPath, file, {
        contentType: file.type,
        upsert: false,
      });

    if (uploadErr) {
      throw new Error(`Photo upload failed for "${file.name}": ${uploadErr.message}`);
    }
    uploadedPaths.push(objectPath);
  }

  const { data, error } = await supabase.rpc('submit_owner_application', {
    p_upload_folder: uploadFolder,
    p_owner_name: input.ownerName.trim(),
    p_phone: input.phone.trim(),
    p_car_model: input.carModel.trim(),
    p_year: Math.trunc(input.year),
    p_expected_price: Math.trunc(input.expectedPrice),
    p_city: input.city.trim(),
    p_note: (input.note ?? '').trim(),
    p_photo_paths: uploadedPaths,
    p_consent: input.consent,
    p_honeypot: input.honeypot ?? '',
  });

  if (error || !data) {
    throw new Error(error?.message || 'Unable to submit application right now. Please try again.');
  }

  return data;
}

export interface RecordContactInput {
  name: string;
  phone: string;
  source: ContactSource;
  consent: boolean;
  honeypot?: string;
}

export async function recordContact(input: RecordContactInput): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Online contact service is currently unavailable. Please message us on WhatsApp.');
  }

  const { error } = await supabase.rpc('record_contact', {
    p_name: input.name.trim(),
    p_phone: input.phone.trim(),
    p_source: input.source,
    p_consent: input.consent,
    p_honeypot: input.honeypot ?? '',
  });

  if (error) {
    throw new Error(error.message || 'Unable to save your contact preferences right now.');
  }
}

export async function requestContactOptOut(phone: string, honeypot = ''): Promise<void> {
  if (!isSupabaseConfigured || !supabase) {
    throw new Error('Online unsubscribe service is currently unavailable. Please send STOP on WhatsApp.');
  }

  const { error } = await supabase.rpc('request_contact_optout', {
    p_phone: phone.trim(),
    p_honeypot: honeypot,
  });

  if (error) {
    throw new Error(error.message || 'Unable to submit opt-out request right now.');
  }
}
