import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Edit3,
  ExternalLink,
  Lock,
  LogOut,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { AdminCarPhotoUploader } from '../components/AdminCarPhotoUploader';
import { AdminContactsPanel } from '../components/AdminContactsPanel';
import { AdminDiscountsPanel } from '../components/AdminDiscountsPanel';
import { AdminOffersPanel } from '../components/AdminOffersPanel';
import { AdminOwnerApplicationsPanel } from '../components/AdminOwnerApplicationsPanel';
import { BrandLogo } from '../components/BrandLogo';
import { FLEET_CATEGORIES } from '../data/fleetData';
import {
  AdminCarRecord,
  deleteAdminCar,
  fetchAdminCars,
  fetchOptOutRequestedCount,
  fetchPendingApplicationsCount,
  fetchPendingOffersCount,
  isAdminSession,
  isSessionError,
  saveAdminCar,
  slugifyCarName,
  toggleCarAvailability,
} from '../lib/adminQueries';
import { CarFaqJson, isSupabaseConfigured, supabase } from '../lib/supabase';

interface AdminPageProps {
  onNavigate: (path: string, hash?: string) => void;
  onCarsMutated: () => void;
}

interface CarFormState {
  existingId?: string;
  name: string;
  slug: string;
  slugEditedManually: boolean;
  category: string;
  tagline: string;
  seats: string;
  transmission: string;
  fuel_type: string;
  mileage: string;
  kilometer_limit: string;
  pickup: string;
  hourly_rate: string;
  price_daily: string;
  price_weekly: string;
  price_monthly: string;
  min_price_daily: string;
  available: boolean;
  self_drive_available: boolean;
  driver_available: boolean;
  driver_price_daily: string;
  driver_price_weekly: string;
  driver_price_monthly: string;
  sort_order: string;
  image_url: string;
  gallery_urls: string[];
  included: string[];
  faqs: CarFaqJson[];
}

const DEFAULT_INCLUDED = [
  'Unlimited Kilometers included across Hyderabad & outstation',
  '24/7 pickup & return at our Nizampet-Miyapur Road hub',
  'Comprehensive insurance, valid RC, and active PUC',
  'FASTag windshield tag ready for highway tolls',
  'Joint walkaround photo & fuel-gauge inspection at handover',
  'Sanitized interior, spare tyre, and 24/7 breakdown assistance',
];

const emptyFormState = (nextSortOrder: number): CarFormState => ({
  name: '',
  slug: '',
  slugEditedManually: false,
  category: FLEET_CATEGORIES[0],
  tagline: '',
  seats: '5',
  transmission: 'Manual & Automatic',
  fuel_type: 'Petrol',
  mileage: '20 km/l',
  kilometer_limit: 'Unlimited Kms',
  pickup: '24/7 Nizampet Hub / Doorstep',
  hourly_rate: '149',
  price_daily: '1999',
  price_weekly: '1699',
  price_monthly: '1399',
  min_price_daily: '1700',
  available: true,
  self_drive_available: true,
  driver_available: false,
  driver_price_daily: '',
  driver_price_weekly: '',
  driver_price_monthly: '',
  sort_order: String(nextSortOrder),
  image_url: '',
  gallery_urls: [],
  included: [...DEFAULT_INCLUDED],
  faqs: [
    {
      question: 'Does this car include unlimited kilometers?',
      answer: 'Yes. Daily, weekly, and monthly self-drive plans include unlimited kilometers.',
    },
  ],
});

const formStateFromCar = (car: AdminCarRecord): CarFormState => ({
  existingId: car.id,
  name: car.name,
  slug: car.slug,
  slugEditedManually: true,
  category: car.category,
  tagline: car.tagline,
  seats: String(car.seats),
  transmission: car.transmission || car.gearbox,
  fuel_type: car.fuel_type || car.fuel,
  mileage: car.mileage,
  kilometer_limit: car.kilometer_limit,
  pickup: car.pickup,
  hourly_rate: String(car.hourly_rate),
  price_daily: String(car.price_daily),
  price_weekly: String(car.price_weekly),
  price_monthly: String(car.price_monthly),
  min_price_daily: String(car.min_price_daily),
  available: car.available,
  self_drive_available: car.self_drive_available ?? true,
  driver_available: car.driver_available ?? false,
  driver_price_daily: car.driver_price_daily ? String(car.driver_price_daily) : '',
  driver_price_weekly: car.driver_price_weekly ? String(car.driver_price_weekly) : '',
  driver_price_monthly: car.driver_price_monthly ? String(car.driver_price_monthly) : '',
  sort_order: String(car.sort_order),
  image_url: car.image_url,
  gallery_urls: [...(car.gallery_urls ?? [])],
  included: car.included?.length ? [...car.included] : [...DEFAULT_INCLUDED],
  faqs: car.faqs?.length ? car.faqs.map((f) => ({ ...f })) : [],
});

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

