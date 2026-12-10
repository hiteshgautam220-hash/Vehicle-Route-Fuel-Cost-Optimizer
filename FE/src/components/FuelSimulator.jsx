import { useState } from 'react';

export default function FuelSimulator({ onNavigate }) {
  const [distance, setDistance] = useState(500);
  const [petrolEff, setPetrolEff] = useState(15);
  const [dieselEff, setDieselEff] = useState(20);
  const [cngEff, setCngEff] = useState(25);
  const [petrolPrice, setPetrolPrice] = useState(94.72);
  const [dieselPrice, setDieselPrice] = useState(87.62);
  const [cngPrice, setCngPrice] = useState(75.09);
  const [dailyKm, setDailyKm] = useState(40);
  const [daysMonth, setDaysMonth] = useState(24);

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

  const monthlyKm = (Number(dailyKm) || 0) * (Number(daysMonth) || 0);
  const monthlySave = monthlyKm * ((petrolTotal - cngTotal) / distance);
  const annualSave = monthlySave * 12;

  return (
    <section id="view-comparison" className="tab-view-container active-tab">
      <div className="comp-hero">
        <div className="row align-items-center">
          <div className="col-lg-8">
            <span className="badge bg-success text-white px-3 py-1 rounded-pill mb-2">
              <i className="fas fa-gas-pump me-1" /> Multi-Fuel Cost Intelligence
            </span>
            <h2 className="fw-bold mb-2">Petrol vs Diesel vs CNG Price Analytics</h2>
            <p className="text-light opacity-75 mb-0">
              Compare fuel economics, compute per-kilometer travel costs, measure environmental impact, and calculate maximum savings for any trip distance.
            </p>
          </div>
          <div className="col-lg-4 text-lg-end mt-3 mt-lg-0">
            <a
              href="#optimizer"
              className="btn btn-light fw-bold px-4 py-2"
              onClick={(e) => {
                e.preventDefault();
                onNavigate('optimizer');
              }}
            >
              <i className="fas fa-map-marked-alt text-primary me-1" /> Plan a Journey Now
            </a>
          </div>
        </div>
      </div>

      {/* 3 Overview Cards */}
      <div className="row g-4 mb-4">
        <div className="col-md-4">
          <div className="glass-card h-100 p-4 fuel-overview fuel-overview-petrol animate-fade-in">
            <div className="d-flex justify-content-between align-items-center mb-3">
              <span className="badge bg-warning text-dark fw-bold px-2 py-1">
                <i className="fas fa-gas-pump me-1" /> Petrol
              </span>
              <span className="text-muted small">Standard</span>
            </div>
            <h3 className="fw-bold text-dark mb-1">
              ₹94.72 - ₹107.41 <span className="fs-6 fw-normal text-muted">/ Litre</span>
            </h3>
            <p className="text-muted small mb-3">
              Higher price per litre, average mileage of 14 - 18 km/L in passenger cars.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Typical Running Cost:</span>
                <strong className="text-dark">₹6.31 / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>CO₂ Emissions:</span>
                <span className="badge bg-danger text-white">~2.31 kg / L</span>
              </div>
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="glass-card h-100 p-4 fuel-overview fuel-overview-diesel animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <span className="badge bg-info text-white fw-bold px-2 py-1">
                <i className="fas fa-truck me-1" /> Diesel
              </span>
              <span className="text-muted small">High Mileage</span>
            </div>
            <h3 className="fw-bold text-dark mb-1">
              ₹87.62 - ₹95.65 <span className="fs-6 fw-normal text-muted">/ Litre</span>
            </h3>
            <p className="text-muted small mb-3">
              Lower price than petrol with higher torque and 18 - 24 km/L highway mileage.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Typical Running Cost:</span>
                <strong className="text-dark">₹4.38 / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>CO₂ Emissions:</span>
                <span className="badge bg-warning text-dark">~2.68 kg / L</span>
              </div>
            </div>
          </div>
        </div>

        <div className="col-md-4">
          <div className="glass-card h-100 p-4 fuel-overview fuel-overview-cng animate-fade-in" style={{ animationDelay: '0.2s' }}>
            <div className="d-flex justify-content-between align-items-center mb-3">
              <span className="badge bg-success text-white fw-bold px-2 py-1">
                <i className="fas fa-leaf me-1" /> CNG (Green Fuel)
              </span>
              <span className="badge bg-success-subtle text-success border border-success">Most Economical ⭐</span>
            </div>
            <h3 className="fw-bold text-dark mb-1">
              ₹75.09 - ₹89.50 <span className="fs-6 fw-normal text-muted">/ kg</span>
            </h3>
            <p className="text-muted small mb-3">
              Lowest price and highest fuel efficiency of 22 - 28 km/kg in factory kits.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Typical Running Cost:</span>
                <strong className="text-success fw-bold">₹3.00 / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>CO₂ Emissions:</span>
                <span className="badge bg-success text-white">~1.85 kg / kg (Lowest)</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Distance Slider Simulator */}
      <div className="glass-card p-4 mb-4">
        <div className="d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
          <div>
            <h4 className="fw-bold text-dark mb-1">Trip distance &amp; fuel cost simulator</h4>
            <p className="text-muted small mb-0">Drag the distance slider or adjust mileage to compare instant cost differences.</p>
          </div>
          <span className="badge bg-primary px-3 py-2 fs-6">{distance} km Trip</span>
        </div>

        <div className="row g-4 align-items-center">
          <div className="col-lg-5">
            <div className="mb-3">
              <label className="form-label small fw-semibold text-muted">
                Trip Distance: <span className="fw-bold text-dark">{distance}</span> km
              </label>
              <input
                type="range"
                className="form-range"
                min="10"
                max="2500"
                step="10"
                value={distance}
                onChange={(e) => setDistance(Number(e.target.value))}
              />
            </div>

            <div className="row g-2 mb-3">
              <div className="col-4">
                <label className="form-label small text-muted">Petrol km/L</label>
                <input type="number" className="form-control form-control-sm" value={petrolEff} onChange={(e) => setPetrolEff(e.target.value)} />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">Diesel km/L</label>
                <input type="number" className="form-control form-control-sm" value={dieselEff} onChange={(e) => setDieselEff(e.target.value)} />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">CNG km/kg</label>
                <input type="number" className="form-control form-control-sm" value={cngEff} onChange={(e) => setCngEff(e.target.value)} />
              </div>
            </div>

            <div className="row g-2">
              <div className="col-4">
                <label className="form-label small text-muted">Petrol ₹/L</label>
                <input type="number" className="form-control form-control-sm" value={petrolPrice} onChange={(e) => setPetrolPrice(e.target.value)} />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">Diesel ₹/L</label>
                <input type="number" className="form-control form-control-sm" value={dieselPrice} onChange={(e) => setDieselPrice(e.target.value)} />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">CNG ₹/kg</label>
                <input type="number" className="form-control form-control-sm" value={cngPrice} onChange={(e) => setCngPrice(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="p-3 bg-light rounded-3 border">
              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-warning"><i className="fas fa-gas-pump me-1" /> Petrol Cost</span>
                  <span className="text-dark">₹{petrolTotal.toFixed(2)} ({petrolL.toFixed(1)} L)</span>
                </div>
                <div className="progress">
                  <div className="progress-bar bg-warning" style={{ width: '100%' }} />
                </div>
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-info"><i className="fas fa-truck me-1" /> Diesel Cost</span>
                  <span className="text-dark">₹{dieselTotal.toFixed(2)} ({dieselL.toFixed(1)} L)</span>
                </div>
                <div className="progress">
                  <div
                    className="progress-bar bg-info"
                    style={{ width: `${Math.min(100, petrolTotal > 0 ? (dieselTotal / petrolTotal) * 100 : 0)}%` }}
                  />
                </div>
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-success"><i className="fas fa-leaf me-1" /> CNG Cost</span>
                  <span className="text-success fw-bold">₹{cngTotal.toFixed(2)} ({cngKg.toFixed(1)} kg)</span>
                </div>
                <div className="progress">
                  <div
                    className="progress-bar bg-success"
                    style={{ width: `${Math.min(100, petrolTotal > 0 ? (cngTotal / petrolTotal) * 100 : 0)}%` }}
                  />
                </div>
              </div>

              <div className="savings-banner mt-2">
                <div className="savings-banner-text">
                  <i className="fas fa-piggy-bank me-2" />
                  <strong>CNG Savings on this trip:</strong> {savingsPct.toFixed(1)}% cheaper than Petrol
                </div>
                <div className="savings-banner-amount">Save ₹{savings.toFixed(2)}</div>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Annual Commute Savings */}
      <div className="glass-card p-4 mb-4">
        <h5 className="fw-bold text-dark mb-3">Daily commute &amp; annual savings</h5>
        <div className="row g-3">
          <div className="col-md-3">
            <label className="form-label small text-muted">Daily Commute Distance (km)</label>
            <input type="number" className="form-control" value={dailyKm} onChange={(e) => setDailyKm(e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="form-label small text-muted">Working Days per Month</label>
            <input type="number" className="form-control" value={daysMonth} onChange={(e) => setDaysMonth(e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="form-label small text-muted">Monthly CNG Savings vs Petrol</label>
            <div className="p-2 bg-success-subtle text-success border border-success rounded fw-bold fs-6">
              ₹{Math.round(monthlySave).toLocaleString('en-IN')} / month
            </div>
          </div>
          <div className="col-md-3">
            <label className="form-label small text-muted">Annual CNG Savings vs Petrol</label>
            <div className="p-2 bg-success text-white rounded fw-bold fs-6">
              ₹{Math.round(annualSave).toLocaleString('en-IN')} / year
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
