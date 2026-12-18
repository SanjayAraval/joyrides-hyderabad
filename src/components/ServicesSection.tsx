import React from 'react';
import { ArrowRight } from 'lucide-react';
import { WHATSAPP_NUMBER } from '../data/fleetData';

export const ServicesSection: React.FC = () => {
  const unlimitedWa = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Hello Joyrides Hyderabad, I would like to book an Unlimited Kilometers self-drive car.'
  )}`;
  const hubWa = `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(
    'Hello Joyrides Hyderabad, I would like to schedule a 24/7 pickup from your Nizampet hub.'
  )}`;

  return (
    <section id="services" className="section-padding bg-warm">
      <div className="container svc-container">
        <div className="svc-header">
          <div className="section-eyebrow-dot">
            <span className="dot" aria-hidden="true" />
            <span>Our Services</span>
          </div>
          <h2 className="svc-heading">Flexible Self-Drive Options In Hyderabad</h2>
        </div>

        <div className="svc-ref-grid">
          <article className="svc-card svc-card-primary">
            <div className="svc-card-media">
              <img
                src="/images/service-handover-emerald.jpg"
                alt="Unlimited kilometer self-drive key handover at Joyrides Hyderabad"
                loading="lazy"
              />
            </div>
            <div className="svc-card-body">
              <h3>Unlimited-Km Self-Drive</h3>
              <p>
                Drive across Hyderabad or outstation without worrying about odometer limits.
                Well-maintained Manual &amp; Automatic cars starting from ₹1,499/day.
              </p>
              <a
                href={unlimitedWa}
                target="_blank"
                rel="noopener noreferrer"
                className="svc-btn-white"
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
                href={hubWa}
                target="_blank"
                rel="noopener noreferrer"
                className="svc-link-dark"
              >
                <span>BOOK NOW</span>
                <ArrowRight size={15} />
              </a>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
};
