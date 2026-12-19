import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, MessageCircle, ShieldCheck } from 'lucide-react';
import { recordContact } from '../lib/supabaseQueries';

interface WhatsappOffersPageProps {
  onNavigate: (path: string, hash?: string) => void;
}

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

export const WhatsappOffersPage: React.FC<WhatsappOffersPageProps> = ({ onNavigate }) => {
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [consent, setConsent] = useState(false);
  const [honeypot, setHoneypot] = useState('');

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    document.title = 'WhatsApp Offers Opt-In | Joy Rides Self-Drive Car Rentals Hyderabad';
  }, []);

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);

    const trimmedName = name.trim();
    if (trimmedName.length < 2 || trimmedName.length > 100) {
      setError('Please enter your name (2 to 100 characters).');
      return;
    }

    const phone10 = normalizeIndianMobile(phone);
    if (!phone10) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }

    if (!consent) {
      setError('Please tick the consent box to subscribe to WhatsApp offers and updates.');
      return;
    }

    setBusy(true);
    try {
      await recordContact({
        name: trimmedName,
        phone: phone10,
        source: 'optin_page',
        consent: true,
        honeypot,
      });
      setSubmitted(true);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to save your opt-in preference right now. Please try again.'
      );
    } finally {
      setBusy(false);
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
            <span className="car-crumb-current">WhatsApp Offers</span>
          </div>
        </nav>

        <div className="contact-optin-shell">
          <div className="list-car-intro">
            <span className="eyebrow-pill eyebrow-light">WHATSAPP OFFERS</span>
            <h1>Get Joy Rides Deals &amp; Coupon Alerts on WhatsApp</h1>
            <p>
              Opt in to receive seasonal self-drive discounts, weekend rate drops, and fleet
              availability updates from our Nizampet desk. No spam — opt out at any time.
            </p>
          </div>

          <div className="list-car-form-card">
            {submitted ? (
              <div className="owner-success-card" role="status">
                <div className="offer-success-head">
                  <CheckCircle2 size={26} color="#0d3b2e" />
                  <div>
                    <h2>Preferences saved</h2>
                    <p>
                      Thank you, <strong>{name.trim()}</strong>. Your WhatsApp offers request has
                      been recorded in accordance with our privacy policy.
                    </p>
                  </div>
                </div>

                <p className="owner-wa-photo-note">
                  Changed your mind later? You can request removal anytime on our{' '}
                  <a
                    href="/unsubscribe"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/unsubscribe');
                    }}
                  >
                    Unsubscribe page
                  </a>{' '}
                  or by replying <strong>STOP</strong> on WhatsApp.
                </p>

                <div className="offer-success-actions">
                  <button
                    type="button"
                    className="admin-btn-gold"
                    onClick={() => onNavigate('/')}
                  >
                    Browse Fleet
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={(e) => void handleSubmit(e)} className="list-car-form" noValidate>
                <div className="hp-field" aria-hidden="true">
                  <label htmlFor="optin-website">Website</label>
                  <input
                    id="optin-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {error && (
                  <div className="list-car-error-banner" role="alert">
                    {error}
                  </div>
                )}

                <div className="admin-field">
                  <label htmlFor="optin-name">YOUR NAME *</label>
                  <input
                    id="optin-name"
                    type="text"
                    required
                    minLength={2}
                    maxLength={100}
                    placeholder="e.g. Srinivas Rao"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="optin-phone">10-DIGIT INDIAN MOBILE *</label>
                  <input
                    id="optin-phone"
                    type="tel"
                    required
                    inputMode="tel"
                    placeholder="e.g. 9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <label className="owner-consent-row">
                  <input
                    id="optin-consent"
                    type="checkbox"
                    checked={consent}
                    onChange={(e) => setConsent(e.target.checked)}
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
                  disabled={busy}
                >
                  <MessageCircle size={18} />
                  <span>{busy ? 'Saving…' : 'Opt In to WhatsApp Offers'}</span>
                </button>

                <p className="optin-footnote">
                  <ShieldCheck size={14} /> Already subscribed and want to stop?{' '}
                  <a
                    href="/unsubscribe"
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate('/unsubscribe');
                    }}
                  >
                    Opt out here
                  </a>
                  .
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
