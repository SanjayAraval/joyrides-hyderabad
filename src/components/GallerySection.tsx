import React from 'react';
import { GALLERY_ITEMS } from '../data/fleetData';

export const GallerySection: React.FC = () => {
  return (
    <section id="gallery" className="photo-gallery-section">
      <div className="container">
        <div className="gallery-header">
          <div className="section-eyebrow-dot centered">
            <span className="dot" aria-hidden="true" />
            <span>From Our Gallery</span>
          </div>
          <h2 className="gallery-heading">
            See Our Fleet <span className="gallery-accent">In Action</span>
          </h2>
          <p className="gallery-subtitle">
            Real 24/7 customer handovers across Nizampet, Miyapur, and Hyderabad — clean cars ready
            for unlimited miles.
          </p>
          <div className="gallery-divider" aria-hidden="true" />
        </div>

        <div className="gallery-masonry">
          {GALLERY_ITEMS.map((item) => (
            <div key={item.image} className={`gallery-masonry-item ${item.sizeClass}`}>
              <img src={item.image} alt={item.alt} loading="lazy" />
            </div>
          ))}
        </div>
      </div>
    </section>
  );
};
