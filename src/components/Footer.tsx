import React from 'react';
import { ChevronRight, Clock, MapPin, Phone } from 'lucide-react';
import { ADDRESS_TEXT, DIRECTIONS_URL, PHONE_DISPLAY, PHONE_HREF } from '../data/fleetData';
import { BrandLogo } from './BrandLogo';

interface FooterProps {
  onNavigate: (path: string, hash?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const handleSection = (e: React.MouseEvent, hash: string) => {
    e.preventDefault();
    onNavigate('/', hash);
  };

  const handleRoute = (e: React.MouseEvent, path: string) => {
    e.preventDefault();
    onNavigate(path);
  };

  return (
    <footer className="footer-rentq">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand-col">
            <a
              href="#hero"
              className="brand-block footer-brand-link"
              onClick={(e) => handleSection(e, '#hero')}
            >
              <BrandLogo idSuffix="footer" />
              <div className="brand-text">
                <span className="brand-title">Joyrides</span>
                <span className="brand-tagline footer-tagline">UNLIMITED KMS • HYDERABAD</span>
              </div>
            </a>
            <p className="footer-bio">
              Joyrides Self-Drive Car Rentals in Nizampet, Hyderabad. Hourly, daily (from ₹1,499),
              weekly, and monthly plans with unlimited kilometers and 24-hour pickup.
            </p>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">Quick Links</h3>
            <ul className="footer-links">
              <li>
                <a href="#hero" onClick={(e) => handleSection(e, '#hero')}>
                  <ChevronRight size={14} className="footer-chevron" /> Home
                </a>
              </li>
              <li>
                <a href="#about" onClick={(e) => handleSection(e, '#about')}>
                  <ChevronRight size={14} className="footer-chevron" /> About Us
                </a>
              </li>
              <li>
                <a href="#services" onClick={(e) => handleSection(e, '#services')}>
                  <ChevronRight size={14} className="footer-chevron" /> Services
                </a>
              </li>
              <li>
                <a href="#fleet" onClick={(e) => handleSection(e, '#fleet')}>
                  <ChevronRight size={14} className="footer-chevron" /> Our Fleet
                </a>
              </li>
              <li>
                <a href="#how-it-works" onClick={(e) => handleSection(e, '#how-it-works')}>
                  <ChevronRight size={14} className="footer-chevron" /> How It Works
                </a>
              </li>
              <li>
                <a href="#gallery" onClick={(e) => handleSection(e, '#gallery')}>
                  <ChevronRight size={14} className="footer-chevron" /> Photo Gallery
                </a>
              </li>
              <li>
                <a href="/list-your-car" onClick={(e) => handleRoute(e, '/list-your-car')}>
                  <ChevronRight size={14} className="footer-chevron" /> List Your Car
                </a>
              </li>
              <li>
                <a href="#contact" onClick={(e) => handleSection(e, '#contact')}>
                  <ChevronRight size={14} className="footer-chevron" /> Contact Us
                </a>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">Services &amp; Policies</h3>
            <ul className="footer-links">
              <li>
                <a href="#fleet" onClick={(e) => handleSection(e, '#fleet')}>
                  <ChevronRight size={14} className="footer-chevron" /> Unlimited-Km Rentals
                </a>
              </li>
              <li>
                <a href="#services" onClick={(e) => handleSection(e, '#services')}>
                  <ChevronRight size={14} className="footer-chevron" /> 24/7 Nizampet Pickup
                </a>
              </li>
              <li>
                <a href="#fleet" onClick={(e) => handleSection(e, '#fleet')}>
                  <ChevronRight size={14} className="footer-chevron" /> Weekly &amp; Monthly Leasing
                </a>
              </li>
              <li>
                <a href="/privacy" onClick={(e) => handleRoute(e, '/privacy')}>
                  <ChevronRight size={14} className="footer-chevron" /> Privacy Policy
                </a>
              </li>
              <li>
                <a href="/terms" onClick={(e) => handleRoute(e, '/terms')}>
                  <ChevronRight size={14} className="footer-chevron" /> Terms &amp; Conditions
                </a>
              </li>
              <li>
                <a href="/refund-policy" onClick={(e) => handleRoute(e, '/refund-policy')}>
                  <ChevronRight size={14} className="footer-chevron" /> Deposit &amp; Refund Policy
                </a>
              </li>
              <li>
                <a href="/whatsapp-offers" onClick={(e) => handleRoute(e, '/whatsapp-offers')}>
                  <ChevronRight size={14} className="footer-chevron" /> WhatsApp Offers
                </a>
              </li>
              <li>
                <a href="/unsubscribe" onClick={(e) => handleRoute(e, '/unsubscribe')}>
                  <ChevronRight size={14} className="footer-chevron" /> Unsubscribe
                </a>
              </li>
            </ul>
          </div>

          <div className="footer-col">
            <h3 className="footer-heading">Contact Us</h3>
            <ul className="footer-contact-list">
              <li>
                <Phone size={16} className="footer-contact-icon" />
                <a href={PHONE_HREF}>{PHONE_DISPLAY}</a>
              </li>
              <li>
                <Clock size={16} className="footer-contact-icon" />
                <span>Open 24 Hours (Daily Pickup &amp; Support)</span>
              </li>
              <li>
                <MapPin size={16} className="footer-contact-icon" />
                <a href={DIRECTIONS_URL} target="_blank" rel="noopener noreferrer">
                  {ADDRESS_TEXT}
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <p>© 2026 Joyrides Self-Drive Car Rentals Hyderabad. All rights reserved.</p>
          <p className="footer-rating-note">4.5 ★ Google Rating (442+ Reviews) · Nizampet, Hyderabad</p>
        </div>
      </div>
    </footer>
  );
};
