import { useEffect, useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const TOPICS = [
  { label: '💡 Feature Idea', value: '✨ Feature Suggestion' },
  { label: '⛽ Rate Update', value: '⛽ City Fuel Rate Update' },
  { label: '🛣️ Route Suggestion', value: '🛣️ Highway Route Suggestion' },
  { label: '🐞 Bug Report', value: '🐞 Report a Bug / Issue' }
];

export default function FeedbackSection({ totalCitiesCount }) {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [topic, setTopic] = useState(TOPICS[0].value);
  const [subject, setSubject] = useState(TOPICS[0].value);
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [copied, setCopied] = useState(false);
  const [lastReference, setLastReference] = useState(null);

  useEffect(() => {
    if (!user) return;
    setName((prev) => (prev.trim() ? prev : user.name || ''));
    setEmail((prev) => (prev.trim() ? prev : user.email || ''));
  }, [user]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmedMessage = message.trim();
    if (trimmedMessage.length < 5) {
      showToast('Please enter a message of at least 5 characters.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const res = await api.feedback.submit({
        name: name.trim(),
        email: email.trim(),
        topic,
        subject: subject.trim(),
        message: trimmedMessage
      });
      const refCode = String(res.feedbackId).slice(-6);
      setLastReference(refCode);
      showToast(`Message received! Feedback Reference: #${refCode}`, 'success');
      setMessage('');
    } catch (err) {
      showToast(err.message || 'Failed to submit feedback.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText('support@routewise.in');
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
      showToast('Email address (support@routewise.in) copied to clipboard!', 'success');
    } catch {
      showToast('support@routewise.in', 'info');
    }
  };

  return (
    <section id="view-about" className="tab-view-container active-tab">
      <div className="about-hero-card mb-4 animate-fade-in">
        <div className="row align-items-center g-4">
          <div className="col-lg-3 text-center">
            <div className="dev-avatar-large">
              <i className="fas fa-route" />
            </div>
          </div>
          <div className="col-lg-9">
            <div className="d-flex flex-wrap gap-2 mb-2">
              <span className="badge bg-success bg-opacity-25 text-white px-3 py-1 rounded-pill border border-success border-opacity-50 fw-semibold">
                <i className="fas fa-heart text-danger me-1" /> Built for Indian Commuters &amp; Travelers
              </span>
              <span className="badge bg-info bg-opacity-25 text-white px-3 py-1 rounded-pill border border-info border-opacity-50 fw-semibold">
                <i className="fas fa-bolt text-warning me-1" /> React + Express + MongoDB
              </span>
            </div>
            <h2 className="fw-bold mb-2 text-white">About RouteWise &amp; The Mission</h2>
            <p className="text-light opacity-90 mb-3 fs-6" style={{ maxWidth: 750 }}>
              RouteWise was created with a clear purpose: to help everyday drivers, commuters, and road-trippers across India navigate highways effortlessly and make smart, money-saving fuel choices.
            </p>
            <div className="d-flex flex-wrap gap-3 pt-1">
              <div className="about-stat-chip">
                <span className="about-stat-num">{totalCitiesCount.toLocaleString('en-IN')}</span>
                <span className="about-stat-txt">Cities Indexed</span>
              </div>
              <div className="about-stat-chip">
                <span className="about-stat-num">3</span>
                <span className="about-stat-txt">Fuel Types</span>
              </div>
              <div className="about-stat-chip">
                <span className="about-stat-num">OSRM</span>
                <span className="about-stat-txt">Live Road Routing</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* 4 Value Pillars */}
      <div className="row g-3 mb-4">
        <div className="col-md-6 col-lg-3">
          <div className="glass-card p-3 h-100 feature-pillar-card pillar-blue animate-fade-in">
            <div className="feature-pillar-icon icon-blue mb-2">
              <i className="fas fa-map-marked-alt" />
            </div>
            <h6 className="fw-bold text-dark mb-1">Pan-India Routes</h6>
            <p className="text-muted small mb-0">
              Door-to-door road distance calculations across 4,000+ Indian cities and highway stops.
            </p>
          </div>
        </div>
        <div className="col-md-6 col-lg-3">
          <div className="glass-card p-3 h-100 feature-pillar-card pillar-emerald animate-fade-in" style={{ animationDelay: '0.05s' }}>
            <div className="feature-pillar-icon icon-emerald mb-2">
              <i className="fas fa-balance-scale" />
            </div>
            <h6 className="fw-bold text-dark mb-1">Multi-Fuel Comparison</h6>
            <p className="text-muted small mb-0">
              Instant side-by-side fuel required (Litres/kg) and total expenditure for Petrol, Diesel &amp; CNG.
            </p>
          </div>
        </div>
        <div className="col-md-6 col-lg-3">
          <div className="glass-card p-3 h-100 feature-pillar-card pillar-amber animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <div className="feature-pillar-icon icon-amber mb-2">
              <i className="fas fa-piggy-bank" />
            </div>
            <h6 className="fw-bold text-dark mb-1">Commute Savings</h6>
            <p className="text-muted small mb-0">
              Calculate daily, monthly, and yearly savings to optimize regular office and family travel budgets.
            </p>
          </div>
        </div>
        <div className="col-md-6 col-lg-3">
          <div className="glass-card p-3 h-100 feature-pillar-card pillar-cyan animate-fade-in" style={{ animationDelay: '0.15s' }}>
            <div className="feature-pillar-icon icon-cyan mb-2">
              <i className="fas fa-leaf" />
            </div>
            <h6 className="fw-bold text-dark mb-1">Eco &amp; Budget Friendly</h6>
            <p className="text-muted small mb-0">
              Explore cleaner CNG travel alternatives that reduce both carbon emissions and fuel costs.
            </p>
          </div>
        </div>
      </div>

      {/* Story & Contact Form */}
      <div className="glass-card p-4 contact-interactive-wrapper">
        <div className="row g-4 align-items-stretch">
          <div className="col-lg-5">
            <div className="p-4 bg-light rounded-3 border h-100 creator-note-panel d-flex flex-column justify-content-between">
              <div>
                <span className="section-tag mb-2 d-inline-block">
                  <i className="fas fa-user-circle text-primary me-1" /> Creator&apos;s Note
                </span>
                <h4 className="fw-bold text-dark mb-2">Why I Built RouteWise</h4>
                <p className="text-muted small mb-4">
                  Traveling across India&apos;s highways is always an adventure, but unpredictable fuel costs often catch travelers off guard. RouteWise was designed as a simple, powerful companion for every driver—from daily city commuters to long-distance highway explorers.
                </p>
              </div>

              <div>
                <div className="p-3 bg-white support-box-interactive rounded-3 border mb-4">
                  <div className="d-flex align-items-center justify-content-between">
                    <div className="d-flex align-items-center gap-3">
                      <div className="brand-icon-wrapper support-avatar-glow" style={{ width: 44, height: 44, flexShrink: 0 }}>
                        <i className="fas fa-headset text-white" />
                      </div>
                      <div>
                        <div className="small text-muted fw-semibold">Community Support &amp; Help</div>
                        <strong className="text-dark support-email-text">support@routewise.in</strong>
                      </div>
                    </div>
                    <button type="button" className="btn-copy-email" onClick={handleCopyEmail} title="Copy email address" aria-label="Copy support email address">
                      <i className={`fas ${copied ? 'fa-check text-success' : 'fa-copy'}`} />
                    </button>
                  </div>
                </div>

                <div>
                  <div className="small text-muted fw-semibold mb-2">Connect with Developer:</div>
                  <div className="d-flex align-items-center gap-2">
                    <a href="https://github.com" target="_blank" rel="noreferrer" className="social-icon-btn social-github" title="GitHub" aria-label="GitHub">
                      <i className="fab fa-github" />
                    </a>
                    <a href="https://linkedin.com" target="_blank" rel="noreferrer" className="social-icon-btn social-linkedin" title="LinkedIn" aria-label="LinkedIn">
                      <i className="fab fa-linkedin-in" />
                    </a>
                    <a href="mailto:support@routewise.in" className="social-icon-btn social-email" title="Email Us" aria-label="Email Support">
                      <i className="fas fa-envelope" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="p-4 bg-light rounded-3 border h-100 contact-form-container">
              <h5 className="fw-bold text-dark mb-1">
                <i className="fas fa-paper-plane text-primary me-2" />Send Feedback or Suggestion
              </h5>
              <p className="text-muted small mb-3">
                Select a topic below to quickly fill your subject or type your customized message.
              </p>

              {lastReference && (
                <div className="alert alert-success alert-dismissible fade show py-2 px-3 small mb-3" role="status">
                  <i className="fas fa-check-circle me-1" />
                  Feedback submitted! Reference <strong>#{lastReference}</strong>
                  <button
                    type="button"
                    className="btn-close btn-close-sm"
                    aria-label="Dismiss confirmation"
                    onClick={() => setLastReference(null)}
                  />
                </div>
              )}

              <div className="mb-3">
                <label className="form-label small fw-bold text-muted mb-1 d-block">Quick Topic:</label>
                <div className="d-flex flex-wrap gap-2">
                  {TOPICS.map((t) => (
                    <button
                      key={t.value}
                      type="button"
                      className={`topic-chip ${topic === t.value ? 'active' : ''}`}
                      onClick={() => {
                        setTopic(t.value);
                        setSubject(t.value);
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleSubmit}>
                <div className="row g-3 mb-3">
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold text-muted">Your Name</label>
                    <div className="input-icon-wrap">
                      <i className="fas fa-user input-icon-inner" />
                      <input
                        type="text"
                        className="form-control ps-4"
                        placeholder="Rajesh Kumar"
                        maxLength={80}
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                      />
                    </div>
                  </div>
                  <div className="col-sm-6">
                    <label className="form-label small fw-semibold text-muted">Your Email</label>
                    <div className="input-icon-wrap">
                      <i className="fas fa-envelope input-icon-inner" />
                      <input
                        type="email"
                        className="form-control ps-4"
                        placeholder="rajesh@example.com"
                        maxLength={254}
                        required
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                      />
                    </div>
                  </div>
                </div>
                <div className="mb-3">
                  <label className="form-label small fw-semibold text-muted">Subject</label>
                  <input
                    type="text"
                    className="form-control"
                    maxLength={150}
                    required
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                  />
                </div>
                <div className="mb-3">
                  <div className="d-flex justify-content-between align-items-center mb-1">
                    <label className="form-label small fw-semibold text-muted mb-0">Your Message</label>
                    <span className="text-muted small">{message.length} / 500</span>
                  </div>
                  <textarea
                    className="form-control"
                    rows="3"
                    maxLength={500}
                    placeholder="Tell us how we can make RouteWise even more useful for your journeys..."
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </div>
                <button type="submit" className="btn btn-primary-custom w-100 py-2 contact-interactive-btn" disabled={submitting}>
                  <i className="fas fa-paper-plane me-2" />
                  {submitting ? 'Submitting to Server...' : 'Send Message'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
