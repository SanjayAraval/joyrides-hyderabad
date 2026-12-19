import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  BadgeIndianRupee,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Fuel,
  Gauge,
  Infinity as InfinityIcon,
  MapPin,
  MessageCircle,
  Settings2,
  Star,
  Tag,
  Users,
  X,
} from 'lucide-react';
import {
  CarItem,
  FLEET_CARS,
  FleetCategory,
  RentalPlan,
  WHATSAPP_NUMBER,
} from '../data/fleetData';
import {
  computeDiscountedPrice,
  formatDiscountBadge,
  getBestAutoDiscountForCar,
} from '../lib/discountUtils';
import { getCarThumbnailUrl } from '../lib/imageCompression';
import { DiscountRow } from '../lib/supabase';
import {
  recordContact,
  submitOffer,
  SubmitOfferResult,
  validateCoupon,
  ValidatedCouponResponse,
} from '../lib/supabaseQueries';

interface CarDetailPageProps {
  car: CarItem | undefined;
  cars?: CarItem[];
  autoDiscounts?: DiscountRow[];
  initialPlan?: RentalPlan;
  onNavigate: (path: string, hash?: string) => void;
  onBookCar: (
    carSlug: string,
    category: Exclude<FleetCategory, 'All Fleet'>,
    plan: RentalPlan,
    mode?: 'self' | 'driver'
  ) => void;
}

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const getTodayIstDate = (): string =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date());

const addDaysToIsoDate = (isoDate: string, days: number): string => {
  const [y, m, d] = isoDate.split('-').map(Number);
  if (!y || !m || !d) return isoDate;
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
};

const normalizeIndianMobile = (raw: string): string | null => {
  const digits = raw.replace(/\D/g, '');
  let phone10 = digits;
  if (digits.length === 12 && digits.startsWith('91')) {
    phone10 = digits.slice(2);
  } else if (digits.length === 11 && digits.startsWith('0')) {
    phone10 = digits.slice(1);
  }
  return /^[6-9][0-9]{9}$/.test(phone10) ? phone10 : null;
};

const buildOfferWhatsAppUrl = (
  result: SubmitOfferResult,
  couponCode?: string | null
): string => {
  const lines = [
    `Hello Joy Rides Hyderabad, I just submitted an offer on your website:`,
    `Offer ID: ${result.offerId}`,
    `Car: ${result.carName}`,
    `Dates: ${result.startDate} to ${result.endDate}`,
    `Listed Price: ${formatINR(result.listedPrice)}/day`,
    `My Offer: ${formatINR(result.offeredPrice)}/day`,
    couponCode ? `Coupon Code: ${couponCode}` : '',
    'Note: Display price shown on site; final price confirmed on WhatsApp.',
  ].filter(Boolean);
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
};

const PLAN_OPTIONS: { key: RentalPlan; label: string; tag: string; note: string }[] = [
  { key: 'daily', label: 'Daily', tag: '24 Hrs', note: 'Unlimited Kms' },
  { key: 'weekly', label: 'Weekly', tag: '7-Day', note: 'Lower / day' },
  { key: 'monthly', label: 'Monthly', tag: 'Best Deal', note: 'Lowest rate' },
];

