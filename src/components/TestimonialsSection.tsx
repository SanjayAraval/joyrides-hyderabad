import React, { useRef } from 'react';
import { ChevronLeft, ChevronRight, Star } from 'lucide-react';
import { TESTIMONIALS } from '../data/fleetData';

export const TestimonialsSection: React.FC = () => {
  const trackRef = useRef<HTMLDivElement | null>(null);

  const scrollTrack = (direction: 'prev' | 'next') => {
    const el = trackRef.current;
    if (!el) return;
    const step = 410;
    el.scrollBy({
      left: direction === 'next' ? step : -step,
      behavior: 'smooth',
    });
  };

  return (
    <section id="testimonials" className="testimonials-section-warm">
      <div className="container">
        <div className="reviews-header">
          <span className="reviews-pill">4.5 ★ ON GOOGLE (442+ REVIEWS)</span>
          <h2 className="reviews-heading">
            What Our Customers <span className="reviews-title-accent">Say</span>
          </h2>
          <p className="reviews-subtitle">
            Reviews from Hyderabad travelers who booked unlimited-kilometer self-drive cars from
            our Nizampet hub.
          </p>
        </div>

        <div className="reviews-carousel-outer">
          <button
            type="button"
            className="reviews-nav-btn prev"
            aria-label="Previous review"
            onClick={() => scrollTrack('prev')}
          >
            <ChevronLeft size={20} />
          </button>

          <div ref={trackRef} className="reviews-track">
            {TESTIMONIALS.map((item) => (
              <article key={item.name} className="review-card">
                <div className="review-stars" aria-label="5 out of 5 stars">
                  {Array.from({ length: 5 }).map((_, idx) => (
                    <Star key={idx} size={16} fill="#c89b3c" color="#c89b3c" />
                  ))}
                </div>
                <p className="review-quote">“{item.quote}”</p>
                <div className="review-divider" />
                <div className="review-author">
                  <strong>{item.name}</strong>
                  <span>{item.meta}</span>
                </div>
              </article>
            ))}
          </div>

          <button
            type="button"
            className="reviews-nav-btn next"
            aria-label="Next review"
            onClick={() => scrollTrack('next')}
          >
            <ChevronRight size={20} />
          </button>
        </div>
      </div>
    </section>
  );
};
