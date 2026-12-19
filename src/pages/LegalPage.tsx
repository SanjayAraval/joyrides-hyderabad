import React from 'react';
import { ArrowLeft } from 'lucide-react';
import { ADDRESS_TEXT, PHONE_DISPLAY, PHONE_HREF } from '../data/fleetData';

export type LegalRoute = '/privacy' | '/terms' | '/refund-policy';

interface LegalPageProps {
  route: LegalRoute;
  onNavigate: (path: string, hash?: string) => void;
}

export const LegalPage: React.FC<LegalPageProps> = ({ route, onNavigate }) => {
  const handleBack = (e: React.MouseEvent) => {
    e.preventDefault();
    onNavigate('/', '#hero');
  };

  return (
    <main className="legal-page-main">
      <div className="container legal-container">
        <a href="/" className="legal-back-link" onClick={handleBack}>
          <ArrowLeft size={16} />
          <span>Back to home</span>
        </a>

        {route === '/privacy' && (
          <article className="legal-card">
            <h1>Privacy Policy</h1>
            <p className="legal-updated">Last updated: 18 December 2026</p>
            <div className="legal-review-banner" role="note">
              <strong>Notice (needs review by Joy Rides):</strong> This privacy wording summarizes
              current website data collection and retention practices and needs review by Joy Rides
              before final legal sign-off.
            </div>
            <p>
              Joy Rides Self-Drive Car Rentals Hyderabad (&ldquo;we&rdquo;, &ldquo;us&rdquo;)
              operates this website. This page explains what personal information we collect, why we
              collect it, how long it is kept, and how you can opt out or request deletion.
            </p>

            <h2>What we collect</h2>
            <ul>
              <li>
                <strong>Contact &amp; consent records:</strong> Your name, 10-digit mobile phone
                number, explicit WhatsApp marketing consent choice (checked or unchecked), the
                collection source (<code>booking</code>, <code>offer</code>, <code>owner</code>,
                or <code>optin_page</code>, or team manual entry), and the exact consent timestamp.
              </li>
              <li>
                <strong>Enquiry, offer &amp; owner application details:</strong> Car preferences,
                rental dates, proposed offer rate, owner car model/year/city, and car photos
                submitted when you enquire, bargain, or apply to list your car.
              </li>
              <li>
                <strong>Pickup KYC verification:</strong> Identity documents (driving licence,
                Aadhaar or passport, RC/insurance) are collected later directly by our team—never via
                public website forms.
              </li>
            </ul>

            <h2>Why we collect it</h2>
            <ul>
              <li>
                To respond to your car rental booking enquiry, negotiate your rate offer, or review
                your owner car listing application on WhatsApp.
              </li>
              <li>
                <strong>Marketing updates (opt-in only):</strong> We only add your number to our
                promotional WhatsApp list if you explicitly tick &ldquo;Send me offers and updates on
                WhatsApp. I can opt out any time.&rdquo; We never sell or rent your personal data.
              </li>
            </ul>

            <h2>How long it is kept (needs review by Joy Rides)</h2>
            <p>
              We keep booking, offer, application, and opted-in marketing contact records only for as
              long as needed to manage active rentals, partner onboarding, legal/tax obligations, or
              until you unsubscribe or ask us to delete your details. Once opted out, we retain a
              minimal suppression record or flag so we do not message you again by mistake, unless
              you request complete deletion. (Retention schedule: <em>needs review by Joy Rides</em>.)
            </p>

            <h2>How to opt out or request deletion</h2>
            <ul>
              <li>
                Submit an opt-out request anytime on our{' '}
                <a
                  href="/unsubscribe"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/unsubscribe');
                  }}
                >
                  Unsubscribe page
                </a>
                . (For abuse prevention, requests are queued as <code>optout_requested</code> for
                team confirmation.)
              </li>
              <li>
                Reply <strong>STOP</strong> on WhatsApp to <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>{' '}
                (processed manually by our team).
              </li>
              <li>
                Call or message us directly to request permanent deletion of your contact or
                application records from our system.
              </li>
            </ul>

            <h2>Contact us</h2>
            <p>
              Joy Rides Self-Drive Car Rentals
              <br />
              {ADDRESS_TEXT}
              <br />
              Phone &amp; WhatsApp: <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
            </p>
          </article>
        )}

        {route === '/terms' && (
          <article className="legal-card">
            <h1>Terms &amp; Conditions</h1>
            <p className="legal-updated">Last updated: 15 December 2026</p>
            <p>
              These terms apply when you book or rent a self-drive car from Joy Rides Self-Drive
              Car Rentals (Nizampet, Hyderabad).
            </p>

            <h2>1. Eligibility &amp; KYC documents</h2>
            <ul>
              <li>A valid original Driving License is required for the primary driver.</li>
              <li>Valid government ID (Aadhaar Card or Passport) is verified prior to handover.</li>
            </ul>

            <h2>2. Tariffs, unlimited kilometers &amp; deposit</h2>
            <ul>
              <li>
                Unlimited-kilometer plans start from ₹1,499/day on select hatchbacks. Total tariff
                and refundable security deposit are shared upfront before booking confirmation.
              </li>
              <li>
                Late return charges, traffic challans, tolls (FASTag), and fuel differences are
                settled transparently against the deposit on return.
              </li>
            </ul>

            <h2>3. Joint handover inspection</h2>
            <p>
              Both customer and executive inspect the vehicle condition, fuel gauge, and exterior
              together via timestamped photos at pickup and return.
            </p>

            <h2>4. Contact</h2>
            <p>
              {ADDRESS_TEXT} · Phone &amp; WhatsApp: <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
            </p>
          </article>
        )}

        {route === '/refund-policy' && (
          <article className="legal-card">
            <h1>Deposit &amp; Refund Policy</h1>
            <p className="legal-updated">Last updated: 15 December 2026</p>
            <p>
              This policy explains booking confirmations, rescheduling, and refundable security
              deposit settlements at Joy Rides Self-Drive Car Rentals Hyderabad.
            </p>

            <h2>1. Enquiry &amp; Confirmation</h2>
            <p>
              Website enquiries open WhatsApp with no automatic online payment charged on this site.
              Our 24/7 team confirms car availability, tariff, and deposit amount before pickup.
            </p>

            <h2>2. Refundable Security Deposit</h2>
            <ul>
              <li>
                A refundable security deposit is collected upon delivery and refunded to your bank
                account or UPI after the return inspection is completed.
              </li>
              <li>
                Any verified trip adjustments (fuel difference, late return hours, tolls, or new
                damage) are itemized clearly prior to settlement.
              </li>
            </ul>

            <h2>3. Contact</h2>
            <p>
              {ADDRESS_TEXT} · Phone &amp; WhatsApp: <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
            </p>
          </article>
        )}
      </div>
    </main>
  );
};
