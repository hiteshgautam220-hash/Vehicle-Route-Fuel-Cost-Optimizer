import { useState } from 'react';
import { CITY_FUEL_RATES, FUEL_DEFAULTS, VEHICLE_CLASSES } from '../data/defaults';

export default function FuelSimulator({ onNavigate, fuelRates }) {
  const activeRates = fuelRates?.length ? fuelRates : CITY_FUEL_RATES;

  const [vehicleClass, setVehicleClass] = useState('sedan');
  const [selectedCity, setSelectedCity] = useState('New Delhi');
  const [distance, setDistance] = useState(500);
  const [petrolEff, setPetrolEff] = useState(15);
  const [dieselEff, setDieselEff] = useState(20);
  const [cngEff, setCngEff] = useState(25);
  const [petrolPrice, setPetrolPrice] = useState(94.72);
  const [dieselPrice, setDieselPrice] = useState(87.62);
  const [cngPrice, setCngPrice] = useState(75.09);
  const [dailyKm, setDailyKm] = useState(40);
  const [daysMonth, setDaysMonth] = useState(24);

  const safeDistance = Math.max(10, Number(distance) || 10);
  const pEff = Math.max(0.5, Number(petrolEff) || 15);
  const dEff = Math.max(0.5, Number(dieselEff) || 20);
  const cEff = Math.max(0.5, Number(cngEff) || 25);

  const pPrice = Math.max(0.1, Number(petrolPrice) || 94.72);
  const dPrice = Math.max(0.1, Number(dieselPrice) || 87.62);
  const cPrice = Math.max(0.1, Number(cngPrice) || 75.09);

  const petrolL = safeDistance / pEff;
  const dieselL = safeDistance / dEff;
  const cngKg = safeDistance / cEff;

  const petrolTotal = petrolL * pPrice;
  const dieselTotal = dieselL * dPrice;
  const cngTotal = cngKg * cPrice;

  const petrolPerKm = petrolTotal / safeDistance;
  const dieselPerKm = dieselTotal / safeDistance;
  const cngPerKm = cngTotal / safeDistance;

  const petrolCo2 = petrolL * FUEL_DEFAULTS.petrol.co2Factor;
  const dieselCo2 = dieselL * FUEL_DEFAULTS.diesel.co2Factor;
  const cngCo2 = cngKg * FUEL_DEFAULTS.cng.co2Factor;
  const maxCo2 = Math.max(petrolCo2, dieselCo2, cngCo2, 1);
  const maxCost = Math.max(petrolTotal, dieselTotal, cngTotal, 1);

  const savings = petrolTotal - cngTotal;
  const savingsPct = petrolTotal > 0 ? (savings / petrolTotal) * 100 : 0;

  const safeDailyKm = Math.max(0, Number(dailyKm) || 0);
  const safeDaysMonth = Math.min(31, Math.max(0, Number(daysMonth) || 0));
  const monthlyKm = safeDailyKm * safeDaysMonth;
  const monthlySave = monthlyKm * (petrolPerKm - cngPerKm);
  const annualSave = monthlySave * 12;

  const handleVehiclePreset = (vc) => {
    setVehicleClass(vc.id);
    setPetrolEff(vc.efficiencies.petrol);
    setDieselEff(vc.efficiencies.diesel);
    setCngEff(vc.efficiencies.cng);
  };

  const handleCityChange = (cityName) => {
    setSelectedCity(cityName);
    const cityObj = activeRates.find((r) => r.city.toLowerCase() === cityName.toLowerCase());
    if (cityObj) {
      setPetrolPrice(cityObj.petrol);
      setDieselPrice(cityObj.diesel);
      setCngPrice(cityObj.cng);
    }
  };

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
              ₹{pPrice.toFixed(2)} <span className="fs-6 fw-normal text-muted">/ Litre</span>
            </h3>
            <p className="text-muted small mb-3">
              Current mileage: {pEff} km/L &bull; {petrolL.toFixed(1)} L for {safeDistance} km.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Live Running Cost:</span>
                <strong className="text-dark">₹{petrolPerKm.toFixed(2)} / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>Trip CO₂ ({safeDistance} km):</span>
                <span className="badge bg-danger text-white">{petrolCo2.toFixed(1)} kg CO₂</span>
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
              ₹{dPrice.toFixed(2)} <span className="fs-6 fw-normal text-muted">/ Litre</span>
            </h3>
            <p className="text-muted small mb-3">
              Current mileage: {dEff} km/L &bull; {dieselL.toFixed(1)} L for {safeDistance} km.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Live Running Cost:</span>
                <strong className="text-dark">₹{dieselPerKm.toFixed(2)} / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>Trip CO₂ ({safeDistance} km):</span>
                <span className="badge bg-warning text-dark">{dieselCo2.toFixed(1)} kg CO₂</span>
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
              ₹{cPrice.toFixed(2)} <span className="fs-6 fw-normal text-muted">/ kg</span>
            </h3>
            <p className="text-muted small mb-3">
              Current mileage: {cEff} km/kg &bull; {cngKg.toFixed(1)} kg for {safeDistance} km.
            </p>
            <div className="p-3 bg-light rounded-3 mb-3">
              <div className="d-flex justify-content-between small text-muted mb-1">
                <span>Live Running Cost:</span>
                <strong className="text-success fw-bold">₹{cngPerKm.toFixed(2)} / km</strong>
              </div>
              <div className="d-flex justify-content-between small text-muted">
                <span>Trip CO₂ ({safeDistance} km):</span>
                <span className="badge bg-success text-white">{cngCo2.toFixed(1)} kg CO₂</span>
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
            <p className="text-muted small mb-0">Pick a vehicle class or metro city rates, or adjust sliders manually.</p>
          </div>
          <div className="d-flex align-items-center gap-2 flex-wrap">
            <select
              className="form-select form-select-sm"
              style={{ width: 'auto' }}
              aria-label="Simulator city fuel rates"
              value={selectedCity}
              onChange={(e) => handleCityChange(e.target.value)}
            >
              {activeRates.map((r) => (
                <option key={r.city} value={r.city}>
                  {r.city} Rates
                </option>
              ))}
              <option value="custom">Custom Prices</option>
            </select>
            <span className="badge bg-primary px-3 py-2 fs-6">{safeDistance} km Trip</span>
          </div>
        </div>

        <div className="priority-pill-group mb-3">
          {VEHICLE_CLASSES.map((vc) => (
            <button
              key={vc.id}
              type="button"
              className={`priority-pill-btn ${vehicleClass === vc.id ? 'active' : ''}`}
              onClick={() => handleVehiclePreset(vc)}
            >
              <i className={`fas ${vc.icon} me-1`} />
              {vc.label}
            </button>
          ))}
        </div>

        <div className="row g-4 align-items-center">
          <div className="col-lg-5">
            <div className="mb-3">
              <label className="form-label small fw-semibold text-muted">
                Trip Distance: <span className="fw-bold text-dark">{safeDistance}</span> km
              </label>
              <input
                type="range"
                className="form-range"
                min="10"
                max="2500"
                step="10"
                value={safeDistance}
                onChange={(e) => setDistance(Number(e.target.value))}
              />
            </div>

            <div className="row g-2 mb-3">
              <div className="col-4">
                <label className="form-label small text-muted">Petrol km/L</label>
                <input
                  type="number"
                  min="0.5"
                  max="200"
                  step="0.5"
                  className="form-control form-control-sm"
                  value={petrolEff}
                  onChange={(e) => setPetrolEff(e.target.value)}
                />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">Diesel km/L</label>
                <input
                  type="number"
                  min="0.5"
                  max="200"
                  step="0.5"
                  className="form-control form-control-sm"
                  value={dieselEff}
                  onChange={(e) => setDieselEff(e.target.value)}
                />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">CNG km/kg</label>
                <input
                  type="number"
                  min="0.5"
                  max="200"
                  step="0.5"
                  className="form-control form-control-sm"
                  value={cngEff}
                  onChange={(e) => setCngEff(e.target.value)}
                />
              </div>
            </div>

            <div className="row g-2">
              <div className="col-4">
                <label className="form-label small text-muted">Petrol ₹/L</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  step="0.1"
                  className="form-control form-control-sm"
                  value={petrolPrice}
                  onChange={(e) => {
                    setSelectedCity('custom');
                    setPetrolPrice(e.target.value);
                  }}
                />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">Diesel ₹/L</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  step="0.1"
                  className="form-control form-control-sm"
                  value={dieselPrice}
                  onChange={(e) => {
                    setSelectedCity('custom');
                    setDieselPrice(e.target.value);
                  }}
                />
              </div>
              <div className="col-4">
                <label className="form-label small text-muted">CNG ₹/kg</label>
                <input
                  type="number"
                  min="1"
                  max="500"
                  step="0.1"
                  className="form-control form-control-sm"
                  value={cngPrice}
                  onChange={(e) => {
                    setSelectedCity('custom');
                    setCngPrice(e.target.value);
                  }}
                />
              </div>
            </div>
          </div>

          <div className="col-lg-7">
            <div className="p-3 bg-light rounded-3 border">
              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-warning"><i className="fas fa-gas-pump me-1" /> Petrol Cost</span>
                  <span className="text-dark">₹{petrolTotal.toFixed(2)} ({petrolL.toFixed(1)} L &bull; {petrolCo2.toFixed(1)} kg CO₂)</span>
                </div>
                <div className="progress">
                  <div className="progress-bar bg-warning" style={{ width: `${Math.min(100, (petrolTotal / maxCost) * 100)}%` }} />
                </div>
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-info"><i className="fas fa-truck me-1" /> Diesel Cost</span>
                  <span className="text-dark">₹{dieselTotal.toFixed(2)} ({dieselL.toFixed(1)} L &bull; {dieselCo2.toFixed(1)} kg CO₂)</span>
                </div>
                <div className="progress">
                  <div
                    className="progress-bar bg-info"
                    style={{ width: `${Math.min(100, (dieselTotal / maxCost) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="mb-3">
                <div className="d-flex justify-content-between small fw-bold mb-1">
                  <span className="text-success"><i className="fas fa-leaf me-1" /> CNG Cost</span>
                  <span className="text-success fw-bold">₹{cngTotal.toFixed(2)} ({cngKg.toFixed(1)} kg &bull; {cngCo2.toFixed(1)} kg CO₂)</span>
                </div>
                <div className="progress">
                  <div
                    className="progress-bar bg-success"
                    style={{ width: `${Math.min(100, (cngTotal / maxCost) * 100)}%` }}
                  />
                </div>
              </div>

              <div className="pt-2 mt-2 border-top small">
                <div className="d-flex justify-content-between text-muted mb-1">
                  <span><i className="fas fa-smog me-1" /> CO₂ Emission Share (CNG vs Petrol)</span>
                  <strong className="text-success">
                    {petrolCo2 > 0 ? `${Math.round(((petrolCo2 - cngCo2) / petrolCo2) * 100)}% lower CO₂` : '—'}
                  </strong>
                </div>
                <div className="d-flex gap-2 align-items-center">
                  <div className="flex-grow-1 progress" style={{ height: 8 }}>
                    <div
                      className="progress-bar bg-success"
                      style={{ width: `${Math.min(100, (cngCo2 / maxCo2) * 100)}%` }}
                    />
                  </div>
                  <span className="text-muted font-monospace" style={{ fontSize: '11px' }}>
                    {cngCo2.toFixed(1)} vs {petrolCo2.toFixed(1)} kg
                  </span>
                </div>
              </div>

              <div className="savings-banner mt-3">
                <div className="savings-banner-text">
                  <i className="fas fa-piggy-bank me-2" />
                  {savings >= 0 ? (
                    <>
                      <strong>CNG Savings on this trip:</strong> {savingsPct.toFixed(1)}% cheaper than Petrol
                    </>
                  ) : (
                    <>
                      <strong>Petrol is cheaper here:</strong> ₹{Math.abs(savings).toFixed(2)} lower than CNG
                    </>
                  )}
                </div>
                <div className="savings-banner-amount">
                  {savings >= 0 ? `Save ₹${savings.toFixed(2)}` : `+₹${Math.abs(savings).toFixed(2)}`}
                </div>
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
            <input type="number" min="0" max="1000" className="form-control" value={dailyKm} onChange={(e) => setDailyKm(e.target.value)} />
          </div>
          <div className="col-md-3">
            <label className="form-label small text-muted">Working Days per Month</label>
            <input type="number" min="0" max="31" className="form-control" value={daysMonth} onChange={(e) => setDaysMonth(e.target.value)} />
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
