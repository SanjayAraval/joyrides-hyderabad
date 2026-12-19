import React from 'react';

interface FounderProfile {
  image: string;
  name: string;
  role?: string;
  alt: string;
}

const FOUNDERS: FounderProfile[] = [
  {
    image: '/images/founder-owner.webp',
    name: 'Abhi Naidu',
    role: 'Owner',
    alt: 'Abhi Naidu, owner of Joy Rides',
  },
  {
    image: '/images/founder-brother.webp',
    name: 'Rakesh',
    alt: 'Rakesh',
  },
];

export const FoundersSection: React.FC = () => {
  return (
    <section id="founders" className="founders-section">
      <div className="container">
        <div className="founders-header">
          <h2 className="founders-heading">Meet the Founders</h2>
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
              {founder.role ? <p className="founder-role">{founder.role}</p> : null}
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
