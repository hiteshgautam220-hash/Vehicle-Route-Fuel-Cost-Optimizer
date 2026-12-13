import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export default function AuthModal({ onAuthSuccess }) {
  const { authModal, openAuthModal, closeAuthModal, login, register } = useAuth();
  const { showToast } = useToast();

  const [mode, setMode] = useState(authModal.mode || 'signin');
  const [submitting, setSubmitting] = useState(false);
  const [showSignInPw, setShowSignInPw] = useState(false);
  const [showSignUpPw, setShowSignUpPw] = useState(false);
  const [authError, setAuthError] = useState('');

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
    setAuthError('');
  }, [authModal.mode, authModal.open]);

  if (!authModal.open) return null;

  const handleSignIn = async (e) => {
    e.preventDefault();
    setAuthError('');
    const cleanEmail = signInForm.email.trim().toLowerCase();
    if (!cleanEmail || !signInForm.password) {
      const msg = 'Please enter both your email address and password.';
      setAuthError(msg);
      showToast(msg, 'warning');
      return;
    }
    setSubmitting(true);
    try {
      const res = await login({
        email: cleanEmail,
        password: signInForm.password
      });
      showToast(res.message || 'Welcome back to RouteWise!', 'success');
      setSignInForm({ email: '', password: '' });
      setShowSignInPw(false);
      if (onAuthSuccess) onAuthSuccess();
    } catch (err) {
      const msg = err.message || 'Login failed. Please verify your email and password.';
      setAuthError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSignUp = async (e) => {
    e.preventDefault();
    setAuthError('');
    if (signUpForm.password.length < 10 || signUpForm.password.length > 128) {
      const msg = 'Password must be between 10 and 128 characters long.';
      setAuthError(msg);
      showToast(msg, 'warning');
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
      showToast(res.message || 'Account created successfully!', 'success');
      setSignUpForm({ name: '', email: '', fuelPreference: 'cng', vehicleMileage: '24', password: '' });
      setShowSignUpPw(false);
      if (onAuthSuccess) onAuthSuccess();
    } catch (err) {
      const msg = err.message || 'Registration failed.';
      setAuthError(msg);
      showToast(msg, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div id="auth-gateway-view" style={{ display: 'flex' }} onClick={closeAuthModal}>
      <div className="container d-flex justify-content-center">
        <div
          className="auth-portal-card row g-0 animate-pop"
          onClick={(e) => e.stopPropagation()}
        >
          <button
            type="button"
            className="auth-gateway-close-btn"
            onClick={closeAuthModal}
            title="Close / Continue in Guest Mode"
            aria-label="Close"
          >
            <i className="fas fa-times" />
          </button>

          {/* Left Side: Hero & Value Proposition */}
          <div className="col-lg-5 auth-hero-side">
            <div>
              <div className="d-flex align-items-center gap-2 mb-4">
                <span className="brand-icon-wrapper"><i className="fas fa-route" /></span>
                <span className="fs-4 fw-bold text-white">
                  Route<span className="text-success">Wise</span>
                </span>
              </div>
              <h2 className="fw-bold mb-3 text-white">From ➔ To Journey &amp; Fuel Cost Calculator</h2>
              <p className="text-light opacity-75 small mb-4">
                Calculate exact highway distances across 4,000+ Indian cities and compare real-time fuel quantities (Litres/kg) and prices across Petrol, Diesel, and CNG.
              </p>

              <div className="d-flex flex-column gap-2 mb-4">
                <div className="d-flex align-items-center gap-2 small text-light">
                  <i className="fas fa-check-circle text-success" />
                  <span>Live Road Distance on Map (km)</span>
                </div>
                <div className="d-flex align-items-center gap-2 small text-light">
                  <i className="fas fa-check-circle text-success" />
                  <span>Petrol vs Diesel vs CNG Amount &amp; Cost</span>
                </div>
                <div className="d-flex align-items-center gap-2 small text-light">
                  <i className="fas fa-check-circle text-success" />
                  <span>15+ Indian Metro Reference Rates</span>
                </div>
              </div>
            </div>

            <div className="p-3 rounded-3 bg-white bg-opacity-10 border border-white border-opacity-10">
              <div className="d-flex justify-content-between align-items-center small text-light mb-1">
                <span>Today&apos;s Reference Rates:</span>
                <span className="badge bg-success">Live</span>
              </div>
              <div className="d-flex justify-content-between small fw-bold text-white">
                <span>Petrol: ₹94.7</span>
                <span>Diesel: ₹87.6</span>
                <span>CNG: ₹75.1</span>
              </div>
            </div>
          </div>

          {/* Right Side: Sign In / Create Account Form */}
          <div className="col-lg-7 auth-form-side">
            <div className="auth-pill-switch">
              <button
                type="button"
                className={`auth-pill-btn ${mode === 'signin' ? 'active' : ''}`}
                onClick={() => {
                  setAuthError('');
                  setMode('signin');
                  openAuthModal('signin');
                }}
              >
                <i className="fas fa-sign-in-alt me-1" /> Sign In
              </button>
              <button
                type="button"
                className={`auth-pill-btn ${mode === 'signup' ? 'active' : ''}`}
                onClick={() => {
                  setAuthError('');
                  setMode('signup');
                  openAuthModal('signup');
                }}
              >
                <i className="fas fa-user-plus me-1" /> Create Account
              </button>
            </div>

            {authError && (
              <div className="alert alert-danger d-flex align-items-center gap-2 py-2 px-3 mb-3 small" role="alert">
                <i className="fas fa-exclamation-circle flex-shrink-0" />
                <span>{authError}</span>
              </div>
            )}

            {mode === 'signin' ? (
              <form onSubmit={handleSignIn}>
                <h4 className="fw-bold text-dark mb-1">Welcome to RouteWise!</h4>
                <p className="text-muted small mb-4">
                  Log in to compute road distances, save trips, and sync fuel economics.
                </p>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Email Address</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <i className="fas fa-envelope text-muted" />
                    </span>
                    <input
                      type="email"
                      className="form-control border-start-0"
                      placeholder="you@example.com"
                      value={signInForm.email}
                      onChange={(e) => {
                        setAuthError('');
                        setSignInForm({ ...signInForm, email: e.target.value });
                      }}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Password</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <i className="fas fa-lock text-muted" />
                    </span>
                    <input
                      type={showSignInPw ? 'text' : 'password'}
                      className="form-control border-start-0 border-end-0"
                      placeholder="••••••••••••"
                      value={signInForm.password}
                      onChange={(e) => {
                        setAuthError('');
                        setSignInForm({ ...signInForm, password: e.target.value });
                      }}
                      required
                      autoComplete="current-password"
                    />
                    <button
                      type="button"
                      className="btn auth-eye-btn"
                      onClick={() => setShowSignInPw((prev) => !prev)}
                      title={showSignInPw ? 'Hide password' : 'Show password'}
                      aria-label={showSignInPw ? 'Hide password' : 'Show password'}
                    >
                      <i className={`fas ${showSignInPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                </div>

                <div className="d-flex justify-content-between align-items-center mb-3">
                  <span className="small text-muted">Protected with JWT &amp; bcrypt</span>
                  <button
                    type="button"
                    className="btn btn-link btn-sm p-0 text-decoration-none text-primary"
                    onClick={() => {
                      setAuthError('');
                      setMode('signup');
                      openAuthModal('signup');
                    }}
                  >
                    Create account
                  </button>
                </div>

                <button
                  type="submit"
                  className="btn btn-primary-custom w-100 py-2 fs-6 mb-3"
                  disabled={submitting}
                >
                  <i className="fas fa-key me-2" />
                  {submitting ? 'Authenticating...' : 'Log In & Launch RouteWise'}
                </button>

                <div className="text-center pt-2 border-top">
                  <button
                    type="button"
                    className="btn btn-outline-secondary w-100 py-2 rounded-pill fw-semibold"
                    onClick={closeAuthModal}
                  >
                    <i className="fas fa-user-clock me-2" /> Continue as Guest (Explore Features)
                  </button>
                </div>
              </form>
            ) : (
              <form onSubmit={handleSignUp}>
                <h4 className="fw-bold text-dark mb-1">Create Your RouteWise Account</h4>
                <p className="text-muted small mb-3">
                  Start calculating From-to highway distances and fuel prices.
                </p>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Full Name</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <i className="fas fa-user text-muted" />
                    </span>
                    <input
                      type="text"
                      className="form-control border-start-0"
                      placeholder="Rajesh Kumar"
                      value={signUpForm.name}
                      onChange={(e) => setSignUpForm({ ...signUpForm, name: e.target.value })}
                      required
                      minLength={2}
                      maxLength={60}
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Email Address</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <i className="fas fa-envelope text-muted" />
                    </span>
                    <input
                      type="email"
                      className="form-control border-start-0"
                      placeholder="rajesh@example.com"
                      value={signUpForm.email}
                      onChange={(e) => setSignUpForm({ ...signUpForm, email: e.target.value })}
                      required
                      autoComplete="email"
                    />
                  </div>
                </div>

                <div className="row g-2 mb-3">
                  <div className="col-6">
                    <label className="form-label small fw-semibold text-muted">Fuel Type</label>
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
                    <label className="form-label small fw-semibold text-muted">Vehicle Mileage</label>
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
                  <label className="form-label small fw-semibold text-muted">Password</label>
                  <div className="input-group">
                    <span className="input-group-text bg-white">
                      <i className="fas fa-lock text-muted" />
                    </span>
                    <input
                      type={showSignUpPw ? 'text' : 'password'}
                      className="form-control border-start-0 border-end-0"
                      placeholder="Minimum 10 characters"
                      value={signUpForm.password}
                      onChange={(e) => {
                        setAuthError('');
                        setSignUpForm({ ...signUpForm, password: e.target.value });
                      }}
                      required
                      minLength={10}
                      maxLength={128}
                      autoComplete="new-password"
                    />
                    <button
                      type="button"
                      className="btn auth-eye-btn"
                      onClick={() => setShowSignUpPw((prev) => !prev)}
                      title={showSignUpPw ? 'Hide password' : 'Show password'}
                      aria-label={showSignUpPw ? 'Hide password' : 'Show password'}
                    >
                      <i className={`fas ${showSignUpPw ? 'fa-eye-slash' : 'fa-eye'}`} />
                    </button>
                  </div>
                  <div className="form-text">
                    Use 10–128 characters and avoid common passwords.
                  </div>
                </div>

                <button
                  type="submit"
                  className="btn btn-success-custom w-100 py-2 fs-6 mb-3"
                  disabled={submitting}
                >
                  <i className="fas fa-user-check me-2" />
                  {submitting ? 'Registering Account...' : 'Register & Open RouteWise'}
                </button>

                <div className="text-center pt-2 border-top">
                  <button
                    type="button"
                    className="btn btn-outline-secondary w-100 py-2 rounded-pill fw-semibold"
                    onClick={closeAuthModal}
                  >
                    <i className="fas fa-user-clock me-2" /> Continue as Guest (Explore Features)
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
