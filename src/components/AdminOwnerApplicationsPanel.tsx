import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Image as ImageIcon,
  MapPin,
  MessageCircle,
  Phone,
  RefreshCw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import {
  deleteAdminOwnerApplication,
  fetchAdminOwnerApplications,
  fetchOwnerPhotoSignedUrls,
  isSessionError,
  updateAdminOwnerApplication,
} from '../lib/adminQueries';
import { formatIstDateTime } from '../lib/discountUtils';
import { OwnerApplicationRow, OwnerApplicationStatus } from '../lib/supabase';

interface AdminOwnerApplicationsPanelProps {
  onPendingCountChange: (count: number) => void;
  onBanner: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onSessionExpired: () => void;
}

type AppStatusFilter = 'all' | OwnerApplicationStatus;
type ReplyMode = 'approve' | 'reject' | 'custom';

const formatINR = (amount: number) => `₹${amount.toLocaleString('en-IN')}`;

const normalizePhone10 = (raw: string): string => {
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 12 && digits.startsWith('91')) return digits.slice(2);
  if (digits.length === 11 && digits.startsWith('0')) return digits.slice(1);
  return digits;
};

const buildOwnerWhatsAppUrl = (
  app: OwnerApplicationRow,
  mode: ReplyMode,
  customMessage: string
): string => {
  const phone10 = normalizePhone10(app.phone);

  let body = '';
  if (mode === 'approve') {
    body = [
      `Hi ${app.owner_name}, thank you for applying to list your ${app.car_model} (${app.year}) with Joy Rides Self-Drive Car Rentals (Hyderabad).`,
      `Your owner application (Ref: ${app.id}) is APPROVED for inspection.`,
      `Expected daily rate noted: ${formatINR(app.expected_price)}/day.`,
      `Please reply with your preferred time to bring the car to our Nizampet hub with RC, Insurance, PUC & ID for physical verification.`,
    ].join('\n');
  } else if (mode === 'reject') {
    body = [
      `Hi ${app.owner_name}, thank you for applying to list your ${app.car_model} (${app.year}) with Joy Rides Hyderabad (Ref: ${app.id}).`,
      `We are unable to onboard this vehicle into our fleet at this time. Thank you for reaching out to us.`,
    ].join('\n');
  } else {
    body =
      customMessage.trim() ||
      `Hi ${app.owner_name}, regarding your ${app.car_model} (${app.year}) owner application with Joy Rides Hyderabad (Ref: ${app.id}), could you confirm availability for a quick call?`;
  }

  return `https://wa.me/91${phone10}?text=${encodeURIComponent(body)}`;
};

