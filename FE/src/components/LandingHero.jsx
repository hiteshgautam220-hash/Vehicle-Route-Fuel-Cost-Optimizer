import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { FEATURED_ROUTES, HERO_CITIES, HERO_ROUTE_COORDS } from '../data/defaults';

export default function LandingHero({ totalCitiesCount, onLaunchPreset, onJumpToPlanner }) {
  const heroMapElRef = useRef(null);
  const heroMapRef = useRef(null);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [simKm, setSimKm] = useState(350);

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

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18
    }).addTo(map);

    L.polyline(HERO_ROUTE_COORDS, {
      color: '#2563eb',
      weight: 5,
      opacity: 0.9
    }).addTo(map);

    HERO_CITIES.forEach((city) => {
      L.circleMarker([city.lat, city.lng], {
        radius: 7,
        fillColor: city.color,
        fillOpacity: 1,
        color: '#fff',
        weight: 2
      })
        .bindTooltip(city.name, { direction: 'top', offset: [0, -8] })
        .addTo(map);
    });

    const bounds = L.latLngBounds(HERO_ROUTE_COORDS);
    map.fitBounds(bounds, { padding: [28, 28] });
    heroMapRef.current = map;

    const timer = setTimeout(() => map.invalidateSize(), 200);
    return () => {
      clearTimeout(timer);
      map.remove();
      heroMapRef.current = null;
    };
  }, []);

  const petrolTotal = Math.round((simKm / 15) * 94.72);
  const dieselTotal = Math.round((simKm / 20) * 87.62);
  const cngTotal = Math.round((simKm / 25) * 75.09);
  const saved = Math.max(0, petrolTotal - cngTotal);

  const visibleRoutes = categoryFilter === 'all'
    ? FEATURED_ROUTES
    : FEATURED_ROUTES.filter((r) => r.category === categoryFilter);

  return (
    <section className="mb-5">
      <div
        className="rounded-4 p-4 p-lg-5 text-white mb-4 shadow-sm"
        style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 60%, #0f172a 100%)' }}
      >
        <div className="row align-items-center g-4">
          <div className="col-lg-6">
            <span className="badge bg-primary bg-opacity-25 text-info border border-info border-opacity-25 mb-3 px-3 py-2">
              ROUTE PLANNER &bull; INDIA
            </span>
            <h1 className="display-5 fw-bold mb-3">
              The same drive costs <span className="text-warning">₹6.31/km</span> on petrol and{' '}
              <span className="text-success">₹3.00/km</span> on CNG.
            </h1>
            <p className="text-light opacity-75 mb-4">
              RouteWise maps your multi-stop route across {totalCitiesCount.toLocaleString('en-IN')} Indian cities,
              reorders intermediate stops to cut highway distance, and compares Petrol, Diesel, and CNG economics.
            </p>
            <div className="d-flex gap-2 flex-wrap">
              <button type="button" className="btn btn-primary px-4 py-2 fw-semibold" onClick={onJumpToPlanner}>
                <i className="fas fa-route me-2" /> Plan a Route
              </button>
              <button
                type="button"
                className="btn btn-outline-light px-4 py-2"
                onClick={() => onLaunchPreset(FEATURED_ROUTES[1])}
              >
                <i className="fas fa-magic me-2" /> Try D1 Stop Optimizer Demo
              </button>
            </div>
          </div>

          <div className="col-lg-6">
            <div className="rounded-3 overflow-hidden border border-secondary border-opacity-50" style={{ height: 300 }}>
              <div ref={heroMapElRef} style={{ width: '100%', height: '100%' }} />
            </div>
            <div className="row g-2 mt-2 text-center">
              <div className="col-4">
                <div className="p-2 rounded bg-white bg-opacity-10">
                  <div className="small opacity-75">Cities Indexed</div>
                  <div className="fw-bold font-monospace">{totalCitiesCount.toLocaleString('en-IN')}</div>
                </div>
              </div>
              <div className="col-4">
                <div className="p-2 rounded bg-white bg-opacity-10">
                  <div className="small opacity-75">Fuels Compared</div>
                  <div className="fw-bold font-monospace">3</div>
                </div>
              </div>
              <div className="col-4">
                <div className="p-2 rounded bg-white bg-opacity-10">
                  <div className="small opacity-75">CNG Savings</div>
                  <div className="fw-bold font-monospace text-success">~52%</div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Quick Interactive Trip Cost Preview + Featured Routes */}
      <div className="row g-4">
        <div className="col-lg-4">
          <div className="card h-100 border shadow-sm">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center mb-2">
                <h6 className="fw-bold mb-0">Quick Distance Preview</h6>
                <span className="badge bg-primary font-monospace">{simKm} km</span>
              </div>
              <input
                type="range"
                className="form-range mb-3"
                min="50"
                max="1500"
                step="25"
                value={simKm}
                onChange={(e) => setSimKm(Number(e.target.value))}
              />
              <div className="d-flex justify-content-between small mb-1">
                <span>Petrol (15 km/L)</span>
                <strong className="font-monospace">₹{petrolTotal.toLocaleString('en-IN')}</strong>
              </div>
              <div className="d-flex justify-content-between small mb-1">
                <span>Diesel (20 km/L)</span>
                <strong className="font-monospace">₹{dieselTotal.toLocaleString('en-IN')}</strong>
              </div>
              <div className="d-flex justify-content-between small mb-3">
                <span>CNG (25 km/kg)</span>
                <strong className="font-monospace text-success">₹{cngTotal.toLocaleString('en-IN')}</strong>
              </div>
              <div className="alert alert-success py-2 px-3 mb-0 small fw-semibold">
                Save ₹{saved.toLocaleString('en-IN')} on CNG for this trip
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-8">
          <div className="card h-100 border shadow-sm">
            <div className="card-body">
              <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                <h6 className="fw-bold mb-0">Featured Indian Highway Circuits</h6>
                <div className="d-flex gap-1 flex-wrap">
                  {[
                    ['all', 'All'],
                    ['tourism', 'Tourism'],
                    ['freight', 'Freight'],
                    ['tech', 'Tech'],
                    ['coastal', 'Coastal']
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      type="button"
                      className={`btn btn-sm ${categoryFilter === id ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => setCategoryFilter(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-2">
                {visibleRoutes.map((route) => (
                  <div className="col-md-6" key={route.id}>
                    <div className="p-3 border rounded-3 h-100 d-flex flex-column justify-content-between">
                      <div>
                        <div className="d-flex justify-content-between align-items-start gap-2 mb-1">
                          <span className="fw-bold small">{route.title}</span>
                          <span className="badge bg-light text-dark border">{route.categoryLabel}</span>
                        </div>
                        <p className="text-muted mb-2" style={{ fontSize: '0.8rem' }}>
                          {route.description}
                        </p>
                      </div>
                      <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                        <span className="small font-monospace text-muted">
                          {route.origin.name} → {route.destination.name} ({route.stops.length} stops)
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-primary"
                          onClick={() => onLaunchPreset(route)}
                        >
                          Load
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
