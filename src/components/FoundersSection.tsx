import React from 'react';

interface FounderProfile {
  image: string;
  name: string;
  role: string;
  alt: string;
}

const FOUNDERS: FounderProfile[] = [
  {
    image: '/images/founder-owner.webp',
    name: 'Founder & Owner',
    role: 'Managing Director — Joyrides Hyderabad',
    alt: 'Joyrides Hyderabad Founder & Owner portrait',
  },
  {
    image: '/images/founder-brother.webp',
    name: 'Co-Founder',
    role: 'Fleet & 24/7 Operations Lead',
    alt: 'Joyrides Hyderabad Co-Founder portrait',
  },
];

export const FoundersSection: React.FC = () => {
  return (
    <section id="founders" className="founders-section">
      <div className="container">
        <div className="founders-header">
          <div className="section-eyebrow-dot">
            <span className="dot" aria-hidden="true" />
            <span>Our Leadership</span>
          </div>
          <h2 className="founders-heading">Meet the Founders</h2>
          <p className="founders-subtitle">
            Hands-on local leadership committed to clean vehicles, honest pricing, and 24/7
            customer care from our Nizampet-Miyapur Road hub.
          </p>
        </div>

        <div className="founders-grid">
          {FOUNDERS.map((founder) => (
            <article key={founder.image} className="founder-card">
              <div className="founder-avatar-ring">
                <img
                  src={founder.image}
                  alt={founder.alt}
                  width={160}
                  height={160}
                  loading="lazy"
                />
              </div>
              <h3 className="founder-name">{founder.name}</h3>
              <p className="founder-role">{founder.role}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
