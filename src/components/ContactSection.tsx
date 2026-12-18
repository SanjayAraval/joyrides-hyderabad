import React, { useEffect, useMemo, useState } from 'react';
import { ExternalLink, MapPin, MessageCircle, Tag } from 'lucide-react';
import {
  ADDRESS_TEXT,
  CarItem,
  DIRECTIONS_URL,
  FLEET_CARS,
  FleetCategory,
  MAP_EMBED_URL,
  RentalPlan,
  WHATSAPP_NUMBER,
} from '../data/fleetData';
import {
  computeDiscountedPrice,
  formatDiscountBadge,
  getBestAutoDiscountForCar,
} from '../lib/discountUtils';
import { DiscountRow } from '../lib/supabase';
import {
  recordContact,
  validateCoupon,
  ValidatedCouponResponse,
} from '../lib/supabaseQueries';

export interface PrefillBooking {
  carName: string;
  carType: string;
  duration: string;
}

interface ContactSectionProps {
  prefill: PrefillBooking | null;
  cars?: CarItem[];
  autoDiscounts?: DiscountRow[];
  onNavigate: (path: string) => void;
}

export const mapCategoryToSelect = (category: Exclude<FleetCategory, 'All Fleet'>): string => {
  switch (category) {
    case 'Hatchbacks':
      return 'Hatchback (Swift, Kwid, S-Presso)';
    case 'Premium Hatchbacks':
      return 'Premium Hatchback (Baleno, i20, Glanza)';
    case 'Compact SUVs':
      return 'Compact SUV (Punch, Nexon)';
    case 'SUVs':
      return 'SUV (Creta, Seltos, Thar)';
    case '7-Seater MPVs & SUVs':
      return '7-Seater (Ertiga, XL6, XUV700, Innova)';
  }
};

export const mapSelectToCategory = (
  value: string
): Exclude<FleetCategory, 'All Fleet'> => {
  if (value.startsWith('Premium Hatchback')) return 'Premium Hatchbacks';
  if (value.startsWith('Compact SUV')) return 'Compact SUVs';
  if (value.startsWith('SUV')) return 'SUVs';
  if (value.startsWith('7-Seater')) return '7-Seater MPVs & SUVs';
  return 'Hatchbacks';
};

export const mapPlanToDuration = (plan: RentalPlan): string => {
  switch (plan) {
    case 'daily':
      return '1–2 Days (Daily)';
    case 'weekly':
      return 'Weekly (7+ Days)';
    case 'monthly':
      return 'Monthly (30+ Days)';
  }
};

const durationToPlan = (durationLabel: string): RentalPlan => {
  if (durationLabel.startsWith('Weekly')) return 'weekly';
  if (durationLabel.startsWith('Monthly')) return 'monthly';
  return 'daily';
};

const CAR_TYPE_OPTIONS = [
  'Hatchback (Swift, Kwid, S-Presso)',
  'Premium Hatchback (Baleno, i20, Glanza)',
  'Compact SUV (Punch, Nexon)',
  'SUV (Creta, Seltos, Thar)',
  '7-Seater (Ertiga, XL6, XUV700, Innova)',
];

