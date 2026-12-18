import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  Phone,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import {
  createAdminContact,
  deleteAdminContact,
  fetchAdminContacts,
  isSessionError,
  toggleAdminContactOptOut,
} from '../lib/adminQueries';
import { formatIstDateTime } from '../lib/discountUtils';
import { ContactRow } from '../lib/supabase';

interface AdminContactsPanelProps {
  onPendingOptOutsChange: (count: number) => void;
  onBanner: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onSessionExpired: () => void;
}

type ContactStatusFilter = 'all' | 'consented' | 'optout_requested' | 'opted_out';
type SourceFilter = 'all' | 'booking' | 'offer' | 'owner' | 'optin_page' | 'manual';

const escapeCsvCell = (raw: string | boolean | null | undefined): string => {
  const str = String(raw ?? '');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
};

const downloadCsvFile = (filename: string, rows: ContactRow[]) => {
  const headers = [
    'Name',
    'Phone',
    'Source',
    'Consent',
    'Consent Date (IST)',
    'Opted Out',
    'Opt-Out Requested',
    'Opted Out Date (IST)',
  ];
  const lines = [headers.map(escapeCsvCell).join(',')];

  for (const c of rows) {
    lines.push(
      [
        c.name,
        `+91 ${c.phone}`,
        c.source,
        c.consent ? 'true' : 'false',
        formatIstDateTime(c.consent_at),
        c.opted_out ? 'true' : 'false',
        c.optout_requested ? 'true' : 'false',
        c.opted_out_at ? formatIstDateTime(c.opted_out_at) : '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  const blob = new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(url);
};

export const AdminContactsPanel: React.FC<AdminContactsPanelProps> = ({
  onPendingOptOutsChange,
  onBanner,
  onSessionExpired,
}) => {
  const [contacts, setContacts] = useState<ContactRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<ContactStatusFilter>('all');
  const [sourceFilter, setSourceFilter] = useState<SourceFilter>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [addOpen, setAddOpen] = useState(false);
  const [manualName, setManualName] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [manualSourceNote, setManualSourceNote] = useState('');
  const [addBusy, setAddBusy] = useState(false);
  const [addError, setAddError] = useState<string | null>(null);

  const [deleteTarget, setDeleteTarget] = useState<ContactRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const [exportAllConfirmOpen, setExportAllConfirmOpen] = useState(false);

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminContacts();
      setContacts(list);
      onPendingOptOutsChange(
        list.filter((c) => c.optout_requested && !c.opted_out).length
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load contacts.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setLoading(false);
    }
  }, [onBanner, onPendingOptOutsChange, onSessionExpired]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  const counts = useMemo(() => {
    let consentedActive = 0;
    let optoutRequested = 0;
    let optedOut = 0;
    for (const c of contacts) {
      if (c.opted_out) optedOut += 1;
      else if (c.consent) consentedActive += 1;
      if (c.optout_requested && !c.opted_out) optoutRequested += 1;
    }
    return {
      all: contacts.length,
      consented: consentedActive,
      optout_requested: optoutRequested,
      opted_out: optedOut,
    };
  }, [contacts]);

  const consentedExportable = useMemo(
    () => contacts.filter((c) => c.consent === true && c.opted_out === false),
    [contacts]
  );

  const filteredContacts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return contacts.filter((c) => {
      if (statusFilter === 'consented' && (!c.consent || c.opted_out)) return false;
      if (statusFilter === 'opted_out' && !c.opted_out) return false;
      if (statusFilter === 'optout_requested' && (!c.optout_requested || c.opted_out)) return false;

      if (sourceFilter === 'manual') {
        if (['booking', 'offer', 'owner', 'optin_page'].includes(c.source)) return false;
      } else if (sourceFilter !== 'all' && c.source !== sourceFilter) {
        return false;
      }

      if (!q) return true;
      return (
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.source.toLowerCase().includes(q)
      );
    });
  }, [contacts, statusFilter, sourceFilter, searchQuery]);

  const handleManualAdd = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAddError(null);
    setAddBusy(true);
    try {
      const created = await createAdminContact({
        name: manualName,
        phone: manualPhone,
        sourceNote: manualSourceNote,
      });
      const nextList = [created, ...contacts];
      setContacts(nextList);
      onPendingOptOutsChange(
        nextList.filter((c) => c.optout_requested && !c.opted_out).length
      );
      setManualName('');
      setManualPhone('');
      setManualSourceNote('');
      setAddOpen(false);
      onBanner({
        type: 'success',
        text: `Added consented contact ${created.name} (+91 ${created.phone}).`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to add contact.';
      if (isSessionError(msg)) onSessionExpired();
      else setAddError(msg);
    } finally {
      setAddBusy(false);
    }
  };

  const handleToggleOptOut = async (contact: ContactRow) => {
    const nextOptedOut = !contact.opted_out;
    setBusyId(contact.id);
    try {
      const updated = await toggleAdminContactOptOut(contact.id, nextOptedOut);
      const nextList = contacts.map((item) => (item.id === contact.id ? updated : item));
      setContacts(nextList);
      onPendingOptOutsChange(
        nextList.filter((c) => c.optout_requested && !c.opted_out).length
      );
      onBanner({
        type: 'success',
        text: nextOptedOut
          ? `Marked ${contact.name} (+91 ${contact.phone}) as opted out.`
          : `Re-enabled opt-in status for ${contact.name}.`,
      });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to update opt-out status.';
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
      await deleteAdminContact(deleteTarget.id);
      const nextList = contacts.filter((c) => c.id !== deleteTarget.id);
      setContacts(nextList);
      onPendingOptOutsChange(
        nextList.filter((c) => c.optout_requested && !c.opted_out).length
      );
      onBanner({
        type: 'success',
        text: `Deleted contact ${deleteTarget.name} (+91 ${deleteTarget.phone}).`,
      });
      setDeleteTarget(null);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to delete contact.';
      if (isSessionError(msg)) onSessionExpired();
      else onBanner({ type: 'error', text: msg });
    } finally {
      setDeleting(false);
    }
  };

  const handleExportConsented = () => {
    downloadCsvFile('joyrides-consented-contacts.csv', consentedExportable);
    onBanner({
      type: 'success',
      text: `Exported ${consentedExportable.length} consented, active contact(s) to CSV.`,
    });
  };

  const handleExportAllAudit = () => {
    downloadCsvFile('joyrides-all-contacts-audit-DO-NOT-BROADCAST.csv', contacts);
    setExportAllConfirmOpen(false);
    onBanner({
      type: 'success',
      text: `Exported full admin audit CSV (${contacts.length} total rows).`,
    });
  };

  return (
    <div className="admin-offers-panel">
      <div className="admin-contacts-compliance-banner" role="note">
        <ShieldAlert size={20} />
        <div>
          <strong>Do not message people who haven&apos;t opted in.</strong>
          <p>
            WhatsApp <strong>STOP</strong> replies are handled as a manual process right now—if a
            customer replies STOP on WhatsApp, find their number below and click{' '}
            <strong>Opt Out</strong> immediately. Requests submitted via{' '}
            <code>/unsubscribe</code> appear as <code>optout_requested</code> for one-click admin
            confirmation.
          </p>
        </div>
      </div>

      <section className="admin-toolbar">
        <div className="admin-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search contacts by name, phone, or source…"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            aria-label="Search contacts"
          />
        </div>

        <select
          className="admin-filter-select"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as SourceFilter)}
          aria-label="Filter contacts by source"
        >
          <option value="all">All Sources</option>
          <option value="booking">Booking Form (booking)</option>
          <option value="offer">Make an Offer (offer)</option>
          <option value="owner">Owner Application (owner)</option>
          <option value="optin_page">WhatsApp Offers Page (optin_page)</option>
          <option value="manual">Manual / Custom Notes</option>
        </select>

        <div className="admin-contacts-toolbar-btns">
          <button
            type="button"
            className="admin-btn-secondary"
            onClick={() => setAddOpen((prev) => !prev)}
          >
            <Plus size={15} />
            <span>{addOpen ? 'Close Add Form' : 'Add Contact'}</span>
          </button>

          <button
            type="button"
            className="admin-btn-gold"
            disabled={consentedExportable.length === 0}
            onClick={handleExportConsented}
          >
            <Download size={15} />
            <span>Export Consented CSV ({consentedExportable.length})</span>
          </button>

          <button
            type="button"
            className="admin-btn-danger"
            disabled={contacts.length === 0}
            onClick={() => setExportAllConfirmOpen(true)}
          >
            <Download size={15} />
            <span>Export All (Warning)</span>
          </button>

          <button
            type="button"
            className="admin-btn-secondary"
            onClick={() => void loadContacts()}
            disabled={loading}
          >
            <RefreshCw size={15} />
            <span>Refresh</span>
          </button>
        </div>
      </section>

      <div className="admin-offer-filters" role="group" aria-label="Filter contacts by status">
        <button
          type="button"
          className={`admin-offer-filter-btn ${statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => setStatusFilter('all')}
        >
          All ({counts.all})
        </button>
        <button
          type="button"
          className={`admin-offer-filter-btn ${statusFilter === 'consented' ? 'active' : ''}`}
          onClick={() => setStatusFilter('consented')}
        >
          Consented ({counts.consented})
        </button>
        <button
          type="button"
          className={`admin-offer-filter-btn ${statusFilter === 'optout_requested' ? 'active' : ''}`}
          onClick={() => setStatusFilter('optout_requested')}
        >
          Opt-Out Requested ({counts.optout_requested})
        </button>
        <button
          type="button"
          className={`admin-offer-filter-btn ${statusFilter === 'opted_out' ? 'active' : ''}`}
          onClick={() => setStatusFilter('opted_out')}
        >
          Opted Out ({counts.opted_out})
        </button>
      </div>

      {addOpen && (
        <form onSubmit={(e) => void handleManualAdd(e)} className="admin-manual-contact-card">
          <div className="admin-manual-contact-head">
            <h3>Add Contact Manually</h3>
            <button
              type="button"
              className="admin-alert-dismiss"
              aria-label="Close add contact form"
              onClick={() => setAddOpen(false)}
            >
              <X size={16} />
            </button>
          </div>

          {addError && (
            <div className="list-car-error-banner" role="alert">
              {addError}
            </div>
          )}

          <div className="admin-form-grid three">
            <div className="admin-field">
              <label htmlFor="manual-contact-name">NAME *</label>
              <input
                id="manual-contact-name"
                type="text"
                required
                minLength={2}
                placeholder="e.g. Karthik Reddy"
                value={manualName}
                onChange={(e) => setManualName(e.target.value)}
              />
            </div>

            <div className="admin-field">
              <label htmlFor="manual-contact-phone">10-DIGIT INDIAN MOBILE *</label>
              <input
                id="manual-contact-phone"
                type="tel"
                required
                placeholder="e.g. 9876543210"
                value={manualPhone}
                onChange={(e) => setManualPhone(e.target.value)}
              />
            </div>

            <div className="admin-field">
              <label htmlFor="manual-contact-source">CONSENT SOURCE NOTE *</label>
              <input
                id="manual-contact-source"
                type="text"
                required
                minLength={2}
                placeholder="e.g. Nizampet desk verbal WhatsApp opt-in"
                value={manualSourceNote}
                onChange={(e) => setManualSourceNote(e.target.value)}
              />
            </div>
          </div>

          <div className="admin-form-actions">
            <button type="submit" className="admin-btn-gold" disabled={addBusy}>
              <Plus size={15} />
              <span>{addBusy ? 'Saving…' : 'Save Consented Contact'}</span>
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className="admin-empty-card">Loading contacts…</div>
      ) : filteredContacts.length === 0 ? (
        <div className="admin-empty-card">No contacts match your current filters.</div>
      ) : (
        <div className="admin-offers-list">
          {filteredContacts.map((contact) => {
            const isActiveOptIn = contact.consent && !contact.opted_out;
            return (
              <article key={contact.id} className="admin-offer-card">
                <div className="admin-offer-top">
                  <div className="admin-offer-headline">
                    <h2>{contact.name}</h2>
                    {contact.opted_out ? (
                      <span className="admin-status-chip rejected">opted out</span>
                    ) : isActiveOptIn ? (
                      <span className="admin-status-chip approved">
                        <CheckCircle2 size={12} /> consented
                      </span>
                    ) : (
                      <span className="admin-status-chip pending">no consent</span>
                    )}
                    {contact.optout_requested && !contact.opted_out && (
                      <span className="admin-below-floor-chip">
                        <AlertTriangle size={12} /> optout_requested
                      </span>
                    )}
                    <span className="admin-category-chip">{contact.source}</span>
                  </div>
                  <span className="admin-offer-time">
                    Consent: {formatIstDateTime(contact.consent_at)}
                  </span>
                </div>

                <div className="admin-offer-grid">
                  <div>
                    <span className="admin-offer-k">PHONE</span>
                    <a href={`tel:+91${contact.phone}`} className="admin-offer-phone">
                      <Phone size={13} /> +91 {contact.phone}
                    </a>
                  </div>
                  <div>
                    <span className="admin-offer-k">CONSENT SOURCE</span>
                    <strong>{contact.source}</strong>
                  </div>
                  <div>
                    <span className="admin-offer-k">OPT-OUT STATUS</span>
                    <strong>
                      {contact.opted_out
                        ? `Opted out${
                            contact.opted_out_at
                              ? ` (${formatIstDateTime(contact.opted_out_at)})`
                              : ''
                          }`
                        : contact.optout_requested
                          ? `Requested (${
                              contact.optout_requested_at
                                ? formatIstDateTime(contact.optout_requested_at)
                                : 'pending'
                            })`
                          : 'Active opt-in'}
                    </strong>
                  </div>
                </div>

                <div className="admin-offer-actions">
                  {contact.opted_out ? (
                    <button
                      type="button"
                      className="admin-btn-secondary"
                      disabled={busyId === contact.id}
                      onClick={() => void handleToggleOptOut(contact)}
                    >
                      <UserPlus size={15} />
                      <span>Restore Opt-In</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      className={
                        contact.optout_requested ? 'admin-btn-danger-solid' : 'admin-btn-danger'
                      }
                      disabled={busyId === contact.id}
                      onClick={() => void handleToggleOptOut(contact)}
                    >
                      <UserMinus size={15} />
                      <span>
                        {contact.optout_requested ? 'Confirm Opt-Out' : 'Opt Out'}
                      </span>
                    </button>
                  )}

                  <button
                    type="button"
                    className="admin-btn-danger admin-delete-app-btn"
                    disabled={busyId === contact.id}
                    onClick={() => setDeleteTarget(contact)}
                  >
                    <Trash2 size={15} />
                    <span>Delete</span>
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {exportAllConfirmOpen && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="export-all-warning-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) setExportAllConfirmOpen(false);
          }}
        >
          <div className="admin-modal-card admin-confirm-card">
            <h2 id="export-all-warning-title">Export ALL Contacts (Including Opted-Out)?</h2>
            <p>
              <strong>Compliance Warning:</strong> This full admin audit CSV includes{' '}
              <strong>opted-out</strong> and <code>optout_requested</code> numbers. Do not use it
              for promotional WhatsApp campaigns—use <strong>Export Consented CSV</strong> instead.
              &ldquo;Do not message people who haven&apos;t opted in.&rdquo;
            </p>
            <div className="admin-form-actions">
              <button
                type="button"
                className="admin-btn-secondary"
                onClick={() => setExportAllConfirmOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="admin-btn-danger-solid"
                onClick={handleExportAllAudit}
              >
                Download Audit CSV ({contacts.length} rows)
              </button>
            </div>
          </div>
        </div>
      )}

      {deleteTarget && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-contact-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="admin-modal-card admin-confirm-card">
            <h2 id="delete-contact-title">Delete {deleteTarget.name}&apos;s contact?</h2>
            <p>
              This permanently removes <strong>+91 {deleteTarget.phone}</strong> from the contacts
              table (for privacy/deletion requests). This cannot be undone.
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
                {deleting ? 'Deleting…' : 'Yes, Delete Contact'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
