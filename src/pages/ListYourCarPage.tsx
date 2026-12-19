import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  ImagePlus,
  MessageCircle,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { WHATSAPP_NUMBER } from '../data/fleetData';
import {
  MAX_OWNER_PHOTOS,
  recordContact,
  submitOwnerApplication,
  validateOwnerPhotoFile,
} from '../lib/supabaseQueries';

interface ListYourCarPageProps {
  onNavigate: (path: string, hash?: string) => void;
}

interface SelectedPhoto {
  id: string;
  file: File;
  previewUrl: string;
}

interface SubmittedApplicationSummary {
  applicationId: string;
  ownerName: string;
  carModel: string;
  year: number;
  expectedPrice: number;
  photoCount: number;
}

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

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

const buildApplicationWhatsAppUrl = (summary: SubmittedApplicationSummary): string => {
  const lines = [
    `Hello Joy Rides Hyderabad, I just submitted an owner application to list my car:`,
    `Application ID: ${summary.applicationId}`,
    `Owner Name: ${summary.ownerName}`,
    `Car Model: ${summary.carModel}`,
    `Year: ${summary.year}`,
    `Expected Price: ${formatINR(summary.expectedPrice)}/day`,
    summary.photoCount > 0
      ? `Note: ${summary.photoCount} car photo(s) uploaded with this application—photos cannot be attached to WhatsApp links, so your team will review them in the admin portal.`
      : `Note: Photos cannot be attached to WhatsApp links; I can share car photos here if needed.`,
  ];
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(lines.join('\n'))}`;
};

export const ListYourCarPage: React.FC<ListYourCarPageProps> = ({ onNavigate }) => {
  const nextYear = new Date().getFullYear() + 1;

  const [ownerName, setOwnerName] = useState('');
  const [phone, setPhone] = useState('');
  const [carModel, setCarModel] = useState('');
  const [year, setYear] = useState('');
  const [expectedPrice, setExpectedPrice] = useState('');
  const [city, setCity] = useState('');
  const [note, setNote] = useState('');
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [photoError, setPhotoError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const [marketingConsent, setMarketingConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedApplicationSummary | null>(null);

  useEffect(() => {
    document.title = 'List Your Car | Joy Rides Self-Drive Car Rentals Hyderabad';
  }, []);

  useEffect(() => {
    return () => {
      for (const item of photos) {
        URL.revokeObjectURL(item.previewUrl);
      }
    };
    // Only revoke on unmount for any leftover URLs
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handlePhotoSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = Array.from(e.target.files ?? []);
    e.target.value = '';
    if (fileList.length === 0) return;

    setPhotoError(null);
    const remainingSlots = MAX_OWNER_PHOTOS - photos.length;
    if (remainingSlots <= 0) {
      setPhotoError(`Maximum ${MAX_OWNER_PHOTOS} photos allowed.`);
      return;
    }

    const errors: string[] = [];
    const accepted: SelectedPhoto[] = [];

    if (fileList.length > remainingSlots) {
      errors.push(
        `You can add at most ${MAX_OWNER_PHOTOS} photos total (only ${remainingSlots} slot${
          remainingSlots === 1 ? '' : 's'
        } left).`
      );
    }

    for (const file of fileList) {
      const validationMsg = validateOwnerPhotoFile(file);
      if (validationMsg) {
        errors.push(validationMsg);
        continue;
      }
      if (accepted.length < remainingSlots) {
        accepted.push({
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
          file,
          previewUrl: URL.createObjectURL(file),
        });
      }
    }

    if (accepted.length > 0) {
      setPhotos((prev) => [...prev, ...accepted]);
    }
    if (errors.length > 0) {
      setPhotoError(errors.join(' '));
    }
  };

  const handleRemovePhoto = (id: string) => {
    setPhotoError(null);
    setPhotos((prev) => {
      const target = prev.find((p) => p.id === id);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.id !== id);
    });
  };

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);
    setPhotoError(null);

    const trimmedName = ownerName.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setFormError('Please enter your name (2 to 100 characters).');
      return;
    }

    const normalizedPhone = normalizeIndianMobile(phone);
    if (!normalizedPhone) {
      setFormError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    const trimmedModel = carModel.trim();
    if (trimmedModel.length < 2 || trimmedModel.length > 100) {
      setFormError('Please enter your car make & model (2 to 100 characters).');
      return;
    }

    const parsedYear = Number(year);
    if (!Number.isInteger(parsedYear) || parsedYear < 2000 || parsedYear > nextYear) {
      setFormError(`Please enter a manufacturing year between 2000 and ${nextYear}.`);
      return;
    }

    const parsedPrice = Number(expectedPrice);
    if (!Number.isInteger(parsedPrice) || parsedPrice < 1 || parsedPrice > 500000) {
      setFormError('Please enter a valid whole-number expected daily payout in ₹.');
      return;
    }

    const trimmedCity = city.trim();
    if (trimmedCity.length < 2 || trimmedCity.length > 120) {
      setFormError('Please enter your city or Hyderabad locality (2 to 120 characters).');
      return;
    }

    const trimmedNote = note.trim();
    if (trimmedNote.length > 500) {
      setFormError('Short note cannot exceed 500 characters.');
      return;
    }

    if (photos.length > MAX_OWNER_PHOTOS) {
      setFormError(`You can upload up to ${MAX_OWNER_PHOTOS} photos maximum.`);
      return;
    }

    if (!consent) {
      setFormError('Please check the consent box to submit your application.');
      return;
    }

    setSubmitting(true);
    try {
      const applicationId = await submitOwnerApplication({
        ownerName: trimmedName,
        phone: normalizedPhone,
        carModel: trimmedModel,
        year: parsedYear,
        expectedPrice: parsedPrice,
        city: trimmedCity,
        note: trimmedNote,
        photos: photos.map((p) => p.file),
        consent: true,
        honeypot,
      });

      if (marketingConsent) {
        void recordContact({
          name: trimmedName,
          phone: normalizedPhone,
          source: 'owner',
          consent: true,
          honeypot,
        }).catch(() => {
          // Owner application succeeded; marketing contact recording stays non-blocking
        });
      }

      const summary: SubmittedApplicationSummary = {
        applicationId,
        ownerName: trimmedName,
        carModel: trimmedModel,
        year: parsedYear,
        expectedPrice: parsedPrice,
        photoCount: photos.length,
      };
      setSubmitted(summary);
      window.open(buildApplicationWhatsAppUrl(summary), '_blank', 'noopener,noreferrer');
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your application right now. Please try again.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="list-car-main">
      <div className="container">
        <nav className="car-breadcrumb" aria-label="Breadcrumb">
          <a
            href="/"
            className="car-back-pill"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('/');
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Home</span>
          </a>
          <div className="car-crumb-trail">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
            >
              Home
            </a>
            <span>/</span>
            <span className="car-crumb-current">List Your Car</span>
          </div>
        </nav>

        <div className="list-car-shell">
          <div className="list-car-intro">
            <span className="eyebrow-pill eyebrow-light">OWNER PARTNER PROGRAM</span>
            <h1>List Your Car with Joy Rides Hyderabad</h1>
            <p>
              Share your vehicle details and up to 5 exterior/interior photos below. Our Nizampet
              operations desk reviews every application and coordinates inspection directly on
              WhatsApp.
            </p>

            <div className="list-car-privacy-notice" role="note">
              <ShieldAlert size={18} />
              <div>
                <strong>No ID or Vehicle Documents Needed Here</strong>
                <p>
                  Do NOT upload RC, Aadhaar, driving licence, insurance papers, or any ID documents
                  on this form. Those documents are collected later by our team directly during
                  physical verification.
                </p>
              </div>
            </div>
          </div>

          <div className="list-car-form-card">
            {submitted ? (
              <div className="owner-success-card" role="status">
                <div className="offer-success-head">
                  <CheckCircle2 size={26} color="#0d3b2e" />
                  <div>
                    <h2>Application received. Our team will contact you on WhatsApp</h2>
                    <p>
                      Application ID: <code>{submitted.applicationId}</code>
                    </p>
                  </div>
                </div>

                <div className="offer-success-summary">
                  <div>
                    <span>Owner Name</span>
                    <strong>{submitted.ownerName}</strong>
                  </div>
                  <div>
                    <span>Car Model</span>
                    <strong>
                      {submitted.carModel} ({submitted.year})
                    </strong>
                  </div>
                  <div>
                    <span>Expected Price</span>
                    <strong>{formatINR(submitted.expectedPrice)}/day</strong>
                  </div>
                  <div>
                    <span>Uploaded Photos</span>
                    <strong>{submitted.photoCount} photo(s) saved securely</strong>
                  </div>
                </div>

                <p className="owner-wa-photo-note">
                  Photos cannot be attached directly to WhatsApp links—our team will review your
                  uploaded car photos in the Joy Rides admin panel.
                </p>

                <div className="offer-success-actions">
                  <a
                    href={buildApplicationWhatsAppUrl(submitted)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fb-submit-btn offer-submit-btn"
                  >
                    <MessageCircle size={18} color="#082920" />
                    <span>Open WhatsApp Message</span>
                  </a>
                  <button
                    type="button"
                    className="coupon-apply-btn secondary"
                    onClick={() => onNavigate('/')}
                  >
                    Back to Home
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="list-car-form" noValidate>
                <div className="hp-field" aria-hidden="true">
                  <label htmlFor="owner-website">Website</label>
                  <input
                    id="owner-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {formError && (
                  <div className="list-car-error-banner" role="alert">
                    {formError}
                  </div>
                )}

                <div className="list-car-grid">
                  <div className="admin-field">
                    <label htmlFor="owner-name">OWNER NAME *</label>
                    <input
                      id="owner-name"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Rajesh Kumar"
                      value={ownerName}
                      onChange={(e) => setOwnerName(e.target.value)}
                    />
                  </div>

                  <div className="admin-field">
                    <label htmlFor="owner-phone">10-DIGIT INDIAN MOBILE *</label>
                    <input
                      id="owner-phone"
                      type="tel"
                      required
                      inputMode="tel"
                      placeholder="e.g. 9876543210"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                    />
                  </div>

                  <div className="admin-field">
                    <label htmlFor="owner-car-model">CAR MAKE &amp; MODEL *</label>
                    <input
                      id="owner-car-model"
                      type="text"
                      required
                      minLength={2}
                      maxLength={100}
                      placeholder="e.g. Hyundai Creta SX"
                      value={carModel}
                      onChange={(e) => setCarModel(e.target.value)}
                    />
                  </div>

                  <div className="admin-field">
                    <label htmlFor="owner-year">YEAR (2000–{nextYear}) *</label>
                    <input
                      id="owner-year"
                      type="number"
                      required
                      min={2000}
                      max={nextYear}
                      step={1}
                      placeholder="e.g. 2022"
                      value={year}
                      onChange={(e) => setYear(e.target.value)}
                    />
                  </div>

                  <div className="admin-field">
                    <label htmlFor="owner-expected-price">EXPECTED PRICE PER DAY (₹) *</label>
                    <input
                      id="owner-expected-price"
                      type="number"
                      required
                      min={1}
                      max={500000}
                      step={1}
                      placeholder="e.g. 1800"
                      value={expectedPrice}
                      onChange={(e) => setExpectedPrice(e.target.value)}
                    />
                  </div>

                  <div className="admin-field">
                    <label htmlFor="owner-city">CITY / AREA *</label>
                    <input
                      id="owner-city"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      placeholder="e.g. Nizampet, Hyderabad"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                    />
                  </div>
                </div>

                <div className="admin-field">
                  <div className="list-car-label-row">
                    <label htmlFor="owner-note">SHORT NOTE (OPTIONAL, MAX 500 CHARS)</label>
                    <span>{note.length} / 500</span>
                  </div>
                  <textarea
                    id="owner-note"
                    rows={3}
                    maxLength={500}
                    placeholder="Transmission, fuel type, odometer reading, availability window, or service history..."
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                  />
                </div>

                <div className="owner-photo-upload-box">
                  <div className="owner-photo-header">
                    <div>
                      <strong>
                        <Camera size={16} /> Car Photos (Up to 5)
                      </strong>
                      <span>JPEG, PNG, or WebP only • Max 5 MB per photo (No RC or IDs)</span>
                    </div>

                    <label className="admin-upload-btn" htmlFor="owner-photo-input">
                      <ImagePlus size={15} />
                      <span>
                        Add Photos ({photos.length}/{MAX_OWNER_PHOTOS})
                      </span>
                      <input
                        id="owner-photo-input"
                        type="file"
                        multiple
                        accept="image/jpeg,image/png,image/webp"
                        disabled={submitting || photos.length >= MAX_OWNER_PHOTOS}
                        onChange={handlePhotoSelect}
                      />
                    </label>
                  </div>

                  {photoError && (
                    <div className="list-car-photo-error" role="alert">
                      {photoError}
                    </div>
                  )}

                  {photos.length > 0 && (
                    <div className="owner-photo-preview-grid">
                      {photos.map((item) => (
                        <div key={item.id} className="owner-photo-preview-item">
                          <img src={item.previewUrl} alt={item.file.name} />
                          <div className="owner-photo-preview-meta">
                            <span title={item.file.name}>{item.file.name}</span>
                            <button
                              type="button"
                              aria-label={`Remove ${item.file.name}`}
                              onClick={() => handleRemovePhoto(item.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <label className="owner-consent-row">
                  <input
                    id="owner-consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
                  />
                  <span>
                    I agree to be contacted about listing my car and to the{' '}
                    <a
                      href="/privacy"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate('/privacy');
                      }}
                    >
                      privacy policy
                    </a>
                    .
                  </span>
                </label>

                <label className="owner-consent-row">
                  <input
                    id="owner-marketing-consent"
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

                <button
                  type="submit"
                  className="admin-btn-gold list-car-submit-btn"
                  disabled={submitting}
                >
                  <MessageCircle size={18} />
                  <span>
                    {submitting
                      ? 'Uploading Photos & Submitting…'
                      : 'Submit Owner Application'}
                  </span>
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
