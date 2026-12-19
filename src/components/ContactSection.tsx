import React from 'react';
import { Calendar, Clock, ExternalLink, MapPin, Phone } from 'lucide-react';
import {
  ADDRESS_TEXT,
  DIRECTIONS_URL,
  MAP_EMBED_URL,
  PHONE_DISPLAY,
  PHONE_HREF,
} from '../data/fleetData';

interface ContactSectionProps {
  onNavigate: (path: string) => void;
}

export const ContactSection: React.FC<ContactSectionProps> = ({ onNavigate }) => {
  return (
    <section id="contact" className="fast-booking-section">
      <div className="container">
        <div className="contact-short-grid">
          <div className="contact-short-card">
            <div className="contact-pin-label">
              <MapPin size={14} />
              <span>Nizampet Hub • Open 24 Hours</span>
            </div>
            <h2 className="contact-heading">Find Us in Nizampet &amp; Book Instantly</h2>

            <div className="contact-short-details">
              <div className="contact-detail-row">
                <MapPin size={18} className="contact-detail-icon" />
                <div>
                  <strong>Pickup Hub Address</strong>
                  <p>{ADDRESS_TEXT}</p>
                </div>
              </div>

              <div className="contact-detail-row">
                <Phone size={18} className="contact-detail-icon" />
                <div>
                  <strong>24/7 Booking Desk</strong>
                  <p>
                    <a href={PHONE_HREF} className="contact-phone-link">
                      {PHONE_DISPLAY}
                    </a>
                  </p>
                </div>
              </div>

              <div className="contact-detail-row">
                <Clock size={18} className="contact-detail-icon" />
                <div>
                  <strong>Operating Hours</strong>
                  <p>Open 24 Hours — Midnight pickup &amp; doorstep delivery available</p>
                </div>
              </div>
            </div>

            <div className="contact-short-actions">
              <a
                href="/book"
                className="fb-submit-btn contact-book-btn"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/book');
                }}
              >
                <Calendar size={18} color="#082920" />
                <span>Book Now</span>
              </a>

              <a
                href={DIRECTIONS_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="contact-directions-link"
              >
                <span>Open in Google Maps</span>
                <ExternalLink size={14} />
              </a>
            </div>
          </div>

          <div className="fast-booking-map-card">
            <iframe
              title="Joy Rides Self Drive Car Rentals Nizampet Map"
              src={MAP_EMBED_URL}
              loading="lazy"
              referrerPolicy="no-referrer-when-downgrade"
              allowFullScreen
            />
          </div>
        </div>
      </div>
    </section>
  );
};
