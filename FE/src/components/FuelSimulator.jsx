import { useState } from 'react';

export default function FuelSimulator() {
  const [distance, setDistance] = useState(500);
  const [petrolEff, setPetrolEff] = useState(15);
  const [dieselEff, setDieselEff] = useState(20);
  const [cngEff, setCngEff] = useState(25);
  const [petrolPrice, setPetrolPrice] = useState(94.72);
  const [dieselPrice, setDieselPrice] = useState(87.62);
  const [cngPrice, setCngPrice] = useState(75.09);
  const [dailyKm, setDailyKm] = useState(40);
  const [daysPerMonth, setDaysPerMonth] = useState(24);

  const pEff = Math.max(0.1, Number(petrolEff) || 15);
  const dEff = Math.max(0.1, Number(dieselEff) || 20);
  const cEff = Math.max(0.1, Number(cngEff) || 25);

  const petrolL = distance / pEff;
  const dieselL = distance / dEff;
  const cngKg = distance / cEff;

  const petrolTotal = petrolL * (Number(petrolPrice) || 94.72);
  const dieselTotal = dieselL * (Number(dieselPrice) || 87.62);
  const cngTotal = cngKg * (Number(cngPrice) || 75.09);

  const savings = petrolTotal - cngTotal;
  const savingsPct = petrolTotal > 0 ? (savings / petrolTotal) * 100 : 0;

  const monthlyKm = (Number(dailyKm) || 0) * (Number(daysPerMonth) || 0);
  const monthlySavings = monthlyKm * ((petrolTotal - cngTotal) / distance);
  const annualSavings = monthlySavings * 12;

  return (
    <section className="mb-5">
      <div className="row g-4">
        <div className="col-lg-7">
          <div className="card border shadow-sm h-100">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h5 className="fw-bold mb-0">
                  <i className="fas fa-balance-scale text-primary me-2" /> Multi-Fuel Trip Cost Simulator
                </h5>
                <span className="badge bg-primary font-monospace">{distance} km</span>
              </div>

              <label className="form-label small fw-semibold">Trip Distance ({distance} km)</label>
              <input
                type="range"
                className="form-range mb-4"
                min="25"
                max="2500"
                step="25"
                value={distance}
                onChange={(e) => setDistance(Number(e.target.value))}
              />

              <div className="row g-3 mb-4">
                {[
                  { label: 'Petrol', eff: petrolEff, setEff: setPetrolEff, price: petrolPrice, setPrice: setPetrolPrice, unit: 'km/L' },
                  { label: 'Diesel', eff: dieselEff, setEff: setDieselEff, price: dieselPrice, setPrice: setDieselPrice, unit: 'km/L' },
                  { label: 'CNG', eff: cngEff, setEff: setCngEff, price: cngPrice, setPrice: setCngPrice, unit: 'km/kg' }
                ].map((f) => (
                  <div className="col-md-4" key={f.label}>
                    <div className="p-3 border rounded-3">
                      <div className="fw-bold small mb-2">{f.label}</div>
                      <label className="form-label text-muted mb-1" style={{ fontSize: '0.75rem' }}>
                        Mileage ({f.unit})
                      </label>
                      <input
                        type="number"
                        className="form-control form-control-sm mb-2"
                        min="1"
                        step="0.5"
                        value={f.eff}
                        onChange={(e) => f.setEff(e.target.value)}
                      />
                      <label className="form-label text-muted mb-1" style={{ fontSize: '0.75rem' }}>
                        Rate (₹)
                      </label>
                      <input
                        type="number"
                        className="form-control form-control-sm"
                        min="1"
                        step="0.1"
                        value={f.price}
                        onChange={(e) => f.setPrice(e.target.value)}
                      />
                    </div>
                  </div>
                ))}
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between small mb-1">
                  <span>Petrol ({petrolL.toFixed(1)} L)</span>
                  <strong className="font-monospace">₹{petrolTotal.toFixed(2)}</strong>
                </div>
                <div className="progress mb-2" style={{ height: 10 }}>
                  <div className="progress-bar bg-warning" style={{ width: '100%' }} />
                </div>

                <div className="d-flex justify-content-between small mb-1">
                  <span>Diesel ({dieselL.toFixed(1)} L)</span>
                  <strong className="font-monospace">₹{dieselTotal.toFixed(2)}</strong>
                </div>
                <div className="progress mb-2" style={{ height: 10 }}>
                  <div
                    className="progress-bar bg-info"
                    style={{ width: `${Math.min(100, petrolTotal > 0 ? (dieselTotal / petrolTotal) * 100 : 0)}%` }}
                  />
                </div>

                <div className="d-flex justify-content-between small mb-1">
                  <span>CNG ({cngKg.toFixed(1)} kg)</span>
                  <strong className="font-monospace text-success">₹{cngTotal.toFixed(2)}</strong>
                </div>
                <div className="progress mb-3" style={{ height: 10 }}>
                  <div
                    className="progress-bar bg-success"
                    style={{ width: `${Math.min(100, petrolTotal > 0 ? (cngTotal / petrolTotal) * 100 : 0)}%` }}
                  />
                </div>
              </div>

              <div className="alert alert-success mb-0 d-flex justify-content-between align-items-center">
                <span className="fw-semibold">CNG Savings vs Petrol</span>
                <span className="fw-bold font-monospace">
                  ₹{savings.toFixed(2)} ({savingsPct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>
        </div>

        <div className="col-lg-5">
          <div className="card border shadow-sm h-100">
            <div className="card-body p-4 d-flex flex-column justify-content-between">
              <div>
                <h5 className="fw-bold mb-3">
                  <i className="fas fa-calendar-check text-success me-2" /> Annual Commute Estimator
                </h5>
                <p className="text-muted small mb-3">
                  Estimate monthly and yearly fuel savings when switching your daily commute from Petrol to CNG.
                </p>
                <div className="mb-3">
                  <label className="form-label small fw-semibold">Daily Distance (km)</label>
                  <input
                    type="number"
                    className="form-control"
                    min="1"
                    max="1000"
                    value={dailyKm}
                    onChange={(e) => setDailyKm(e.target.value)}
                  />
                </div>
                <div className="mb-4">
                  <label className="form-label small fw-semibold">Driving Days / Month</label>
                  <input
                    type="number"
                    className="form-control"
                    min="1"
                    max="31"
                    value={daysPerMonth}
                    onChange={(e) => setDaysPerMonth(e.target.value)}
                  />
                </div>
              </div>

              <div className="p-3 rounded-3 bg-light border">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="small text-muted">Monthly Distance</span>
                  <strong className="font-monospace">{monthlyKm.toLocaleString('en-IN')} km</strong>
                </div>
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <span className="small text-muted">Monthly Savings</span>
                  <strong className="font-monospace text-success">
                    ₹{Math.round(monthlySavings).toLocaleString('en-IN')}
                  </strong>
                </div>
                <div className="d-flex justify-content-between align-items-center pt-2 border-top">
                  <span className="fw-semibold">Projected Annual Savings</span>
                  <strong className="fs-5 font-monospace text-success">
                    ₹{Math.round(annualSavings).toLocaleString('en-IN')} / yr
                  </strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
