import { useMemo, useState } from 'react';
import { CITY_FUEL_RATES } from '../data/defaults';

export default function FuelRatesSection({ fuelRates, onApplyCityRate }) {
  const [search, setSearch] = useState('');

  const rates = fuelRates?.length ? fuelRates : CITY_FUEL_RATES;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return rates;
    return rates.filter(
      (r) => r.city.toLowerCase().includes(q) || r.state.toLowerCase().includes(q)
    );
  }, [rates, search]);

  const insights = useMemo(() => {
    if (!rates.length) return null;
    const cheapestPetrol = rates.reduce((a, b) => (a.petrol < b.petrol ? a : b));
    const cheapestDiesel = rates.reduce((a, b) => (a.diesel < b.diesel ? a : b));
    const cheapestCng = rates.reduce((a, b) => (a.cng < b.cng ? a : b));
    const costliest = rates.reduce((a, b) => (a.petrol + a.diesel > b.petrol + b.diesel ? a : b));
    return { cheapestPetrol, cheapestDiesel, cheapestCng, costliest };
  }, [rates]);

  return (
    <section className="mb-5">
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
        <div>
          <h4 className="fw-bold mb-1">
            <i className="fas fa-gas-pump text-primary me-2" /> Indian Metro Fuel Rates
          </h4>
          <p className="text-muted small mb-0">
            Showing {filtered.length} of {rates.length} reference metro markets.
          </p>
        </div>
        <div style={{ minWidth: 260 }}>
          <input
            type="search"
            className="form-control"
            placeholder="Filter by city or state..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
      </div>

      {insights && (
        <div className="row g-2 mb-4">
          <div className="col-md-3 col-6">
            <div className="p-3 border rounded-3 bg-light">
              <div className="small text-muted">Cheapest Petrol</div>
              <div className="fw-bold font-monospace">
                {insights.cheapestPetrol.city} · ₹{insights.cheapestPetrol.petrol.toFixed(2)}
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="p-3 border rounded-3 bg-light">
              <div className="small text-muted">Cheapest Diesel</div>
              <div className="fw-bold font-monospace">
                {insights.cheapestDiesel.city} · ₹{insights.cheapestDiesel.diesel.toFixed(2)}
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="p-3 border rounded-3 bg-light">
              <div className="small text-muted">Cheapest CNG</div>
              <div className="fw-bold font-monospace text-success">
                {insights.cheapestCng.city} · ₹{insights.cheapestCng.cng.toFixed(2)}
              </div>
            </div>
          </div>
          <div className="col-md-3 col-6">
            <div className="p-3 border rounded-3 bg-light">
              <div className="small text-muted">Highest Metro</div>
              <div className="fw-bold font-monospace text-danger">
                {insights.costliest.city} · ₹{insights.costliest.petrol.toFixed(2)}
              </div>
            </div>
          </div>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="alert alert-light border text-center py-4">
          No cities matched &ldquo;<strong>{search}</strong>&rdquo;.
        </div>
      ) : (
        <div className="row g-3">
          {filtered.map((row) => (
            <div className="col-lg-4 col-md-6" key={row.city}>
              <div className="card border shadow-sm h-100">
                <div className="card-body d-flex flex-column justify-content-between">
                  <div>
                    <div className="d-flex justify-content-between align-items-start mb-3">
                      <div>
                        <h6 className="fw-bold mb-0">{row.city}</h6>
                        <small className="text-muted">{row.state}</small>
                      </div>
                      <span className="badge bg-light text-dark border">{row.trend || 'Stable'}</span>
                    </div>
                    <div className="d-flex justify-content-between small mb-2">
                      <span>Petrol</span>
                      <strong className="font-monospace">₹{Number(row.petrol).toFixed(2)}/L</strong>
                    </div>
                    <div className="d-flex justify-content-between small mb-2">
                      <span>Diesel</span>
                      <strong className="font-monospace">₹{Number(row.diesel).toFixed(2)}/L</strong>
                    </div>
                    <div className="d-flex justify-content-between small mb-3">
                      <span>CNG</span>
                      <strong className="font-monospace text-success">₹{Number(row.cng).toFixed(2)}/kg</strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-primary w-100"
                    onClick={() => onApplyCityRate(row)}
                  >
                    <i className="fas fa-bolt me-1" /> Apply {row.city} Rates to Planner
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
