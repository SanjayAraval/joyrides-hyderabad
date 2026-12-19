import { config as loadEnv } from 'dotenv';
import { createClient } from '@supabase/supabase-js';
import { FLEET_CARS } from '../src/data/fleetData';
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

const parseSeats = (seatsLabel: string): number => {
  const match = seatsLabel.match(/\d+/);
  return match ? Number(match[0]) : 5;
};

// Default hidden offer floor (~85% of daily rate rounded to ₹50, never exceeding price_daily)
const computeMinDailyFloor = (priceDaily: number): number => {
  const floor = Math.round((priceDaily * 0.85) / 50) * 50;
  return Math.min(priceDaily, Math.max(999, floor));
};

async function main() {
  const carRows: Database['public']['Tables']['cars']['Insert'][] = FLEET_CARS.map(
    (car, index) => ({
      id: car.id,
      slug: car.id,
      name: car.name,
      category: car.category,
      image_url: car.image,
      tagline: car.tagline,
      gallery_urls: car.gallery.map((g) => g.src),
      seats: parseSeats(car.specDetails.seats),
      fuel: car.specDetails.fuelType,
      fuel_type: car.specDetails.fuelType,
      gearbox: car.specDetails.transmission,
      transmission: car.specDetails.transmission,
      mileage: car.specDetails.mileage,
      kilometer_limit: car.specDetails.kilometerLimit,
      pickup: car.specDetails.pickup,
      hourly_rate: car.hourlyRate,
      price_daily: car.prices.daily,
      price_weekly: car.prices.weekly,
      price_monthly: car.prices.monthly,
      included: car.included,
      faqs: car.faqs,
      available: car.available !== false,
      self_drive_available: car.selfDriveAvailable !== false,
      driver_available: car.driverAvailable ?? false,
      driver_price_daily: car.driverPrices?.daily ?? null,
      driver_price_weekly: car.driverPrices?.weekly ?? null,
      driver_price_monthly: car.driverPrices?.monthly ?? null,
      sort_order: index + 1,
    })
  );

  // Idempotent upsert keyed by slug so running the script twice safely updates existing rows
  const { data: seededCars, error: carsError } = await adminClient
    .from('cars')
    .upsert(carRows, { onConflict: 'slug' })
    .select('id, slug, name, price_daily, sort_order');

  if (carsError || !seededCars) {
    console.error('Failed to seed cars:', carsError?.message ?? 'Unknown error');
    process.exit(1);
  }

  const floorRows: Database['public']['Tables']['car_floor_prices']['Insert'][] = seededCars.map(
    (row) => ({
      car_id: row.id,
      min_price_daily: computeMinDailyFloor(row.price_daily),
    })
  );

  const { error: floorError } = await adminClient
    .from('car_floor_prices')
    .upsert(floorRows, { onConflict: 'car_id' });

  if (floorError) {
    console.error('Failed to seed car_floor_prices:', floorError.message);
    process.exit(1);
  }

  console.log(`Upserted ${seededCars.length} cars and floor prices cleanly:`);
  for (const row of seededCars) {
    console.log(`  #${row.sort_order} /cars/${row.slug} (${row.name}) -> ₹${row.price_daily}/day`);
  }
}

main();