export const AdminOwnerApplicationsPanel: React.FC<AdminOwnerApplicationsPanelProps> = ({
  onPendingCountChange,
  onBanner,
  onSessionExpired,
}) => {
  const [applications, setApplications] = useState<OwnerApplicationRow[]>([]);
  const [signedUrls, setSignedUrls] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [refreshingUrls, setRefreshingUrls] = useState(false);

  const [statusFilter, setStatusFilter] = useState<AppStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const [replyTargetId, setReplyTargetId] = useState<string | null>(null);
  const [replyMode, setReplyMode] = useState<ReplyMode>('approve');
  const [customReplyText, setCustomReplyText] = useState('');

  const [deleteTarget, setDeleteTarget] = useState<OwnerApplicationRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadSignedUrls = useCallback(async (apps: OwnerApplicationRow[]) => {
    const allPaths = apps.flatMap((a) => a.photo_urls ?? []);
    if (allPaths.length === 0) {
      setSignedUrls({});
      return;
    }
    setRefreshingUrls(true);
    try {
      const map = await fetchOwnerPhotoSignedUrls(allPaths);
      setSignedUrls(map);
    } catch {
      // Signed URL failure is non-fatal; user can retry with Refresh Links
    } finally {
      setRefreshingUrls(false);
    }
  }, []);

  const loadApplications = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminOwnerApplications();
      setApplications(list);
      onPendingCountChange(list.filter((a) => a.status === 'pending').length);
      setNoteDrafts(Object.fromEntries(list.map((a) => [a.id, a.admin_note ?? ''])));
      await loadSignedUrls(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load owner applications.';
      if (isSessionError(msg)) {
        onSessionExpired();
      } else {
        onBanner({ type: 'error', text: msg });
      }
    } finally {
      setLoading(false);
    }
  }, [loadSignedUrls, onBanner, onPendingCountChange, onSessionExpired]);

  useEffect(() => {
    void loadApplications();
  }, [loadApplications]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let rejected = 0;
    for (const app of applications) {
      if (app.status === 'pending') pending += 1;
      else if (app.status === 'approved') approved += 1;
      else if (app.status === 'rejected') rejected += 1;
    }
    return { all: applications.length, pending, approved, rejected };
  }, [applications]);

  const filteredApplications = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return applications.filter((app) => {
      const matchesStatus = statusFilter === 'all' || app.status === statusFilter;
      const matchesQuery =
        !q ||
        app.owner_name.toLowerCase().includes(q) ||
        app.car_model.toLowerCase().includes(q) ||
        app.phone.toLowerCase().includes(q) ||
        app.city.toLowerCase().includes(q) ||
        app.id.toLowerCase().includes(q);
      return matchesStatus && matchesQuery;
    });
  }, [applications, statusFilter, searchQuery]);

  const handleStatusUpdate = async (
    app: OwnerApplicationRow,
    nextStatus: OwnerApplicationStatus
  ) => {
    setBusyId(app.id);
    try {
      const draftNote = (noteDrafts[app.id] ?? app.admin_note ?? '').trim();
      const updated = await updateAdminOwnerApplication(app.id, {
        status: nextStatus,
        admin_note: draftNote,
      });

      const nextList = applications.map((item) =>
        item.id === app.id
          ? { ...item, status: updated.status, admin_note: updated.admin_note }
          : item
      );
      setApplications(nextList);
      onPendingCountChange(nextList.filter((a) => a.status === 'pending').length);

      onBanner({
        type: 'success',
        text: `Application from ${app.owner_name} marked as ${nextStatus}. (No public car published automatically.)`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update application.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleSaveNote = async (app: OwnerApplicationRow) => {
    setBusyId(app.id);
    try {
      const draftNote = noteDrafts[app.id] ?? '';
      const updated = await updateAdminOwnerApplication(app.id, {
        admin_note: draftNote,
      });
      setApplications((prev) =>
        prev.map((item) =>
          item.id === app.id ? { ...item, admin_note: updated.admin_note } : item
        )
      );
      onBanner({ type: 'success', text: `Saved private note for ${app.owner_name}.` });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to save private note.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminOwnerApplication(deleteTarget);
      const nextList = applications.filter((a) => a.id !== deleteTarget.id);
      setApplications(nextList);
      onPendingCountChange(nextList.filter((a) => a.status === 'pending').length);
      onBanner({
        type: 'success',
        text: `Deleted application from ${deleteTarget.owner_name} and removed stored photos.`,
      });
      setDeleteTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete application.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setDeleting(false);
    }
  };

  const openWhatsAppComposer = (app: OwnerApplicationRow) => {
    if (replyTargetId === app.id) {
      setReplyTargetId(null);
      return;
    }
    setReplyTargetId(app.id);
    if (app.status === 'rejected') {
      setReplyMode('reject');
    } else {
      setReplyMode('approve');
    }
    setCustomReplyText(
      `Hi ${app.owner_name}, regarding your ${app.car_model} (${app.year}) owner application (Ref: ${app.id}), we'd like to schedule an inspection at our Nizampet hub.`
    );
  };

  return (
    <div className="admin-offers-panel">
      <section className="admin-toolbar">
        <div className="admin-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search owner name, car, phone, city, or ID…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search owner applications"
          />
        </div>

        <div className="admin-offer-filters" role="group" aria-label="Filter applications by status">
          {(['all', 'pending', 'approved', 'rejected'] as AppStatusFilter[]).map((status) => (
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
          onClick={() => void loadApplications()}
          disabled={loading}
        >
          <RefreshCw size={15} />
          <span>Refresh</span>
        </button>
      </section>

      {loading ? (
        <div className="admin-empty-card">Loading owner applications…</div>
      ) : filteredApplications.length === 0 ? (
        <div className="admin-empty-card">No owner applications match this filter.</div>
      ) : (
        <div className="admin-offers-list">
          {filteredApplications.map((app) => {
            const draftNote = noteDrafts[app.id] ?? '';
            const noteDirty = draftNote !== (app.admin_note ?? '');
            const isComposerOpen = replyTargetId === app.id;
            const waHref = buildOwnerWhatsAppUrl(app, replyMode, customReplyText);
            const photoPaths = app.photo_urls ?? [];

            return (
              <article key={app.id} className="admin-offer-card">
                <div className="admin-offer-top">
                  <div className="admin-offer-headline">
                    <h2>
                      {app.car_model} ({app.year})
                    </h2>
                    <span className={`admin-status-chip ${app.status}`}>
                      {app.status}
                    </span>
                    <span className="admin-category-chip">
                      <ImageIcon size={12} /> {photoPaths.length} photo(s)
                    </span>
                  </div>
                  <span className="admin-offer-time">{formatIstDateTime(app.created_at)}</span>
                </div>

                <div className="admin-offer-grid">
                  <div>
                    <span className="admin-offer-k">OWNER NAME</span>
                    <strong>{app.owner_name}</strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">PHONE</span>
                    <a href={`tel:+91${normalizePhone10(app.phone)}`} className="admin-offer-phone">
                      <Phone size={13} /> +91 {normalizePhone10(app.phone)}
                    </a>
                  </div>
                  <div>
                    <span className="admin-offer-k">EXPECTED PRICE</span>
                    <strong>{formatINR(app.expected_price)}/day</strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">CITY / AREA</span>
                    <strong className="admin-app-city">
                      <MapPin size={13} /> {app.city || '—'}
                    </strong>
                  </div>
                  <div className="admin-app-id-cell">
                    <span className="admin-offer-k">APPLICATION ID</span>
                    <code>{app.id}</code>
                  </div>
                  <div>
                    <span className="admin-offer-k">CONSENT</span>
                    <strong>{app.consent ? 'Yes (privacy policy accepted)' : 'No'}</strong>
                  </div>
                </div>

                {app.note && (
                  <div className="admin-app-customer-note">
                    <span className="admin-offer-k">OWNER NOTE</span>
                    <p>{app.note}</p>
                  </div>
                )}

                {photoPaths.length > 0 && (
                  <div className="admin-app-photos-block">
                    <div className="admin-app-photos-head">
                      <span>Submitted Car Photos (60s Signed Links)</span>
                      <button
                        type="button"
                        className="admin-btn-secondary"
                        disabled={refreshingUrls}
                        onClick={() => void loadSignedUrls(applications)}
                      >
                        <RefreshCw size={13} />
                        <span>{refreshingUrls ? 'Refreshing…' : 'Refresh 60s Links'}</span>
                      </button>
                    </div>

                    <div className="admin-app-photo-grid">
                      {photoPaths.map((path, idx) => {
                        const url = signedUrls[path];
                        return (
                          <div key={path} className="admin-app-photo-tile">
                            {url ? (
                              <a href={url} target="_blank" rel="noopener noreferrer">
                                <img src={url} alt={`${app.car_model} photo ${idx + 1}`} />
                                <span className="admin-app-photo-link">
                                  <ExternalLink size={12} /> Open
                                </span>
                              </a>
                            ) : (
                              <div className="admin-app-photo-expired">
                                Signed link expired — click Refresh 60s Links
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="admin-offer-note-row">
                  <label htmlFor={`app-note-${app.id}`}>Private Note (Admin Only)</label>
                  <div className="admin-offer-note-controls">
                    <input
                      id={`app-note-${app.id}`}
                      type="text"
                      placeholder="Internal inspection notes, payout terms, or follow-up details…"
                      value={draftNote}
                      onChange={(e) =>
                        setNoteDrafts((prev) => ({ ...prev, [app.id]: e.target.value }))
                      }
                    />
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      disabled={busyId === app.id || !noteDirty}
                      onClick={() => void handleSaveNote(app)}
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
                    disabled={busyId === app.id || app.status === 'approved'}
                    onClick={() => void handleStatusUpdate(app, 'approved')}
                  >
                    <Check size={15} />
                    <span>{app.status === 'approved' ? 'Approved' : 'Approve'}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn-danger"
                    disabled={busyId === app.id || app.status === 'rejected'}
                    onClick={() => void handleStatusUpdate(app, 'rejected')}
                  >
                    <X size={15} />
                    <span>{app.status === 'rejected' ? 'Rejected' : 'Reject'}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn-secondary"
                    onClick={() => openWhatsAppComposer(app)}
                  >
                    <MessageCircle size={15} />
                    <span>{isComposerOpen ? 'Hide Reply' : 'Reply on WhatsApp'}</span>
                  </button>
                  <button
                    type="button"
                    className="admin-btn-danger admin-delete-app-btn"
                    disabled={busyId === app.id}
                    onClick={() => setDeleteTarget(app)}
                  >
                    <Trash2 size={15} />
                    <span>Delete application</span>
                  </button>
                </div>

                {isComposerOpen && (
                  <div className="admin-wa-composer">
                    <div className="admin-wa-modes" role="group" aria-label="WhatsApp reply type">
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'approve' ? 'active' : ''}`}
                        onClick={() => setReplyMode('approve')}
                      >
                        Approve &amp; Inspection Invite
                      </button>
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'reject' ? 'active' : ''}`}
                        onClick={() => setReplyMode('reject')}
                      >
                        Polite Decline
                      </button>
                      <button
                        type="button"
                        className={`admin-offer-filter-btn ${replyMode === 'custom' ? 'active' : ''}`}
                        onClick={() => setReplyMode('custom')}
                      >
                        Custom Message
                      </button>
                    </div>

                    {replyMode === 'custom' && (
                      <div className="admin-field">
                        <label htmlFor={`app-wa-custom-${app.id}`}>CUSTOM WHATSAPP MESSAGE</label>
                        <input
                          id={`app-wa-custom-${app.id}`}
                          type="text"
                          value={customReplyText}
                          onChange={(e) => setCustomReplyText(e.target.value)}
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
                        <span>Send Reply to +91 {normalizePhone10(app.phone)} on WhatsApp</span>
                      </a>
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-app-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="admin-modal-card admin-confirm-card">
            <h2 id="delete-app-title">Delete {deleteTarget.owner_name}&apos;s application?</h2>
            <p>
              This permanently deletes the owner application for{' '}
              <strong>
                {deleteTarget.car_model} ({deleteTarget.year})
              </strong>{' '}
              and removes all {deleteTarget.photo_urls.length} stored photo(s) from{' '}
              <code>owner-photos</code>. This cannot be undone.
            </p>
            <div className="admin-form-actions">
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
                className="admin-btn-danger-solid"
                disabled={deleting}
                onClick={() => void handleConfirmDelete()}
              >
                {deleting ? 'Deleting…' : 'Yes, Delete Application & Photos'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
