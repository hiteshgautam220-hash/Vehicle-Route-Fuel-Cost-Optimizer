import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const ALLOWED_AVATAR_TYPES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_AVATAR_BYTES = 2 * 1024 * 1024;
const FUEL_MILEAGE_HINTS = {
  cng: 'Typical CNG mileage: 22–28 km/kg',
  petrol: 'Typical Petrol mileage: 14–18 km/L',
  diesel: 'Typical Diesel mileage: 18–24 km/L'
};

export default function ProfileModal({ open, onClose }) {
  const { user, updateProfile, uploadAvatar } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState('');
  const [fuelPreference, setFuelPreference] = useState('cng');
  const [vehicleMileage, setVehicleMileage] = useState('24');
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (user) {
      setName(user.name || '');
      setFuelPreference(user.fuelPreference || 'cng');
      setVehicleMileage(String(user.vehicleMileage || 24));
    }
  }, [user, open]);

  useEffect(() => {
    if (!open) return undefined;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [open, onClose]);

  if (!open || !user) return null;

  const handleSave = async (e) => {
    e.preventDefault();
    const trimmedName = name.trim();
    const mileageNum = Number(vehicleMileage);

    if (trimmedName.length < 2) {
      showToast('Full name must be at least 2 characters.', 'error');
      return;
    }
    if (!Number.isFinite(mileageNum) || mileageNum < 1 || mileageNum > 500) {
      showToast('Vehicle mileage must be between 1 and 500 km/unit.', 'error');
      return;
    }

    setSaving(true);
    try {
      await updateProfile({
        name: trimmedName,
        fuelPreference,
        vehicleMileage: mileageNum
      });
      showToast('Profile updated successfully!', 'success');
      onClose();
    } catch (err) {
      showToast(err.message || 'Failed to update profile.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_AVATAR_TYPES.has(file.type)) {
      showToast('Please select a JPG, PNG, or WebP image.', 'error');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_AVATAR_BYTES) {
      showToast('Avatar image must be 2 MB or smaller.', 'error');
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      await uploadAvatar(file);
      showToast('Avatar uploaded successfully!', 'success');
    } catch (err) {
      showToast(err.message || 'Avatar upload failed.', 'error');
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      aria-labelledby="profile-modal-title"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1080 }}
      onClick={onClose}
    >
      <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content border-0 shadow-lg">
          <div className="modal-header border-bottom">
            <h5 id="profile-modal-title" className="modal-title fw-bold">
              <i className="fas fa-user-cog text-primary me-2" /> Profile &amp; Vehicle Settings
            </h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={onClose} />
          </div>

          <div className="modal-body p-4">
            <div className="d-flex align-items-center gap-3 mb-4 pb-3 border-bottom">
              {user.avatar ? (
                <img
                  src={user.avatar}
                  alt={user.name}
                  className="rounded-circle object-fit-cover border"
                  style={{ width: 64, height: 64 }}
                />
              ) : (
                <div
                  className="rounded-circle bg-primary text-white d-flex align-items-center justify-content-center fw-bold fs-4"
                  style={{ width: 64, height: 64 }}
                >
                  {(user.name || 'RW').slice(0, 2).toUpperCase()}
                </div>
              )}
              <div>
                <div className="fw-bold">{user.name}</div>
                <div className="small text-muted mb-2">{user.email}</div>
                <label className="btn btn-sm btn-outline-primary mb-0">
                  <i className="fas fa-camera me-1" />
                  {uploading ? 'Uploading...' : 'Upload Avatar (JPG/PNG/WebP)'}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    hidden
                    disabled={uploading}
                    onChange={handleAvatarChange}
                  />
                </label>
              </div>
            </div>

            <form onSubmit={handleSave}>
              <div className="mb-3">
                <label className="form-label small fw-semibold">Full Name</label>
                <input
                  type="text"
                  className="form-control"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  minLength={2}
                  maxLength={60}
                  required
                />
              </div>
              <div className="row g-2 mb-2">
                <div className="col-6">
                  <label className="form-label small fw-semibold">Preferred Fuel</label>
                  <select
                    className="form-select"
                    value={fuelPreference}
                    onChange={(e) => setFuelPreference(e.target.value)}
                  >
                    <option value="cng">CNG</option>
                    <option value="petrol">Petrol</option>
                    <option value="diesel">Diesel</option>
                  </select>
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">Mileage (km/unit)</label>
                  <input
                    type="number"
                    className="form-control"
                    min="1"
                    max="500"
                    step="0.5"
                    value={vehicleMileage}
                    onChange={(e) => setVehicleMileage(e.target.value)}
                    required
                  />
                </div>
              </div>
              <div className="form-text mb-3">{FUEL_MILEAGE_HINTS[fuelPreference]}</div>
              <button type="submit" className="btn btn-primary w-100" disabled={saving}>
                {saving ? 'Saving...' : 'Save Profile'}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
