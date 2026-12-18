import React, { lazy, Suspense, useCallback, useEffect, useState } from 'react';
import { AboutSection } from './components/AboutSection';
import {
  ContactSection,
  mapCategoryToSelect,
  mapPlanToDuration,
  PrefillBooking,
} from './components/ContactSection';
import { FaqSection } from './components/FaqSection';
import { FleetSection } from './components/FleetSection';
import { FloatingWhatsApp } from './components/FloatingWhatsApp';
import { Footer } from './components/Footer';
import { GallerySection } from './components/GallerySection';
import { HeroSection } from './components/HeroSection';
import { HowItWorksSection } from './components/HowItWorksSection';
import { ListYourCarSection } from './components/ListYourCarSection';
import { Navbar } from './components/Navbar';
import { ServicesSection } from './components/ServicesSection';
import { TestimonialsSection } from './components/TestimonialsSection';
import { CarItem, FLEET_CARS, FleetCategory, RentalPlan } from './data/fleetData';
import { DiscountRow } from './lib/supabase';
import { getActiveAutoDiscounts, getCarBySlug, getCars } from './lib/supabaseQueries';
import type { LegalRoute } from './pages/LegalPage';

const AdminPage = lazy(() => import('./pages/AdminPage').then((m) => ({ default: m.AdminPage })));
const CarDetailPage = lazy(() =>
  import('./pages/CarDetailPage').then((m) => ({ default: m.CarDetailPage }))
);
const LegalPage = lazy(() => import('./pages/LegalPage').then((m) => ({ default: m.LegalPage })));
const ListYourCarPage = lazy(() =>
  import('./pages/ListYourCarPage').then((m) => ({ default: m.ListYourCarPage }))
);
const UnsubscribePage = lazy(() =>
  import('./pages/UnsubscribePage').then((m) => ({ default: m.UnsubscribePage }))
);
const WhatsappOffersPage = lazy(() =>
  import('./pages/WhatsappOffersPage').then((m) => ({ default: m.WhatsappOffersPage }))
);

const LEGAL_ROUTES: LegalRoute[] = ['/privacy', '/terms', '/refund-policy'];
const HOME_TITLE = 'Joyrides Self-Drive Car Rentals | Unlimited Kilometers in Hyderabad';

const isLegalRoute = (path: string): path is LegalRoute =>
  LEGAL_ROUTES.includes(path as LegalRoute);

const isAdminRoute = (path: string): boolean =>
  /^\/admin(?:\/(discounts|offers|applications|contacts))?\/?$/.test(path);

const isListYourCarRoute = (path: string): boolean => /^\/list-your-car\/?$/.test(path);
const isWhatsappOffersRoute = (path: string): boolean => /^\/whatsapp-offers\/?$/.test(path);
const isUnsubscribeRoute = (path: string): boolean => /^\/unsubscribe\/?$/.test(path);

const extractCarSlug = (path: string): string | null => {
  const match = path.match(/^\/cars\/([^/]+)\/?$/);
  return match ? decodeURIComponent(match[1]) : null;
};

