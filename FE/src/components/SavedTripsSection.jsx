import { useCallback, useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function SavedTripsSection({ refreshKey, onCountChange, onLoadTrip }) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [trips, setTrips] = useState([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [pages, setPages] = useState(1);
  const [total, setTotal] = useState(0);

  const [editingTrip, setEditingTrip] = useState(null);
  const [editTitle, setEditTitle] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);

  const [uploadingId, setUploadingId] = useState(null);
  const [receiptPreview, setReceiptPreview] = useState(null);

  const fetchTrips = useCallback(async () => {
    if (!user) {
      setTrips([]);
      setTotal(0);
      if (onCountChange) onCountChange(0);
      return;
    }
    setLoading(true);
    try {
      const res = await api.trips.getAll({ page, limit: 20, q: search.trim() });
      const list = Array.isArray(res.trips) ? res.trips : [];
      setTrips(list);
      setPages(res.pages || 1);
      setTotal(res.total ?? list.length);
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
    fetchTrips();
  }, [fetchTrips, refreshKey]);

  useEffect(() => {
    return () => {
      if (receiptPreview?.blobUrl) {
        URL.revokeObjectURL(receiptPreview.blobUrl);
      }
    };
  }, [receiptPreview]);

  const handleDelete = async (trip) => {
    if (!window.confirm(`Delete saved trip "${trip.title}"?`)) return;
    try {
      await api.trips.remove(trip._id);
      showToast('Trip deleted.', 'info');
      fetchTrips();
    } catch (err) {
      showToast(err.message || 'Failed to delete trip.', 'error');
    }
  };

  const openEdit = (trip) => {
    setEditingTrip(trip);
    setEditTitle(trip.title || '');
    setEditNotes(trip.notes || '');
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
    if (receiptPreview?.blobUrl) {
      URL.revokeObjectURL(receiptPreview.blobUrl);
    }
    setReceiptPreview(null);
  };

  if (!user) {
    return (
      <section className="card border shadow-sm p-5 text-center mb-5">
        <i className="fas fa-lock fa-2x text-primary mb-3" />
        <h5 className="fw-bold">Sign In to Access Saved Trips</h5>
        <p className="text-muted small mx-auto mb-4" style={{ maxWidth: 460 }}>
          Saved trips, cost comparisons, and private toll/fuel receipts are tied to your authenticated MongoDB account.
        </p>
        <div>
          <button type="button" className="btn btn-primary px-4" onClick={() => openAuthModal('signin')}>
            Sign In / Create Account
          </button>
        </div>
      </section>
    );
  }

  return (
    <section className="mb-5">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
        <div>
          <h4 className="fw-bold mb-1">
            <i className="fas fa-bookmark text-primary me-2" /> Saved Trips ({total})
          </h4>
          <p className="text-muted small mb-0">
            All totals and multi-fuel comparisons are computed server-side and escaped automatically in React JSX.
          </p>
        </div>
        <div className="d-flex gap-2" style={{ minWidth: 280 }}>
          <input
            type="search"
            className="form-control"
            placeholder="Search saved trips..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-5 text-muted">
          <div className="spinner-border spinner-border-sm me-2" /> Loading trips...
        </div>
      ) : trips.length === 0 ? (
        <div className="card border p-5 text-center text-muted">
          No saved trips found. Calculate a route in the Route Planner and click <strong>Save Trip</strong>.
        </div>
      ) : (
        <div className="d-flex flex-column gap-3">
          {trips.map((trip) => (
            <div className="card border shadow-sm" key={trip._id}>
              <div className="card-body d-flex justify-content-between align-items-start flex-wrap gap-3">
                <div style={{ minWidth: 240, flex: '1 1 320px' }}>
                  <div className="d-flex align-items-center gap-2 flex-wrap mb-1">
                    <h6 className="fw-bold text-primary mb-0">{trip.title}</h6>
                    <span className="badge bg-secondary-subtle text-dark border text-uppercase">
                      {trip.fuelType}
                    </span>
                    {trip.attachment && (
                      <span className="badge bg-success-subtle text-success border">
                        <i className="fas fa-paperclip me-1" /> Private Receipt
                      </span>
                    )}
                  </div>
                  <div className="small text-muted mb-1">
                    {trip.origin?.name} →{' '}
                    {trip.stops?.length ? `${trip.stops.map((s) => s.name).join(' → ')} → ` : ''}
                    {trip.destination?.name}
                  </div>
                  <div className="small font-monospace">
                    <strong>{Number(trip.distanceKm).toFixed(1)} km</strong> &bull;{' '}
                    <strong>₹{Number(trip.totalCost).toFixed(2)}</strong>
                    {trip.comparison?.savingsVsPetrol !== undefined && (
                      <span className="text-success ms-2">
                        (CNG saves ₹{Number(trip.comparison.savingsVsPetrol).toFixed(2)})
                      </span>
                    )}
                  </div>
                  {trip.notes && (
                    <div className="small text-muted mt-2 p-2 rounded bg-light border">
                      <strong>Notes:</strong> {trip.notes}
                    </div>
                  )}
                </div>

                <div className="d-flex flex-wrap gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-primary"
                    onClick={() => onLoadTrip(trip)}
                  >
                    <i className="fas fa-route me-1" /> Load
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    onClick={() => openEdit(trip)}
                  >
                    <i className="fas fa-edit me-1" /> Edit
                  </button>
                  <label className="btn btn-sm btn-outline-primary mb-0">
                    <i className="fas fa-upload me-1" />
                    {uploadingId === trip._id ? 'Uploading...' : trip.attachment ? 'Replace Receipt' : 'Upload Receipt'}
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
                      onClick={() => handleViewReceipt(trip)}
                    >
                      <i className="fas fa-eye me-1" /> View Receipt
                    </button>
                  )}
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-danger"
                    onClick={() => handleDelete(trip)}
                    aria-label={`Delete ${trip.title}`}
                  >
                    <i className="fas fa-trash" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="d-flex justify-content-center align-items-center gap-2 mt-4">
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

      {/* Edit Trip Modal */}
      {editingTrip && (
        <div
          className="modal d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.6)', zIndex: 1080 }}
          onClick={() => setEditingTrip(null)}
        >
          <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <form className="modal-content" onSubmit={handleSaveEdit}>
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Edit Saved Trip</h5>
                <button type="button" className="btn-close" onClick={() => setEditingTrip(null)} />
              </div>
              <div className="modal-body">
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Title</label>
                  <input
                    type="text"
                    className="form-control"
                    maxLength={120}
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                </div>
                <div className="mb-0">
                  <label className="form-label small fw-semibold">Notes</label>
                  <textarea
                    className="form-control"
                    rows="3"
                    maxLength={500}
                    value={editNotes}
                    onChange={(e) => setEditNotes(e.target.value)}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-outline-secondary" onClick={() => setEditingTrip(null)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary" disabled={savingEdit}>
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Private Receipt Preview Modal */}
      {receiptPreview && (
        <div
          className="modal d-block"
          tabIndex="-1"
          style={{ backgroundColor: 'rgba(15, 23, 42, 0.7)', zIndex: 1085 }}
          onClick={closeReceiptPreview}
        >
          <div className="modal-dialog modal-lg modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
            <div className="modal-content">
              <div className="modal-header">
                <h5 className="modal-title fw-bold">Receipt: {receiptPreview.title}</h5>
                <button type="button" className="btn-close" onClick={closeReceiptPreview} />
              </div>
              <div className="modal-body text-center">
                {receiptPreview.contentType.includes('pdf') ? (
                  <iframe
                    src={receiptPreview.blobUrl}
                    title={receiptPreview.title}
                    style={{ width: '100%', height: 480, border: 'none' }}
                  />
                ) : (
                  <img
                    src={receiptPreview.blobUrl}
                    alt={`Receipt for ${receiptPreview.title}`}
                    className="img-fluid rounded border"
                    style={{ maxHeight: 480 }}
                  />
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
