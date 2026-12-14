import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { FEATURED_ROUTES, HERO_CITIES, HERO_ROUTE_COORDS } from '../data/defaults';
import { attachBaseTileLayer } from '../utils/mapTiles';

export default function LandingHero({ totalCitiesCount, onLaunchPreset, onNavigate }) {
  const heroMapElRef = useRef(null);
  const heroMapRef = useRef(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [howKm, setHowKm] = useState(350);

  useEffect(() => {
    if (!heroMapElRef.current || heroMapRef.current) return;

    const map = L.map(heroMapElRef.current, {
      zoomControl: false,
      attributionControl: false,
      dragging: false,
      scrollWheelZoom: false,
      doubleClickZoom: false,
      touchZoom: false,
      boxZoom: false,
      keyboard: false
    });

    attachBaseTileLayer(map, { showAttribution: false });

    L.polyline(HERO_ROUTE_COORDS, {
      color: '#93c5fd',
      weight: 10,
      opacity: 0.35,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);

    L.polyline(HERO_ROUTE_COORDS, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.94,
      lineCap: 'round',
      lineJoin: 'round'
    }).addTo(map);

    HERO_CITIES.forEach((city) => {
      L.circleMarker([city.lat, city.lng], {
        radius: 7,
        fillColor: city.color,
        fillOpacity: 1,
        color: '#fff',
        weight: 2,
        className: 'hero-city-dot'
      })
        .bindTooltip(city.name, { direction: 'top', offset: [0, -10], className: 'route-polyline-tooltip' })
        .addTo(map);
    });

    const bounds = L.latLngBounds(HERO_ROUTE_COORDS);
    map.fitBounds(bounds, { padding: [30, 30] });
    heroMapRef.current = map;

    const timer = setTimeout(() => {
      map.invalidateSize();
      map.fitBounds(bounds, { padding: [30, 30] });
    }, 200);

    return () => {
      clearTimeout(timer);
      map.remove();
      heroMapRef.current = null;
    };
  }, []);

  const howPetrol = Math.round((howKm / 15) * 94.72);
  const howDiesel = Math.round((howKm / 20) * 87.62);
  const howCng = Math.round((howKm / 25) * 75.09);
  const howSaved = Math.max(0, howPetrol - howCng);
  const howCngRatio = howPetrol > 0 ? Math.min(100, Math.max(25, Math.round((howCng / howPetrol) * 100))) : 48;

  const visibleRoutes = categoryFilter === 'all'
    ? FEATURED_ROUTES
    : FEATURED_ROUTES.filter((r) => r.category === categoryFilter);

  return (
    <section id="view-landing">
      {/* Band 1 · Hero */}
      <div id="landing-hero" className="landing-band">
        <div className="container">
          <div className="hero-grid">
            <div className="hero-content">
              <span className="hero-eyebrow">Route planner &middot; India</span>
              <h1 className="hero-headline">
                The same drive costs <span className="hero-mono" id="hero-h1-petrol">₹6.31</span> a kilometre on petrol and{' '}
                <span className="hero-mono" id="hero-h1-cng">₹3.00</span> on CNG.
              </h1>
              <p className="hero-sub">
                RouteWise takes your stops, finds the real road distance between them, and prices the trip three ways.{' '}
                {totalCitiesCount.toLocaleString('en-IN')} Indian cities. No account required to explore.
              </p>
              <div className="hero-actions">
                <a
                  href="#optimizer"
                  className="hero-btn-primary"
                  onClick={(e) => {
                    e.preventDefault();
                    onNavigate('optimizer');
                  }}
                >
                  <i className="fas fa-route" /> Plan a route
                </a>
                <a
                  href="#landing-how"
                  className="hero-btn-secondary"
                  onClick={(e) => {
                    e.preventDefault();
                    document.getElementById('landing-how')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                >
                  <i className="fas fa-arrow-down" /> See how it works
                </a>
              </div>
            </div>
            <div className="hero-map-side">
              <div className="hero-map-panel">
                <div ref={heroMapElRef} id="hero-map-container" />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Band 2 · Proof strip */}
      <div id="landing-proof" className="landing-band">
        <div className="container">
          <div className="proof-row">
            <div className="proof-cell">
              <div className="proof-figure">{totalCitiesCount.toLocaleString('en-IN')}</div>
              <div className="proof-label">Cities</div>
            </div>
            <div className="proof-cell">
              <div className="proof-figure">3</div>
              <div className="proof-label">Fuels Compared</div>
            </div>
            <div className="proof-cell">
              <div className="proof-figure">15</div>
              <div className="proof-label">Metro Rate References</div>
            </div>
            <div className="proof-cell">
              <div className="proof-figure">100%</div>
              <div className="proof-label">Server-Verified</div>
            </div>
          </div>
        </div>
      </div>

      {/* Band 3 · How it works */}
      <div id="landing-how" className="landing-band position-relative overflow-hidden">
        <div className="how-ambient-orb orb-1" />
        <div className="how-ambient-orb orb-2" />

        <div className="container position-relative z-1">
          <div className="how-header text-center mb-5">
            <span className="rw-kicker"><i className="fas fa-microchip me-1" /> Interactive Workflow</span>
            <h2 className="how-title">How RouteWise Calculates &amp; Optimizes</h2>
            <p className="how-subtitle">
              4-step algorithmic pipeline combining stop-order optimization and multi-fuel price intelligence.
            </p>
          </div>

          <div className="how-interactive-grid">
            <div className="how-step-interactive tilt-card" data-step="1">
              <div className="how-step-top">
                <div className="how-step-badge">
                  <span className="step-num">01</span>
                  <span className="step-icon-circle icon-step-1"><i className="fas fa-map-marked-alt" /></span>
                </div>
                <span className="how-step-phase">Input Phase</span>
              </div>
              <h4 className="how-step-heading">Add Journey Places</h4>
              <p className="how-step-desc">
                Search {totalCitiesCount.toLocaleString('en-IN')} verified Indian cities with instant coordinate lookup, drop map pins, or add via stops.
              </p>
              <div className="how-step-mini-widget widget-geocoding">
                <div className="mini-geo-pills">
                  <span className="mini-geo-pill origin"><i className="fas fa-circle me-1" /> Delhi</span>
                  <span className="mini-geo-arrow"><i className="fas fa-arrow-right" /></span>
                  <span className="mini-geo-pill via"><i className="fas fa-map-pin me-1" /> Jaipur</span>
                  <span className="mini-geo-arrow"><i className="fas fa-arrow-right" /></span>
                  <span className="mini-geo-pill dest"><i className="fas fa-flag-checkered me-1" /> Mumbai</span>
                </div>
                <div className="mini-geo-meta text-muted small mt-2">
                  <i className="fas fa-check-circle text-success me-1" /> Stop-Order Optimization Ready
                </div>
              </div>
            </div>

            <div className="how-step-interactive tilt-card" data-step="2">
              <div className="how-step-top">
                <div className="how-step-badge">
                  <span className="step-num">02</span>
                  <span className="step-icon-circle icon-step-2"><i className="fas fa-route" /></span>
                </div>
                <span className="how-step-phase">Routing Engine</span>
              </div>
              <h4 className="how-step-heading">Real Highway Geometry</h4>
              <p className="how-step-desc">
                OSRM resolves turn-by-turn road distances and automatically suggests a shorter intermediate stop sequence.
              </p>
              <div className="how-step-mini-widget widget-routing">
                <div className="mini-road-track">
                  <div className="mini-road-car"><i className="fas fa-car-side" /></div>
                  <div className="mini-road-line" />
                </div>
                <div className="d-flex justify-content-between align-items-center mt-2 small">
                  <span className="fw-bold text-primary"><i className="fas fa-road me-1" /> Highway Distance</span>
                  <span className="badge bg-primary bg-opacity-10 text-primary border border-primary border-opacity-25">
                    OSRM + 2-opt
                  </span>
                </div>
              </div>
            </div>

            <div className="how-step-interactive tilt-card highlight-step" data-step="3">
              <div className="how-step-top">
                <div className="how-step-badge">
                  <span className="step-num">03</span>
                  <span className="step-icon-circle icon-step-3"><i className="fas fa-gas-pump" /></span>
                </div>
                <span className="how-step-phase">Live Calculator</span>
              </div>
              <h4 className="how-step-heading">Multi-Fuel Economics</h4>
              <p className="how-step-desc">
                Computes volume needed (L/kg) and prices Petrol, Diesel, and CNG against live city reference rates.
              </p>
              <div className="how-step-mini-widget widget-simulator">
                <div className="d-flex justify-content-between align-items-center mb-1">
                  <span className="small text-muted fw-semibold">Interactive Distance:</span>
                  <span className="badge bg-dark text-white fw-bold font-monospace">{howKm} km</span>
                </div>
                <input
                  type="range"
                  className="form-range custom-mini-slider"
                  min="50"
                  max="1500"
                  step="50"
                  value={howKm}
                  onChange={(e) => setHowKm(Number(e.target.value))}
                />
                <div className="mini-sim-rates-row mt-2">
                  <div className="mini-rate-box petrol">
                    <span className="rate-label">Petrol</span>
                    <span className="rate-val">₹{howPetrol.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="mini-rate-box diesel">
                    <span className="rate-label">Diesel</span>
                    <span className="rate-val">₹{howDiesel.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="mini-rate-box cng">
                    <span className="rate-label">CNG</span>
                    <span className="rate-val">₹{howCng.toLocaleString('en-IN')}</span>
                  </div>
                </div>
                <div className="mt-2 text-center">
                  <span className="badge bg-success text-white py-1 px-2 small shadow-sm">
                    Save ₹{howSaved.toLocaleString('en-IN')} on CNG
                  </span>
                </div>
              </div>
            </div>

            <div className="how-step-interactive tilt-card" data-step="4">
              <div className="how-step-top">
                <div className="how-step-badge">
                  <span className="step-num">04</span>
                  <span className="step-icon-circle icon-step-4"><i className="fas fa-chart-line" /></span>
                </div>
                <span className="how-step-phase">Optimization</span>
              </div>
              <h4 className="how-step-heading">Saved Trips &amp; Receipts</h4>
              <p className="how-step-desc">
                Get instant cost per kilometre, CO₂ breakdown, MongoDB trip bookmarks, and private toll receipt storage.
              </p>
              <div className="how-step-mini-widget widget-summary">
                <div className="mini-compare-bars">
                  <div className="mini-bar-item">
                    <span className="small text-muted">Petrol</span>
                    <div className="progress flex-grow-1" style={{ height: 6 }}>
                      <div className="progress-bar bg-danger" style={{ width: '100%' }} />
                    </div>
                  </div>
                  <div className="mini-bar-item">
                    <span className="small text-muted">CNG</span>
                    <div className="progress flex-grow-1" style={{ height: 6 }}>
                      <div className="progress-bar bg-success" style={{ width: `${howCngRatio}%` }} />
                    </div>
                  </div>
                </div>
                <div className="mt-2 d-flex justify-content-between align-items-center small text-muted">
                  <span><i className="fas fa-shield-alt text-primary me-1" /> Private Receipts</span>
                  <span className="text-success fw-bold"><i className="fas fa-leaf me-1" /> Eco-Friendly</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Band 4 · Featured Route Examples */}
      <div id="landing-examples" className="landing-band">
        <div className="container">
          <div className="d-flex justify-content-between align-items-end mb-4 flex-wrap gap-3">
            <div>
              <span className="rw-kicker"><i className="fas fa-compass me-1" /> Curated Corridors</span>
              <h2 className="how-title mb-1">Featured Indian Highway Examples</h2>
              <p className="how-subtitle">
                1-click popular routes across tourism, freight, and technology hubs with live fuel comparisons.
              </p>
            </div>

            <div className="example-filters-container">
              {[
                ['all', 'All Routes'],
                ['tourism', '🏛️ Tourism & Scenic'],
                ['freight', '🚚 Commercial Freight'],
                ['tech', '⚡ Tech Corridors'],
                ['coastal', '🌴 Coastal Express']
              ].map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`example-filter-pill ${categoryFilter === id ? 'active' : ''}`}
                  onClick={() => setCategoryFilter(id)}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="example-routes-grid" id="example-routes-container">
            {visibleRoutes.map((route) => (
              <div className="example-route-card tilt-card" key={route.id}>
                <div className="example-card-header">
                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <span className={`badge px-2 py-1 ${route.badgeClass}`}>
                      <i className={`fas ${route.badgeIcon} me-1`} /> {route.categoryLabel}
                    </span>
                    <span className="small text-muted fw-bold">
                      <i className="fas fa-clock me-1" /> {route.timeEst}
                    </span>
                  </div>
                  <h5 className="fw-bold text-dark mb-1">{route.title}</h5>
                  <p className="small text-muted mb-3">
                    {route.origin.name} ➔ {route.stops.map((s) => `${s.name} ➔ `).join('')}
                    {route.destination.name}
                  </p>
                </div>

                <div className="example-card-body">
                  <div className="example-waypoints-preview mb-3">
                    <span className="ex-point origin">{route.origin.name}</span>
                    {route.stops.map((s) => (
                      <span key={s.name} className="d-inline-flex align-items-center gap-1">
                        <span className="ex-arrow">&rarr;</span>
                        <span className="ex-point stop">{s.name}</span>
                      </span>
                    ))}
                    <span className="ex-arrow">&rarr;</span>
                    <span className="ex-point dest">{route.destination.name}</span>
                  </div>

                  <div className="example-fuel-matrix p-2 rounded-3 bg-light border mb-3">
                    <div className="d-flex justify-content-between small mb-1">
                      <span className="text-muted">
                        Distance: <strong>{route.distanceKm.toLocaleString('en-IN')} km</strong>
                      </span>
                      <span className="badge bg-success">Save ₹{route.cngSave.toLocaleString('en-IN')}</span>
                    </div>
                    <div className="d-flex justify-content-between small font-monospace">
                      <span>Petrol: <strong className="text-danger">₹{route.petrolCost.toLocaleString('en-IN')}</strong></span>
                      <span>Diesel: <strong className="text-primary">₹{route.dieselCost.toLocaleString('en-IN')}</strong></span>
                      <span>CNG: <strong className="text-success">₹{route.cngCost.toLocaleString('en-IN')}</strong></span>
                    </div>
                  </div>
                  <p className="small text-muted mb-3">{route.description}</p>
                </div>

                <div className="example-card-footer mt-auto">
                  <button
                    type="button"
                    className="btn btn-primary-custom w-100 py-2 fw-semibold"
                    onClick={() => onLaunchPreset(route)}
                  >
                    <i className="fas fa-location-arrow me-2" /> Launch &amp; Map This Route
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Band 5 · The receipt */}
      <div id="landing-receipt" className="landing-band">
        <div className="container">
          <div className="receipt-header">
            <span className="rw-kicker" style={{ color: '#98a2b3' }}>Delhi &rarr; Jaipur &rarr; Mumbai</span>
            <h2 className="receipt-title">What the planner actually shows you</h2>
            <p className="receipt-subtitle">Three-fuel breakdown for the hero route, at Delhi reference rates.</p>
          </div>

          <table className="receipt-table">
            <thead>
              <tr>
                <th />
                <th className="col-petrol">Petrol</th>
                <th className="col-diesel">Diesel</th>
                <th className="col-cng">CNG</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>Distance</td>
                <td>1,157 km</td>
                <td>1,157 km</td>
                <td>1,157 km</td>
              </tr>
              <tr>
                <td>Fuel needed</td>
                <td>77.1 L</td>
                <td>57.9 L</td>
                <td>46.3 kg</td>
              </tr>
              <tr>
                <td>Rate applied</td>
                <td>₹94.72 / L</td>
                <td>₹87.62 / L</td>
                <td>₹75.09 / kg</td>
              </tr>
              <tr>
                <td>Cost per km</td>
                <td>₹6.31</td>
                <td>₹4.38</td>
                <td>₹3.00</td>
              </tr>
              <tr className="receipt-total">
                <td>Total</td>
                <td className="td-petrol">₹7,303</td>
                <td className="td-diesel">₹5,069</td>
                <td className="td-cng">₹3,474</td>
              </tr>
            </tbody>
          </table>

          <div className="receipt-saving">
            <p className="receipt-saving-context">A 40 km commute, 24 days a month</p>
            <div className="receipt-saving-figure">₹38,131</div>
            <p className="receipt-saving-label">saved a year</p>
            <p className="receipt-saving-note">
              That&apos;s petrol versus CNG at today&apos;s Delhi rates. Change the distance, mileage and price and watch it move.
            </p>

            <div className="receipt-compare-bar">
              <div className="receipt-bar-row">
                <span className="receipt-bar-label label-petrol">Petrol</span>
                <div className="receipt-bar-track">
                  <div className="receipt-bar-fill fill-petrol" style={{ width: '100%' }} />
                </div>
              </div>
              <div className="receipt-bar-row">
                <span className="receipt-bar-label label-cng">CNG</span>
                <div className="receipt-bar-track">
                  <div className="receipt-bar-fill fill-cng" style={{ width: '47.5%' }} />
                </div>
              </div>
            </div>

            <a
              href="#comparison"
              className="receipt-saving-cta"
              style={{ marginTop: 24 }}
              onClick={(e) => {
                e.preventDefault();
                onNavigate('comparison');
              }}
            >
              <i className="fas fa-calculator" /> Open the savings calculator
            </a>
          </div>
        </div>
      </div>

      {/* Band 6 · Close */}
      <div id="landing-close" className="landing-band">
        <div className="container">
          <h2 className="close-headline">Ready when you are.</h2>
          <p className="close-sub">React SPA + Express MVC + MongoDB, hardened end to end.</p>
          <a
            href="#optimizer"
            className="hero-btn-primary"
            onClick={(e) => {
              e.preventDefault();
              onNavigate('optimizer');
            }}
          >
            <i className="fas fa-route" /> Plan a route
          </a>
        </div>
      </div>
    </section>
  );
}