export const CarDetailPage: React.FC<CarDetailPageProps> = ({
  car,
  cars = FLEET_CARS,
  autoDiscounts = [],
  initialPlan = 'daily',
  onNavigate,
  onBookCar,
}) => {
  const [selectedPlan, setSelectedPlan] = useState<RentalPlan>(initialPlan);
  const [bookingMode, setBookingMode] = useState<'self' | 'driver'>('self');
  const [activePhotoIndex, setActivePhotoIndex] = useState<number>(0);
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [offerOpen, setOfferOpen] = useState<boolean>(false);

  const [offerName, setOfferName] = useState('');
  const [offerPhone, setOfferPhone] = useState('');
  const [offerAmount, setOfferAmount] = useState('');
  const [offerStartDate, setOfferStartDate] = useState('');
  const [offerEndDate, setOfferEndDate] = useState('');
  const [offerHoneypot, setOfferHoneypot] = useState('');
  const [offerSubmitting, setOfferSubmitting] = useState(false);
  const [offerError, setOfferError] = useState<string | null>(null);
  const [submittedOffer, setSubmittedOffer] = useState<SubmitOfferResult | null>(null);
  const [offerMarketingConsent, setOfferMarketingConsent] = useState(false);

  const [couponInput, setCouponInput] = useState('');
  const [couponChecking, setCouponChecking] = useState(false);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [appliedCoupon, setAppliedCoupon] = useState<ValidatedCouponResponse | null>(null);

  useEffect(() => {
    setActivePhotoIndex(0);
    setOpenFaq(0);
    setSelectedPlan(initialPlan);
    setBookingMode(
      car && car.selfDriveAvailable === false && car.driverAvailable ? 'driver' : 'self'
    );
    setOfferOpen(false);
    setOfferError(null);
    setSubmittedOffer(null);
    setOfferHoneypot('');
    setCouponInput('');
    setCouponError(null);
    setAppliedCoupon(null);
    if (car) {
      document.title =
        car.selfDriveAvailable === false && car.driverAvailable
          ? `${car.name} With Driver | Joy Rides Hyderabad`
          : `${car.name} Self-Drive Rental | Joy Rides Hyderabad`;
      const bestDaily = getBestAutoDiscountForCar(autoDiscounts, car, 'daily');
      setOfferAmount(String(bestDaily ? bestDaily.finalPrice : car.prices.daily));
    } else {
      document.title = 'Car Not Found | Joy Rides Hyderabad';
    }
  }, [car, initialPlan, autoDiscounts]);

  useEffect(() => {
    if (!offerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOfferOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [offerOpen]);

  const relatedCars = useMemo(() => {
    if (!car) return cars.slice(0, 3);
    const sameCategory = cars.filter((c) => c.id !== car.id && c.category === car.category);
    const others = cars.filter((c) => c.id !== car.id && c.category !== car.category);
    return [...sameCategory, ...others].slice(0, 3);
  }, [car, cars]);

  if (!car) {
    return (
      <main className="car-detail-main">
        <div className="container">
          <div className="car-not-found-card">
            <span className="car-detail-eyebrow">FLEET DIRECTORY</span>
            <h1>Vehicle not found</h1>
            <p>
              The car you requested isn&apos;t in our active list. Explore all unlimited-km
              vehicles in our Hyderabad fleet.
            </p>
            <a
              href="/#fleet"
              className="car-detail-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/', '#fleet');
              }}
            >
              <ArrowLeft size={17} />
              <span>Browse All Fleet</span>
            </a>
          </div>
        </div>
      </main>
    );
  }

  const activePhoto = car.gallery[activePhotoIndex] ?? car.gallery[0];
  const canSelfDrive = car.selfDriveAvailable !== false;
  const canWithDriver = Boolean(car.driverAvailable);
  const effectiveMode: 'self' | 'driver' =
    !canSelfDrive && canWithDriver
      ? 'driver'
      : bookingMode === 'driver' && canWithDriver
        ? 'driver'
        : 'self';

  const getDriverPlanPrice = (planKey: RentalPlan): number | null => {
    if (!car.driverPrices) return null;
    if (planKey === 'weekly') return car.driverPrices.weekly ?? null;
    if (planKey === 'monthly') return car.driverPrices.monthly ?? null;
    return car.driverPrices.daily;
  };

  const activeAutoDiscount =
    effectiveMode === 'self' ? getBestAutoDiscountForCar(autoDiscounts, car, selectedPlan) : null;
  const selectedPlanBasePrice =
    effectiveMode === 'driver'
      ? (getDriverPlanPrice(selectedPlan) ?? car.prices[selectedPlan])
      : car.prices[selectedPlan];
  const selectedPlanAutoPrice = activeAutoDiscount
    ? activeAutoDiscount.finalPrice
    : selectedPlanBasePrice;

  // Coupons apply on original self-drive plan price only (no stacking with auto discount)
  const couponDiscountedPrice =
    effectiveMode === 'self' && appliedCoupon
      ? computeDiscountedPrice(selectedPlanBasePrice, appliedCoupon.type, appliedCoupon.value)
      : null;

  const effectiveDisplayPrice = couponDiscountedPrice ?? selectedPlanAutoPrice;

  const directWhatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    effectiveMode === 'driver'
      ? `Hello Joy Rides Hyderabad, I'm interested in renting the ${car.name} With driver (${selectedPlan.toUpperCase()} plan${
          getDriverPlanPrice(selectedPlan)
            ? ` @ ${formatINR(getDriverPlanPrice(selectedPlan)!)}/day with driver`
            : ' — custom quote'
        }). Please share availability.`
      : `Hello Joy Rides Hyderabad, I'm interested in renting the ${car.name} Self-drive (${selectedPlan.toUpperCase()} plan @ ${formatINR(
          effectiveDisplayPrice
        )}/day, Unlimited Kms). Please share availability.`
  )}`;

  const todayIst = getTodayIstDate();
  const minReturnDate = offerStartDate
    ? addDaysToIsoDate(offerStartDate, 1)
    : addDaysToIsoDate(todayIst, 1);
  const maxReturnDate = offerStartDate ? addDaysToIsoDate(offerStartDate, 60) : undefined;
  const dailyListedPrice = car.prices.daily;
  const parsedOfferAmount = Number(offerAmount);
  const offerPreviewAmount =
    Number.isFinite(parsedOfferAmount) && parsedOfferAmount > 0
      ? Math.trunc(parsedOfferAmount)
      : 0;

  const handleOpenOffer = () => {
    const today = getTodayIstDate();
    const dailyAuto = getBestAutoDiscountForCar(autoDiscounts, car, 'daily');
    const suggested = couponDiscountedPrice ?? (dailyAuto ? dailyAuto.finalPrice : car.prices.daily);
    setOfferAmount(String(Math.min(car.prices.daily, Math.max(1, suggested))));
    if (!offerStartDate || offerStartDate < today) {
      setOfferStartDate(today);
      setOfferEndDate(addDaysToIsoDate(today, 2));
    } else if (!offerEndDate || offerEndDate <= offerStartDate) {
      setOfferEndDate(addDaysToIsoDate(offerStartDate, 2));
    }
    setOfferHoneypot('');
    setOfferError(null);
    setSubmittedOffer(null);
    setOfferMarketingConsent(false);
    setCouponError(null);
    setOfferOpen(true);
  };

  const handleApplyOfferCoupon = async () => {
    const code = couponInput.trim();
    if (!code) {
      setCouponError('Enter a coupon code.');
      return;
    }
    setCouponChecking(true);
    setCouponError(null);
    try {
      const result = await validateCoupon(code, car.id);
      if (!result) {
        setAppliedCoupon(null);
        setCouponError('Invalid, expired, or not applicable coupon for this car.');
        return;
      }
      setAppliedCoupon(result);
      const discounted = computeDiscountedPrice(
        car.prices.daily,
        result.type,
        result.value
      );
      setOfferAmount(String(Math.min(car.prices.daily, Math.max(1, discounted))));
    } finally {
      setCouponChecking(false);
    }
  };

  const handleRemoveOfferCoupon = () => {
    setAppliedCoupon(null);
    setCouponInput('');
    setCouponError(null);
    const dailyAuto = getBestAutoDiscountForCar(autoDiscounts, car, 'daily');
    setOfferAmount(String(dailyAuto ? dailyAuto.finalPrice : car.prices.daily));
  };

  const handleOfferSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setOfferError(null);

    const trimmedName = offerName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setOfferError('Please enter your name (2 to 100 characters).');
      return;
    }

    const normalizedPhone = normalizeIndianMobile(offerPhone);
    if (!normalizedPhone) {
      setOfferError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    const currentTodayIst = getTodayIstDate();
    if (!offerStartDate || !offerEndDate) {
      setOfferError('Please select both pickup and return dates.');
      return;
    }
    if (offerStartDate < currentTodayIst) {
      setOfferError('Pickup date cannot be in the past.');
      return;
    }
    if (offerEndDate <= offerStartDate) {
      setOfferError('Return date must be after the pickup date.');
      return;
    }
    const diffDays = Math.round(
      (Date.parse(`${offerEndDate}T00:00:00Z`) - Date.parse(`${offerStartDate}T00:00:00Z`)) /
        86400000
    );
    if (diffDays > 60) {
      setOfferError('Rental duration cannot exceed 60 days.');
      return;
    }

    const parsed = Number(offerAmount);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > car.prices.daily) {
      setOfferError(
        `Please enter a whole-number offer between ₹1 and ${formatINR(car.prices.daily)} per day.`
      );
      return;
    }

    setOfferSubmitting(true);
    try {
      const result = await submitOffer({
        carSlug: car.id,
        name: trimmedName,
        phone: normalizedPhone,
        startDate: offerStartDate,
        endDate: offerEndDate,
        offeredPrice: parsed,
        honeypot: offerHoneypot,
        couponCode: appliedCoupon?.code ?? null,
      });

      if (offerMarketingConsent) {
        void recordContact({
          name: trimmedName,
          phone: normalizedPhone,
          source: 'offer',
          consent: true,
          honeypot: offerHoneypot,
        }).catch(() => {
          // Offer itself succeeded; marketing contact recording stays non-blocking
        });
      }

      setSubmittedOffer(result);
      const url = buildOfferWhatsAppUrl(result, appliedCoupon?.code ?? null);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      setOfferError(
        err instanceof Error
          ? err.message
          : 'Unable to submit offer right now. Please try again.'
      );
    } finally {
      setOfferSubmitting(false);
    }
  };

  return (
    <main className="car-detail-main">
      <div className="container">
        <nav className="car-breadcrumb" aria-label="Breadcrumb">
          <a
            href="/#fleet"
            className="car-back-pill"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/', '#fleet');
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Fleet</span>
          </a>
          <div className="car-crumb-trail">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/', '#hero');
              }}
            >
              Home
            </a>
            <span>/</span>
            <a
              href="/#fleet"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/', '#fleet');
              }}
            >
              Fleet
            </a>
            <span>/</span>
            <strong>{car.name}</strong>
          </div>
        </nav>

        <section className="car-detail-hero-grid">
          <div className="car-gallery-col">
            <div className="car-gallery-stage">
              <div className="car-gallery-badges">
                <span className="car-gallery-badge">UNLIMITED KILOMETERS</span>
                {activeAutoDiscount && (
                  <span className="car-gallery-discount-badge">
                    {activeAutoDiscount.discount.title} • {activeAutoDiscount.badgeText}
                  </span>
                )}
              </div>
              <img
                src={activePhoto.src}
                alt={activePhoto.alt}
                width={1600}
                height={1000}
                loading="lazy"
                decoding="async"
              />
            </div>

            <div className="car-gallery-thumbs" role="list" aria-label={`${car.name} photo gallery`}>
              {car.gallery.map((photo, idx) => (
                <button
                  key={`${photo.src}-${idx}`}
                  type="button"
                  className={`car-gallery-thumb ${idx === activePhotoIndex ? 'active' : ''}`}
                  aria-label={`View ${car.name} photo ${idx + 1}`}
                  aria-pressed={idx === activePhotoIndex}
                  onClick={() => setActivePhotoIndex(idx)}
                >
                  <img
                    src={getCarThumbnailUrl(photo.src)}
                    alt={photo.alt}
                    width={600}
                    height={375}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.src !== photo.src) e.currentTarget.src = photo.src;
                    }}
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="car-summary-col">
            <div className="car-detail-meta-row">
              <span className="car-detail-eyebrow">{car.category}</span>
              <span className="car-detail-rating-pill">
                <Star size={13} fill="#c89b3c" color="#c89b3c" />
                <span>4.5 ★ • Open 24 Hours</span>
              </span>
            </div>

            <h1 className="car-detail-title">{car.name}</h1>
            <p className="car-detail-tagline">{car.tagline}</p>

            {canWithDriver && (
              <div className="car-mode-selector" role="group" aria-label="Rental service mode">
                {canSelfDrive && (
                  <button
                    type="button"
                    className={`car-mode-pill ${effectiveMode === 'self' ? 'active' : ''}`}
                    onClick={() => setBookingMode('self')}
                  >
                    Self-drive
                  </button>
                )}
                <button
                  type="button"
                  className={`car-mode-pill ${effectiveMode === 'driver' ? 'active' : ''}`}
                  onClick={() => setBookingMode('driver')}
                >
                  With driver
                </button>
              </div>
            )}

            <div className="car-pricing-grid" role="radiogroup" aria-label="Select rental plan">
              {PLAN_OPTIONS.map((opt) => {
                const isSelected = selectedPlan === opt.key;
                const tierDiscount =
                  effectiveMode === 'self'
                    ? getBestAutoDiscountForCar(autoDiscounts, car, opt.key)
                    : null;
                const driverRate = getDriverPlanPrice(opt.key);

                return (
                  <button
                    key={opt.key}
                    type="button"
                    role="radio"
                    aria-checked={isSelected}
                    className={`car-price-tier-card ${isSelected ? 'active' : ''}`}
                    onClick={() => setSelectedPlan(opt.key)}
                  >
                    <div className="tier-top">
                      <span className="tier-name">{opt.label}</span>
                      <span className="tier-tag">
                        {effectiveMode === 'driver'
                          ? 'With driver'
                          : tierDiscount
                            ? tierDiscount.badgeText
                            : opt.tag}
                      </span>
                    </div>
                    <div className="tier-amount">
                      {effectiveMode === 'driver' ? (
                        driverRate ? (
                          <>
                            <strong>{formatINR(driverRate)}</strong>
                            <span>/day</span>
                          </>
                        ) : (
                          <strong>On Request</strong>
                        )
                      ) : tierDiscount ? (
                        <>
                          <s className="tier-original-price">
                            {formatINR(tierDiscount.originalPrice)}
                          </s>
                          <strong>{formatINR(tierDiscount.finalPrice)}</strong>
                          <span>/day</span>
                        </>
                      ) : (
                        <>
                          <strong>{formatINR(car.prices[opt.key])}</strong>
                          <span>/day</span>
                        </>
                      )}
                    </div>
                    <span className="tier-note">
                      {effectiveMode === 'driver'
                        ? 'with driver'
                        : tierDiscount
                          ? tierDiscount.discount.title
                          : opt.note}
                    </span>
                  </button>
                );
              })}
            </div>

            {effectiveMode === 'driver' && (
              <p className="car-driver-mode-note">
                Make an Offer and automatic discounts apply to self-drive prices only. Final
                chauffeur allowance &amp; trip quote are confirmed on WhatsApp.
              </p>
            )}

            <div className="car-hourly-note">
              <Clock size={15} />
              <span>
                {effectiveMode === 'driver'
                  ? 'Professional driver option for city rides, airport pickups, weddings & outstation trips.'
                  : `Hourly slots available from ${formatINR(car.hourlyRate)}/hr • Refundable security deposit confirmed upfront.`}
              </span>
            </div>

            <div className="car-detail-actions">
              <button
                type="button"
                className="car-detail-btn-primary"
                onClick={() => onBookCar(car.id, car.category, selectedPlan, effectiveMode)}
              >
                <Calendar size={17} />
                <span>{effectiveMode === 'driver' ? 'Book With Driver' : 'Book Now'}</span>
              </button>

              {effectiveMode === 'self' && canSelfDrive && (
                <button
                  type="button"
                  className="car-detail-btn-offer"
                  onClick={handleOpenOffer}
                >
                  <BadgeIndianRupee size={17} />
                  <span>Make an Offer</span>
                </button>
              )}

              <a
                href={directWhatsappUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="car-detail-btn-whatsapp"
              >
                <MessageCircle size={17} />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </section>

        <section className="car-detail-specs-section" aria-label="Vehicle specifications">
          <h2 className="car-section-heading">Specifications &amp; Rental Terms</h2>
          <div className="car-specs-grid">
            <div className="car-spec-tile">
              <Users size={20} className="car-spec-icon" />
              <div>
                <span>Seating Capacity</span>
                <strong>{car.specDetails.seats}</strong>
              </div>
            </div>
            <div className="car-spec-tile">
              <Settings2 size={20} className="car-spec-icon" />
              <div>
                <span>Transmission</span>
                <strong>{car.specDetails.transmission}</strong>
              </div>
            </div>
            <div className="car-spec-tile">
              <Fuel size={20} className="car-spec-icon" />
              <div>
                <span>Fuel Type</span>
                <strong>{car.specDetails.fuelType}</strong>
              </div>
            </div>
            <div className="car-spec-tile">
              <Gauge size={20} className="car-spec-icon" />
              <div>
                <span>Fuel Economy</span>
                <strong>{car.specDetails.mileage}</strong>
              </div>
            </div>
            <div className="car-spec-tile">
              <InfinityIcon size={20} className="car-spec-icon" />
              <div>
                <span>Distance Limit</span>
                <strong>{car.specDetails.kilometerLimit}</strong>
              </div>
            </div>
            <div className="car-spec-tile">
              <MapPin size={20} className="car-spec-icon" />
              <div>
                <span>Pickup &amp; Support</span>
                <strong>{car.specDetails.pickup}</strong>
              </div>
            </div>
          </div>
        </section>

        <section className="car-included-faq-grid">
          <div className="car-included-card">
            <span className="car-detail-eyebrow">TRANSPARENT PACKAGE</span>
            <h2 className="car-section-heading">What&apos;s Included</h2>
            <ul className="car-included-list">
              {car.included.map((item) => (
                <li key={item}>
                  <CheckCircle2 size={18} className="car-included-check" />
                  <span>{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="car-detail-faq-col">
            <span className="car-detail-eyebrow">COMMON QUESTIONS</span>
            <h2 className="car-section-heading">{car.name} FAQs</h2>
            <div className="faq-accordion-stack">
              {car.faqs.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.question} className={`faq-item ${isOpen ? 'open' : ''}`}>
                    <button
                      type="button"
                      className="faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span className="faq-question">{item.question}</span>
                      <span className="faq-chevron-circle" aria-hidden="true">
                        <ChevronDown size={18} />
                      </span>
                    </button>
                    {isOpen && <p className="faq-answer">{item.answer}</p>}
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        <section className="car-related-section">
          <div className="car-related-header">
            <h2 className="car-section-heading">More Unlimited-Km Cars</h2>
            <a
              href="/#fleet"
              className="car-related-all-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/', '#fleet');
              }}
            >
              View all {cars.length} cars →
            </a>
          </div>
          <div className="car-related-grid">
            {relatedCars.map((rel) => {
              const relDiscount = getBestAutoDiscountForCar(autoDiscounts, rel, 'daily');
              return (
                <a
                  key={rel.id}
                  href={`/cars/${rel.id}`}
                  className="car-catalog-card car-related-card"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate(`/cars/${rel.id}`);
                  }}
                >
                  <div className="car-card-header">
                    <div className="car-card-title-row">
                      <h3 className="car-card-title">{rel.name}</h3>
                      {relDiscount && (
                        <span className="car-discount-badge">{relDiscount.badgeText}</span>
                      )}
                    </div>
                    <p className="car-card-category">{rel.category}</p>
                  </div>
                  <div className="car-card-image-box">
                    <img
                      src={getCarThumbnailUrl(rel.image)}
                      alt={`${rel.name} self-drive rental`}
                      width={600}
                      height={375}
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        if (e.currentTarget.src !== rel.image) e.currentTarget.src = rel.image;
                      }}
                    />
                  </div>
                  <div className="car-card-price-row">
                    <div className="car-card-price">
                      {relDiscount ? (
                        <>
                          <s className="car-price-original">
                            {formatINR(relDiscount.originalPrice)}
                          </s>
                          <strong>{formatINR(relDiscount.finalPrice)}</strong>
                        </>
                      ) : (
                        <strong>{formatINR(rel.prices.daily)}</strong>
                      )}
                      <span> / day</span>
                    </div>
                    <span className="car-plan-pill">VIEW CAR →</span>
                  </div>
                </a>
              );
            })}
          </div>
        </section>
      </div>

      {offerOpen && (
        <div
          className="offer-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="offer-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOfferOpen(false);
          }}
        >
          <div className="offer-modal-card">
            <div className="offer-modal-header">
              <div>
                <span className="fb-badge">MAKE AN OFFER</span>
                <h2 id="offer-modal-title">Negotiate Rate for {car.name}</h2>
              </div>
              <button
                type="button"
                className="offer-modal-close"
                aria-label="Close make an offer modal"
                onClick={() => setOfferOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            <p className="offer-modal-sub">
              Compare your daily offer against the listed rate and submit directly to our Nizampet
              booking desk.
            </p>

            {submittedOffer ? (
              <div className="offer-success-card" role="status">
                <div className="offer-success-head">
                  <CheckCircle2 size={24} color="#0d3b2e" />
                  <div>
                    <h3>Offer sent. We&apos;ll reply on WhatsApp</h3>
                    <p>Offer ID: <code>{submittedOffer.offerId}</code></p>
                  </div>
                </div>

                <div className="offer-success-summary">
                  <div>
                    <span>Car</span>
                    <strong>{submittedOffer.carName}</strong>
                  </div>
                  <div>
                    <span>Dates</span>
                    <strong>{submittedOffer.startDate} to {submittedOffer.endDate}</strong>
                  </div>
                  <div>
                    <span>Listed Price</span>
                    <strong>{formatINR(submittedOffer.listedPrice)}/day</strong>
                  </div>
                  <div>
                    <span>Your Offer</span>
                    <strong>{formatINR(submittedOffer.offeredPrice)}/day</strong>
                  </div>
                </div>

                <div className="offer-success-actions">
                  <a
                    href={buildOfferWhatsAppUrl(submittedOffer, appliedCoupon?.code ?? null)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fb-submit-btn offer-submit-btn"
                  >
                    <MessageCircle size={18} color="#082920" />
                    <span>Continue on WhatsApp</span>
                  </a>
                  <button
                    type="button"
                    className="coupon-apply-btn secondary"
                    onClick={() => setOfferOpen(false)}
                  >
                    Close
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleOfferSubmit(e)} className="offer-modal-form" noValidate>
                <div className="offer-price-compare">
                  <div className="offer-price-tile">
                    <span>LISTED PRICE</span>
                    <strong>{formatINR(dailyListedPrice)}/day</strong>
                  </div>
                  <div className="offer-price-tile accent">
                    <span>YOUR OFFER</span>
                    <strong>
                      {offerPreviewAmount > 0 ? `${formatINR(offerPreviewAmount)}/day` : '—'}
                    </strong>
                  </div>
                </div>

                {offerError && (
                  <div className="offer-form-error" role="alert">
                    {offerError}
                  </div>
                )}

                <div className="hp-field" aria-hidden="true">
                  <label htmlFor="offer-website">Website</label>
                  <input
                    id="offer-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={offerHoneypot}
                    onChange={(e) => setOfferHoneypot(e.target.value)}
                  />
                </div>

                <div className="offer-form-grid">
                  <div className="offer-field">
                    <label htmlFor="offer-name">YOUR NAME *</label>
                    <input
                      id="offer-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Srinivas Rao"
                      value={offerName}
                      onChange={(e) => setOfferName(e.target.value)}
                    />
                  </div>
                  <div className="offer-field">
                    <label htmlFor="offer-phone">10-DIGIT INDIAN MOBILE *</label>
                    <input
                      id="offer-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      placeholder="e.g. 9876543210"
                      value={offerPhone}
                      onChange={(e) => setOfferPhone(e.target.value)}
                    />
                  </div>
                  <div className="offer-field">
                    <label htmlFor="offer-start-date">PICKUP DATE *</label>
                    <input
                      id="offer-start-date"
                      type="date"
                      required
                      min={todayIst}
                      value={offerStartDate}
                      onChange={(e) => {
                        const nextStart = e.target.value;
                        setOfferStartDate(nextStart);
                        if (nextStart && (!offerEndDate || offerEndDate <= nextStart)) {
                          setOfferEndDate(addDaysToIsoDate(nextStart, 2));
                        }
                      }}
                    />
                  </div>
                  <div className="offer-field">
                    <label htmlFor="offer-end-date">RETURN DATE *</label>
                    <input
                      id="offer-end-date"
                      type="date"
                      required
                      min={minReturnDate}
                      max={maxReturnDate}
                      value={offerEndDate}
                      onChange={(e) => setOfferEndDate(e.target.value)}
                    />
                  </div>
                  <div className="offer-field offer-field-full">
                    <label htmlFor="offer-amount">OFFERED PRICE PER DAY (₹) *</label>
                    <input
                      id="offer-amount"
                      type="number"
                      required
                      min={1}
                      max={dailyListedPrice}
                      step={1}
                      value={offerAmount}
                      onChange={(e) => setOfferAmount(e.target.value)}
                    />
                  </div>
                </div>

                <div className="offer-coupon-box">
                  <label htmlFor="offer-coupon-input">COUPON CODE (OPTIONAL)</label>
                  <div className="coupon-input-row">
                    <input
                      id="offer-coupon-input"
                      type="text"
                      placeholder="Enter coupon code"
                      value={couponInput}
                      disabled={Boolean(appliedCoupon)}
                      onChange={(e) => setCouponInput(e.target.value.toUpperCase())}
                    />
                    {appliedCoupon ? (
                      <button
                        type="button"
                        className="coupon-apply-btn secondary"
                        onClick={handleRemoveOfferCoupon}
                      >
                        Remove
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="coupon-apply-btn"
                        disabled={couponChecking}
                        onClick={() => void handleApplyOfferCoupon()}
                      >
                        {couponChecking ? 'Checking…' : 'Apply'}
                      </button>
                    )}
                  </div>

                  {couponError && <p className="coupon-error-text">{couponError}</p>}

                  {appliedCoupon && (
                    <div className="coupon-applied-summary">
                      <span>
                        <Tag size={13} /> <strong>{appliedCoupon.code}</strong> ({appliedCoupon.title})
                      </span>
                      <span>
                        <s>{formatINR(dailyListedPrice)}</s>{' '}
                        <strong>
                          {formatINR(
                            computeDiscountedPrice(
                              dailyListedPrice,
                              appliedCoupon.type,
                              appliedCoupon.value
                            )
                          )}
                          /day
                        </strong>
                      </span>
                      <small>Display price only — final price is confirmed on WhatsApp.</small>
                    </div>
                  )}
                </div>

                <label className="offer-marketing-consent">
                  <input
                    id="offer-marketing-consent"
                    type="checkbox"
                    checked={offerMarketingConsent}
                    onChange={(e) => setOfferMarketingConsent(e.target.checked)}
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

                <button
                  type="submit"
                  className="fb-submit-btn offer-submit-btn"
                  disabled={offerSubmitting}
                >
                  <MessageCircle size={18} color="#082920" />
                  <span>{offerSubmitting ? 'Submitting Offer…' : 'Submit Offer & Open WhatsApp'}</span>
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </main>
  );
};
