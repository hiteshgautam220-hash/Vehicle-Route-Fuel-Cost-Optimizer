import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SavedTripsSection({ open, onClose, refreshKey, onCountChange, onLoadTrip }) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);

  const [editingTrip, setEditingTrip] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [uploadingId, setUploadingId] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);

  const fetchTrips = useCallback(async () => {
    if (!user) {
      setTrips([]);
      if (onCountChange) onCountChange(0);
      return;
    }
    setLoading(true);
    try {
      const res = await api.trips.getAll({ page, limit: 20, q: search.trim() });
      const list = Array.isArray(res.trips) ? res.trips : [];
      setTrips(list);
      setPages(res.pages || 1);
      if (onCountChange && !search.trim()) {
        onCountChange(res.total ?? list.length);
      }
    } catch (err) {
      showToast(err.message || 'Failed to load saved trips.', 'error');
    } finally {
      setLoading(false);
    }
  }, [user, page, search, onCountChange, showToast]);

  useEffect(() => {
    if (open) fetchTrips();
  }, [open, fetchTrips, refreshKey]);

  useEffect(() => {
    return () => {
      if (receiptPreview?.blobUrl) URL.revokeObjectURL(receiptPreview.blobUrl);
    };
  }, [receiptPreview]);

  if (!open) return null;

  const handleDelete = async (trip) => {
    if (!window.confirm(`Are you sure you want to permanently delete "${trip.title}"?`)) return;
    try {
      await api.trips.remove(trip._id);
      showToast('Trip removed from database.', 'info');
      fetchTrips();
    } catch (err) {
      showToast(err.message || 'Failed to delete trip.', 'error');
    }
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingTrip) return;
    setSavingEdit(true);
    try {
      await api.trips.update(editingTrip._id, {
        title: editTitle.trim(),
        notes: editNotes.trim()
      });
      showToast('Trip updated!', 'success');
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
      className="modal d-block"
      tabIndex="-1"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1080 }}
      onClick={onClose}
    >
      <div className="modal-dialog modal-dialog-centered modal-lg" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content">
          <div className="modal-header">
            <h5 className="modal-title fw-bold">
              <i className="fas fa-bookmark text-primary me-2" />My Saved Trips
            </h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>

          <div className="modal-body" style={{ maxHeight: '75vh', overflowY: 'auto' }}>
            {!user ? (
              <div className="text-center py-4">
                <div className="mb-3">
                  <span
                    className="d-inline-flex align-items-center justify-content-center bg-primary bg-opacity-10 text-primary rounded-circle"
                    style={{ width: 60, height: 60, fontSize: 26 }}
                  >
                    <i className="fas fa-bookmark" />
                  </span>
                </div>
                <h5 className="fw-bold text-dark mb-2">Guest Mode Active</h5>
                <p className="text-muted small mb-4 mx-auto" style={{ maxWidth: 440 }}>
                  You are exploring in <strong>Guest Mode</strong>. Saved trips and private receipts are securely stored in MongoDB under user accounts.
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
                <div className="mb-3">
                  <input
                    type="search"
                    className="form-control form-control-sm"
                    placeholder="Search saved trips by title or city..."
                    value={search}
                    onChange={(e) => {
                      setPage(1);
                      setSearch(e.target.value);
                    }}
                  />
                </div>

                {loading ? (
                  <div className="text-center py-4 text-muted">
                    <i className="fas fa-spinner fa-spin me-2" /> Loading saved journeys from database...
                  </div>
                ) : trips.length === 0 ? (
                  <div className="text-center py-4 text-muted">
                    <i className="fas fa-bookmark fa-2x mb-2 text-secondary opacity-50 d-block" />
                    <h6 className="fw-bold text-dark">No Saved Trips Found</h6>
                    <p className="small text-muted mb-0">
                      Plan a journey in the Route Planner and click <strong>&ldquo;Save Trip&rdquo;</strong> to bookmark it!
                    </p>
                  </div>
                ) : (
                  trips.map((trip) => (
                    <div
                      key={trip._id}
                      className="p-3 border rounded-3 mb-2 bg-light d-flex justify-content-between align-items-center flex-wrap gap-2"
                    >
                      <div style={{ flex: '1 1 260px' }}>
                        <h6 className="fw-bold mb-1 text-primary">
                          <i className="fas fa-map-marker-alt me-1" /> {trip.title}
                        </h6>
                        <small className="text-muted d-block">
                          {(trip.stops?.length || 0) + 2} places &bull; {Number(trip.distanceKm).toFixed(1)} km &bull;{' '}
                          {trip.includeTolls && trip.estimatedTollCost > 0 ? (
                            <>
                              ₹{Number(trip.trueTripCost || trip.totalCost).toFixed(2)}{' '}
                              <span className="text-muted">
                                (Fuel ₹{Number(trip.totalCost).toFixed(0)} + Toll ₹{Number(trip.estimatedTollCost).toFixed(0)})
                              </span>
                            </>
                          ) : (
                            <>₹{Number(trip.totalCost).toFixed(2)}</>
                          )}{' '}
                          &bull;{' '}
                          <span className="badge bg-secondary-subtle text-dark border text-uppercase">
                            {trip.fuelType || 'CNG'}
                          </span>
                          {trip.routeSummary?.routeLabel && (
                            <span className="badge bg-info-subtle text-dark border ms-1">
                              {trip.routeSummary.routeLabel} ({trip.routeSummary.highwayPercent || 0}% Hwy &bull; Q{trip.routeSummary.roadQualityScore || 0})
                            </span>
                          )}
                          {!trip.includeTolls && trip.estimatedTollCost > 0 && (
                            <span className="badge bg-warning-subtle text-dark border ms-1">
                              Est. Toll ₹{trip.estimatedTollCost}
                            </span>
                          )}
                          {trip.attachment && (
                            <span className="badge bg-success-subtle text-success border ms-1">
                              <i className="fas fa-paperclip me-1" /> Receipt
                            </span>
                          )}
                        </small>
                        {trip.notes && (
                          <div className="small text-muted mt-1">
                            <strong>Notes:</strong> {trip.notes}
                          </div>
                        )}
                      </div>

                      <div className="d-flex flex-wrap gap-2">
                        <button
                          type="button"
                          className="btn btn-sm btn-primary"
                          onClick={() => {
                            onClose();
                            onLoadTrip(trip);
                          }}
                        >
                          <i className="fas fa-external-link-alt me-1" /> Load
                        </button>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-secondary"
                          onClick={() => {
                            setEditingTrip(trip);
                            setEditTitle(trip.title || '');
                            setEditNotes(trip.notes || '');
                          }}
                        >
                          <i className="fas fa-edit" />
                        </button>
                        <label className="btn btn-sm btn-outline-primary mb-0" title="Upload Receipt">
                          <i className="fas fa-upload" />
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
                            className="btn btn-sm btn-outline-success"
                            title="View Private Receipt"
                            onClick={() => handleViewReceipt(trip)}
                          >
                            <i className="fas fa-eye" />
                          </button>
                        )}
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger"
                          onClick={() => handleDelete(trip)}
                        >
                          <i className="fas fa-trash" />
                        </button>
                      </div>
                    </div>
                  ))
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
                    <span className="small font-monospace">Page {page} of {pages}</span>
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
          className="modal d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.5)', zIndex: 1090 }}
          onClick={() => setEditingTrip(null)}
        >
          <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <form className="modal-content" onSubmit={handleSaveEdit}>
              <div className="modal-header">
                <h6 className="modal-title fw-bold">Edit Trip</h6>
                <button type="button" className="btn-close" onClick={() => setEditingTrip(null)} />
              </div>
              <div className="modal-body">
                <div className="mb-2">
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
                <div>
                  <label className="form-label small fw-semibold">Notes</label>
                  <textarea
                    className="form-control form-control-sm"
                    rows="3"
                    maxLength={500}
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
                  {savingEdit ? 'Saving...' : 'Save'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {receiptPreview && (
        <div
          className="modal d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1095 }}
          onClick={closeReceiptPreview}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h6 className="modal-title fw-bold">Private Receipt: {receiptPreview.title}</h6>
                <button type="button" className="btn-close" onClick={closeReceiptPreview} />
              </div>
              <div className="modal-body text-center">
                {receiptPreview.contentType.includes('pdf') ? (
                  <iframe
                    src={receiptPreview.blobUrl}
                    title={receiptPreview.title}
                    style={{ width: '100%', height: 460, border: 'none' }}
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
