import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  Tag,
  X,
} from 'lucide-react';
import {
  AdminOfferRecord,
  fetchAdminOffers,
  isSessionError,
  updateAdminOffer,
} from '../lib/adminQueries';
import { formatIstDateTime } from '../lib/discountUtils';
import { OfferStatus } from '../lib/supabase';

interface AdminOffersPanelProps {
  onPendingCountChange: (count: number) => void;
  onBanner: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onSessionExpired: () => void;
}

type StatusFilter = 'all' | OfferStatus;
type ReplyMode = 'accept' | 'reject' | 'counter';

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const buildCustomerWhatsAppUrl = (
  offer: AdminOfferRecord,
  mode: ReplyMode,
  counterPriceInput: string
): string => {
  const digits = offer.phone.replace(/\D/g, '');
  const phone10 =
    digits.length === 12 && digits.startsWith('91')
      ? digits.slice(2)
      : digits.length === 11 && digits.startsWith('0')
        ? digits.slice(1)
        : digits;

  const datesText =
    offer.start_date && offer.end_date
      ? `${offer.start_date} to ${offer.end_date}`
      : 'your requested dates';

  const listed = offer.listed_price ?? offer.car_price_daily ?? offer.offered_price;

  let body = '';
  if (mode === 'accept') {
    body = [
      `Hi ${offer.name}, thank you for contacting Joy Rides Self-Drive Car Rentals (Hyderabad).`,
      `Your offer of ${formatINR(offer.offered_price)}/day for ${offer.car_name} (${datesText}) is ACCEPTED!`,
      `Offer Ref: ${offer.id}`,
      `Please share your Driving License & Aadhaar copy here to confirm pickup at our Nizampet hub.`,
    ].join('\n');
  } else if (mode === 'reject') {
    body = [
      `Hi ${offer.name}, thank you for your interest in ${offer.car_name} with Joy Rides Hyderabad (${datesText}).`,
      `We are unable to accept ${formatINR(offer.offered_price)}/day for these dates (Offer Ref: ${offer.id}).`,
      `Our best available daily rate is ${formatINR(listed)}/day with unlimited kilometers. Let us know if you would like to proceed.`,
    ].join('\n');
  } else {
    const parsedCounter = Math.round(Number(counterPriceInput));
    const counterRate =
      Number.isFinite(parsedCounter) && parsedCounter > 0
        ? formatINR(parsedCounter)
        : formatINR(offer.floor_price_daily ?? listed);
    body = [
      `Hi ${offer.name}, thank you for your offer on ${offer.car_name} (${datesText}, Ref: ${offer.id}).`,
      `We can offer a special counter-rate of ${counterRate}/day with unlimited kilometers (listed rate ${formatINR(listed)}/day).`,
      `Reply here if you'd like us to lock in this booking for you!`,
    ].join('\n');
  }

  return `https://wa.me/91${phone10}?text=${encodeURIComponent(body)}`;
};

