import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Edit3,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { FLEET_CATEGORIES } from '../data/fleetData';
import {
  AdminCarRecord,
  deleteAdminDiscount,
  fetchAdminDiscounts,
  isSessionError,
  saveAdminDiscount,
  toggleDiscountActive,
} from '../lib/adminQueries';
import {
  formatDiscountBadge,
  formatIstDateTime,
  fromIstDateTimeLocalValue,
  toIstDateTimeLocalValue,
  validateDiscountRules,
} from '../lib/discountUtils';
import { DiscountAppliesTo, DiscountRow, DiscountType } from '../lib/supabase';

interface AdminDiscountsPanelProps {
  cars: AdminCarRecord[];
  onDiscountsMutated: () => void;
  onBanner: (banner: { type: 'success' | 'error'; text: string } | null) => void;
  onSessionExpired: () => void;
}

interface DiscountFormState {
  existingId?: string;
  title: string;
  code: string;
  type: DiscountType;
  value: string;
  applies_to: DiscountAppliesTo;
  target: string;
  starts_at_ist: string;
  ends_at_ist: string;
  active: boolean;
}

const emptyDiscountForm = (): DiscountFormState => ({
  title: '',
  code: '',
  type: 'percent',
  value: '10',
  applies_to: 'all',
  target: '',
  starts_at_ist: '',
  ends_at_ist: '',
  active: true,
});

const discountFormFromRow = (row: DiscountRow): DiscountFormState => ({
  existingId: row.id,
  title: row.title,
  code: row.code ?? '',
  type: row.type,
  value: String(row.value),
  applies_to: row.applies_to,
  target: row.target ?? '',
  starts_at_ist: toIstDateTimeLocalValue(row.starts_at),
  ends_at_ist: toIstDateTimeLocalValue(row.ends_at),
  active: row.active,
});

