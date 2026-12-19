import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  CalendarCheck,
  CheckCircle2,
  MapPin,
  MessageCircle,
  Phone,
  ShieldCheck,
  Tag,
} from 'lucide-react';
import { BrandLogo } from '../components/BrandLogo';
import {
  ADDRESS_TEXT,
  AVAILABLE_FALLBACK_CARS,
  CarItem,
  FleetCategory,
  PHONE_DISPLAY,
  PHONE_HREF,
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

export type BookingMode = 'self' | 'driver';

interface BookPageProps {
  cars?: CarItem[];
  autoDiscounts?: DiscountRow[];
  locationSearch: string;
  onNavigate: (path: string, hash?: string) => void;
}

const CAR_TYPE_OPTIONS: { label: string; category: Exclude<FleetCategory, 'All Fleet'> }[] = [
  { label: 'Hatchback (Swift, Kwid, S-Presso)', category: 'Hatchbacks' },
  { label: 'Premium Hatchback (Baleno, i20, Glanza)', category: 'Premium Hatchbacks' },
  { label: 'Compact SUV (Punch, Nexon)', category: 'Compact SUVs' },
  { label: 'SUV (Creta, Seltos, Thar)', category: 'SUVs' },
  { label: '7-Seater (Ertiga, XL6, XUV700, Innova)', category: '7-Seater MPVs & SUVs' },
  { label: 'Tempo Traveller (With Driver)', category: 'Tempo Traveller' },
];

const DURATION_OPTIONS: { label: string; plan: RentalPlan }[] = [
  { label: 'Hourly (From ₹138/hr)', plan: 'daily' },
  { label: '1–2 Days (Daily)', plan: 'daily' },
  { label: '3–6 Days', plan: 'daily' },
  { label: 'Weekly (7+ Days)', plan: 'weekly' },
  { label: 'Monthly (30+ Days)', plan: 'monthly' },
];

const mapCategoryToTypeLabel = (category: Exclude<FleetCategory, 'All Fleet'>): string =>
  CAR_TYPE_OPTIONS.find((opt) => opt.category === category)?.label ?? CAR_TYPE_OPTIONS[0].label;

const mapPlanToDurationLabel = (plan: RentalPlan): string => {
  if (plan === 'weekly') return 'Weekly (7+ Days)';
  if (plan === 'monthly') return 'Monthly (30+ Days)';
  return '1–2 Days (Daily)';
};

const durationLabelToPlan = (durationLabel: string): RentalPlan =>
  DURATION_OPTIONS.find((opt) => opt.label === durationLabel)?.plan ?? 'daily';

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export const BookPage: React.FC<BookPageProps> = ({
  cars = AVAILABLE_FALLBACK_CARS,
  autoDiscounts = [],
  locationSearch,
  onNavigate,
}) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [carType, setCarType] = useState(CAR_TYPE_OPTIONS[0].label);
  const [duration, setDuration] = useState(DURATION_OPTIONS[1].label);
  const [selectedCarSlug, setSelectedCarSlug] = useState('');
  const [bookingMode, setBookingMode] = useState<BookingMode>('self');

  const [couponInput, setCouponInput] = useState('');
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCouponResponse | null>(null);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');
  const [fbError, setFbError] = useState<string | null>(null);
  const [confirmedWaUrl, setConfirmedWaUrl] = useState<string | null>(null);
  const [confirmedSummary, setConfirmedSummary] = useState<{
    carName: string;
    modeLabel: string;
    duration: string;
  } | null>(null);

  useEffect(() => {
    document.title = 'Book Your Car | Joy Rides Car Rentals Hyderabad';
  }, []);

  // Hydrate initial selection from ?car=slug&plan=daily|weekly|monthly&mode=self|driver
  useEffect(() => {
    const params = new URLSearchParams(locationSearch);
    const carParam = params.get('car')?.trim() ?? '';
    const planParam = params.get('plan')?.trim() ?? '';
    const modeParam = params.get('mode')?.trim() ?? '';

    const matchedCar = carParam ? cars.find((c) => c.id === carParam) : undefined;
    if (matchedCar) {
      setCarType(mapCategoryToTypeLabel(matchedCar.category));
      setSelectedCarSlug(matchedCar.id);
    }

    if (planParam === 'daily' || planParam === 'weekly' || planParam === 'monthly') {
      setDuration(mapPlanToDurationLabel(planParam));
    }

    if (modeParam === 'driver') {
      setBookingMode(
        matchedCar && !matchedCar.driverAvailable && matchedCar.selfDriveAvailable !== false
          ? 'self'
          : 'driver'
      );
    } else if (matchedCar && matchedCar.selfDriveAvailable === false && matchedCar.driverAvailable) {
      setBookingMode('driver');
    } else if (modeParam === 'self') {
      setBookingMode('self');
    }

    setAppliedCoupon(null);
    setCouponError(null);
  }, [locationSearch, cars]);

  const availableTypeOptions = useMemo(() => {
    const categoriesPresent = new Set(cars.map((c) => c.category));
    const filtered = CAR_TYPE_OPTIONS.filter((opt) => categoriesPresent.has(opt.category));
    return filtered.length > 0 ? filtered : CAR_TYPE_OPTIONS;
  }, [cars]);

  const activeCategory = useMemo(
    () => CAR_TYPE_OPTIONS.find((opt) => opt.label === carType)?.category ?? 'Hatchbacks',
    [carType]
  );

  const categoryCars = useMemo(() => {
    const byCat = cars.filter((c) => c.category === activeCategory);
    if (bookingMode === 'driver') {
      const driverCapable = byCat.filter((c) => c.driverAvailable);
      return driverCapable.length > 0 ? driverCapable : byCat;
    }
    return byCat;
  }, [cars, activeCategory, bookingMode]);

  const selectedCar = useMemo(() => {
    if (selectedCarSlug) {
      const bySlug = cars.find((c) => c.id === selectedCarSlug);
      if (bySlug && bySlug.category === activeCategory) return bySlug;
    }
    return categoryCars[0] ?? cars[0];
  }, [cars, categoryCars, selectedCarSlug, activeCategory]);

  const isDriverOnlyCar = Boolean(
    selectedCar && selectedCar.selfDriveAvailable === false && selectedCar.driverAvailable
  );
  const canUseDriverMode = !selectedCar || Boolean(selectedCar.driverAvailable);

  const effectiveMode: BookingMode = isDriverOnlyCar
    ? 'driver'
    : bookingMode === 'driver' && canUseDriverMode
      ? 'driver'
      : 'self';

  const plan = durationLabelToPlan(duration);

  const driverPriceForPlan = useMemo(() => {
    if (!selectedCar || !selectedCar.driverPrices) return null;
    if (plan === 'weekly') return selectedCar.driverPrices.weekly ?? null;
    if (plan === 'monthly') return selectedCar.driverPrices.monthly ?? null;
    return selectedCar.driverPrices.daily;
  }, [selectedCar, plan]);

  const basePrice =
    effectiveMode === 'driver'
      ? (driverPriceForPlan ?? selectedCar?.prices[plan] ?? 1499)
      : (selectedCar?.prices[plan] ?? 1499);

  const bestAuto =
    effectiveMode === 'self' && selectedCar
      ? getBestAutoDiscountForCar(autoDiscounts, selectedCar, plan)
      : null;

  const couponPrice =
    effectiveMode === 'self' && appliedCoupon
      ? computeDiscountedPrice(basePrice, appliedCoupon.type, appliedCoupon.value)
      : null;

  const displayPrice = couponPrice ?? (bestAuto ? bestAuto.finalPrice : basePrice);

  const handleModeSwitch = (nextMode: BookingMode) => {
    setBookingMode(nextMode);
    if (nextMode === 'driver') {
      setAppliedCoupon(null);
      setCouponError(null);
    }
    if (nextMode === 'self' && selectedCar?.selfDriveAvailable === false) {
      const firstSelfCar = cars.find((c) => c.selfDriveAvailable !== false);
      if (firstSelfCar) {
        setCarType(mapCategoryToTypeLabel(firstSelfCar.category));
        setSelectedCarSlug(firstSelfCar.id);
      }
    }
  };

  const handleApplyCoupon = async () => {
    if (effectiveMode === 'driver') return;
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

    const modeLabel = effectiveMode === 'driver' ? 'With driver' : 'Self-drive';
    const lines = [
      `Hello Joy Rides Car Rentals (Nizampet), I would like to book (${modeLabel}):`,
      `Booking Type: ${modeLabel}`,
      `Name: ${trimmedName}`,
      `Phone: ${trimmedPhone}`,
      `Car Type: ${carType}`,
      selectedCar ? `Preferred Model: ${selectedCar.name}` : '',
      `Rental Plan: ${duration}`,
      effectiveMode === 'driver'
        ? driverPriceForPlan
          ? `Driver Rate Shown: ${formatINR(driverPriceForPlan)}/day (With driver — final itinerary quote confirmed on WhatsApp)`
          : 'Driver Tariff: Custom itinerary quote on WhatsApp'
        : appliedCoupon
          ? `Coupon Applied: ${appliedCoupon.code} (${appliedCoupon.title} — ${formatDiscountBadge(
              appliedCoupon.type,
              appliedCoupon.value
            )})`
          : '',
      effectiveMode === 'self' && appliedCoupon
        ? `Display Price: ${formatINR(displayPrice)}/day (original ${formatINR(basePrice)}/day; final price confirmed on WhatsApp)`
        : effectiveMode === 'self' && bestAuto
          ? `Display Price: ${formatINR(displayPrice)}/day (${bestAuto.badgeText}; final price confirmed on WhatsApp)`
          : '',
    ].filter(Boolean);

    const url = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
    setConfirmedWaUrl(url);
    setConfirmedSummary({
      carName: selectedCar?.name ?? carType,
      modeLabel,
      duration,
    });
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const resetConfirmation = () => {
    setConfirmedWaUrl(null);
    setConfirmedSummary(null);
  };

  return (
    <main className="book-page-main">
      <div className="container">
        <div className="book-page-topbar">
          <a
            href="/#fleet"
            className="car-back-link"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/', '#fleet');
            }}
          >
            <ArrowLeft size={16} />
            <span>Back to Home &amp; Fleet</span>
          </a>
        </div>

        <div className="book-page-layout">
          <div className="fast-booking-emerald-card">
            <div className="book-card-brand-row">
              <BrandLogo variant="badge" />
              <span className="fb-badge">24/7 INSTANT BOOKING</span>
            </div>
            <h1 className="fb-title">
              Reserve Your <span className="fb-title-gold">Joy Rides</span> Vehicle
            </h1>
            <p className="fb-subtitle">
              Choose self-drive or with-driver service. Send your booking details on WhatsApp for
              instant vehicle availability and transparent tariff confirmation.
            </p>
            <p className="fb-required-note">Fields marked * are required.</p>

            {confirmedWaUrl && confirmedSummary ? (
              <div className="book-confirmation-box" role="status">
                <div className="book-confirm-head">
                  <CheckCircle2 size={28} color="#f5d16c" />
                  <div>
                    <h2>Enquiry Ready on WhatsApp</h2>
                    <p>
                      {confirmedSummary.carName} • {confirmedSummary.modeLabel} •{' '}
                      {confirmedSummary.duration}
                    </p>
                  </div>
                </div>
                <p className="book-confirm-note">
                  Your WhatsApp message window has been opened. If it didn&apos;t launch
                  automatically, use the button below.
                </p>
                <div className="book-confirm-actions">
                  <a
                    href={confirmedWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fb-submit-btn"
                  >
                    <MessageCircle size={18} color="#082920" />
                    <span>Open WhatsApp Chat</span>
                  </a>
                  <button
                    type="button"
                    className="book-secondary-btn"
                    onClick={resetConfirmation}
                  >
                    Make Another Booking
                  </button>
                  <a
                    href="/"
                    className="book-home-link"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/');
                    }}
                  >
                    Return to Home
                  </a>
                </div>
              </div>
            ) : (
              <>
                {fbError && (
                  <div className="offer-form-error" role="alert">
                    {fbError}
                  </div>
                )}

                <div className="book-mode-switch-wrap">
                  <span className="book-mode-label">RENTAL SERVICE MODE</span>
                  <div className="booking-mode-toggle" role="group" aria-label="Booking mode">
                    <button
                      type="button"
                      className={`booking-mode-btn ${effectiveMode === 'self' ? 'active' : ''}`}
                      disabled={isDriverOnlyCar}
                      onClick={() => handleModeSwitch('self')}
                    >
                      Self-drive
                    </button>
                    <button
                      type="button"
                      className={`booking-mode-btn ${effectiveMode === 'driver' ? 'active' : ''}`}
                      onClick={() => handleModeSwitch('driver')}
                    >
                      With driver
                    </button>
                  </div>
                </div>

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
                        {availableTypeOptions.map((opt) => (
                          <option key={opt.label} value={opt.label}>
                            {opt.label}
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
                          <option key={opt.label} value={opt.label}>
                            {opt.label}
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
                          const slug = e.target.value;
                          setSelectedCarSlug(slug);
                          setAppliedCoupon(null);
                          setCouponError(null);
                          const chosen = cars.find((c) => c.id === slug);
                          if (chosen?.selfDriveAvailable === false && chosen.driverAvailable) {
                            setBookingMode('driver');
                          }
                        }}
                      >
                        {categoryCars.map((c) => {
                          const rate =
                            effectiveMode === 'driver' && c.driverPrices?.daily
                              ? `${formatINR(c.driverPrices.daily)}/day with driver`
                              : `${formatINR(c.prices[plan])}/day`;
                          return (
                            <option key={c.id} value={c.id}>
                              {c.name} ({rate})
                            </option>
                          );
                        })}
                      </select>
                    </div>

                    {effectiveMode === 'self' ? (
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
                    ) : (
                      <div className="fb-field">
                        <label>DRIVER PRICING NOTE</label>
                        <div className="fb-driver-note-box">
                          Coupons &amp; self-drive offers apply to self-drive plans only.
                        </div>
                      </div>
                    )}
                  </div>

                  {couponError && effectiveMode === 'self' && (
                    <p className="coupon-error-text">{couponError}</p>
                  )}

                  {effectiveMode === 'self' && (appliedCoupon || bestAuto) && selectedCar && (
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
              </>
            )}
          </div>

          <aside className="book-side-summary" aria-label="Booking hub details">
            {selectedCar && (
              <div className="book-side-card">
                <div className="book-side-photo">
                  <img src={selectedCar.image} alt={selectedCar.name} />
                </div>
                <span className="book-side-eyebrow">SELECTED VEHICLE</span>
                <h3>{selectedCar.name}</h3>
                <p className="book-side-specs">{selectedCar.specs}</p>
                <div className="book-side-rate-row">
                  <span>
                    {effectiveMode === 'driver' ? 'With Driver Rate' : `${plan.toUpperCase()} Rate`}
                  </span>
                  <strong>
                    {effectiveMode === 'driver'
                      ? driverPriceForPlan
                        ? `${formatINR(driverPriceForPlan)}/day`
                        : 'Custom Quote'
                      : `${formatINR(displayPrice)}/day`}
                  </strong>
                </div>
              </div>
            )}

            <div className="book-side-card">
              <span className="book-side-eyebrow">PICKUP HUB &amp; SUPPORT</span>
              <ul className="book-side-list">
                <li>
                  <MapPin size={16} />
                  <span>{ADDRESS_TEXT}</span>
                </li>
                <li>
                  <Phone size={16} />
                  <a href={PHONE_HREF}>{PHONE_DISPLAY} (24/7 Support)</a>
                </li>
                <li>
                  <CalendarCheck size={16} />
                  <span>Open 24 Hours — Late-night pickup &amp; airport delivery</span>
                </li>
                <li>
                  <ShieldCheck size={16} />
                  <span>Upfront tariff &amp; refundable deposit confirmation</span>
                </li>
              </ul>
            </div>
          </aside>
        </div>
      </div>
    </main>
  );
};
