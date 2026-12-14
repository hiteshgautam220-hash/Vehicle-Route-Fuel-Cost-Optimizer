import { useCallback, useEffect, useMemo, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const FUEL_FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'cng', label: 'CNG' },
  { id: 'petrol', label: 'Petrol' },
  { id: 'diesel', label: 'Diesel' },
  { id: 'compare', label: 'Compare' }
];

function formatDuration(minutes) {
  const mins = Math.round(Number(minutes) || 0);
  if (mins <= 0) return null;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return hrs > 0 ? `${hrs}h ${rem}m` : `${rem}m`;
}

function formatSavedDate(isoDate) {
  if (!isoDate) return null;
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return null;
  return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
}

function getFuelPillMeta(fuelType) {
  switch ((fuelType || 'cng').toLowerCase()) {
    case 'petrol':
      return { className: 'st-pill-petrol', icon: 'fa-gas-pump', label: 'PETROL' };
    case 'diesel':
      return { className: 'st-pill-diesel', icon: 'fa-truck', label: 'DIESEL' };
    case 'compare':
      return { className: 'st-pill-compare', icon: 'fa-layer-group', label: 'COMPARE' };
    case 'cng':
    default:
      return { className: 'st-pill-cng', icon: 'fa-leaf', label: 'CNG' };
  }
}

