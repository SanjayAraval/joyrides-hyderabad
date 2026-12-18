import type { CarItem, RentalPlan } from '../data/fleetData';
import type { DiscountAppliesTo, DiscountRow, DiscountType } from './supabase';

export interface AppliedDiscountResult {
  discount: DiscountRow;
  originalPrice: number;
  finalPrice: number;
  savings: number;
  badgeText: string;
}

export interface ValidatedCoupon {
  code: string;
  title: string;
  type: DiscountType;
  value: number;
}

export function formatDiscountBadge(type: DiscountType, value: number): string {
  if (type === 'percent') {
    return `${value}% OFF`;
  }
  return `₹${Math.round(value).toLocaleString('en-IN')} OFF`;
}

export function computeDiscountedPrice(
  basePrice: number,
  type: DiscountType,
  value: number
): number {
  const raw =
    type === 'percent' ? Math.round(basePrice * (1 - value / 100)) : Math.round(basePrice - value);
  return Math.max(1, raw);
}

export function isDiscountInWindow(discount: DiscountRow, nowMs = Date.now()): boolean {
  if (!discount.active) return false;
  if (discount.starts_at && new Date(discount.starts_at).getTime() > nowMs) return false;
  if (discount.ends_at && new Date(discount.ends_at).getTime() < nowMs) return false;
  return true;
}

export function doesDiscountApplyToCar(discount: DiscountRow, car: CarItem): boolean {
  if (discount.applies_to === 'all') return true;
  if (discount.applies_to === 'category') return discount.target === car.category;
  if (discount.applies_to === 'car') return discount.target === car.id;
  return false;
}

/**
 * Picks the single best active automatic discount (code === null) for a car & plan.
 * Discounts never stack.
 */
export function getBestAutoDiscountForCar(
  discounts: DiscountRow[],
  car: CarItem,
  plan: RentalPlan,
  nowMs = Date.now()
): AppliedDiscountResult | null {
  const originalPrice = car.prices[plan];
  let best: AppliedDiscountResult | null = null;

  for (const d of discounts) {
    if (d.code !== null) continue;
    if (!isDiscountInWindow(d, nowMs)) continue;
    if (!doesDiscountApplyToCar(d, car)) continue;

    const finalPrice = computeDiscountedPrice(originalPrice, d.type, Number(d.value));
    const savings = originalPrice - finalPrice;
    if (savings <= 0) continue;

    if (!best || finalPrice < best.finalPrice) {
      best = {
        discount: d,
        originalPrice,
        finalPrice,
        savings,
        badgeText: formatDiscountBadge(d.type, Number(d.value)),
      };
    }
  }

  return best;
}

/** Convert UTC ISO timestamp into `YYYY-MM-DDTHH:mm` in Indian Standard Time (Asia/Kolkata). */
export function toIstDateTimeLocalValue(isoString: string | null): string {
  if (!isoString) return '';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '';

  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).formatToParts(date);

  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '00';
  const hour = get('hour') === '24' ? '00' : get('hour');
  return `${get('year')}-${get('month')}-${get('day')}T${hour}:${get('minute')}`;
}

/** Parse `YYYY-MM-DDTHH:mm` entered in Indian Standard Time (+05:30) into UTC ISO string. */
export function fromIstDateTimeLocalValue(localValue: string): string | null {
  const trimmed = localValue.trim();
  if (!trimmed) return null;
  const parsed = new Date(`${trimmed}:00+05:30`);
  if (Number.isNaN(parsed.getTime())) {
    throw new Error('Invalid Indian time date/time value.');
  }
  return parsed.toISOString();
}

export function formatIstDateTime(isoString: string | null): string {
  if (!isoString) return 'No limit';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return (
    new Intl.DateTimeFormat('en-IN', {
      timeZone: 'Asia/Kolkata',
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    }).format(date) + ' IST'
  );
}

export interface DiscountValidationInput {
  existingId?: string;
  title: string;
  code: string;
  type: DiscountType;
  value: number;
  applies_to: DiscountAppliesTo;
  target: string;
  starts_at: string | null;
  ends_at: string | null;
}

export function validateDiscountRules(
  input: DiscountValidationInput,
  cars: { id: string; category: string; price_daily: number; name: string }[],
  existingDiscounts: DiscountRow[]
): string | null {
  if (!input.title.trim()) {
    return 'Discount title is required.';
  }

  if (!Number.isFinite(input.value) || input.value <= 0) {
    return 'Discount value must be greater than 0.';
  }

  if (input.type === 'percent') {
    if (input.value < 1 || input.value > 90) {
      return 'Percentage discount must be between 1 and 90.';
    }
  } else {
    let minDailyPrice = Infinity;
    if (input.applies_to === 'car') {
      const targetCar = cars.find((c) => c.id === input.target);
      if (!targetCar) return 'Please select a target car.';
      minDailyPrice = targetCar.price_daily;
    } else if (input.applies_to === 'category') {
      const catCars = cars.filter((c) => c.category === input.target);
      if (catCars.length === 0) return 'Please select a valid category with cars.';
      minDailyPrice = Math.min(...catCars.map((c) => c.price_daily));
    } else if (cars.length > 0) {
      minDailyPrice = Math.min(...cars.map((c) => c.price_daily));
    }

    if (Number.isFinite(minDailyPrice) && input.value >= minDailyPrice) {
      return `Fixed amount discount must be smaller than the lowest applicable daily price (₹${minDailyPrice.toLocaleString('en-IN')}).`;
    }
  }

  if (input.applies_to !== 'all' && !input.target.trim()) {
    return input.applies_to === 'category'
      ? 'Please choose a target category.'
      : 'Please choose a target car.';
  }

  if (input.starts_at && input.ends_at) {
    if (new Date(input.ends_at).getTime() <= new Date(input.starts_at).getTime()) {
      return 'End date & time must be after the start date & time.';
    }
  }

  const normalizedCode = input.code.trim().toUpperCase();
  if (normalizedCode) {
    const duplicate = existingDiscounts.find(
      (d) =>
        d.id !== input.existingId &&
        d.code !== null &&
        d.code.trim().toLowerCase() === normalizedCode.toLowerCase()
    );
    if (duplicate) {
      return `Coupon code "${normalizedCode}" already exists (codes are case-insensitive).`;
    }
  }

  return null;
}
