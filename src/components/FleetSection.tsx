import React, { useMemo, useState } from 'react';
import { Calendar, RefreshCw } from 'lucide-react';
import {
  CarItem,
  FLEET_CARS,
  FLEET_CATEGORIES,
  FleetCategory,
  RentalPlan,
} from '../data/fleetData';
import { getBestAutoDiscountForCar } from '../lib/discountUtils';
import { getCarThumbnailUrl } from '../lib/imageCompression';
import { DiscountRow } from '../lib/supabase';

interface FleetSectionProps {
  cars?: CarItem[];
  autoDiscounts?: DiscountRow[];
  onBookCar: (
    carSlug: string,
    category: Exclude<FleetCategory, 'All Fleet'>,
    plan: RentalPlan,
    mode?: 'self' | 'driver'
  ) => void;
  onSelectCar: (slug: string, plan: RentalPlan) => void;
}

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export const FleetSection: React.FC<FleetSectionProps> = ({
  cars = FLEET_CARS,
  autoDiscounts = [],
  onBookCar,
  onSelectCar,
}) => {
  const [plan, setPlan] = useState<RentalPlan>('daily');
  const [category, setCategory] = useState<FleetCategory>('All Fleet');

  const categoryCounts = useMemo(() => {
    const counts: Record<string, number> = { 'All Fleet': cars.length };
    for (const cat of FLEET_CATEGORIES) {
      counts[cat] = cars.filter((c) => c.category === cat).length;
    }
    return counts;
  }, [cars]);

  const visibleCars = useMemo(() => {
    if (category === 'All Fleet') return cars;
    return cars.filter((car) => car.category === category);
  }, [cars, category]);

  return (
    <section id="fleet" className="fleet-section-premium">
      <div className="container">
        <div className="fleet-header">
          <h2 className="fleet-title">Unlimited-Km Daily, Weekly &amp; Monthly Fleet</h2>
          <div className="fleet-accent-bar" aria-hidden="true" />
          <p className="fleet-subtitle">
            Choose Manual or Automatic across hourly, daily, weekly, and monthly self-drive plans.
          </p>
        </div>

        <div className="fleet-plan-bar-wrap">
          <div className="fleet-plan-bar" role="tablist" aria-label="Rental plan duration">
            <button
              type="button"
              role="tab"
              aria-selected={plan === 'daily'}
              className={`fleet-plan-btn ${plan === 'daily' ? 'active' : ''}`}
              onClick={() => setPlan('daily')}
            >
              <Calendar size={15} />
              <span>Daily</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={plan === 'weekly'}
              className={`fleet-plan-btn ${plan === 'weekly' ? 'active' : ''}`}
              onClick={() => setPlan('weekly')}
            >
              <Calendar size={15} />
              <span>Weekly</span>
              <span className="plan-badge badge-weekly">7-Day</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={plan === 'monthly'}
              className={`fleet-plan-btn ${plan === 'monthly' ? 'active' : ''}`}
              onClick={() => setPlan('monthly')}
            >
              <RefreshCw size={15} />
              <span>Monthly</span>
              <span className="plan-badge badge-monthly">Deal</span>
            </button>
          </div>
        </div>

        <div className="fleet-category-pills-wrap" role="tablist" aria-label="Vehicle categories">
          {(['All Fleet', ...FLEET_CATEGORIES] as FleetCategory[]).map((cat) => (
            <button
              key={cat}
              type="button"
              role="tab"
              aria-selected={category === cat}
              className={`fleet-category-pill ${category === cat ? 'active' : ''}`}
              onClick={() => setCategory(cat)}
            >
              {cat} ({categoryCounts[cat]})
            </button>
          ))}
        </div>

        <div className="fleet-grid-rentq">
          {visibleCars.map((car) => {
            const carHref = `/cars/${car.id}`;
            const isDriverOnly = car.selfDriveAvailable === false && Boolean(car.driverAvailable);
            const handleOpenCar = (e: React.MouseEvent) => {
              e.preventDefault();
              onSelectCar(car.id, plan);
            };
            const bestDiscount = isDriverOnly
              ? null
              : getBestAutoDiscountForCar(autoDiscounts, car, plan);

            const displayPrice =
              isDriverOnly && car.driverPrices
                ? (plan === 'weekly'
                    ? car.driverPrices.weekly
                    : plan === 'monthly'
                      ? car.driverPrices.monthly
                      : car.driverPrices.daily) ?? car.driverPrices.daily
                : car.prices[plan];

            return (
              <article key={car.id} className="car-catalog-card">
                <div className="car-card-header">
                  <div className="car-card-title-row">
                    <h3 className="car-card-title">
                      <a href={carHref} className="car-card-title-link" onClick={handleOpenCar}>
                        {car.name}
                      </a>
                    </h3>
                    {bestDiscount ? (
                      <span className="car-discount-badge" title={bestDiscount.discount.title}>
                        {bestDiscount.badgeText}
                      </span>
                    ) : isDriverOnly ? (
                      <span className="car-driver-pill">With Driver</span>
                    ) : null}
                  </div>
                  <p className="car-card-category">{car.category}</p>
                </div>

                <a href={carHref} className="car-card-image-box" onClick={handleOpenCar}>
                  <img
                    src={getCarThumbnailUrl(car.image)}
                    alt={`${car.name} ${isDriverOnly ? 'with driver' : 'unlimited-km self-drive'} rental`}
                    width={600}
                    height={375}
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      if (e.currentTarget.src !== car.image) e.currentTarget.src = car.image;
                    }}
                  />
                </a>

                <p className="car-card-specs">{car.specs}</p>

                <div className="car-card-price-row">
                  <div className="car-card-price">
                    {bestDiscount ? (
                      <>
                        <s className="car-price-original">
                          {formatINR(bestDiscount.originalPrice)}
                        </s>
                        <strong>{formatINR(bestDiscount.finalPrice)}</strong>
                      </>
                    ) : (
                      <strong>{formatINR(displayPrice)}</strong>
                    )}
                    <span>{isDriverOnly ? ' / day with driver' : ' / day'}</span>
                  </div>
                  <span className="car-plan-pill">{plan.toUpperCase()} PLAN</span>
                </div>

                <div className="car-card-actions-row">
                  <a href={carHref} className="car-details-btn" onClick={handleOpenCar}>
                    View Details
                  </a>
                  <button
                    type="button"
                    className="car-book-btn"
                    onClick={() =>
                      onBookCar(
                        car.id,
                        car.category,
                        plan,
                        isDriverOnly ? 'driver' : 'self'
                      )
                    }
                  >
                    Book Now
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
