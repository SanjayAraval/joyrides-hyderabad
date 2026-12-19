import React from 'react';
import { ArrowRight, MessageCircle } from 'lucide-react';
import { WHATSAPP_NUMBER } from '../data/fleetData';

interface ServicesSectionProps {
  onNavigate: (path: string, hash?: string) => void;
}

export const ServicesSection: React.FC<ServicesSectionProps> = ({ onNavigate }) => {
  const driverWa = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Hello Joy Rides Hyderabad, I would like to enquire about a car with a professional driver for city, airport, outstation, or wedding travel.'
  )}`;

  return (
    <section id="services" className="section-padding bg-warm">
      <div className="container svc-container">
        <div className="svc-header">
          <div className="section-eyebrow-dot">
            <span className="dot" aria-hidden="true" />
            <span>Our Services</span>
          </div>
          <h2 className="svc-heading">Flexible Self-Drive &amp; Chauffeur Options In Hyderabad</h2>
        </div>

        <div className="svc-ref-grid">
          <article className="svc-card svc-card-primary">
            <div className="svc-card-media">
              <img
                src="/images/service-handover-emerald.jpg"
                alt="Unlimited kilometer self-drive key handover at Joy Rides Hyderabad"
                loading="lazy"
              />
            </div>
            <div className="svc-card-body">
              <h3>Unlimited-Km Self-Drive</h3>
              <p>
                Drive across Hyderabad or outstation without worrying about odometer limits.
                Well-maintained Manual &amp; Automatic cars on daily, weekly, and monthly plans.
              </p>
              <a
                href="/book?mode=self"
                className="svc-btn-white"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/book?mode=self');
                }}
              >
                <span>BOOK NOW</span>
                <ArrowRight size={15} />
              </a>
            </div>
          </article>

          <article className="svc-card svc-card-light">
            <div className="svc-card-media">
              <img
                src="/images/customer-delivery-6.webp"
                alt="24-hour hub pickup and doorstep delivery in Nizampet Hyderabad"
                loading="lazy"
              />
            </div>
            <div className="svc-card-body">
              <h3>24/7 Hub Pickup &amp; Delivery</h3>
              <p>
                Pick up anytime from our Mayuri Nagar / Nizampet-Miyapur Road hub or request
                doorstep delivery with fast KYC and clear return terms.
              </p>
              <a
                href="/book?mode=self"
                className="svc-link-dark"
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate('/book?mode=self');
                }}
              >
                <span>BOOK NOW</span>
                <ArrowRight size={15} />
              </a>
            </div>
          </article>

          <article className="svc-card svc-card-light">
            <div className="svc-card-media">
              <img
                src="/images/hero-emerald-split.jpg"
                alt="Chauffeur-driven car rental with professional driver in Hyderabad"
                loading="lazy"
              />
            </div>
            <div className="svc-card-body">
              <h3>Cars with Driver</h3>
              <p>
                Hire verified, uniformed professional drivers for Hyderabad city travel, RGIA
                airport transfers, weekend outstation trips, and wedding guest hospitality.
              </p>
              <div className="svc-card-actions-pair">
                <a
                  href="/book?mode=driver"
                  className="svc-link-dark"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('/book?mode=driver');
                  }}
                >
                  <span>BOOK NOW</span>
                  <ArrowRight size={15} />
                </a>
                <a
                  href={driverWa}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="svc-wa-link"
                >
                  <MessageCircle size={14} />
                  <span>WhatsApp Enquiry</span>
                </a>
              </div>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
