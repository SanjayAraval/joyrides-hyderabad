import React, { useState } from 'react';
import { ChevronDown, HelpCircle } from 'lucide-react';
import { FAQ_ITEMS } from '../data/fleetData';

export const FaqSection: React.FC = () => {
  const [openIndex, setOpenIndex] = useState<number>(0);

  return (
    <section id="faq" className="section-padding bg-white">
      <div className="container faq-modern-split-grid">
        <div className="faq-left-sticky">
          <span className="faq-badge">
            <HelpCircle size={14} />
            <span>Frequently asked questions</span>
          </span>
          <h2 className="faq-heading">
            Frequently asked <span className="faq-title-accent">questions</span>
          </h2>
          <p className="faq-subtext">
            Everything you need to know about unlimited-kilometer pricing, KYC verification,
            24-hour Nizampet pickups, and refundable deposits.
          </p>
        </div>

        <div className="faq-accordion-stack">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question} className={`faq-item ${isOpen ? 'open' : ''}`}>
                <button
                  type="button"
                  className="faq-trigger"
                  aria-expanded={isOpen}
                  onClick={() => setOpenIndex(isOpen ? -1 : idx)}
                >
                  <span className="faq-question">{item.question}</span>
                  <span className="faq-chevron-circle" aria-hidden="true">
                    <ChevronDown size={18} />
                  </span>
                </button>
                {isOpen && <p className="faq-answer">{item.answer}</p>}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
};