export const AdminOffersPanel: React.FC<AdminOffersPanelProps> = ({
  onPendingCountChange,
  onBanner,
  onSessionExpired,
}) => {
  const [offers, setOffers] = useState<AdminOfferRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>('counter');
  const [counterPrice, setCounterPrice] = useState<string>('');

  const loadOffers = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminOffers();
      setOffers(list);
      onPendingCountChange(list.filter((o) => o.status === 'pending').length);
      setNoteDrafts(
        Object.fromEntries(list.map((o) => [o.id, o.admin_note ?? '']))
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load offers.';
      if (isSessionError(msg)) {
        onSessionExpired();
      } else {
        onBanner({ type: 'error', text: msg });
      }
    } finally {
      setLoading(false);
    }
  }, [onBanner, onPendingCountChange, onSessionExpired]);

  useEffect(() => {
    void loadOffers();
  }, [loadOffers]);

  const counts = useMemo(() => {
    let pending = 0;
    let accepted = 0;
    let rejected = 0;
    for (const o of offers) {
      if (o.status === 'pending') pending += 1;
      else if (o.status === 'accepted') accepted += 1;
      else if (o.status === 'rejected') rejected += 1;
    }
    return { all: offers.length, pending, accepted, rejected };
  }, [offers]);

  const filteredOffers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return offers.filter((o) => {
      const matchesStatus = statusFilter === 'all' || o.status === statusFilter;
      const matchesQuery =
        !q ||
        o.car_name.toLowerCase().includes(q) ||
        o.name.toLowerCase().includes(q) ||
        o.phone.toLowerCase().includes(q) ||
        o.id.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [offers, statusFilter, searchQuery]);

  const handleStatusUpdate = async (offer: AdminOfferRecord, nextStatus: OfferStatus) => {
    setBusyId(offer.id);
    try {
      const draftNote = (noteDrafts[offer.id] ?? offer.admin_note ?? '').trim();
      const updated = await updateAdminOffer(offer.id, {
        status: nextStatus,
        admin_note: draftNote,
      });
      const nextList = offers.map((item) =>
        item.id === offer.id
          ? { ...item, status: updated.status, admin_note: updated.admin_note }
          : item
      );
      setOffers(nextList);
      onPendingCountChange(nextList.filter((o) => o.status === 'pending').length);
      onBanner({
        type: 'success',
        text: `Offer from ${offer.name} marked as ${nextStatus}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update offer.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNote = async (offer: AdminOfferRecord) => {
    setBusyId(offer.id);
    try {
      const draftNote = noteDrafts[offer.id] ?? '';
      const updated = await updateAdminOffer(offer.id, { admin_note: draftNote });
      setOffers((prev) =>
        prev.map((item) =>
          item.id === offer.id ? { ...item, admin_note: updated.admin_note } : item
        )
      );
      onBanner({ type: 'success', text: `Saved private note for ${offer.name}'s offer.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save private note.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const openWhatsAppComposer = (offer: AdminOfferRecord) => {
    if (replyTargetId === offer.id) {
      setReplyTargetId(null);
      return;
    }
    setReplyTargetId(offer.id);
    if (offer.status === 'accepted') {
      setReplyMode('accept');
    } else if (offer.status === 'rejected') {
      setReplyMode('reject');
    } else {
      setReplyMode('counter');
    }
    const defaultCounter =
      offer.floor_price_daily ?? offer.listed_price ?? offer.car_price_daily ?? offer.offered_price;
    setCounterPrice(String(defaultCounter));
  };

  return (
    <div className="admin-offers-panel">
      <section className="admin-toolbar">
        <div className="admin-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search offers by car, customer, phone, or ID…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search customer offers"
          />
        </div>

        <div className="admin-offer-filters" role="group" aria-label="Filter offers by status">
          {(['all', 'pending', 'accepted', 'rejected'] as StatusFilter[]).map((status) => (
            <button
              key={status}
              type="button"
              className={`admin-offer-filter-btn ${statusFilter === status ? 'active' : ''}`}
              onClick={() => setStatusFilter(status)}
            >
              {status === 'all'
                ? `All (${counts.all})`
                : `${status[0].toUpperCase()}${status.slice(1)} (${counts[status]})`}
            </button>
          ))}
        </div>

        <button
          type="button"
          className="admin-btn-secondary"
          onClick={() => void loadOffers()}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </section>

      {loading ? (
        <div className="admin-empty-card">Loading customer offers…</div>
      ) : filteredOffers.length === 0 ? (
        <div className="admin-empty-card">
          No customer offers match this filter.
        </div>
      ) : (
        <div className="admin-offers-list">
          {filteredOffers.map((offer) => {
            const listed = offer.listed_price ?? offer.car_price_daily;
            const isBelowMin =
              offer.below_floor ||
              (offer.floor_price_daily !== null && offer.offered_price < offer.floor_price_daily);
            const draftNote = noteDrafts[offer.id] ?? '';
            const noteDirty = draftNote !== (offer.admin_note ?? '');
            const isComposerOpen = replyTargetId === offer.id;
            const waHref = buildCustomerWhatsAppUrl(offer, replyMode, counterPrice);

            return (
              <article key={offer.id} className="admin-offer-card">
                <div className="admin-offer-top">
                  <div className="admin-offer-headline">
                    <h2>{offer.car_name}</h2>
                    <span className={`admin-status-chip ${offer.status}`}>
                      {offer.status}
                    </span>
                    {isBelowMin && (
                      <span className="admin-below-floor-chip">
                        <AlertTriangle size={12} />
                        <span>below minimum</span>
                      </span>
                    )}
                    {offer.coupon_code && (
                      <span className="admin-category-chip">
                        <Tag size={12} /> {offer.coupon_code}
                      </span>
                    )}
                  </div>
                  <span className="admin-offer-time">
                    {formatIstDateTime(offer.created_at)}
                  </span>
                </div>

                <div className="admin-offer-grid">
                  <div>
                    <span className="admin-offer-k">CUSTOMER</span>
                    <strong>{offer.name}</strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">PHONE</span>
                    <a href={`tel:+91${offer.phone}`} className="admin-offer-phone">
                      <Phone size={13} /> +91 {offer.phone}
                    </a>
                  </div>
                  <div>
                    <span className="admin-offer-k">DATES</span>
                    <strong>
                      {offer.start_date && offer.end_date
                        ? `${offer.start_date} → ${offer.end_date}`
                        : '—'}
                    </strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">LISTED PRICE</span>
                    <strong>{listed !== null ? `${formatINR(listed)}/day` : '—'}</strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">CUSTOMER OFFER</span>
                    <strong className={isBelowMin ? 'admin-offer-price-warn' : 'admin-offer-price-ok'}>
                      {formatINR(offer.offered_price)}/day
                    </strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">HIDDEN FLOOR (ADMIN ONLY)</span>
                    <strong>
                      {offer.floor_price_daily !== null
                        ? `${formatINR(offer.floor_price_daily)}/day`
                        : 'No floor set'}
                    </strong>
                  </div>
                </div>

                <div className="admin-offer-note-row">
                  <label htmlFor={`offer-note-${offer.id}`}>Private Note (Admin Only)</label>
                  <div className="admin-offer-note-controls">
                    <input
                      id={`offer-note-${offer.id}`}
                      type="text"
                      placeholder="Add internal note about customer or counter-offer…"
                      value={draftNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [offer.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      disabled={busyId === offer.id || !noteDirty}
                      onClick={() => void handleSaveNote(offer)}
                    >
                      <Save size={14} />
                      <span>Save Note</span>
                    </button>
                  </div>
                </div>

                <div className="admin-offer-actions">
                  <button
                    type="button"
                    className="admin-btn-gold"
                    disabled={busyId === offer.id || offer.status === 'accepted'}
                    onClick={() => void handleStatusUpdate(offer, 'accepted')}
                  >
                    <Check size={15} />
                    <span>{offer.status === 'accepted' ? 'Accepted' : 'Accept'}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn-danger"
                    disabled={busyId === offer.id || offer.status === 'rejected'}
                    onClick={() => void handleStatusUpdate(offer, 'rejected')}
                  >
                    <X size={15} />
                    <span>{offer.status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => openWhatsAppComposer(offer)}
                  >
                    <MessageCircle size={15} />
                    <span>{isComposerOpen ? 'Hide Reply' : 'Reply on WhatsApp'}</span>
                  </button>
                </div>

                {isComposerOpen && (
                  <div className="admin-wa-composer">
                    <div className="admin-wa-modes" role="group" aria-label="WhatsApp reply type">
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'accept' ? 'active' : ''}`}
                        onClick={() => setReplyMode('accept')}
                      >
                        Accept ({formatINR(offer.offered_price)}/day)
                      </button>
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'reject' ? 'active' : ''}`}
                        onClick={() => setReplyMode('reject')}
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'counter' ? 'active' : ''}`}
                        onClick={() => setReplyMode('counter')}
                      >
                        Counter-Price
                      </button>
                    </div>

                    {replyMode === 'counter' && (
                      <div className="admin-counter-input-row">
                        <label htmlFor={`counter-price-${offer.id}`}>Counter-Price (₹/day)</label>
                        <input
                          id={`counter-price-${offer.id}`}
                          type="number"
                          min={1}
                          step={50}
                          value={counterPrice}
                          onChange={(e) => setCounterPrice(e.target.value)}
                        />
                      </div>
                    )}

                    <div className="admin-wa-preview">
                      <a
                        href={waHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="admin-btn-gold"
                      >
                        <MessageCircle size={15} />
                        <span>Send Reply to +91 {offer.phone} on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};
