import React from 'react';
import { ArrowUpRight, Star, Zap } from 'lucide-react';

interface HeroSectionProps {
  onScrollTo: (hash: string) => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onScrollTo }) => {
  return (
    <section id="hero" className="hero-custom-split-section">
      <img
        src="/images/hero-emerald-split.jpg"
        alt="Joyrides self-drive sedan with emerald and champagne gold backdrop"
        className="hero-bg-image"
        {...({ fetchpriority: 'high' } as Record<string, string>)}
      />
      <div className="hero-left-scrim" aria-hidden="true" />

      <div className="container hero-content-container">
        <div className="hero-overlay-content">
          <div className="hero-rating-badge">
            <Star size={14} fill="#c89b3c" color="#c89b3c" />
            <span>4.5 Google Rating (442+ Reviews) • Open 24 Hours</span>
          </div>

          <p className="hero-eyebrow">SELF-DRIVE • UNLIMITED KILOMETERS</p>
          <h1 className="hero-title">
            Unlimited-Km Self-Drive Cars{' '}
            <span className="hero-custom-heading-accent">in Hyderabad</span>
          </h1>
          <div className="hero-accent-bar" aria-hidden="true" />

          <p className="hero-lead-copy">
            Starting from <strong>₹1,499/day</strong> with unlimited kilometers. Hourly, daily,
            weekly &amp; monthly plans from Nizampet-Miyapur Road.
          </p>

          <div className="hero-cta-row">
            <a
              href="#fleet"
              className="hero-btn-primary"
              onClick={(e) => {
                e.preventDefault();
                onScrollTo('#fleet');
              }}
            >
              <span>Explore Fleet</span>
              <ArrowUpRight size={18} strokeWidth={2.3} />
            </a>
            <a
              href="#contact"
              className="hero-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onScrollTo('#contact');
              }}
            >
              <Zap size={16} strokeWidth={2.2} />
              <span>Instant Booking</span>
            </a>
          </div>
        </div>
      </div>

      <div className="hero-mobile-features-bar" aria-label="Quick Highlights">
        <a
          href="#fleet"
          className="hero-mobile-feature"
          onClick={(e) => {
            e.preventDefault();
            onScrollTo('#fleet');
          }}
        >
          <span>From ₹1,499</span>
          <strong>Unlimited Kms</strong>
        </a>
        <div className="hero-mobile-divider" aria-hidden="true" />
        <a
          href="#contact"
          className="hero-mobile-feature"
          onClick={(e) => {
            e.preventDefault();
            onScrollTo('#contact');
          }}
        >
          <span>Nizampet Hub</span>
          <strong>Open 24 Hrs</strong>
        </a>
        <div className="hero-mobile-divider" aria-hidden="true" />
        <a
          href="#about"
          className="hero-mobile-feature"
          onClick={(e) => {
            e.preventDefault();
            onScrollTo('#about');
          }}
        >
          <span>Rated 4.5★</span>
          <strong>442+ Reviews</strong>
        </a>
      </div>
    </section>
  );
};
