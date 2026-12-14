export default function Footer({ onNavigate, totalCitiesCount, healthStatus }) {
  const formattedCities = (Number(totalCitiesCount) || 4000).toLocaleString('en-IN');
  const dbStatusLabel = healthStatus?.status
    ? healthStatus.status
    : (healthStatus?.connected ? 'MongoDB Online' : 'React SPA Active');

  return (
    <footer className="custom-footer">
      <div className="container">
        <div className="row g-4">
          <div className="col-lg-4 col-md-6">
            <a
              className="navbar-brand mb-3 d-inline-flex"
              href="#optimizer"
              aria-label="RouteWise Home"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('optimizer');
              }}
            >
              <span className="brand-icon-wrapper brand-icon-glow">
                <i className="fas fa-route" />
              </span>
              <span className="brand-title-text text-white">
                Route<span className="brand-highlight">Wise</span>
              </span>
            </a>
            <p className="footer-note mb-3" style={{ maxWidth: 340 }}>
              High-precision vehicle route optimization and multi-fuel price intelligence comparing Petrol, Diesel, and CNG across{' '}
              {formattedCities} Indian cities.
            </p>
            <div className="d-flex align-items-center gap-2 mt-2">
              <span className="badge bg-primary bg-opacity-25 text-white px-2 py-1 border border-primary border-opacity-50 small">
                <i className="fas fa-bolt text-warning me-1" /> Fast Road Engine
              </span>
              <span className="badge bg-success bg-opacity-25 text-white px-2 py-1 border border-success border-opacity-50 small">
                <i className="fas fa-shield-alt text-success me-1" /> Server Validated
              </span>
            </div>
          </div>

          <div className="col-lg-2 col-md-3 col-6">
            <h6 className="footer-heading">
              <i className="fas fa-compass me-1 text-primary" /> Features
            </h6>
            <nav aria-label="Footer navigation">
              <ul className="list-unstyled footer-nav-list">
                {[
                  ['optimizer', 'Route Planner'],
                  ['comparison', 'Fuel Comparison'],
                  ['rates', 'City Fuel Rates'],
                  ['about', 'About Me']
                ].map(([id, label]) => (
                  <li key={id}>
                    <a
                      href={`#${id}`}
                      className="footer-link"
                      onClick={(e) => {
                        e.preventDefault();
                        onNavigate(id);
                      }}
                    >
                      <i className="fas fa-chevron-right me-1 small opacity-75" /> {label}
                    </a>
                  </li>
                ))}
              </ul>
            </nav>
          </div>

          <div className="col-lg-3 col-md-3 col-6">
            <h6 className="footer-heading">
              <i className="fas fa-gas-pump me-1 text-warning" /> Fuel Economics
            </h6>
            <div className="footer-rate-card">
              <div className="footer-rate-row rate-petrol">
                <span><span className="rate-dot dot-petrol" /> Petrol</span>
                <strong>&#8377;94.72 / L</strong>
              </div>
              <div className="footer-rate-row rate-diesel">
                <span><span className="rate-dot dot-diesel" /> Diesel</span>
                <strong>&#8377;87.62 / L</strong>
              </div>
              <div className="footer-rate-row rate-cng">
                <span><span className="rate-dot dot-cng" /> CNG</span>
                <strong>&#8377;75.09 / kg</strong>
              </div>
            </div>
            <div className="footer-note mt-2 small text-emerald fw-semibold">
              <i className="fas fa-piggy-bank me-1" /> CNG saves ~48% vs Petrol
            </div>
          </div>

          <div className="col-lg-3 col-md-6">
            <h6 className="footer-heading">
              <i className="fas fa-server me-1 text-success" /> System Status
            </h6>
            <div className="footer-status-card">
              <div className="footer-status-line">
                <span className="ticker-dot" />
                <span>OSRM Routing Engine Online</span>
              </div>
              <div className="footer-status-meta">
                <div>
                  <i className="fas fa-map-marker-alt text-primary me-1" />{' '}
                  {formattedCities} Indian Waypoints
                </div>
                <div>
                  <i className={`fas ${healthStatus?.connected ? 'fa-check-circle text-success' : 'fa-database text-info'} me-1`} />{' '}
                  {dbStatusLabel}
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="footer-bottom d-flex justify-content-between align-items-center flex-wrap gap-2">
          <div>
            &copy; <span>{new Date().getFullYear()}</span> <strong>RouteWise</strong> &middot; Vehicle Route &amp; Fuel Optimizer
          </div>
          <div>
            Made with <i className="fas fa-heart text-danger mx-1" /> for Indian Commuters &amp; Highway Explorers
          </div>
        </div>
      </div>
    </footer>
  );
}
