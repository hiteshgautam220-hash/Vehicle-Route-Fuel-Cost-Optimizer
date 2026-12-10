import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';

export default function Navbar({
  activeSection,
  onNavigate,
  savedCount,
  onOpenSavedModal,
  onOpenSyllabus,
  onOpenProfile
}) {
  const { user, openAuthModal, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  const initials = user?.name
    ? user.name.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase()
    : 'RW';

  const handleNavClick = (e, sectionId) => {
    e.preventDefault();
    onNavigate(sectionId);
  };

  return (
    <nav className="navbar navbar-expand-lg navbar-light custom-navbar">
      <div className="container">
        <a
          className="navbar-brand"
          href="#view-landing"
          id="brand-logo"
          onClick={(e) => handleNavClick(e, 'landing')}
        >
          <span className="brand-icon-wrapper brand-icon-glow">
            <i className="fas fa-route" />
          </span>
          <span className="brand-title-text">
            Route<span className="brand-highlight">Wise</span>
          </span>
        </a>

        <button
          className="navbar-toggler border-0"
          type="button"
          data-bs-toggle="collapse"
          data-bs-target="#navbarContent"
          aria-controls="navbarContent"
          aria-expanded="false"
          aria-label="Toggle navigation"
        >
          <span className="navbar-toggler-icon" />
        </button>

        <div className="collapse navbar-collapse" id="navbarContent">
          <ul className="navbar-nav me-auto mb-2 mb-lg-0 ms-lg-3">
            <li className="nav-item">
              <a
                className={`nav-link nav-link-optimizer ${activeSection === 'optimizer' ? 'active' : ''}`}
                href="#optimizer"
                id="nav-btn-optimizer"
                onClick={(e) => handleNavClick(e, 'optimizer')}
              >
                <i className="fas fa-map-marked-alt nav-icon-blue" /> <span>Route Planner</span>
              </a>
            </li>
            <li className="nav-item">
              <a
                className={`nav-link nav-link-comparison ${activeSection === 'comparison' ? 'active' : ''}`}
                href="#comparison"
                id="nav-btn-comparison"
                onClick={(e) => handleNavClick(e, 'comparison')}
              >
                <i className="fas fa-balance-scale nav-icon-amber" /> <span>Fuel Comparison</span>
              </a>
            </li>
            <li className="nav-item">
              <a
                className={`nav-link nav-link-rates ${activeSection === 'rates' ? 'active' : ''}`}
                href="#rates"
                id="nav-btn-rates"
                onClick={(e) => handleNavClick(e, 'rates')}
              >
                <i className="fas fa-gas-pump nav-icon-emerald" /> <span>City Fuel Rates</span>
              </a>
            </li>
            <li className="nav-item">
              <a
                className={`nav-link nav-link-about ${activeSection === 'about' ? 'active' : ''}`}
                href="#about"
                id="nav-btn-about"
                onClick={(e) => handleNavClick(e, 'about')}
              >
                <i className="fas fa-user-circle nav-icon-cyan" /> <span>About Me</span>
              </a>
            </li>
            <li className="nav-item">
              <a
                className="nav-link nav-link-syllabus"
                href="#syllabus"
                id="nav-btn-syllabus"
                title="Academic Syllabus Demonstration Hub"
                onClick={(e) => {
                  e.preventDefault();
                  onOpenSyllabus();
                }}
              >
                <i className="fas fa-graduation-cap text-warning" />{' '}
                <span className="badge bg-warning text-dark me-1" style={{ fontSize: '10px' }}>
                  PROBE
                </span>
                <span>Syllabus Hub</span>
              </a>
            </li>
          </ul>

          <div className="d-flex align-items-center gap-2 flex-nowrap ms-auto">
            <button
              type="button"
              className="theme-toggle-btn"
              id="theme-toggle-btn"
              title="Toggle Light / Dark Theme"
              aria-label="Toggle Light / Dark Theme"
              onClick={toggleTheme}
            >
              <i className={`fas ${theme === 'dark' ? 'fa-sun text-warning' : 'fa-moon'}`} id="theme-toggle-icon" />
            </button>

            <div id="auth-nav-container">
              <div className="dropdown">
                <div
                  className={`user-profile-badge dropdown-toggle ${!user ? 'guest-badge-glow' : ''}`}
                  data-bs-toggle="dropdown"
                  aria-expanded="false"
                  role="button"
                  tabIndex={0}
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="user-avatar-mini object-fit-cover"
                    />
                  ) : (
                    <span className={`user-avatar-mini ${!user ? 'guest-avatar-bg' : ''}`}>
                      {user ? initials : <i className="fas fa-user" />}
                    </span>
                  )}
                  <span className="d-none d-sm-inline fw-bold">
                    {user ? user.name : 'Guest Mode'}
                  </span>
                </div>

                {user ? (
                  <ul className="dropdown-menu dropdown-menu-end shadow-sm" style={{ minWidth: 230 }}>
                    <li>
                      <h6 className="dropdown-header">
                        <div className="fw-bold text-dark">{user.name}</div>
                        <small className="text-muted fw-normal">{user.email}</small>
                      </h6>
                    </li>
                    <li><hr className="dropdown-divider" /></li>
                    <li>
                      <button type="button" className="dropdown-item small" onClick={onOpenProfile}>
                        <i className="fas fa-user-cog me-2 text-primary" /> Profile &amp; Avatar
                      </button>
                    </li>
                    <li>
                      <button type="button" className="dropdown-item small" onClick={onOpenSavedModal}>
                        <i className="fas fa-bookmark me-2 text-success" /> My Saved Trips{' '}
                        <span className="badge bg-primary ms-1">{savedCount}</span>
                      </button>
                    </li>
                    <li>
                      <button type="button" className="dropdown-item small" onClick={toggleTheme}>
                        <i className="fas fa-adjust me-2 text-secondary" /> Toggle Dark / Light
                      </button>
                    </li>
                    <li><hr className="dropdown-divider" /></li>
                    <li>
                      <button type="button" className="dropdown-item text-danger small fw-semibold" onClick={logout}>
                        <i className="fas fa-sign-out-alt me-2" /> Sign Out
                      </button>
                    </li>
                  </ul>
                ) : (
                  <ul className="dropdown-menu dropdown-menu-end shadow-sm" style={{ minWidth: 230 }}>
                    <li>
                      <h6 className="dropdown-header d-flex justify-content-between align-items-center">
                        <span><i className="fas fa-user-clock me-1 text-primary" /> Guest Mode</span>
                        <span className="badge bg-primary-subtle text-primary border border-primary-subtle">
                          Unlocked
                        </span>
                      </h6>
                    </li>
                    <li>
                      <span className="dropdown-item-text small text-muted">
                        All route &amp; fuel tools active
                      </span>
                    </li>
                    <li><hr className="dropdown-divider" /></li>
                    <li>
                      <button
                        type="button"
                        className="dropdown-item text-primary fw-bold"
                        onClick={() => openAuthModal('signin')}
                      >
                        <i className="fas fa-sign-in-alt me-2" /> Sign In / Register
                      </button>
                    </li>
                    <li>
                      <button type="button" className="dropdown-item text-secondary small" onClick={toggleTheme}>
                        <i className="fas fa-adjust me-2" /> Toggle Dark / Light
                      </button>
                    </li>
                    <li><hr className="dropdown-divider" /></li>
                    <li>
                      <button type="button" className="dropdown-item text-secondary small" onClick={onOpenSavedModal}>
                        <i className="fas fa-bookmark me-2" /> My Saved Trips{' '}
                        <span className="badge bg-light text-muted border ms-1">Account</span>
                      </button>
                    </li>
                  </ul>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </nav>
  );
}