export const AdminPage: React.FC<AdminPageProps> = ({ onNavigate, onCarsMutated }) => {
  const [activeTab, setActiveTab] = useState<
    'cars' | 'discounts' | 'offers' | 'applications' | 'contacts'
  >(() => {
    const p = window.location.pathname;
    if (p.startsWith('/admin/contacts')) return 'contacts';
    if (p.startsWith('/admin/applications')) return 'applications';
    if (p.startsWith('/admin/offers')) return 'offers';
    if (p.startsWith('/admin/discounts')) return 'discounts';
    return 'cars';
  });
  const [pendingOffersCount, setPendingOffersCount] = useState<number>(0);
  const [pendingAppsCount, setPendingAppsCount] = useState<number>(0);
  const [pendingOptOutsCount, setPendingOptOutsCount] = useState<number>(0);
  const [authChecking, setAuthChecking] = useState(true);
  const [adminEmail, setAdminEmail] = useState<string | null>(null);
  const wasAuthenticatedRef = useRef(false);

  const [loginEmail, setLoginEmail] = useState('');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginBusy, setLoginBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const [cars, setCars] = useState<AdminCarRecord[]>([]);
  const [loadingCars, setLoadingCars] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<string>('All');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [banner, setBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CarFormState>(() => emptyFormState(17));
  const [saving, setSaving] = useState(false);
  const [uploadingPhotos, setUploadingPhotos] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<AdminCarRecord | null>(null);
  const [deleting, setDeleting] = useState(false);

  // Add noindex meta tag while /admin is active
  useEffect(() => {
    document.title = 'Admin Portal | Joy Rides Hyderabad';
    let robotsMeta = document.querySelector<HTMLMetaElement>('meta[name="robots"]');
    const createdMeta = !robotsMeta;
    const prevContent = robotsMeta?.getAttribute('content') ?? null;

    if (!robotsMeta) {
      robotsMeta = document.createElement('meta');
      robotsMeta.name = 'robots';
      document.head.appendChild(robotsMeta);
    }
    robotsMeta.setAttribute('content', 'noindex, nofollow');

    return () => {
      if (!robotsMeta) return;
      if (createdMeta) {
        robotsMeta.remove();
      } else if (prevContent !== null) {
        robotsMeta.setAttribute('content', prevContent);
      } else {
        robotsMeta.removeAttribute('content');
      }
    };
  }, []);

  const handleSessionExpired = useCallback(async () => {
    wasAuthenticatedRef.current = false;
    if (supabase) await supabase.auth.signOut({ scope: 'local' });
    setAdminEmail(null);
    setAuthError('Session expired. Please sign in again.');
  }, []);

  const loadPendingOffersCount = useCallback(async () => {
    try {
      const count = await fetchPendingOffersCount();
      setPendingOffersCount(count);
    } catch {
      // Non-fatal on header badge load; Offers panel handles session errors explicitly
    }
  }, []);

  const loadPendingAppsCount = useCallback(async () => {
    try {
      const count = await fetchPendingApplicationsCount();
      setPendingAppsCount(count);
    } catch {
      // Non-fatal on header badge load; Owner Applications panel handles session errors explicitly
    }
  }, []);

  const loadPendingOptOutsCount = useCallback(async () => {
    try {
      const count = await fetchOptOutRequestedCount();
      setPendingOptOutsCount(count);
    } catch {
      // Non-fatal on header badge load; Contacts panel handles session errors explicitly
    }
  }, []);

  const loadCars = useCallback(async () => {
    setLoadingCars(true);
    try {
      const list = await fetchAdminCars();
      setCars(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load fleet.';
      if (isSessionError(msg) && supabase) {
        wasAuthenticatedRef.current = false;
        await supabase.auth.signOut({ scope: 'local' });
        setAdminEmail(null);
        setAuthError('Session expired. Please sign in again.');
      } else {
        setBanner({ type: 'error', text: msg });
      }
    } finally {
      setLoadingCars(false);
    }
  }, []);

  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthChecking(false);
      return;
    }

    let mounted = true;
    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      const session = data.session;
      if (!session) {
        setAuthChecking(false);
        return;
      }

      if (!isAdminSession(session)) {
        await supabase!.auth.signOut({ scope: 'local' });
        if (!mounted) return;
        setAdminEmail(null);
        setAuthError('Not authorized');
        setAuthChecking(false);
        return;
      }

      wasAuthenticatedRef.current = true;
      setAdminEmail(session.user.email ?? 'Admin');
      setAuthChecking(false);
      void loadCars();
      void loadPendingOffersCount();
      void loadPendingAppsCount();
      void loadPendingOptOutsCount();
    });

    const { data: subscription } = supabase.auth.onAuthStateChange(async (event, session) => {
      if (!mounted) return;
      if (event === 'SIGNED_OUT' || !session) {
        if (wasAuthenticatedRef.current) {
          wasAuthenticatedRef.current = false;
          setAdminEmail(null);
          setCars([]);
          setFormOpen(false);
          setAuthError('Session ended or expired. Please sign in again.');
        }
        return;
      }

      if (!isAdminSession(session)) {
        wasAuthenticatedRef.current = false;
        await supabase!.auth.signOut({ scope: 'local' });
        setAdminEmail(null);
        setCars([]);
        setAuthError('Not authorized');
        return;
      }

      wasAuthenticatedRef.current = true;
      setAuthError(null);
      setAdminEmail(session.user.email ?? 'Admin');
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [loadCars]);

  const handleLogin = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!supabase) {
      setAuthError('Supabase is not configured in environment variables.');
      return;
    }
    setAuthError(null);
    setLoginBusy(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: loginEmail.trim(),
        password: loginPassword,
      });

      if (error || !data.session) {
        setAuthError(error?.message || 'Invalid email or password.');
        return;
      }

      if (!isAdminSession(data.session)) {
        wasAuthenticatedRef.current = false;
        await supabase.auth.signOut({ scope: 'local' });
        setAdminEmail(null);
        setAuthError('Not authorized');
        return;
      }

      wasAuthenticatedRef.current = true;
      setAdminEmail(data.session.user.email ?? loginEmail.trim());
      setLoginPassword('');
      await Promise.all([
        loadCars(),
        loadPendingOffersCount(),
        loadPendingAppsCount(),
        loadPendingOptOutsCount(),
      ]);
    } finally {
      setLoginBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    wasAuthenticatedRef.current = false;
    await supabase.auth.signOut({ scope: 'local' });
    setAdminEmail(null);
    setCars([]);
    setFormOpen(false);
    setBanner(null);
    setAuthError(null);
  };

  const filteredCars = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cars.filter((car) => {
      const matchesCategory = categoryFilter === 'All' || car.category === categoryFilter;
      const matchesQuery =
        !q ||
        car.name.toLowerCase().includes(q) ||
        car.slug.toLowerCase().includes(q) ||
        car.category.toLowerCase().includes(q);
      return matchesCategory && matchesQuery;
    });
  }, [cars, searchQuery, categoryFilter]);

  const openAddForm = () => {
    const maxSort = cars.reduce((max, c) => Math.max(max, c.sort_order), 0);
    setForm(emptyFormState(maxSort + 1));
    setFormError(null);
    setFormOpen(true);
  };

  const openEditForm = (car: AdminCarRecord) => {
    setForm(formStateFromCar(car));
    setFormError(null);
    setFormOpen(true);
  };

  const handleToggleAvailable = async (car: AdminCarRecord) => {
    const nextValue = !car.available;
    setTogglingId(car.id);
    setBanner(null);
    try {
      await toggleCarAvailability(car.id, nextValue);
      setCars((prev) =>
        prev.map((c) => (c.id === car.id ? { ...c, available: nextValue } : c))
      );
      onCarsMutated();
      setBanner({
        type: 'success',
        text: `${car.name} is now ${nextValue ? 'available on the public site' : 'hidden from the public site'}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update availability.';
      setBanner({ type: 'error', text: msg });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSaveCar = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    if (!form.image_url.trim()) {
      setFormError('Please upload or provide a main photo before saving.');
      return;
    }

    if (!form.self_drive_available && !form.driver_available) {
      setFormError('Enable at least one option: Self-drive available or Driver available.');
      return;
    }

    const parsedDriverDaily = form.driver_price_daily.trim()
      ? Number(form.driver_price_daily)
      : null;
    const parsedDriverWeekly = form.driver_price_weekly.trim()
      ? Number(form.driver_price_weekly)
      : null;
    const parsedDriverMonthly = form.driver_price_monthly.trim()
      ? Number(form.driver_price_monthly)
      : null;

    if (form.driver_available) {
      if (!parsedDriverDaily || !Number.isFinite(parsedDriverDaily) || parsedDriverDaily <= 0) {
        setFormError('Driver daily price is required (> ₹0) when Driver available is enabled.');
        return;
      }
      if (parsedDriverWeekly !== null && (!Number.isFinite(parsedDriverWeekly) || parsedDriverWeekly <= 0)) {
        setFormError('Driver weekly price must be greater than ₹0 when entered.');
        return;
      }
      if (parsedDriverMonthly !== null && (!Number.isFinite(parsedDriverMonthly) || parsedDriverMonthly <= 0)) {
        setFormError('Driver monthly price must be greater than ₹0 when entered.');
        return;
      }
    }

    setSaving(true);
    try {
      const saved = await saveAdminCar({
        existingId: form.existingId,
        name: form.name,
        slug: form.slug || form.name,
        category: form.category,
        tagline: form.tagline,
        seats: Number(form.seats),
        transmission: form.transmission,
        fuel_type: form.fuel_type,
        mileage: form.mileage,
        kilometer_limit: form.kilometer_limit,
        pickup: form.pickup,
        hourly_rate: Number(form.hourly_rate),
        price_daily: Number(form.price_daily),
        price_weekly: Number(form.price_weekly),
        price_monthly: Number(form.price_monthly),
        min_price_daily: Number(form.min_price_daily),
        available: form.available,
        self_drive_available: form.self_drive_available,
        driver_available: form.driver_available,
        driver_price_daily: form.driver_available ? parsedDriverDaily : null,
        driver_price_weekly: form.driver_available ? parsedDriverWeekly : null,
        driver_price_monthly: form.driver_available ? parsedDriverMonthly : null,
        sort_order: Number(form.sort_order),
        image_url: form.image_url,
        gallery_urls:
          form.gallery_urls.length > 0 ? form.gallery_urls : [form.image_url.trim()],
        included: form.included,
        faqs: form.faqs,
      });

      await loadCars();
      onCarsMutated();
      setFormOpen(false);
      setBanner({
        type: 'success',
        text: `${form.existingId ? 'Updated' : 'Added'} ${saved.name} (/cars/${saved.slug}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not save car.';
      setFormError(msg);
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const urls = [deleteTarget.image_url, ...(deleteTarget.gallery_urls ?? [])];
      await deleteAdminCar(deleteTarget.id, urls);
      setCars((prev) => prev.filter((c) => c.id !== deleteTarget.id));
      onCarsMutated();
      setBanner({ type: 'success', text: `Deleted ${deleteTarget.name}.` });
      setDeleteTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete car.';
      setBanner({ type: 'error', text: msg });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  if (authChecking) {
    return (
      <main className="admin-main">
        <div className="container admin-login-wrap">
          <div className="admin-login-card">
            <p className="admin-muted">Verifying admin session…</p>
          </div>
        </div>
      </main>
    );
  }

  if (!adminEmail) {
    return (
      <main className="admin-main">
        <div className="container admin-login-wrap">
          <div className="admin-login-card">
            <div className="admin-login-brand">
              <BrandLogo variant="admin" />
            </div>
            <div className="admin-login-badge">
              <Lock size={15} />
              <span>JOY RIDES FLEET ADMIN</span>
            </div>
            <h1>Admin Sign In</h1>
            <p className="admin-muted">
              Sign in with your administrator email and password to manage fleet pricing,
              availability, and photos.
            </p>

            {authError && (
              <div className="admin-alert admin-alert-error" role="alert">
                <AlertCircle size={17} />
                <span>{authError}</span>
              </div>
            )}

            <form onSubmit={handleLogin} className="admin-login-form">
              <div className="admin-field">
                <label htmlFor="admin-email">ADMIN EMAIL</label>
                <input
                  id="admin-email"
                  type="email"
                  required
                  autoComplete="email"
                  placeholder="admin@joyrides.in"
                  value={loginEmail}
                  onChange={(e) => setLoginEmail(e.target.value)}
                />
              </div>

              <div className="admin-field">
                <label htmlFor="admin-password">PASSWORD</label>
                <input
                  id="admin-password"
                  type="password"
                  required
                  autoComplete="current-password"
                  placeholder="••••••••••••"
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                />
              </div>

              <button type="submit" className="admin-btn-primary" disabled={loginBusy}>
                {loginBusy ? 'Signing in…' : 'Sign In to Admin'}
              </button>
            </form>

            <a
              href="/"
              className="admin-back-link"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/');
              }}
            >
              <ArrowLeft size={15} />
              <span>Back to public site</span>
            </a>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="admin-main">
      <div className="container">
        <div className="admin-topbar">
          <div className="admin-topbar-identity">
            <div className="admin-topbar-logo-row">
              <BrandLogo variant="badge" />
            </div>
            <div className="admin-pill-eyebrow">
              <ShieldCheck size={14} />
              <span>FLEET MANAGEMENT • {adminEmail}</span>
            </div>
            <h1 className="admin-heading">Joy Rides Fleet Admin</h1>
          </div>

          <div className="admin-topbar-actions">
            <a
              href="/#fleet"
              className="admin-btn-secondary"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('/', '#fleet');
              }}
            >
              <ExternalLink size={15} />
              <span>View Public Fleet</span>
            </a>
            <button type="button" className="admin-btn-secondary" onClick={handleLogout}>
              <LogOut size={15} />
              <span>Logout</span>
            </button>
          </div>
        </div>

        {banner && (
          <div
            className={`admin-alert ${
              banner.type === 'success' ? 'admin-alert-success' : 'admin-alert-error'
            }`}
            role="status"
          >
            {banner.type === 'success' ? <CheckCircle2 size={17} /> : <AlertCircle size={17} />}
            <span>{banner.text}</span>
            <button
              type="button"
              className="admin-alert-dismiss"
              aria-label="Dismiss message"
              onClick={() => setBanner(null)}
            >
              <X size={15} />
            </button>
          </div>
        )}

        <div className="admin-tabs-bar" role="tablist" aria-label="Admin sections">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'cars'}
            className={`admin-tab-btn ${activeTab === 'cars' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('cars');
              window.history.replaceState({}, '', '/admin');
            }}
          >
            Fleet Cars ({cars.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'discounts'}
            className={`admin-tab-btn ${activeTab === 'discounts' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('discounts');
              window.history.replaceState({}, '', '/admin/discounts');
            }}
          >
            Discounts &amp; Coupons
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'offers'}
            className={`admin-tab-btn ${activeTab === 'offers' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('offers');
              window.history.replaceState({}, '', '/admin/offers');
            }}
          >
            <span>Offers</span>
            <span className={`admin-tab-badge ${pendingOffersCount > 0 ? 'has-pending' : ''}`}>
              {pendingOffersCount}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'applications'}
            className={`admin-tab-btn ${activeTab === 'applications' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('applications');
              window.history.replaceState({}, '', '/admin/applications');
            }}
          >
            <span>Owner applications</span>
            <span className={`admin-tab-badge ${pendingAppsCount > 0 ? 'has-pending' : ''}`}>
              {pendingAppsCount}
            </span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'contacts'}
            className={`admin-tab-btn ${activeTab === 'contacts' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('contacts');
              window.history.replaceState({}, '', '/admin/contacts');
            }}
          >
            <span>Contacts</span>
            {pendingOptOutsCount > 0 && (
              <span
                className="admin-tab-badge has-pending"
                title="Pending unsubscribe confirmation requests"
              >
                {pendingOptOutsCount}
              </span>
            )}
          </button>
        </div>

        {activeTab === 'discounts' ? (
          <AdminDiscountsPanel
            cars={cars}
            onDiscountsMutated={onCarsMutated}
            onBanner={setBanner}
            onSessionExpired={() => void handleSessionExpired()}
          />
        ) : activeTab === 'offers' ? (
          <AdminOffersPanel
            onPendingCountChange={setPendingOffersCount}
            onBanner={setBanner}
            onSessionExpired={() => void handleSessionExpired()}
          />
        ) : activeTab === 'applications' ? (
          <AdminOwnerApplicationsPanel
            onPendingCountChange={setPendingAppsCount}
            onBanner={setBanner}
            onSessionExpired={() => void handleSessionExpired()}
          />
        ) : activeTab === 'contacts' ? (
          <AdminContactsPanel
            onPendingOptOutsChange={setPendingOptOutsCount}
            onBanner={setBanner}
            onSessionExpired={() => void handleSessionExpired()}
          />
        ) : (
          <>
            <section className="admin-toolbar">
          <div className="admin-search-box">
            <Search size={16} />
            <input
              type="search"
              placeholder="Search cars by name or slug…"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              aria-label="Search cars"
            />
          </div>

          <select
            className="admin-filter-select"
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter by category"
          >
            <option value="All">All Categories ({cars.length})</option>
            {FLEET_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <button type="button" className="admin-btn-gold" onClick={openAddForm}>
            <Plus size={16} />
            <span>Add Car</span>
          </button>
        </section>

        {loadingCars ? (
          <div className="admin-empty-card">Loading fleet from Supabase…</div>
        ) : filteredCars.length === 0 ? (
          <div className="admin-empty-card">
            No cars match your filter. Clear search or add a new car.
          </div>
        ) : (
          <div className="admin-cars-list">
            {filteredCars.map((car) => (
              <article key={car.id} className="admin-car-row">
                <div className="admin-car-thumb">
                  <img src={car.image_url} alt={car.name} />
                </div>

                <div className="admin-car-info">
                  <div className="admin-car-title-line">
                    <h2>{car.name}</h2>
                    <span className="admin-category-chip">{car.category}</span>
                    {car.driver_available && <span className="admin-driver-chip">Driver</span>}
                    {car.self_drive_available === false && (
                      <span className="admin-hidden-chip">No Self-Drive</span>
                    )}
                    {!car.available && <span className="admin-hidden-chip">Hidden</span>}
                  </div>
                  <div className="admin-car-meta">
                    <a
                      href={`/cars/${car.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(`/cars/${car.slug}`);
                      }}
                    >
                      /cars/{car.slug}
                    </a>
                    <span>•</span>
                    <span>
                      Daily <strong>{formatINR(car.price_daily)}</strong>
                    </span>
                    {car.driver_available && car.driver_price_daily && (
                      <>
                        <span>•</span>
                        <span>
                          Driver <strong>{formatINR(car.driver_price_daily)}</strong>
                        </span>
                      </>
                    )}
                    <span>•</span>
                    <span className="admin-floor-chip">
                      Floor {formatINR(car.min_price_daily)}
                    </span>
                    <span>•</span>
                    <span>Order #{car.sort_order}</span>
                  </div>
                </div>

                <div className="admin-car-controls">
                  <label className="admin-switch" title="Toggle public availability">
                    <input
                      type="checkbox"
                      checked={car.available}
                      disabled={togglingId === car.id}
                      onChange={() => void handleToggleAvailable(car)}
                    />
                    <span className="admin-switch-track" />
                    <span className="admin-switch-label">
                      {car.available ? 'Available' : 'Hidden'}
                    </span>
                  </label>

                  <button
                    type="button"
                    className="admin-icon-btn"
                    onClick={() => openEditForm(car)}
                  >
                    <Edit3 size={15} />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    className="admin-icon-btn danger"
                    onClick={() => setDeleteTarget(car)}
                  >
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
          </>
        )}
      </div>

      {formOpen && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-car-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <div className="admin-modal-card">
            <div className="admin-modal-header">
              <div>
                <span className="fb-badge">{form.existingId ? 'EDIT VEHICLE' : 'NEW VEHICLE'}</span>
                <h2 id="admin-car-form-title">
                  {form.existingId ? `Edit ${form.name}` : 'Add New Fleet Car'}
                </h2>
              </div>
              <button
                type="button"
                className="offer-modal-close"
                aria-label="Close car form"
                onClick={() => !saving && setFormOpen(false)}
              >
                <X size={20} />
              </button>
            </div>

            {formError && (
              <div className="admin-alert admin-alert-error" role="alert">
                <AlertCircle size={17} />
                <span>{formError}</span>
              </div>
            )}

            <form onSubmit={handleSaveCar} className="admin-form">
              <div className="admin-form-grid">
                <div className="admin-field">
                  <label htmlFor="car-name">CAR NAME *</label>
                  <input
                    id="car-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => {
                      const nextName = e.target.value;
                      setForm((prev) => ({
                        ...prev,
                        name: nextName,
                        slug:
                          prev.existingId || prev.slugEditedManually
                            ? prev.slug
                            : slugifyCarName(nextName),
                      }));
                    }}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-slug">URL SLUG *</label>
                  <input
                    id="car-slug"
                    type="text"
                    required
                    value={form.slug}
                    onChange={(e) =>
                      setForm((prev) => ({
                        ...prev,
                        slug: e.target.value,
                        slugEditedManually: true,
                      }))
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-category">CATEGORY *</label>
                  <select
                    id="car-category"
                    value={form.category}
                    onChange={(e) => setForm((prev) => ({ ...prev, category: e.target.value }))}
                  >
                    {FLEET_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="admin-field">
                  <label htmlFor="car-sort">SORT ORDER *</label>
                  <input
                    id="car-sort"
                    type="number"
                    required
                    value={form.sort_order}
                    onChange={(e) => setForm((prev) => ({ ...prev, sort_order: e.target.value }))}
                  />
                </div>
              </div>

              <div className="admin-field">
                <label htmlFor="car-tagline">TAGLINE</label>
                <input
                  id="car-tagline"
                  type="text"
                  placeholder="Short description shown on /cars/<slug>"
                  value={form.tagline}
                  onChange={(e) => setForm((prev) => ({ ...prev, tagline: e.target.value }))}
                />
              </div>

              <div className="admin-form-grid three">
                <div className="admin-field">
                  <label htmlFor="car-seats">SEATS *</label>
                  <input
                    id="car-seats"
                    type="number"
                    min={1}
                    max={12}
                    required
                    value={form.seats}
                    onChange={(e) => setForm((prev) => ({ ...prev, seats: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-transmission">TRANSMISSION *</label>
                  <input
                    id="car-transmission"
                    type="text"
                    required
                    value={form.transmission}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, transmission: e.target.value }))
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-fuel">FUEL TYPE *</label>
                  <input
                    id="car-fuel"
                    type="text"
                    required
                    value={form.fuel_type}
                    onChange={(e) => setForm((prev) => ({ ...prev, fuel_type: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-mileage">MILEAGE</label>
                  <input
                    id="car-mileage"
                    type="text"
                    value={form.mileage}
                    onChange={(e) => setForm((prev) => ({ ...prev, mileage: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-km-limit">KILOMETER LIMIT</label>
                  <input
                    id="car-km-limit"
                    type="text"
                    value={form.kilometer_limit}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, kilometer_limit: e.target.value }))
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-pickup">PICKUP</label>
                  <input
                    id="car-pickup"
                    type="text"
                    value={form.pickup}
                    onChange={(e) => setForm((prev) => ({ ...prev, pickup: e.target.value }))}
                  />
                </div>
              </div>

              <div className="admin-form-grid five">
                <div className="admin-field">
                  <label htmlFor="car-hourly">HOURLY (₹) *</label>
                  <input
                    id="car-hourly"
                    type="number"
                    min={1}
                    required
                    value={form.hourly_rate}
                    onChange={(e) => setForm((prev) => ({ ...prev, hourly_rate: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-daily">DAILY (₹) *</label>
                  <input
                    id="car-daily"
                    type="number"
                    min={1}
                    required
                    value={form.price_daily}
                    onChange={(e) => setForm((prev) => ({ ...prev, price_daily: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-weekly">WEEKLY (₹) *</label>
                  <input
                    id="car-weekly"
                    type="number"
                    min={1}
                    required
                    value={form.price_weekly}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, price_weekly: e.target.value }))
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="car-monthly">MONTHLY (₹) *</label>
                  <input
                    id="car-monthly"
                    type="number"
                    min={1}
                    required
                    value={form.price_monthly}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, price_monthly: e.target.value }))
                    }
                  />
                </div>

                <div className="admin-field admin-field-floor">
                  <label htmlFor="car-floor">MIN FLOOR (₹ ADMIN ONLY) *</label>
                  <input
                    id="car-floor"
                    type="number"
                    min={1}
                    required
                    value={form.min_price_daily}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, min_price_daily: e.target.value }))
                    }
                  />
                </div>
              </div>

              <div className="admin-toggles-stack">
                <label className="admin-checkbox-row">
                  <input
                    type="checkbox"
                    checked={form.available}
                    onChange={(e) => setForm((prev) => ({ ...prev, available: e.target.checked }))}
                  />
                  <span>Available on public fleet &amp; /cars/{form.slug || '<slug>'}</span>
                </label>

                <label className="admin-checkbox-row">
                  <input
                    id="car-self-drive-available"
                    type="checkbox"
                    checked={form.self_drive_available}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, self_drive_available: e.target.checked }))
                    }
                  />
                  <span>Self-drive available</span>
                </label>

                <label className="admin-checkbox-row">
                  <input
                    id="car-driver-available"
                    type="checkbox"
                    checked={form.driver_available}
                    onChange={(e) =>
                      setForm((prev) => ({ ...prev, driver_available: e.target.checked }))
                    }
                  />
                  <span>Driver available (chauffeur-driven pricing option)</span>
                </label>
              </div>

              {form.driver_available && (
                <div className="admin-driver-pricing-panel">
                  <strong className="admin-driver-panel-title">With Driver Pricing (₹/day)</strong>
                  <div className="admin-form-grid three">
                    <div className="admin-field">
                      <label htmlFor="car-driver-daily">DRIVER DAILY (₹) *</label>
                      <input
                        id="car-driver-daily"
                        type="number"
                        min={1}
                        required={form.driver_available}
                        placeholder="e.g. 2499"
                        value={form.driver_price_daily}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, driver_price_daily: e.target.value }))
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="car-driver-weekly">DRIVER WEEKLY (₹)</label>
                      <input
                        id="car-driver-weekly"
                        type="number"
                        min={1}
                        placeholder="Optional"
                        value={form.driver_price_weekly}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, driver_price_weekly: e.target.value }))
                        }
                      />
                    </div>

                    <div className="admin-field">
                      <label htmlFor="car-driver-monthly">DRIVER MONTHLY (₹)</label>
                      <input
                        id="car-driver-monthly"
                        type="number"
                        min={1}
                        placeholder="Optional"
                        value={form.driver_price_monthly}
                        onChange={(e) =>
                          setForm((prev) => ({ ...prev, driver_price_monthly: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </div>
              )}

              <AdminCarPhotoUploader
                slugHint={form.slug || form.name || 'car'}
                mainUrl={form.image_url}
                galleryUrls={form.gallery_urls}
                onBusyChange={setUploadingPhotos}
                onUpdate={(updater) =>
                  setForm((prev) => {
                    const updated = updater({
                      mainUrl: prev.image_url,
                      galleryUrls: prev.gallery_urls,
                    });
                    return {
                      ...prev,
                      image_url: updated.mainUrl,
                      gallery_urls: updated.galleryUrls,
                    };
                  })
                }
              />

              {/* What's Included List */}
              <div className="admin-list-section">
                <div className="admin-photo-header">
                  <strong>What&apos;s Included ({form.included.length})</strong>
                  <button
                    type="button"
                    className="admin-small-add"
                    onClick={() =>
                      setForm((prev) => ({ ...prev, included: [...prev.included, ''] }))
                    }
                  >
                    <Plus size={14} /> Add Item
                  </button>
                </div>
                <div className="admin-dynamic-list">
                  {form.included.map((item, idx) => (
                    <div key={idx} className="admin-dynamic-row">
                      <input
                        type="text"
                        value={item}
                        placeholder="Included feature"
                        onChange={(e) =>
                          setForm((prev) => ({
                            ...prev,
                            included: prev.included.map((v, i) => (i === idx ? e.target.value : v)),
                          }))
                        }
                      />
                      <button
                        type="button"
                        className="admin-row-remove"
                        aria-label={`Remove included item ${idx + 1}`}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            included: prev.included.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              {/* FAQs List */}
              <div className="admin-list-section">
                <div className="admin-photo-header">
                  <strong>Car FAQs ({form.faqs.length})</strong>
                  <button
                    type="button"
                    className="admin-small-add"
                    onClick={() =>
                      setForm((prev) => ({
                        ...prev,
                        faqs: [...prev.faqs, { question: '', answer: '' }],
                      }))
                    }
                  >
                    <Plus size={14} /> Add FAQ
                  </button>
                </div>
                <div className="admin-dynamic-list">
                  {form.faqs.map((faq, idx) => (
                    <div key={idx} className="admin-faq-edit-card">
                      <div className="admin-faq-edit-fields">
                        <input
                          type="text"
                          placeholder="Question"
                          value={faq.question}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              faqs: prev.faqs.map((f, i) =>
                                i === idx ? { ...f, question: e.target.value } : f
                              ),
                            }))
                          }
                        />
                        <textarea
                          rows={2}
                          placeholder="Answer"
                          value={faq.answer}
                          onChange={(e) =>
                            setForm((prev) => ({
                              ...prev,
                              faqs: prev.faqs.map((f, i) =>
                                i === idx ? { ...f, answer: e.target.value } : f
                              ),
                            }))
                          }
                        />
                      </div>
                      <button
                        type="button"
                        className="admin-row-remove"
                        aria-label={`Remove FAQ ${idx + 1}`}
                        onClick={() =>
                          setForm((prev) => ({
                            ...prev,
                            faqs: prev.faqs.filter((_, i) => i !== idx),
                          }))
                        }
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={saving}
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="admin-btn-gold"
                  disabled={saving || uploadingPhotos}
                >
                  {saving ? 'Saving…' : form.existingId ? 'Save Changes' : 'Create Car'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-confirm-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="admin-confirm-card">
            <h2 id="delete-confirm-title">Delete {deleteTarget.name}?</h2>
            <p>
              This permanently removes <strong>{deleteTarget.name}</strong> (
              <code>/cars/{deleteTarget.slug}</code>) and its hidden floor price. This cannot be
              undone.
            </p>
            <div className="admin-modal-footer">
              <button
                type="button"
                className="admin-btn-secondary"
                disabled={deleting}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? 'Deleting…' : 'Confirm Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