export function App() {
  const [pathname, setPathname] = useState<string>(() => window.location.pathname || '/');
  const [prefill, setPrefill] = useState<PrefillBooking | null>(null);
  const [carDetailPlan, setCarDetailPlan] = useState<RentalPlan>('daily');
  const [fleetCars, setFleetCars] = useState<CarItem[]>(FLEET_CARS);
  const [autoDiscounts, setAutoDiscounts] = useState<DiscountRow[]>([]);
  const [detailState, setDetailState] = useState<{
    slug: string | null;
    resolved: boolean;
    car: CarItem | undefined;
  }>({ slug: null, resolved: false, car: undefined });

  const refreshCars = useCallback(() => {
    void Promise.all([getCars(), getActiveAutoDiscounts()]).then(([cars, discounts]) => {
      setFleetCars(cars);
      setAutoDiscounts(discounts);
    });
  }, []);

  useEffect(() => {
    let cancelled = false;
    void Promise.all([getCars(), getActiveAutoDiscounts()]).then(([cars, discounts]) => {
      if (!cancelled) {
        setFleetCars(cars);
        setAutoDiscounts(discounts);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setPathname(window.location.pathname || '/');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    if (
      !extractCarSlug(pathname) &&
      !isAdminRoute(pathname) &&
      !isListYourCarRoute(pathname) &&
      !isWhatsappOffersRoute(pathname) &&
      !isUnsubscribeRoute(pathname)
    ) {
      document.title = HOME_TITLE;
    }
  }, [pathname]);

  const scrollToHash = useCallback((hash: string) => {
    const id = hash.replace(/^#/, '');
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, []);

  const navigate = useCallback(
    (path: string, hash?: string) => {
      const normalized = path || '/';
      if (normalized !== pathname) {
        window.history.pushState({}, '', hash ? `${normalized}${hash}` : normalized);
        setPathname(normalized);
        if (hash) {
          setTimeout(() => scrollToHash(hash), 80);
        } else {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        }
      } else if (hash) {
        window.history.replaceState({}, '', `${normalized}${hash}`);
        scrollToHash(hash);
      } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [pathname, scrollToHash]
  );

  const handleBookCar = useCallback(
    (carName: string, category: Exclude<FleetCategory, 'All Fleet'>, plan: RentalPlan) => {
      setPrefill({
        carName,
        carType: mapCategoryToSelect(category),
        duration: mapPlanToDuration(plan),
      });
      navigate('/', '#contact');
    },
    [navigate]
  );

  const handleSelectCar = useCallback(
    (slug: string, plan: RentalPlan) => {
      setCarDetailPlan(plan);
      navigate(`/cars/${slug}`);
    },
    [navigate]
  );

  const onLegalPage = isLegalRoute(pathname);
  const onAdminPage = isAdminRoute(pathname);
  const onListYourCarPage = isListYourCarRoute(pathname);
  const onWhatsappOffersPage = isWhatsappOffersRoute(pathname);
  const onUnsubscribePage = isUnsubscribeRoute(pathname);
  const carSlug = extractCarSlug(pathname);
  const onCarDetailPage = carSlug !== null;

  useEffect(() => {
    if (!carSlug) {
      setDetailState({ slug: null, resolved: false, car: undefined });
      return;
    }
    let cancelled = false;
    setDetailState({
      slug: carSlug,
      resolved: false,
      car: fleetCars.find((c) => c.id === carSlug),
    });
    void getCarBySlug(carSlug).then((car) => {
      if (!cancelled) {
        setDetailState({ slug: carSlug, resolved: true, car });
      }
    });
    return () => {
      cancelled = true;
    };
  }, [carSlug, fleetCars]);

  const activeCar =
    carSlug && detailState.slug === carSlug && detailState.resolved
      ? detailState.car
      : carSlug
        ? fleetCars.find((c) => c.id === carSlug)
        : undefined;

  return (
    <div className="app-shell">
      <Navbar
        isHome={
          !onLegalPage &&
          !onCarDetailPage &&
          !onAdminPage &&
          !onListYourCarPage &&
          !onWhatsappOffersPage &&
          !onUnsubscribePage
        }
        onNavigate={navigate}
      />

      <Suspense fallback={<main className="legal-page-main" />}>
        {onAdminPage ? (
          <AdminPage onNavigate={navigate} onCarsMutated={refreshCars} />
        ) : onLegalPage ? (
          <LegalPage route={pathname} onNavigate={navigate} />
        ) : onListYourCarPage ? (
          <ListYourCarPage onNavigate={navigate} />
        ) : onWhatsappOffersPage ? (
          <WhatsappOffersPage onNavigate={navigate} />
        ) : onUnsubscribePage ? (
          <UnsubscribePage onNavigate={navigate} />
        ) : onCarDetailPage ? (
          <CarDetailPage
            car={activeCar}
            cars={fleetCars}
            autoDiscounts={autoDiscounts}
            initialPlan={carDetailPlan}
            onNavigate={navigate}
            onBookCar={handleBookCar}
          />
        ) : (
          <main>
            <HeroSection onScrollTo={scrollToHash} />
            <AboutSection onScrollTo={scrollToHash} />
            <ServicesSection />
            <FleetSection
              cars={fleetCars}
              autoDiscounts={autoDiscounts}
              onBookCar={handleBookCar}
              onSelectCar={handleSelectCar}
            />
            <HowItWorksSection />
            <TestimonialsSection />
            <GallerySection />
            <ListYourCarSection onNavigate={navigate} />
            <FaqSection />
            <ContactSection
              prefill={prefill}
              cars={fleetCars}
              autoDiscounts={autoDiscounts}
              onNavigate={(path) => navigate(path)}
            />
          </main>
        )}
      </Suspense>

      <Footer onNavigate={navigate} />
      {!onAdminPage && <FloatingWhatsApp />}
    </div>
  );
}

export default App;
