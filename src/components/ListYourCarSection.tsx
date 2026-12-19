import React from 'react';
import { ArrowRight, Car, CheckCircle2, IndianRupee, ShieldCheck } from 'lucide-react';

interface ListYourCarSectionProps {
  onNavigate: (path: string, hash?: string) => void;
}

export const ListYourCarSection: React.FC<ListYourCarSectionProps> = ({ onNavigate }) => {
  return (
    <section id="list-your-car" className="partner-banner-section">
      <div className="container">
        <div className="partner-banner-card">
          <div className="partner-banner-copy">
            <span className="eyebrow-pill eyebrow-gold">HOST WITH JOY RIDES</span>
            <h2 className="partner-banner-title">
              Own a Well-Maintained Car in Hyderabad? Turn It Into Monthly Income.
            </h2>
            <p className="partner-banner-sub">
              Partner your hatchback, sedan, or SUV with Joy Rides Self-Drive Rentals in Nizampet.
              Apply online in 2 minutes—share basic car details and up to 5 photos without uploading
              any ID or RC papers upfront.
            </p>
            <div className="partner-points">
              <span>
                <IndianRupee size={15} /> Transparent daily payouts
              </span>
              <span>
                <ShieldCheck size={15} /> Verified self-drive renters only
              </span>
              <span>
                <Car size={15} /> Zero ID/RC upload required online
              </span>
            </div>
          </div>

          <div className="partner-banner-cta-col">
            <a
              href="/list-your-car"
              className="partner-cta-btn"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/list-your-car');
              }}
            >
              <span>List Your Car</span>
              <ArrowRight size={18} />
            </a>
            <small className="partner-cta-note">
              <CheckCircle2 size={13} /> Our Nizampet team replies on WhatsApp
            </small>
          </div>
        </div>
      </div>
    </section>
  );
};