export default function SavedTripsSection({ open, onClose, refreshKey, onCountChange, onLoadTrip }) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [trips, setTrips] = useState([]);
  const [totalTrips, setTotalTrips] = useState(0);
  const [tripStats, setTripStats] = useState(null);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [fuelFilter, setFuelFilter] = useState('all');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const [editingTrip, setEditingTrip] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [editEfficiency, setEditEfficiency] = useState('');
  const [editPrice, setEditPrice] = useState('');
  const [editIncludeTolls, setEditIncludeTolls] = useState(false);
  const [savingEdit, setSavingEdit] = useState(false);

  const [confirmDeleteId, setConfirmDeleteId] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [uploadingId, setUploadingId] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);

  const fetchTrips = useCallback(async () => {
    if (!user) {
      setTrips([]);
      setTotalTrips(0);
      setTripStats(null);
      if (onCountChange) onCountChange(0);
      return;
    }
    setLoading(true);
    try {
      const [tripsRes, statsRes] = await Promise.all([
        api.trips.getAll({ page, limit: 20, q: search.trim(), fuelType: fuelFilter }),
        api.trips.getStats().catch(() => null)
      ]);
      const list = Array.isArray(tripsRes.trips) ? tripsRes.trips : [];
      const total = tripsRes.total ?? list.length;
      setTrips(list);
      setTotalTrips(total);
      setPages(tripsRes.pages || 1);
      if (statsRes?.stats) {
        setTripStats(statsRes.stats);
        if (onCountChange) onCountChange(statsRes.stats.totalTrips);
      } else if (onCountChange && !search.trim() && fuelFilter === 'all') {
        onCountChange(total);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load saved trips.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, page, search, fuelFilter, onCountChange, showToast]);

  useEffect(() => {
    if (open) fetchTrips();
  }, [open, fetchTrips, refreshKey]);

  useEffect(() => {
    return () => {
      if (receiptPreview?.blobUrl) URL.revokeObjectURL(receiptPreview.blobUrl);
    };
  }, [receiptPreview]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key !== 'Escape') return;
      if (receiptPreview) {
        if (receiptPreview.blobUrl) URL.revokeObjectURL(receiptPreview.blobUrl);
        setReceiptPreview(null);
        return;
      }
      if (editingTrip) {
        setEditingTrip(null);
        return;
      }
      if (confirmDeleteId) {
        setConfirmDeleteId(null);
        return;
      }
      onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, receiptPreview, editingTrip, confirmDeleteId, onClose]);

  const visibleTrips = useMemo(() => trips, [trips]);

  if (!open) return null;

  const handleConfirmDelete = async (trip) => {
    setDeletingId(trip._id);
    try {
      await api.trips.remove(trip._id);
      setConfirmDeleteId(null);
      showToast('Trip removed from database.', 'info');
      fetchTrips();
    } catch (err) {
      showToast(err.message || 'Failed to delete trip.', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTrip) return;
    const effNum = Number(editEfficiency);
    const priceNum = Number(editPrice);
    if (!Number.isFinite(effNum) || effNum <= 0 || !Number.isFinite(priceNum) || priceNum <= 0) {
      showToast('Fuel efficiency and price must be positive numbers.', 'warning');
      return;
    }
    setSavingEdit(true);
    try {
      await api.trips.update(editingTrip._id, {
        title: editTitle.trim(),
        notes: editNotes.trim(),
        fuelEfficiency: effNum,
        fuelPrice: priceNum,
        includeTolls: editIncludeTolls
      });
      showToast('Trip updated and costs recalculated!', 'success');
      setEditingTrip(null);
      fetchTrips();
    } catch (err) {
      showToast(err.message || 'Failed to update trip.', 'error');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleUploadReceipt = async (tripId, file) => {
    if (!file) return;
    setUploadingId(tripId);
    try {
      await api.trips.uploadAttachment(tripId, file);
      showToast('Receipt uploaded securely!', 'success');
      fetchTrips();
    } catch (err) {
      showToast(err.message || 'Receipt upload failed.', 'error');
    } finally {
      setUploadingId(null);
    }
  };

  const handleViewReceipt = async (trip) => {
    try {
      const { blobUrl, contentType } = await api.trips.fetchAttachmentBlob(trip._id);
      setReceiptPreview({ title: trip.title, blobUrl, contentType });
    } catch (err) {
      showToast(err.message || 'Failed to load private receipt.', 'error');
    }
  };

  const closeReceiptPreview = () => {
    if (receiptPreview?.blobUrl) URL.revokeObjectURL(receiptPreview.blobUrl);
    setReceiptPreview(null);
  };

  return (
    <div
      className="modal d-block saved-trips-backdrop"
      tabIndex="-1"
      style={{ zIndex: 1080 }}
      onClick={onClose}
    >
      <div
        className="modal-dialog modal-dialog-centered modal-lg saved-trips-dialog"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-content">
          <div className="modal-header saved-trips-header">
            <div className="d-flex align-items-center gap-2">
              <span className="saved-trips-header-icon">
                <i className="fas fa-bookmark" />
              </span>
              <div>
                <div className="d-flex align-items-center gap-2">
                  <h5 className="modal-title fw-bold mb-0">My Saved Trips</h5>
                  {user && !loading && (
                    <span className="saved-trips-count-pill">
                      {totalTrips} {totalTrips === 1 ? 'trip' : 'trips'}
                    </span>
                  )}
                </div>
                {user && (
                  <div className="small text-muted" style={{ fontSize: '11.5px', lineHeight: 1.2 }}>
                    Reload routes, attach toll/fuel receipts, or edit trip notes
                  </div>
                )}
              </div>
            </div>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>

          <div className="modal-body" style={{ maxHeight: '76vh', overflowY: 'auto' }}>
            {!user ? (
              <div className="saved-trips-empty my-2">
                <div className="saved-trips-empty-icon">
                  <i className="fas fa-bookmark" />
                </div>
                <h5 className="fw-bold mb-2">Guest Mode Active</h5>
                <p className="text-muted small mb-4 mx-auto" style={{ maxWidth: 440 }}>
                  You are exploring in <strong>Guest Mode</strong>. Sign in or create an account to save routes, compare trips, and upload private receipts.
                </p>
                <button
                  type="button"
                  className="btn btn-sm btn-primary px-3 py-2 fw-semibold"
                  onClick={() => {
                    onClose();
                    openAuthModal('signin');
                  }}
                >
                  <i className="fas fa-sign-in-alt me-1" /> Sign In / Create Account
                </button>
              </div>
            ) : (
              <>
                <div className="saved-trips-toolbar">
                  <div className="saved-trips-search-wrap">
                    <i className="fas fa-search saved-trips-search-icon" />
                    <input
                      type="text"
                      className="form-control form-control-sm saved-trips-search-input"
                      placeholder="Search saved trips by title or city..."
                      value={search}
                      onChange={(e) => {
                        setPage(1);
                        setSearch(e.target.value);
                      }}
                    />
                    {search && (
                      <button
                        type="button"
                        className="saved-trips-search-clear"
                        aria-label="Clear search"
                        onClick={() => {
                          setPage(1);
                          setSearch('');
                        }}
                      >
                        <i className="fas fa-times" />
                      </button>
                    )}
                  </div>

                  <div className="saved-trips-filter-row" role="group" aria-label="Filter by fuel type">
                    {FUEL_FILTER_OPTIONS.map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        className={`saved-trips-filter-btn ${fuelFilter === opt.id ? 'active' : ''}`}
                        onClick={() => {
                          setPage(1);
                          setFuelFilter(opt.id);
                        }}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {tripStats && tripStats.totalTrips > 0 && (
                  <div className="saved-trips-summary-grid" aria-label="Saved trips summary">
                    <div className="saved-trips-summary-card">
                      <div className="saved-trips-summary-label">Total Distance</div>
                      <div className="saved-trips-summary-val">{tripStats.totalDistanceKm.toLocaleString('en-IN')} km</div>
                      <div className="saved-trips-summary-sub">{tripStats.totalTrips} saved {tripStats.totalTrips === 1 ? 'trip' : 'trips'}</div>
                    </div>
                    <div className="saved-trips-summary-card">
                      <div className="saved-trips-summary-label">Total Est. Spend</div>
                      <div className="saved-trips-summary-val text-success">₹{tripStats.totalTrueCost.toLocaleString('en-IN')}</div>
                      <div className="saved-trips-summary-sub">
                        {tripStats.totalTollCost > 0
                          ? `Incl. ₹${tripStats.totalTollCost.toLocaleString('en-IN')} tolls`
                          : 'Fuel estimate'}
                      </div>
                    </div>
                    <div className="saved-trips-summary-card">
                      <div className="saved-trips-summary-label">CNG Savings</div>
                      <div className="saved-trips-summary-val text-primary">₹{tripStats.totalCngSavings.toLocaleString('en-IN')}</div>
                      <div className="saved-trips-summary-sub">vs. Petrol benchmark</div>
                    </div>
                    <div className="saved-trips-summary-card">
                      <div className="saved-trips-summary-label">CO₂ Footprint</div>
                      <div className="saved-trips-summary-val">{tripStats.totalCo2Kg.toLocaleString('en-IN')} kg</div>
                      <div className="saved-trips-summary-sub">Estimated emissions</div>
                    </div>
                  </div>
                )}

                {loading ? (
                  <div className="text-center py-5 text-muted">
                    <i className="fas fa-spinner fa-spin me-2" /> Loading saved journeys from database...
                  </div>
                ) : visibleTrips.length === 0 ? (
                  <div className="saved-trips-empty">
                    <div className="saved-trips-empty-icon">
                      <i className={`fas ${trips.length > 0 || search ? 'fa-filter' : 'fa-route'}`} />
                    </div>
                    <h6 className="fw-bold mb-1">
                      {trips.length > 0 || search ? 'No Matching Saved Trips' : 'No Saved Trips Yet'}
                    </h6>
                    <p className="small text-muted mb-3">
                      {trips.length > 0 || search
                        ? 'Try clearing your search or switching fuel filters.'
                        : 'Plan a journey in the Route Planner and click Save Trip to bookmark it here.'}
                    </p>
                    {(search || fuelFilter !== 'all') && (
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-primary"
                        onClick={() => {
                          setPage(1);
                          setSearch('');
                          setFuelFilter('all');
                        }}
                      >
                        Reset Filters
                      </button>
                    )}
                  </div>
                ) : (
                  visibleTrips.map((trip) => {
                    const fuelMeta = getFuelPillMeta(trip.fuelType);
                    const durationText = formatDuration(trip.durationMinutes);
                    const savedDate = formatSavedDate(trip.createdAt);
                    const stopCount = trip.stops?.length || 0;
                    const stopNames = (trip.stops || []).map((s) => s?.name).filter(Boolean);
                    const hasTollIncluded = Boolean(trip.includeTolls && trip.estimatedTollCost > 0);
                    const primaryCost = hasTollIncluded
                      ? Number(trip.trueTripCost || trip.totalCost)
                      : Number(trip.totalCost);

                    return (
                      <div key={trip._id} className="saved-trip-card">
                        <div className="saved-trip-top">
                          <div style={{ flex: '1 1 280px', minWidth: 0 }}>
                            <div className="saved-trip-title-row">
                              <h6 className="saved-trip-title">
                                <i className="fas fa-map-marker-alt saved-trip-route-dot" />
                                <span>{trip.title}</span>
                              </h6>
                              <span className={`st-pill ${fuelMeta.className}`}>
                                <i className={`fas ${fuelMeta.icon}`} />
                                {fuelMeta.label}
                              </span>
                            </div>

                            <div className="saved-trip-stops-line">
                              <span>
                                <i className="fas fa-location-arrow me-1" />
                                {stopCount + 2} places
                                {stopNames.length > 0 ? ` (via ${stopNames.join(', ')})` : ''}
                              </span>
                              {savedDate && (
                                <span>
                                  <i className="far fa-calendar-alt me-1" />
                                  Saved {savedDate}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="saved-trip-actions">
                            <button
                              type="button"
                              className="btn btn-sm btn-primary saved-trip-load-btn"
                              onClick={() => {
                                onClose();
                                onLoadTrip(trip);
                              }}
                            >
                              <i className="fas fa-external-link-alt" />
                              <span>Load</span>
                            </button>
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-secondary saved-trip-icon-btn"
                              title="Edit title or notes"
                              aria-label="Edit trip"
                              onClick={() => {
                                setEditingTrip(trip);
                                setEditTitle(trip.title || '');
                                setEditNotes(trip.notes || '');
                                setEditEfficiency(String(trip.fuelEfficiency ?? 25));
                                setEditPrice(String(trip.fuelPrice ?? 75.09));
                                setEditIncludeTolls(Boolean(trip.includeTolls));
                              }}
                            >
                              <i className="fas fa-edit" />
                            </button>
                            <label
                              className="btn btn-sm btn-outline-primary saved-trip-icon-btn mb-0"
                              title={uploadingId === trip._id ? 'Uploading receipt...' : 'Upload Receipt'}
                              aria-label="Upload receipt"
                            >
                              <i className={`fas ${uploadingId === trip._id ? 'fa-spinner fa-spin' : 'fa-upload'}`} />
                              <input
                                type="file"
                                accept=".jpg,.jpeg,.png,.webp,.pdf"
                                hidden
                                disabled={uploadingId === trip._id}
                                onChange={(e) => {
                                  const file = e.target.files?.[0];
                                  e.target.value = '';
                                  if (file) handleUploadReceipt(trip._id, file);
                                }}
                              />
                            </label>
                            {trip.attachment && (
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-success saved-trip-icon-btn"
                                title="View Private Receipt"
                                aria-label="View private receipt"
                                onClick={() => handleViewReceipt(trip)}
                              >
                                <i className="fas fa-eye" />
                              </button>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger saved-trip-icon-btn"
                              title="Delete Trip"
                              aria-label="Delete trip"
                              onClick={() =>
                                setConfirmDeleteId((prev) => (prev === trip._id ? null : trip._id))
                              }
                            >
                              <i className="fas fa-trash" />
                            </button>
                          </div>
                        </div>

                        <div className="saved-trip-metrics">
                          <div className="saved-trip-stat">
                            <div className="saved-trip-stat-label">Distance &amp; Time</div>
                            <div className="saved-trip-stat-value">
                              {Number(trip.distanceKm).toFixed(1)} km
                            </div>
                            <div className="saved-trip-stat-sub">
                              {durationText ? `Est. ${durationText}` : 'Road distance'}
                            </div>
                          </div>

                          <div className="saved-trip-stat">
                            <div className="saved-trip-stat-label">
                              {hasTollIncluded ? 'Fuel + Toll Cost' : 'Estimated Fuel Cost'}
                            </div>
                            <div className="saved-trip-stat-value text-success">
                              ₹{primaryCost.toFixed(2)}
                            </div>
                            <div className="saved-trip-stat-sub">
                              {hasTollIncluded
                                ? `Fuel ₹${Number(trip.totalCost).toFixed(0)} + Toll ₹${Number(trip.estimatedTollCost).toFixed(0)}`
                                : trip.fuelEfficiency
                                ? `${trip.fuelEfficiency} km/unit @ ₹${trip.fuelPrice}`
                                : 'Saved estimate'}
                            </div>
                          </div>

                          <div className="saved-trip-stat">
                            <div className="saved-trip-stat-label">Route &amp; Rates</div>
                            <div className="saved-trip-stat-value" style={{ fontSize: '12.5px' }}>
                              {trip.routeSummary?.routeLabel || 'Standard Route'}
                            </div>
                            <div className="saved-trip-stat-sub">
                              {trip.routeSummary?.highwayPercent != null
                                ? `${trip.routeSummary.highwayPercent}% Hwy • Q${trip.routeSummary.roadQualityScore || 0}`
                                : trip.cityName || 'Reference rates'}
                            </div>
                          </div>
                        </div>

                        {(trip.routeSummary?.routeLabel ||
                          (!trip.includeTolls && trip.estimatedTollCost > 0) ||
                          trip.cityName ||
                          trip.attachment) && (
                          <div className="saved-trip-pills">
                            {trip.routeSummary?.routeLabel && (
                              <span className="st-pill st-pill-corridor">
                                <i className="fas fa-road" />
                                {trip.routeSummary.routeLabel} ({trip.routeSummary.highwayPercent || 0}% Hwy &bull; Q
                                {trip.routeSummary.roadQualityScore || 0})
                              </span>
                            )}
                            {!trip.includeTolls && trip.estimatedTollCost > 0 && (
                              <span className="st-pill st-pill-toll">
                                <i className="fas fa-ticket-alt" />
                                Est. Toll ₹{Math.round(Number(trip.estimatedTollCost))}
                              </span>
                            )}
                            {trip.cityName && (
                              <span className="st-pill st-pill-city">
                                <i className="fas fa-city" />
                                {trip.cityName}
                              </span>
                            )}
                            {trip.attachment && (
                              <button
                                type="button"
                                className="st-pill st-pill-receipt"
                                onClick={() => handleViewReceipt(trip)}
                              >
                                <i className="fas fa-paperclip" />
                                Receipt Attached
                              </button>
                            )}
                          </div>
                        )}

                        {trip.notes && (
                          <div className="saved-trip-notes">
                            <strong>Notes:</strong> {trip.notes}
                          </div>
                        )}

                        {confirmDeleteId === trip._id && (
                          <div className="saved-trip-confirm-bar">
                            <span>
                              <i className="fas fa-exclamation-triangle text-danger me-2" />
                              Permanently delete <strong>{trip.title}</strong>?
                            </span>
                            <div className="d-flex gap-2">
                              <button
                                type="button"
                                className="btn btn-sm btn-outline-secondary"
                                disabled={deletingId === trip._id}
                                onClick={() => setConfirmDeleteId(null)}
                              >
                                Cancel
                              </button>
                              <button
                                type="button"
                                className="btn btn-sm btn-danger"
                                disabled={deletingId === trip._id}
                                onClick={() => handleConfirmDelete(trip)}
                              >
                                {deletingId === trip._id ? 'Deleting...' : 'Confirm Delete'}
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                )}

                {pages > 1 && (
                  <div className="d-flex justify-content-center align-items-center gap-2 mt-3">
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={page <= 1}
                      onClick={() => setPage((p) => Math.max(1, p - 1))}
                    >
                      Previous
                    </button>
                    <span className="small font-monospace">
                      Page {page} of {pages}
                    </span>
                    <button
                      type="button"
                      className="btn btn-sm btn-outline-secondary"
                      disabled={page >= pages}
                      onClick={() => setPage((p) => Math.min(pages, p + 1))}
                    >
                      Next
                    </button>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {editingTrip && (
        <div
          className="modal d-block saved-trips-backdrop"
          tabIndex="-1"
          style={{ zIndex: 1090 }}
          onClick={() => setEditingTrip(null)}
        >
          <div className="modal-dialog modal-dialog-centered saved-trips-dialog" onClick={(e) => e.stopPropagation()}>
            <form className="modal-content" onSubmit={handleSaveEdit}>
              <div className="modal-header">
                <h6 className="modal-title fw-bold">
                  <i className="fas fa-edit text-primary me-2" />
                  Edit Trip
                </h6>
                <button type="button" className="btn-close" aria-label="Close" onClick={() => setEditingTrip(null)} />
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Title</label>
                  <input
                    type="text"
                    className="form-control form-control-sm"
                    maxLength={120}
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Efficiency (km/unit)</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      min="1"
                      max="500"
                      step="0.1"
                      required
                      value={editEfficiency}
                      onChange={(e) => setEditEfficiency(e.target.value)}
                    />
                  </div>
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Fuel Price (₹/unit)</label>
                    <input
                      type="number"
                      className="form-control form-control-sm"
                      min="1"
                      max="10000"
                      step="0.01"
                      required
                      value={editPrice}
                      onChange={(e) => setEditPrice(e.target.value)}
                    />
                  </div>
                </div>
                {Number(editingTrip.estimatedTollCost) > 0 && (
                  <div className="form-check form-switch mb-3">
                    <input
                      id="edit-trip-tolls"
                      type="checkbox"
                      className="form-check-input"
                      checked={editIncludeTolls}
                      onChange={(e) => setEditIncludeTolls(e.target.checked)}
                    />
                    <label htmlFor="edit-trip-tolls" className="form-check-label small fw-semibold">
                      Include FASTag toll estimate (+₹{Math.round(Number(editingTrip.estimatedTollCost))})
                    </label>
                  </div>
                )}
                <div>
                  <label className="form-label small fw-semibold">Notes</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="3"
                    maxLength={500}
                    placeholder="Add trip remarks, toll notes, or fuel station reminders..."
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => setEditingTrip(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-sm btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptPreview && (
        <div
          className="modal d-block saved-trips-backdrop"
          tabIndex="-1"
          style={{ zIndex: 1095 }}
          onClick={closeReceiptPreview}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered saved-trips-dialog" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title fw-bold">
                  <i className="fas fa-receipt text-success me-2" />
                  Private Receipt: {receiptPreview.title}
                </h6>
                <button type="button" className="btn-close" aria-label="Close" onClick={closeReceiptPreview} />
              </div>
              <div className="modal-body text-center">
                {receiptPreview.contentType.includes('pdf') ? (
                  <iframe
                    src={receiptPreview.blobUrl}
                    title={receiptPreview.title}
                    style={{ width: '100%', height: 460, border: 'none', borderRadius: 8 }}
                  />
                ) : (
                  <img
                    src={receiptPreview.blobUrl}
                    alt={`Receipt for ${receiptPreview.title}`}
                    className="img-fluid rounded border"
                    style={{ maxHeight: 460 }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
