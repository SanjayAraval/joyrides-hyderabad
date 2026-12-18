import React from 'react';
import { CalendarClock, Car, KeyRound, ShieldCheck, Wallet } from 'lucide-react';
import { HOW_IT_WORKS_STEPS, HowStep } from '../data/fleetData';

const StepIcon: React.FC<{ iconKey: HowStep['iconKey'] }> = ({ iconKey }) => {
  switch (iconKey) {
    case 'car':
      return <Car size={34} strokeWidth={1.9} />;
    case 'calendar':
      return <CalendarClock size={34} strokeWidth={1.9} />;
    case 'shield':
      return <ShieldCheck size={34} strokeWidth={1.9} />;
    case 'wallet':
      return <Wallet size={34} strokeWidth={1.9} />;
    case 'key':
      return <KeyRound size={34} strokeWidth={1.9} />;
  }
};

export const HowItWorksSection: React.FC = () => {
  return (
    <section id="how-it-works" className="section-padding bg-white">
      <div className="container">
        <div className="hiw-header">
          <div className="section-eyebrow-dot centered">
            <span className="dot" aria-hidden="true" />
            <span>How It Works</span>
          </div>
          <h2 className="hiw-heading">Simple 24/7 booking with clear unlimited-km pricing</h2>
        </div>

        <div className="how-it-works-grid">
          {HOW_IT_WORKS_STEPS.map((item) => (
            <article key={item.step} className="hiw-card">
              <div className="hiw-icon-emblem" aria-hidden="true">
                <StepIcon iconKey={item.iconKey} />
              </div>
              <span className="hiw-step-pill">{item.step}</span>
              <h3 className="hiw-title">{item.title}</h3>
              <p className="hiw-desc">{item.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
};
