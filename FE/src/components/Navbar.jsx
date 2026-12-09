import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

const TABS = [
  { id: 'planner', label: 'Route Planner', icon: 'fa-route' },
  { id: 'compare', label: 'Fuel Comparison', icon: 'fa-balance-scale' },
  { id: 'rates', label: 'City Fuel Rates', icon: 'fa-gas-pump' },
  { id: 'saved', label: 'Saved Trips', icon: 'fa-bookmark' },
  { id: 'feedback', label: 'About & Feedback', icon: 'fa-comment-dots' }
];

export default function Navbar({
  activeTab,
  onSelectTab,
  savedCount,
  onOpenSyllabus,
  onOpenProfile,
  healthStatus
}) {
  const { user, openAuthModal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const initials = user?.name
    ? user.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
    : 'RW';

  return (
    <nav className="navbar navbar-expand-lg sticky-top border-bottom" style={{ background: 'var(--surface)' }}>
      <div className="container-fluid px-3 px-lg-4">
        <a
          className="navbar-brand d-flex align-items-center gap-2 fw-bold"
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            onSelectTab('planner');
          }}
        >
          <span
            className="d-inline-flex align-items-center justify-content-center rounded-2 text-white"
            style={{ width: 32, height: 32, background: 'var(--blue)' }}
          >
            <i className="fas fa-route" />
          </span>
          <span style={{ color: 'var(--ink)' }}>RouteWise</span>
          {healthStatus && (
            <span
              className={`badge rounded-pill ms-1 ${healthStatus.connected ? 'bg-success-subtle text-success' : 'bg-warning-subtle text-warning'}`}
              style={{ fontSize: '0.68rem' }}
              title={healthStatus.statusText}
            >
              {healthStatus.connected ? 'API Online' : 'Fallback'}
            </span>
          )}
        </a>

        <button
          className="navbar-toggler"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#rwNavbarNav"
          aria-controls="rwNavbarNav"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="rwNavbarNav">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0 gap-1">
            {TABS.map((tab) => (
              <li className="nav-item" key={tab.id}>
                <button
                  type="button"
                  className={`nav-link btn btn-link text-decoration-none px-3 py-2 d-flex align-items-center gap-2 ${
                    activeTab === tab.id ? 'active fw-semibold text-primary' : ''
                  }`}
                  onClick={() => onSelectTab(tab.id)}
                >
                  <i className={`fas ${tab.icon}`} />
                  <span>{tab.label}</span>
                  {tab.id === 'saved' && (
                    <span className="badge rounded-pill bg-primary text-white">{savedCount}</span>
                  )}
                </button>
              </li>
            ))}
          </ul>

          <div className="d-flex align-items-center gap-2 flex-wrap">
            <button
              type="button"
              className="btn btn-sm btn-outline-secondary d-flex align-items-center gap-1"
              onClick={onOpenSyllabus}
            >
              <i className="fas fa-graduation-cap" />
              <span>Syllabus Hub</span>
            </button>

            <button
              type="button"
              className="btn btn-sm btn-outline-secondary"
              onClick={toggleTheme}
              aria-label="Toggle color theme"
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              <i className={`fas ${theme === 'dark' ? 'fa-sun text-warning' : 'fa-moon'}`} />
            </button>

            {user ? (
              <div className="dropdown">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary dropdown-toggle d-flex align-items-center gap-2"
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                >
                  {user.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="rounded-circle object-fit-cover"
                      style={{ width: 22, height: 22 }}
                    />
                  ) : (
                    <span
                      className="rounded-circle bg-primary text-white d-inline-flex align-items-center justify-content-center"
                      style={{ width: 22, height: 22, fontSize: '0.7rem' }}
                    >
                      {initials}
                    </span>
                  )}
                  <span className="text-truncate" style={{ maxWidth: 150 }}>{user.name}</span>
                </button>
                <ul className="dropdown-menu dropdown-menu-end">
                  <li className="px-3 py-1 small text-muted">{user.email}</li>
                  <li><hr className="dropdown-divider" /></li>
                  <li>
                    <button type="button" className="dropdown-item" onClick={onOpenProfile}>
                      <i className="fas fa-user-cog me-2" /> Profile &amp; Avatar
                    </button>
                  </li>
                  <li>
                    <button type="button" className="dropdown-item" onClick={() => onSelectTab('saved')}>
                      <i className="fas fa-bookmark me-2" /> Saved Trips ({savedCount})
                    </button>
                  </li>
                  <li><hr className="dropdown-divider" /></li>
                  <li>
                    <button type="button" className="dropdown-item text-danger" onClick={logout}>
                      <i className="fas fa-sign-out-alt me-2" /> Log Out
                    </button>
                  </li>
                </ul>
              </div>
            ) : (
              <div className="d-flex gap-2">
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  onClick={() => openAuthModal('signin')}
                >
                  Sign In
                </button>
                <button
                  type="button"
                  className="btn btn-sm btn-primary"
                  onClick={() => openAuthModal('signup')}
                >
                  Create Account
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