const DURATION_OPTIONS = [
  'Hourly (From ₹138/hr)',
  '1–2 Days (Daily)',
  '3–6 Days',
  'Weekly (7+ Days)',
  'Monthly (30+ Days)',
];

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export const ContactSection: React.FC<ContactSectionProps> = ({
  prefill,
  cars = FLEET_CARS,
  autoDiscounts = [],
  onNavigate,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [carType, setCarType] = useState(CAR_TYPE_OPTIONS[0]);
  const [duration, setDuration] = useState(DURATION_OPTIONS[1]);
  const [selectedCarSlug, setSelectedCarSlug] = useState('');

  const [couponInput, setCouponInput] = useState('');
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCouponResponse | null>(null);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [fbError, setFbError] = useState<string | null>(null);

  useEffect(() => {
    if (prefill) {
      setCarType(prefill.carType);
      setDuration(prefill.duration);
      const match = cars.find((c) => c.name === prefill.carName);
      setSelectedCarSlug(match?.id ?? '');
      setAppliedCoupon(null);
      setCouponError(null);
    }
  }, [prefill, cars]);

  const activeCategory = useMemo(() => mapSelectToCategory(carType), [carType]);
  const categoryCars = useMemo(
    () => cars.filter((c) => c.category === activeCategory),
    [cars, activeCategory]
  );

  const selectedCar = useMemo(() => {
    if (selectedCarSlug) {
      return cars.find((c) => c.id === selectedCarSlug) ?? categoryCars[0] ?? cars[0];
    }
    return categoryCars[0] ?? cars[0];
  }, [cars, categoryCars, selectedCarSlug]);

  const plan = durationToPlan(duration);
  const basePrice = selectedCar ? selectedCar.prices[plan] : 1499;
  const bestAuto = selectedCar
    ? getBestAutoDiscountForCar(autoDiscounts, selectedCar, plan)
    : null;
  const couponPrice = appliedCoupon
    ? computeDiscountedPrice(basePrice, appliedCoupon.type, appliedCoupon.value)
    : null;
  const displayPrice = couponPrice ?? (bestAuto ? bestAuto.finalPrice : basePrice);

  const handleApplyCoupon = async () => {
    const code = couponInput.trim();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setCouponChecking(true);
    setCouponError(null);
    try {
      const targetSlug = selectedCar?.id ?? '';
      const res = await validateCoupon(code, targetSlug);
      if (!res) {
        setAppliedCoupon(null);
        setCouponError('Invalid, expired, or not applicable coupon.');
        return;
      }
      setAppliedCoupon(res);
    } finally {
      setCouponChecking(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError(null);
  };

  const handleSubmit = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFbError(null);
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();
    const rawDigits = trimmedPhone.replace(/\D/g, '');
    const phone10 =
      rawDigits.length === 12 && rawDigits.startsWith('91')
        ? rawDigits.slice(2)
        : rawDigits.length === 11 && rawDigits.startsWith('0')
          ? rawDigits.slice(1)
          : rawDigits;

    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFbError('Please enter your name (2 to 100 characters).');
      return;
    }

    if (!/^[6-9][0-9]{9}$/.test(phone10)) {
      setFbError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    if (marketingConsent) {
      void recordContact({
        name: trimmedName,
        phone: phone10,
        source: 'booking',
        consent: true,
        honeypot,
      }).catch(() => {
        // Non-blocking for direct WhatsApp booking
      });
    }

    const lines = [
      'Hello Joyrides Self Drive Car Rentals (Nizampet), I would like to book an Unlimited-Km car:',
      `Name: ${trimmedName}`,
      `Phone: ${trimmedPhone}`,
      `Car Type: ${carType}`,
      selectedCar ? `Preferred Model: ${selectedCar.name}` : '',
      `Rental Plan: ${duration}`,
      appliedCoupon
        ? `Coupon Applied: ${appliedCoupon.code} (${appliedCoupon.title} — ${formatDiscountBadge(
            appliedCoupon.type,
            appliedCoupon.value
          )})`
        : '',
      appliedCoupon
        ? `Display Price: ${formatINR(displayPrice)}/day (original ${formatINR(basePrice)}/day; final price confirmed on WhatsApp)`
        : bestAuto
          ? `Display Price: ${formatINR(displayPrice)}/day (${bestAuto.badgeText}; final price confirmed on WhatsApp)`
          : '',
    ].filter(Boolean);

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <section id="contact" className="fast-booking-section">
      <div className="container">
        <div className="contact-top-row">
          <div className="contact-top-left">
            <div className="contact-pin-label">
              <MapPin size={14} />
              <span>Nizampet Hub • Open 24 Hours</span>
            </div>
            <h2 className="contact-heading">Find Us in Nizampet &amp; Book Instantly</h2>
          </div>
          <div className="contact-top-right-wrap">
            <p className="contact-top-right">{ADDRESS_TEXT}</p>
            <a
              href={DIRECTIONS_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="contact-directions-link"
            >
              <span>Open in Google Maps</span>
              <ExternalLink size={14} />
            </a>
          </div>
        </div>

        <div className="fast-booking-grid">
          <div className="fast-booking-emerald-card">
            <span className="fb-badge">24/7 INSTANT BOOKING</span>
            <h3 className="fb-title">
              Reserve Your <span className="fb-title-gold">Unlimited-Km</span> Car!
            </h3>
            <p className="fb-subtitle">
              Starting from ₹1,499/day with unlimited kilometers. Send your enquiry on WhatsApp for
              upfront tariff &amp; refundable deposit confirmation.
            </p>
            <p className="fb-required-note">Fields marked * are required.</p>

            {fbError && (
              <div className="offer-form-error" role="alert">
                {fbError}
              </div>
            )}

            <form className="fb-form" onSubmit={handleSubmit} noValidate>
              <div className="hp-field" aria-hidden="true">
                <label htmlFor="fb-website">Website</label>
                <input
                  id="fb-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={honeypot}
                  onChange={(e) => setHoneypot(e.target.value)}
                />
              </div>
              <div className="fb-form-grid">
                <div className="fb-field">
                  <label htmlFor="fb-name">YOUR NAME *</label>
                  <input
                    id="fb-name"
                    type="text"
                    required
                    minLength={2}
                    placeholder="e.g. Srinivas Rao"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="fb-field">
                  <label htmlFor="fb-phone">PHONE NUMBER *</label>
                  <input
                    id="fb-phone"
                    type="tel"
                    required
                    pattern="[\d\s+\-()]{8,20}"
                    placeholder="+91 89775 26726"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="fb-field">
                  <label htmlFor="fb-car-type">CAR TYPE *</label>
                  <select
                    id="fb-car-type"
                    required
                    value={carType}
                    onChange={(e) => {
                      setCarType(e.target.value);
                      setSelectedCarSlug('');
                      setAppliedCoupon(null);
                      setCouponError(null);
                    }}
                  >
                    {CAR_TYPE_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fb-field">
                  <label htmlFor="fb-duration">RENTAL DURATION *</label>
                  <select
                    id="fb-duration"
                    required
                    value={duration}
                    onChange={(e) => setDuration(e.target.value)}
                  >
                    {DURATION_OPTIONS.map((opt) => (
                      <option key={opt} value={opt}>
                        {opt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="fb-extra-grid">
                <div className="fb-field">
                  <label htmlFor="fb-car-model">CAR MODEL (OPTIONAL)</label>
                  <select
                    id="fb-car-model"
                    value={selectedCarSlug || (selectedCar?.id ?? '')}
                    onChange={(e) => {
                      setSelectedCarSlug(e.target.value);
                      setAppliedCoupon(null);
                      setCouponError(null);
                    }}
                  >
                    {categoryCars.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.name} ({formatINR(c.prices[plan])}/day)
                      </option>
                    ))}
                  </select>
                </div>

                <div className="fb-field">
                  <label htmlFor="fb-coupon-code">COUPON CODE (OPTIONAL)</label>
                  <div className="coupon-input-row">
                    <input
                      id="fb-coupon-code"
                      type="text"
                      placeholder="e.g. JOY15"
                      value={couponInput}
                      disabled={Boolean(appliedCoupon)}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        className="coupon-apply-btn secondary"
                        onClick={handleRemoveCoupon}
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="coupon-apply-btn"
                        disabled={couponChecking}
                        onClick={() => void handleApplyCoupon()}
                      >
                        {couponChecking ? '…' : 'Apply'}
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {couponError && <p className="coupon-error-text">{couponError}</p>}

              {(appliedCoupon || bestAuto) && selectedCar && (
                <div className="fb-price-preview-chip">
                  <div>
                    <Tag size={13} />{' '}
                    <strong>
                      {appliedCoupon
                        ? `${appliedCoupon.code} (${appliedCoupon.title})`
                        : `${bestAuto!.discount.title} (${bestAuto!.badgeText})`}
                    </strong>{' '}
                    on {selectedCar.name}:{' '}
                    <s className="fb-strike">{formatINR(basePrice)}</s>{' '}
                    <strong className="fb-final">{formatINR(displayPrice)}/day</strong>
                  </div>
                  <small>Display price only — final price is confirmed on WhatsApp.</small>
                </div>
              )}

              <label className="fb-marketing-consent">
                <input
                  id="fb-marketing-consent"
                  type="checkbox"
                  checked={marketingConsent}
                  onChange={(e) => setMarketingConsent(e.target.checked)}
                />
                <span>
                  Send me offers and updates on WhatsApp. I can opt out any time.{' '}
                  <a
                    href="/privacy"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/privacy');
                    }}
                  >
                    Privacy policy
                  </a>
                  .
                </span>
              </label>

              <button id="btn-fast-booking" type="submit" className="fb-submit-btn">
                <MessageCircle size={18} color="#082920" />
                <span>Send Enquiry on WhatsApp</span>
              </button>

              <p className="fb-consent">
                By sending, you agree to our{' '}
                <a
                  href="/privacy"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/privacy');
                  }}
                >
                  Privacy Policy
                </a>{' '}
                and{' '}
                <a
                  href="/terms"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/terms');
                  }}
                >
                  Terms
                </a>
                .
              </p>
            </form>
          </div>

          <div className="fast-booking-map-card">
            <iframe
              title="Joyrides Self Drive Car Rentals Nizampet Map"
              src={MAP_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </section>
  );
};
