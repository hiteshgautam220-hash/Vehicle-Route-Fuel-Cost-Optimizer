import { useState } from 'react';
import { api } from '../api/client';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

const TOPICS = ['Feature Suggestion', 'Fuel Rate Update', 'Bug Report', 'General Inquiry'];

export default function FeedbackSection() {
  const { user } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState(user?.name || '');
  const [email, setEmail] = useState(user?.email || '');
  const [topic, setTopic] = useState(TOPICS[0]);
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await api.feedback.submit({
        name: name.trim(),
        email: email.trim(),
        topic,
        subject: subject.trim(),
        message: message.trim()
      });
      showToast(`Feedback received (#${String(res.feedbackId).slice(-6)})!`, 'success');
      setSubject('');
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
      showToast('Copied support@routewise.in', 'success');
    } catch {
      showToast('support@routewise.in', 'info');
    }
  };

  return (
    <section className="mb-5">
      <div className="row g-4">
        <div className="col-lg-5">
          <div className="card border shadow-sm h-100">
            <div className="card-body p-4">
              <h5 className="fw-bold mb-3">About RouteWise</h5>
              <p className="text-muted small">
                RouteWise is a full-stack React, Node.js, Express, and MongoDB application that optimizes multi-stop
                Indian road itineraries and compares Petrol, Diesel, and CNG economics with CO₂ impact tracking.
              </p>
              <ul className="small text-muted ps-3 mb-4">
                <li>OSRM highway routing + Haversine 2-opt stop-order optimizer</li>
                <li>Server-side cost recalculation &amp; strict ownership access control</li>
                <li>Helmet CSP, Zod input validation, rate limiting, and private receipt storage</li>
              </ul>
              <div className="p-3 rounded-3 bg-light border d-flex justify-content-between align-items-center">
                <div>
                  <div className="small text-muted">Support Email</div>
                  <strong className="font-monospace small">support@routewise.in</strong>
                </div>
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleCopyEmail}>
                  <i className="fas fa-copy me-1" /> Copy
                </button>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-7">
          <div className="card border shadow-sm h-100">
            <div className="card-body p-4">
              <h5 className="fw-bold mb-3">Send Feedback</h5>

              <div className="d-flex flex-wrap gap-2 mb-3">
                {TOPICS.map((t) => (
                  <button
                    key={t}
                    type="button"
                    className={`btn btn-sm ${topic === t ? 'btn-primary' : 'btn-outline-secondary'}`}
                    onClick={() => {
                      setTopic(t);
                      if (!subject) setSubject(t);
                    }}
                  >
                    {t}
                  </button>
                ))}
              </div>

              <form onSubmit={handleSubmit}>
                <div className="row g-2 mb-3">
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Name</label>
                    <input
                      type="text"
                      className="form-control"
                      maxLength={80}
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                    />
                  </div>
                  <div className="col-md-6">
                    <label className="form-label small fw-semibold">Email</label>
                    <input
                      type="email"
                      className="form-control"
                      maxLength={254}
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                    />
                  </div>
                </div>

                <div className="mb-3">
                  <label className="form-label small fw-semibold">Subject</label>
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
                  <div className="d-flex justify-content-between">
                    <label className="form-label small fw-semibold">Message</label>
                    <small className="text-muted">{message.length} / 2000</small>
                  </div>
                  <textarea
                    className="form-control"
                    rows="4"
                    maxLength={2000}
                    required
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                  />
                </div>

                <button type="submit" className="btn btn-primary px-4" disabled={submitting}>
                  <i className="fas fa-paper-plane me-2" />
                  {submitting ? 'Submitting...' : 'Submit Feedback'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
