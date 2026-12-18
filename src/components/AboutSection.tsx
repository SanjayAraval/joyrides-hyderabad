import React from 'react';
import { Clock, ShieldCheck } from 'lucide-react';

interface AboutSectionProps {
  onScrollTo: (hash: string) => void;
}

export const AboutSection: React.FC<AboutSectionProps> = ({ onScrollTo }) => {
  return (
    <section id="about" className="section-padding about-modern-section">
      <div className="container about-modern-grid">
        <div className="about-visual-col">
          <span className="about-watermark" aria-hidden="true">
            JOYRIDES
          </span>
          <div className="about-main-photo-wrap">
            <img
              src="/images/service-handover-emerald.jpg"
              alt="Joyrides executive handing keys to self-drive customer in Hyderabad"
              className="about-main-photo"
              loading="lazy"
            />
          </div>
          <div className="about-inset-photo-wrap">
            <img
              src="/images/customer-delivery-5.webp"
              alt="Well-maintained Mahindra Thar self-drive SUV ready for handover"
              className="about-inset-photo"
              loading="lazy"
            />
          </div>
          <div className="about-modern-badge">
            <span className="about-badge-stripe" aria-hidden="true" />
            <span>Unlimited Kilometers • Open 24 Hours in Nizampet</span>
          </div>
        </div>

        <div className="about-content-col">
          <div className="about-tagline-row">
            <span className="about-tagline-line" aria-hidden="true" />
            <span className="about-tagline-text">About Joyrides</span>
          </div>

          <h2 className="about-heading">Nizampet&apos;s 24-hour unlimited-km rental hub.</h2>

          <p className="about-lead">
            Located on Nizampet-Miyapur Road opposite Sai Bhaskar Arcade, Joyrides delivers new,
            well-maintained self-drive cars on hourly, daily, weekly, and monthly plans with genuine
            pricing and zero kilometer caps.
          </p>

          <div className="about-features-list">
            <div className="about-feature-row">
              <div className="about-icon-box" aria-hidden="true">
                <Clock size={24} strokeWidth={2} />
              </div>
              <div>
                <h3 className="about-feature-title">Open 24 Hours, 7 Days</h3>
                <p className="about-feature-desc">
                  Round-the-clock pickup, delivery &amp; customer support across Nizampet, Miyapur,
                  Kukatpally &amp; Hyderabad.
                </p>
              </div>
            </div>

            <div className="about-feature-row">
              <div className="about-icon-box" aria-hidden="true">
                <ShieldCheck size={24} strokeWidth={2} />
              </div>
              <div>
                <h3 className="about-feature-title">Upfront Tariffs &amp; Joint Check</h3>
                <p className="about-feature-desc">
                  Unlimited-km packages starting at ₹1,499 with transparent deposit terms and a
                  joint pre-drive photo checklist.
                </p>
              </div>
            </div>
          </div>

          <a
            href="#fleet"
            className="about-cta-btn"
            onClick={(e) => {
              e.preventDefault();
              onScrollTo('#fleet');
            }}
          >
            EXPLORE UNLIMITED FLEET
          </a>
        </div>
      </div>
    </section>
  );
};
