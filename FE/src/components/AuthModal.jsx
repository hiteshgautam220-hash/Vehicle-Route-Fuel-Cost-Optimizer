import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function AuthModal({ onAuthSuccess }) {
  const { authModal, openAuthModal, closeAuthModal, login, register } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState(authModal.mode || 'signin');
  const [submitting, setSubmitting] = useState(false);

  const [signInForm, setSignInForm] = useState({ email: '', password: '' });
  const [signUpForm, setSignUpForm] = useState({
    name: '',
    email: '',
    fuelPreference: 'cng',
    vehicleMileage: '24',
    password: ''
  });

  useEffect(() => {
    setMode(authModal.mode || 'signin');
  }, [authModal.mode, authModal.open]);

  if (!authModal.open) return null;

  const handleSignIn = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await login({
        email: signInForm.email.trim(),
        password: signInForm.password
      });
      showToast(res.message || 'Signed in successfully!', 'success');
      setSignInForm({ email: '', password: '' });
      if (onAuthSuccess) onAuthSuccess();
    } catch (err) {
      showToast(err.message || 'Sign in failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    if (signUpForm.password.length < 10 || signUpForm.password.length > 128) {
      showToast('Password must be between 10 and 128 characters long.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await register({
        name: signUpForm.name.trim(),
        email: signUpForm.email.trim().toLowerCase(),
        fuelPreference: signUpForm.fuelPreference,
        vehicleMileage: Number(signUpForm.vehicleMileage) || 24,
        password: signUpForm.password
      });
      showToast(res.message || 'Account created!', 'success');
      setSignUpForm({ name: '', email: '', fuelPreference: 'cng', vehicleMileage: '24', password: '' });
      if (onAuthSuccess) onAuthSuccess();
    } catch (err) {
      showToast(err.message || 'Registration failed.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="modal d-block"
      tabIndex="-1"
      role="dialog"
      aria-modal="true"
      style={{ backgroundColor: 'rgba(15, 23, 42, 0.65)', zIndex: 1080 }}
      onClick={closeAuthModal}
    >
      <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content border-0 shadow-lg">
          <div className="modal-header border-bottom">
            <h5 className="modal-title fw-bold">
              <i className="fas fa-shield-alt text-primary me-2" />
              {mode === 'signin' ? 'Sign In to RouteWise' : 'Create RouteWise Account'}
            </h5>
            <button type="button" className="btn-close" aria-label="Close" onClick={closeAuthModal} />
          </div>

          <div className="modal-body p-4">
            <div className="btn-group w-100 mb-4" role="group">
              <button
                type="button"
                className={`btn ${mode === 'signin' ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => {
                  setMode('signin');
                  openAuthModal('signin');
                }}
              >
                Sign In
              </button>
              <button
                type="button"
                className={`btn ${mode === 'signup' ? 'btn-primary' : 'btn-outline-secondary'}`}
                onClick={() => {
                  setMode('signup');
                  openAuthModal('signup');
                }}
              >
                Create Account
              </button>
            </div>

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn}>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="you@example.com"
                    value={signInForm.email}
                    onChange={(e) => setSignInForm({ ...signInForm, email: e.target.value })}
                    required
                    autoComplete="email"
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Password</label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder="Enter your password"
                    value={signInForm.password}
                    onChange={(e) => setSignInForm({ ...signInForm, password: e.target.value })}
                    required
                    autoComplete="current-password"
                  />
                </div>
                <button type="submit" className="btn btn-primary w-100 py-2" disabled={submitting}>
                  {submitting ? 'Authenticating...' : 'Sign In'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleSignUp}>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Full Name</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Your name"
                    value={signUpForm.name}
                    onChange={(e) => setSignUpForm({ ...signUpForm, name: e.target.value })}
                    required
                    minLength={2}
                    maxLength={60}
                  />
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Email Address</label>
                  <input
                    type="email"
                    className="form-control"
                    placeholder="you@example.com"
                    value={signUpForm.email}
                    onChange={(e) => setSignUpForm({ ...signUpForm, email: e.target.value })}
                    required
                    autoComplete="email"
                  />
                </div>
                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-semibold">Fuel Preference</label>
                    <select
                      className="form-select"
                      value={signUpForm.fuelPreference}
                      onChange={(e) => setSignUpForm({ ...signUpForm, fuelPreference: e.target.value })}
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
                      value={signUpForm.vehicleMileage}
                      onChange={(e) => setSignUpForm({ ...signUpForm, vehicleMileage: e.target.value })}
                      required
                    />
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Password</label>
                  <input
                    type="password"
                    className="form-control"
                    placeholder="Minimum 10 characters"
                    value={signUpForm.password}
                    onChange={(e) => setSignUpForm({ ...signUpForm, password: e.target.value })}
                    required
                    minLength={10}
                    maxLength={128}
                    autoComplete="new-password"
                  />
                  <div className="form-text">
                    Use 10–128 characters and avoid common passwords.
                  </div>
                </div>
                <button type="submit" className="btn btn-success w-100 py-2" disabled={submitting}>
                  {submitting ? 'Creating Account...' : 'Create Account'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
