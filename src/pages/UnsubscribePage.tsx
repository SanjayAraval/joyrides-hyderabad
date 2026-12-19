import React, { useEffect, useState } from 'react';
import { ArrowLeft, CheckCircle2, ShieldAlert } from 'lucide-react';
import { PHONE_DISPLAY, WHATSAPP_NUMBER } from '../data/fleetData';
import { requestContactOptOut } from '../lib/supabaseQueries';

interface UnsubscribePageProps {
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

export const UnsubscribePage: React.FC<UnsubscribePageProps> = ({ onNavigate }) => {
  const [phone, setPhone] = useState('');
  const [honeypot, setHoneypot] = useState('');
  const [step, setStep] = useState<'input' | 'confirm' | 'done'>('input');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Unsubscribe from WhatsApp Updates | Joy Rides Hyderabad';
  }, []);

  const handleContinueToConfirm = (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    const phone10 = normalizeIndianMobile(phone);
    if (!phone10) {
      setError('Please enter a valid 10-digit Indian mobile number (starting with 6–9).');
      return;
    }
    setPhone(phone10);
    setStep('confirm');
  };

  const handleConfirmOptOut = async () => {
    setError(null);
    const phone10 = normalizeIndianMobile(phone);
    if (!phone10) {
      setError('Please enter a valid 10-digit Indian mobile number.');
      setStep('input');
      return;
    }

    setBusy(true);
    try {
      await requestContactOptOut(phone10, honeypot);
      setStep('done');
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : 'Unable to submit opt-out request right now. Please message STOP on WhatsApp.'
      );
    } finally {
      setBusy(false);
    }
  };

  const stopWhatsappUrl = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent('STOP')}`;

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
            <span className="car-crumb-current">Unsubscribe</span>
          </div>
        </nav>

        <div className="contact-optin-shell">
          <div className="list-car-intro">
            <span className="eyebrow-pill eyebrow-light">OPT OUT</span>
            <h1>Unsubscribe from WhatsApp Offers</h1>
            <p>
              Enter your 10-digit mobile number to request removal from Joy Rides promotional
              WhatsApp messages. To prevent someone else from unsubscribing your number without
              your knowledge, requests enter a confirmation queue for our team (or reply{' '}
              <strong>STOP</strong> directly from your WhatsApp number).
            </p>
          </div>

          <div className="list-car-form-card">
            {step === 'done' ? (
              <div className="owner-success-card" role="status">
                <div className="offer-success-head">
                  <CheckCircle2 size={26} color="#0d3b2e" />
                  <div>
                    <h2>Opt-out request received</h2>
                    <p>
                      If <strong>+91 {phone}</strong> is on our list, it has been flagged as{' '}
                      <code>optout_requested</code> for our team to confirm and stop promotional
                      messages.
                    </p>
                  </div>
                </div>

                <p className="owner-wa-photo-note">
                  For immediate manual confirmation directly from your WhatsApp number, send{' '}
                  <strong>STOP</strong> to {PHONE_DISPLAY}.
                </p>

                <div className="offer-success-actions">
                  <a
                    href={stopWhatsappUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="fb-submit-btn offer-submit-btn"
                  >
                    <span>Send STOP on WhatsApp</span>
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
            ) : step === 'confirm' ? (
              <div className="list-car-form">
                {error && (
                  <div className="list-car-error-banner" role="alert">
                    {error}
                  </div>
                )}

                <div className="unsub-confirm-box" role="region" aria-label="Confirm opt-out">
                  <ShieldAlert size={20} />
                  <div>
                    <h2>Confirm opt-out request for +91 {phone}?</h2>
                    <p>
                      Confirming sets an <code>optout_requested</code> flag so the Joy Rides team can
                      verify and mark your number as opted out. This prevents third parties from
                      silently altering someone else&apos;s preferences without review.
                    </p>
                  </div>
                </div>

                <div className="unsub-confirm-actions">
                  <button
                    type="button"
                    className="admin-btn-danger-solid"
                    disabled={busy}
                    onClick={() => void handleConfirmOptOut()}
                  >
                    {busy ? 'Submitting Request…' : 'Confirm Opt-Out Request'}
                  </button>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    disabled={busy}
                    onClick={() => {
                      setError(null);
                      setStep('input');
                    }}
                  >
                    Change Number
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleContinueToConfirm} className="list-car-form" noValidate>
                {error && (
                  <div className="list-car-error-banner" role="alert">
                    {error}
                  </div>
                )}

                <div className="admin-field">
                  <label htmlFor="unsub-phone">10-DIGIT INDIAN MOBILE *</label>
                  <input
                    id="unsub-phone"
                    type="tel"
                    required
                    inputMode="tel"
                    placeholder="e.g. 9876543210"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="hp-field" aria-hidden="true">
                  <label htmlFor="unsub-website">Website</label>
                  <input
                    id="unsub-website"
                    name="website"
                    type="text"
                    tabIndex={-1}
                    autoComplete="off"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                <button type="submit" className="admin-btn-gold list-car-submit-btn">
                  Continue to Confirmation
                </button>

                <p className="optin-footnote">
                  You can also send <strong>STOP</strong> on WhatsApp to {PHONE_DISPLAY} — our team
                  processes STOP messages manually.
                </p>
              </form>
            )}
          </div>
        </div>
      </div>
    </main>
  );
};