export const AdminDiscountsPanel: React.FC<AdminDiscountsPanelProps> = ({
  cars,
  onDiscountsMutated,
  onBanner,
  onSessionExpired,
}) => {
  const [discounts, setDiscounts] = useState<DiscountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [kindFilter, setKindFilter] = useState<'all' | 'auto' | 'coupon'>('all');
  const [togglingId, setTogglingId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<DiscountFormState>(() => emptyDiscountForm());
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<DiscountRow | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadDiscounts = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchAdminDiscounts();
      setDiscounts(list);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Failed to load discounts.';
      if (isSessionError(msg)) {
        onSessionExpired();
      } else {
        onBanner({ type: 'error', text: msg });
      }
    } finally {
      setLoading(false);
    }
  }, [onBanner, onSessionExpired]);

  useEffect(() => {
    void loadDiscounts();
  }, [loadDiscounts]);

  const carNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const c of cars) {
      map.set(c.id, c.name);
      map.set(c.slug, c.name);
    }
    return map;
  }, [cars]);

  const filteredDiscounts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return discounts.filter((d) => {
      const isCoupon = Boolean(d.code);
      if (kindFilter === 'auto' && isCoupon) return false;
      if (kindFilter === 'coupon' && !isCoupon) return false;
      if (!q) return true;
      return (
        d.title.toLowerCase().includes(q) ||
        (d.code ?? '').toLowerCase().includes(q) ||
        (d.target ?? '').toLowerCase().includes(q)
      );
    });
  }, [discounts, search, kindFilter]);

  const openAdd = () => {
    setForm(emptyDiscountForm());
    setFormError(null);
    setFormOpen(true);
  };

  const openEdit = (row: DiscountRow) => {
    setForm(discountFormFromRow(row));
    setFormError(null);
    setFormOpen(true);
  };

  const handleToggleActive = async (row: DiscountRow) => {
    const nextActive = !row.active;
    setTogglingId(row.id);
    onBanner(null);
    try {
      await toggleDiscountActive(row.id, nextActive);
      setDiscounts((prev) =>
        prev.map((d) => (d.id === row.id ? { ...d, active: nextActive } : d))
      );
      onDiscountsMutated();
      onBanner({
        type: 'success',
        text: `${row.title} is now ${nextActive ? 'active' : 'inactive'}.`,
      });
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to toggle discount.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleSave = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setFormError(null);

    let startsIso: string | null = null;
    let endsIso: string | null = null;
    try {
      startsIso = fromIstDateTimeLocalValue(form.starts_at_ist);
      endsIso = fromIstDateTimeLocalValue(form.ends_at_ist);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Invalid IST date/time.');
      return;
    }

    const numericValue = Number(form.value);
    const validationErr = validateDiscountRules(
      {
        existingId: form.existingId,
        title: form.title,
        code: form.code,
        type: form.type,
        value: numericValue,
        applies_to: form.applies_to,
        target: form.target,
        starts_at: startsIso,
        ends_at: endsIso,
      },
      cars,
      discounts
    );

    if (validationErr) {
      setFormError(validationErr);
      return;
    }

    setSaving(true);
    try {
      const saved = await saveAdminDiscount({
        existingId: form.existingId,
        title: form.title,
        code: form.code,
        type: form.type,
        value: numericValue,
        applies_to: form.applies_to,
        target: form.applies_to === 'all' ? null : form.target,
        starts_at: startsIso,
        ends_at: endsIso,
        active: form.active,
      });

      await loadDiscounts();
      onDiscountsMutated();
      setFormOpen(false);
      onBanner({
        type: 'success',
        text: `${form.existingId ? 'Updated' : 'Created'} discount "${saved.title}".`,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Failed to save discount.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await deleteAdminDiscount(deleteTarget.id);
      setDiscounts((prev) => prev.filter((d) => d.id !== deleteTarget.id));
      onDiscountsMutated();
      onBanner({ type: 'success', text: `Deleted discount "${deleteTarget.title}".` });
      setDeleteTarget(null);
    } catch (err) {
      onBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to delete discount.',
      });
      setDeleteTarget(null);
    } finally {
      setDeleting(false);
    }
  };

  const formatTargetLabel = (d: DiscountRow) => {
    if (d.applies_to === 'all') return 'All Cars';
    if (d.applies_to === 'category') return `Category: ${d.target ?? '—'}`;
    return `Car: ${carNameMap.get(d.target ?? '') ?? d.target ?? '—'}`;
  };

  return (
    <div>
      <section className="admin-toolbar">
        <div className="admin-search-box">
          <Search size={16} />
          <input
            type="search"
            placeholder="Search discounts by title, code, or target…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            aria-label="Search discounts"
          />
        </div>

        <select
          className="admin-filter-select"
          value={kindFilter}
          onChange={(e) => setKindFilter(e.target.value as 'all' | 'auto' | 'coupon')}
          aria-label="Filter discount kind"
        >
          <option value="all">All Discounts ({discounts.length})</option>
          <option value="auto">Automatic (No Code)</option>
          <option value="coupon">Coupon Codes</option>
        </select>

        <button type="button" className="admin-btn-gold" onClick={openAdd}>
          <Plus size={16} />
          <span>Add Discount</span>
        </button>
      </section>

      {loading ? (
        <div className="admin-empty-card">Loading discounts from Supabase…</div>
      ) : filteredDiscounts.length === 0 ? (
        <div className="admin-empty-card">
          No discounts yet. Create an automatic offer or coupon code.
        </div>
      ) : (
        <div className="admin-cars-list">
          {filteredDiscounts.map((d) => (
            <article key={d.id} className="admin-discount-row">
              <div className="admin-car-info">
                <div className="admin-car-title-line">
                  <h2>{d.title}</h2>
                  <span className="admin-category-chip">
                    {formatDiscountBadge(d.type, Number(d.value))}
                  </span>
                  {d.code ? (
                    <span className="admin-floor-chip">
                      <Tag size={11} style={{ marginRight: 4, verticalAlign: '-1px' }} />
                      {d.code}
                    </span>
                  ) : (
                    <span className="admin-auto-chip">Automatic</span>
                  )}
                  {!d.active && <span className="admin-hidden-chip">Inactive</span>}
                </div>

                <div className="admin-car-meta">
                  <span>{formatTargetLabel(d)}</span>
                  <span>•</span>
                  <span className="admin-ist-window">
                    <CalendarClock size={13} />
                    {formatIstDateTime(d.starts_at)} → {formatIstDateTime(d.ends_at)}
                  </span>
                </div>
              </div>

              <div className="admin-car-controls">
                <label className="admin-switch" title="Activate or deactivate discount">
                  <input
                    type="checkbox"
                    checked={d.active}
                    disabled={togglingId === d.id}
                    onChange={() => void handleToggleActive(d)}
                  />
                  <span className="admin-switch-track" />
                  <span className="admin-switch-label">{d.active ? 'Active' : 'Inactive'}</span>
                </label>

                <button type="button" className="admin-icon-btn" onClick={() => openEdit(d)}>
                  <Edit3 size={15} />
                  <span>Edit</span>
                </button>

                <button
                  type="button"
                  className="admin-icon-btn danger"
                  onClick={() => setDeleteTarget(d)}
                >
                  <Trash2 size={15} />
                  <span>Delete</span>
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {formOpen && (
        <div
          className="admin-modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-labelledby="admin-discount-form-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !saving) setFormOpen(false);
          }}
        >
          <div className="admin-modal-card admin-discount-modal">
            <div className="admin-modal-header">
              <div>
                <span className="fb-badge">
                  {form.existingId ? 'EDIT DISCOUNT' : 'NEW DISCOUNT'}
                </span>
                <h2 id="admin-discount-form-title">
                  {form.existingId ? `Edit "${form.title}"` : 'Create Discount or Coupon'}
                </h2>
              </div>
              <button
                type="button"
                className="offer-modal-close"
                aria-label="Close discount form"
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

            <form onSubmit={handleSave} className="admin-form">
              <div className="admin-form-grid">
                <div className="admin-field">
                  <label htmlFor="disc-title">TITLE *</label>
                  <input
                    id="disc-title"
                    type="text"
                    required
                    placeholder="e.g. Weekend SUV Saver"
                    value={form.title}
                    onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="disc-code">COUPON CODE (OPTIONAL — BLANK = AUTO)</label>
                  <input
                    id="disc-code"
                    type="text"
                    placeholder="e.g. JOY15 (leave blank for automatic)"
                    value={form.code}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, code: e.target.value.toUpperCase() }))
                    }
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="disc-type">DISCOUNT TYPE *</label>
                  <select
                    id="disc-type"
                    value={form.type}
                    onChange={(e) =>
                      setForm((p) => ({ ...p, type: e.target.value as DiscountType }))
                    }
                  >
                    <option value="percent">Percent (%)</option>
                    <option value="amount">Fixed Amount (₹)</option>
                  </select>
                </div>

                <div className="admin-field">
                  <label htmlFor="disc-value">
                    {form.type === 'percent' ? 'PERCENTAGE (1–90) *' : 'AMOUNT IN ₹ *'}
                  </label>
                  <input
                    id="disc-value"
                    type="number"
                    required
                    min={1}
                    max={form.type === 'percent' ? 90 : undefined}
                    step="1"
                    value={form.value}
                    onChange={(e) => setForm((p) => ({ ...p, value: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="disc-applies-to">APPLIES TO *</label>
                  <select
                    id="disc-applies-to"
                    value={form.applies_to}
                    onChange={(e) => {
                      const nextApplies = e.target.value as DiscountAppliesTo;
                      const defaultTarget =
                        nextApplies === 'category'
                          ? FLEET_CATEGORIES[0]
                          : nextApplies === 'car'
                            ? cars[0]?.id ?? ''
                            : '';
                      setForm((p) => ({
                        ...p,
                        applies_to: nextApplies,
                        target: defaultTarget,
                      }));
                    }}
                  >
                    <option value="all">All Cars</option>
                    <option value="category">One Category</option>
                    <option value="car">One Car</option>
                  </select>
                </div>

                {form.applies_to !== 'all' && (
                  <div className="admin-field">
                    <label htmlFor="disc-target">
                      {form.applies_to === 'category' ? 'TARGET CATEGORY *' : 'TARGET CAR *'}
                    </label>
                    <select
                      id="disc-target"
                      required
                      value={form.target}
                      onChange={(e) => setForm((p) => ({ ...p, target: e.target.value }))}
                    >
                      {form.applies_to === 'category'
                        ? FLEET_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))
                        : cars.map((car) => (
                            <option key={car.id} value={car.id}>
                              {car.name} (₹{car.price_daily.toLocaleString('en-IN')}/day)
                            </option>
                          ))}
                    </select>
                  </div>
                )}

                <div className="admin-field">
                  <label htmlFor="disc-start">START DATE &amp; TIME (INDIAN TIME / IST)</label>
                  <input
                    id="disc-start"
                    type="datetime-local"
                    value={form.starts_at_ist}
                    onChange={(e) => setForm((p) => ({ ...p, starts_at_ist: e.target.value }))}
                  />
                </div>

                <div className="admin-field">
                  <label htmlFor="disc-end">END DATE &amp; TIME (INDIAN TIME / IST)</label>
                  <input
                    id="disc-end"
                    type="datetime-local"
                    value={form.ends_at_ist}
                    onChange={(e) => setForm((p) => ({ ...p, ends_at_ist: e.target.value }))}
                  />
                </div>
              </div>

              <label className="admin-checkbox-row">
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm((p) => ({ ...p, active: e.target.checked }))}
                />
                <span>Discount active</span>
              </label>

              <div className="admin-modal-footer">
                <button
                  type="button"
                  className="admin-btn-secondary"
                  disabled={saving}
                  onClick={() => setFormOpen(false)}
                >
                  Cancel
                </button>
                <button type="submit" className="admin-btn-gold" disabled={saving}>
                  {saving ? 'Saving…' : form.existingId ? 'Save Discount' : 'Create Discount'}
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
          aria-labelledby="delete-discount-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !deleting) setDeleteTarget(null);
          }}
        >
          <div className="admin-confirm-card">
            <h2 id="delete-discount-title">Delete &ldquo;{deleteTarget.title}&rdquo;?</h2>
            <p>
              This permanently removes this {deleteTarget.code ? `coupon (${deleteTarget.code})` : 'automatic discount'}.
              This cannot be undone.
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
    </div>
  );
};
