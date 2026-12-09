import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { api } from '../api/client';
import { CITY_FUEL_RATES, FALLBACK_CITIES, FUEL_DEFAULTS } from '../data/defaults';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function CityInput({ label, value, onChangeText, onSelectCity, placeholder }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.cities.search(q, 8);
        if (!cancelled && Array.isArray(res.cities)) {
          setSuggestions(res.cities);
          return;
        }
      } catch {
        // Fallback to local city dataset
      }
      if (!cancelled) {
        const lower = q.toLowerCase();
        setSuggestions(
          FALLBACK_CITIES.filter((c) => c.name.toLowerCase().includes(lower)).slice(0, 8)
        );
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  return (
    <div className="position-relative">
      {label && <label className="form-label small fw-semibold mb-1">{label}</label>}
      <input
        type="text"
        className="form-control"
        placeholder={placeholder}
        value={value}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 180)}
        onChange={(e) => {
          onChangeText(e.target.value);
          setOpen(true);
        }}
      />
      {open && suggestions.length > 0 && (
        <div
          className="list-group position-absolute w-100 shadow-sm mt-1"
          style={{ zIndex: 1050, maxHeight: 220, overflowY: 'auto' }}
        >
          {suggestions.map((city, idx) => (
            <button
              key={`${city.name}-${city.lat}-${idx}`}
              type="button"
              className="list-group-item list-group-item-action py-2 px-3 d-flex justify-content-between align-items-center"
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectCity(city);
                setOpen(false);
              }}
            >
              <span className="small fw-semibold">{city.name}</span>
              <span className="text-muted" style={{ fontSize: '0.75rem' }}>{city.state || ''}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

async function resolveCityByName(name, currentWp) {
  const clean = (name || '').trim();
  if (currentWp && currentWp.name.toLowerCase() === clean.toLowerCase()) {
    return currentWp;
  }
  const fallbackHit = FALLBACK_CITIES.find((c) => c.name.toLowerCase() === clean.toLowerCase());
  if (fallbackHit) return fallbackHit;
  try {
    const res = await api.cities.search(clean, 5);
    if (res.cities?.length > 0) {
      const exact = res.cities.find((c) => c.name.toLowerCase() === clean.toLowerCase());
      return exact || res.cities[0];
    }
  } catch {
    // Ignore
  }
  return null;
}

export default function RoutePlanner({
  fuelRates,
  presetTrigger,
  cityPriceTrigger,
  onTripSaved
}) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [originText, setOriginText] = useState('Delhi');
  const [originWp, setOriginWp] = useState(FALLBACK_CITIES[0]);
  const [destText, setDestText] = useState('Jaipur');
  const [destWp, setDestWp] = useState(FALLBACK_CITIES[9]);
  const [stops, setStops] = useState([]);
  const [newStopText, setNewStopText] = useState('');
  const [selectedCityRate, setSelectedCityRate] = useState('New Delhi');
  const [fuelType, setFuelType] = useState('cng');
  const [fuelEfficiency, setFuelEfficiency] = useState('25');
  const [fuelPrice, setFuelPrice] = useState('75.09');

  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [showOptBanner, setShowOptBanner] = useState(true);
  const [tripTitle, setTripTitle] = useState('');
  const [tripNotes, setTripNotes] = useState('');
  const [pendingSaveAfterAuth, setPendingSaveAfterAuth] = useState(false);

  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const activeRates = fuelRates?.length ? fuelRates : CITY_FUEL_RATES;

  // Initialize interactive Leaflet map
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView([22.9734, 78.6569], 5);

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18
    }).addTo(map);

    const group = L.layerGroup().addTo(map);
    mapRef.current = map;
    layerGroupRef.current = group;

    map.on('click', (e) => {
      const { lat, lng } = e.latlng;
      setStops((prev) => {
        if (prev.length >= 23) return prev;
        return [
          ...prev,
          { name: `Pin (${lat.toFixed(2)}, ${lng.toFixed(2)})`, lat, lng }
        ];
      });
    });

    const timer = setTimeout(() => map.invalidateSize(), 200);
    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, []);

  // Draw waypoints & polyline whenever waypoints or result change
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const wps = result?.waypoints || [originWp, ...stops, destWp].filter(Boolean);
    if (wps.length === 0) return;

    const coords = wps.map((w) => [w.lat, w.lng]);
    if (coords.length >= 2) {
      L.polyline(coords, { color: '#2563eb', weight: 5, opacity: 0.85 }).addTo(group);
    }

    wps.forEach((wp, idx) => {
      const isStart = idx === 0;
      const isEnd = idx === wps.length - 1;
      const color = isStart ? '#059669' : isEnd ? '#d92d20' : '#2563eb';
      L.circleMarker([wp.lat, wp.lng], {
        radius: 8,
        fillColor: color,
        fillOpacity: 1,
        color: '#ffffff',
        weight: 2
      })
        .bindTooltip(`${idx + 1}. ${wp.name}`, { direction: 'top', offset: [0, -8] })
        .addTo(group);
    });

    if (coords.length >= 2) {
      map.fitBounds(L.latLngBounds(coords), { padding: [36, 36] });
    } else if (coords.length === 1) {
      map.setView(coords[0], 7);
    }
  }, [originWp, destWp, stops, result]);

  // Apply preset route when triggered from LandingHero or SavedTrips
  useEffect(() => {
    if (!presetTrigger) return;
    setOriginText(presetTrigger.origin.name);
    setOriginWp(presetTrigger.origin);
    setDestText(presetTrigger.destination.name);
    setDestWp(presetTrigger.destination);
    setStops(presetTrigger.stops || []);
    if (presetTrigger.fuelType) setFuelType(presetTrigger.fuelType);
    if (presetTrigger.fuelEfficiency) setFuelEfficiency(String(presetTrigger.fuelEfficiency));
    if (presetTrigger.fuelPrice) setFuelPrice(String(presetTrigger.fuelPrice));
    runCalculation([presetTrigger.origin, ...(presetTrigger.stops || []), presetTrigger.destination]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [presetTrigger]);

  // Apply selected city rate from FuelRatesSection
  useEffect(() => {
    if (!cityPriceTrigger) return;
    setSelectedCityRate(cityPriceTrigger.city);
    const key = fuelType === 'compare' ? 'cng' : fuelType;
    if (cityPriceTrigger[key]) {
      setFuelPrice(String(cityPriceTrigger[key]));
    }
  }, [cityPriceTrigger, fuelType]);

  // Complete pending save after user signs in
  useEffect(() => {
    if (pendingSaveAfterAuth && user && result) {
      setPendingSaveAfterAuth(false);
      handleSaveTrip();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user, pendingSaveAfterAuth]);

  const handleFuelTypeChange = (nextFuel) => {
    setFuelType(nextFuel);
    const defaults = FUEL_DEFAULTS[nextFuel] || FUEL_DEFAULTS.cng;
    setFuelEfficiency(String(defaults.efficiency));
    const cityObj = activeRates.find((c) => c.city.toLowerCase() === selectedCityRate.toLowerCase());
    const key = nextFuel === 'compare' ? 'cng' : nextFuel;
    setFuelPrice(String(cityObj ? cityObj[key] : defaults.price));
  };

  const handleCityRateChange = (cityName) => {
    setSelectedCityRate(cityName);
    const cityObj = activeRates.find((c) => c.city.toLowerCase() === cityName.toLowerCase());
    if (cityObj) {
      const key = fuelType === 'compare' ? 'cng' : fuelType;
      setFuelPrice(String(cityObj[key]));
    }
  };

  const handleSwap = () => {
    setOriginText(destText);
    setOriginWp(destWp);
    setDestText(originText);
    setDestWp(originWp);
  };

  const handleAddStop = async () => {
    if (!newStopText.trim()) return;
    if (stops.length >= 23) {
      showToast('At most 23 intermediate stops are allowed (25 total waypoints).', 'warning');
      return;
    }
    const found = await resolveCityByName(newStopText, null);
    if (!found) {
      showToast(`Could not locate city "${newStopText}". Choose a suggestion from the dropdown.`, 'warning');
      return;
    }
    setStops((prev) => [...prev, found]);
    setNewStopText('');
  };

  const runCalculation = async (overrideWaypoints = null) => {
    const eff = Number(fuelEfficiency);
    const price = Number(fuelPrice);
    if (!Number.isFinite(eff) || eff <= 0 || !Number.isFinite(price) || price <= 0) {
      showToast('Fuel efficiency and fuel price must be positive numbers.', 'warning');
      return;
    }

    let waypoints = overrideWaypoints;
    if (!waypoints) {
      const resolvedOrigin = await resolveCityByName(originText, originWp);
      const resolvedDest = await resolveCityByName(destText, destWp);
      if (!resolvedOrigin || !resolvedDest) {
        showToast('Please select valid Origin and Destination cities.', 'warning');
        return;
      }
      setOriginWp(resolvedOrigin);
      setDestWp(resolvedDest);
      waypoints = [resolvedOrigin, ...stops, resolvedDest];
    }

    const cityObj = activeRates.find((c) => c.city.toLowerCase() === selectedCityRate.toLowerCase());
    const ratesPayload = cityObj
      ? { petrol: cityObj.petrol, diesel: cityObj.diesel, cng: cityObj.cng }
      : { petrol: 94.72, diesel: 87.62, cng: 75.09 };

    setCalculating(true);
    try {
      const res = await api.routes.calculate({
        waypoints: waypoints.map((w) => ({ name: w.name, lat: Number(w.lat), lng: Number(w.lng) })),
        fuelType,
        fuelEfficiency: eff,
        fuelPrice: price,
        rates: ratesPayload
      });
      setResult(res.data);
      setShowOptBanner(true);
      setTripTitle(`${waypoints[0].name} to ${waypoints[waypoints.length - 1].name}`);
      showToast(`Calculated ${res.data.distanceKm} km route!`, 'success');
    } catch (err) {
      showToast(err.message || 'Route calculation failed.', 'error');
    } finally {
      setCalculating(false);
    }
  };

  const handleApplyOptimizedOrder = () => {
    const opt = result?.optimization;
    if (!opt?.reordered || !Array.isArray(opt.optimizedWaypoints) || opt.optimizedWaypoints.length < 2) return;
    const nextOrigin = opt.optimizedWaypoints[0];
    const nextDest = opt.optimizedWaypoints[opt.optimizedWaypoints.length - 1];
    const nextStops = opt.optimizedWaypoints.slice(1, -1);

    setOriginText(nextOrigin.name);
    setOriginWp(nextOrigin);
    setDestText(nextDest.name);
    setDestWp(nextDest);
    setStops(nextStops);
    runCalculation(opt.optimizedWaypoints);
  };

  const handleSaveTrip = async () => {
    if (!result) {
      showToast('Calculate a route first before saving.', 'warning');
      return;
    }
    if (!user) {
      setPendingSaveAfterAuth(true);
      openAuthModal('signin');
      showToast('Please sign in to save trips to your account.', 'info');
      return;
    }

    const wps = result.waypoints;
    setSaving(true);
    try {
      const res = await api.trips.create({
        title: (tripTitle || `${wps[0].name} to ${wps[wps.length - 1].name}`).trim(),
        origin: wps[0],
        destination: wps[wps.length - 1],
        stops: wps.slice(1, -1),
        fuelType,
        fuelEfficiency: Number(fuelEfficiency),
        fuelPrice: Number(fuelPrice),
        cityName: selectedCityRate,
        notes: tripNotes.trim()
      });
      showToast(`Saved "${res.trip.title}" to MongoDB!`, 'success');
      setTripNotes('');
      if (onTripSaved) onTripSaved(res.trip);
    } catch (err) {
      showToast(err.message || 'Failed to save trip.', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="mb-5">
      <div className="row g-4">
        {/* Left Controls */}
        <div className="col-lg-5">
          <div className="card border shadow-sm h-100">
            <div className="card-body p-4">
              <div className="d-flex justify-content-between align-items-center mb-3">
                <h5 className="fw-bold mb-0">
                  <i className="fas fa-compass text-primary me-2" /> Route &amp; Fuel Inputs
                </h5>
                <span className="badge bg-light text-dark border font-monospace">
                  {2 + stops.length} / 25 stops
                </span>
              </div>

              <div className="mb-2">
                <CityInput
                  label="Origin City"
                  placeholder="Start city (e.g. Delhi)"
                  value={originText}
                  onChangeText={(txt) => {
                    setOriginText(txt);
                    setOriginWp(null);
                  }}
                  onSelectCity={(city) => {
                    setOriginText(city.name);
                    setOriginWp(city);
                  }}
                />
              </div>

              <div className="d-flex justify-content-end mb-2">
                <button type="button" className="btn btn-sm btn-outline-secondary" onClick={handleSwap}>
                  <i className="fas fa-exchange-alt me-1" /> Swap
                </button>
              </div>

              <div className="mb-3">
                <CityInput
                  label="Destination City"
                  placeholder="Destination city (e.g. Mumbai)"
                  value={destText}
                  onChangeText={(txt) => {
                    setDestText(txt);
                    setDestWp(null);
                  }}
                  onSelectCity={(city) => {
                    setDestText(city.name);
                    setDestWp(city);
                  }}
                />
              </div>

              {/* Intermediate Stops */}
              <div className="mb-3 p-3 rounded-3 border bg-light bg-opacity-50">
                <label className="form-label small fw-semibold mb-2">
                  Intermediate Stops (or click map to drop a pin)
                </label>
                <div className="d-flex gap-2 mb-2">
                  <div className="flex-grow-1">
                    <CityInput
                      placeholder="Add stop (e.g. Agra, Jaipur)"
                      value={newStopText}
                      onChangeText={setNewStopText}
                      onSelectCity={(city) => {
                        if (stops.length < 23) {
                          setStops((prev) => [...prev, city]);
                          setNewStopText('');
                        }
                      }}
                    />
                  </div>
                  <button type="button" className="btn btn-outline-primary" onClick={handleAddStop}>
                    Add
                  </button>
                </div>

                {stops.length > 0 && (
                  <ul className="list-unstyled mb-0 d-flex flex-column gap-1">
                    {stops.map((stop, idx) => (
                      <li
                        key={`${stop.name}-${idx}`}
                        className="d-flex justify-content-between align-items-center p-2 rounded border bg-white small"
                      >
                        <span>
                          <span className="badge bg-secondary me-2">Via {idx + 1}</span>
                          <strong>{stop.name}</strong>
                        </span>
                        <button
                          type="button"
                          className="btn btn-sm btn-outline-danger py-0 px-2"
                          onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                          aria-label={`Remove ${stop.name}`}
                        >
                          <i className="fas fa-times" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Fuel Selector */}
              <div className="mb-3">
                <label className="form-label small fw-semibold">Fuel Mode</label>
                <div className="btn-group w-100" role="group">
                  {['cng', 'petrol', 'diesel', 'compare'].map((f) => (
                    <button
                      key={f}
                      type="button"
                      className={`btn btn-sm ${fuelType === f ? 'btn-primary' : 'btn-outline-secondary'}`}
                      onClick={() => handleFuelTypeChange(f)}
                    >
                      {FUEL_DEFAULTS[f].label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="row g-2 mb-3">
                <div className="col-12">
                  <label className="form-label small fw-semibold">City Fuel Rate Sync</label>
                  <select
                    className="form-select form-select-sm"
                    value={selectedCityRate}
                    onChange={(e) => handleCityRateChange(e.target.value)}
                  >
                    {activeRates.map((r) => (
                      <option key={r.city} value={r.city}>
                        {r.city} ({r.state})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">
                    Efficiency ({FUEL_DEFAULTS[fuelType].unit})
                  </label>
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    min="0.1"
                    max="500"
                    step="0.5"
                    value={fuelEfficiency}
                    onChange={(e) => setFuelEfficiency(e.target.value)}
                  />
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold">
                    Price ({FUEL_DEFAULTS[fuelType].priceUnit})
                  </label>
                  <input
                    type="number"
                    className="form-control form-control-sm"
                    min="0.1"
                    max="10000"
                    step="0.01"
                    value={fuelPrice}
                    onChange={(e) => setFuelPrice(e.target.value)}
                  />
                </div>
              </div>

              <button
                type="button"
                className="btn btn-primary w-100 py-2 fw-semibold"
                disabled={calculating}
                onClick={() => runCalculation(null)}
              >
                <i className="fas fa-bolt me-2" />
                {calculating ? 'Calculating...' : 'Calculate Distance & Optimize Stops'}
              </button>
            </div>
          </div>
        </div>

        {/* Right Map & Results */}
        <div className="col-lg-7">
          <div className="card border shadow-sm mb-4">
            <div className="card-body p-2">
              <div ref={mapElRef} className="rounded-3" style={{ height: 360, width: '100%' }} />
            </div>
          </div>

          {result && (
            <div className="card border shadow-sm animate-fade-in">
              <div className="card-body p-4">
                <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                  <div>
                    <h5 className="fw-bold mb-0">
                      {result.waypoints[0].name} ➔ {result.waypoints[result.waypoints.length - 1].name}
                    </h5>
                    <small className="text-muted">
                      Engine: <span className="font-monospace">{result.calculationEngine}</span>
                    </small>
                  </div>
                  <div className="text-end font-monospace">
                    <div className="fs-5 fw-bold text-primary">{result.distanceKm} km</div>
                    <div className="small text-muted">{result.durationMinutes} mins est.</div>
                  </div>
                </div>

                {/* D1 Stop-Reordering Banner */}
                {showOptBanner && result.optimization?.reordered && (
                  <div className="alert alert-info border-info d-flex justify-content-between align-items-center flex-wrap gap-3 mb-3">
                    <div>
                      <div className="fw-bold">
                        <i className="fas fa-magic me-2" />
                        Optimized stop order saves {result.optimization.savedKm} km &amp; ₹
                        {result.optimization.savedCost}
                      </div>
                      <div className="small mt-1">
                        Suggested order:{' '}
                        <strong>
                          {result.optimization.optimizedWaypoints.map((w) => w.name).join(' → ')}
                        </strong>
                      </div>
                    </div>
                    <div className="d-flex gap-2">
                      <button
                        type="button"
                        className="btn btn-sm btn-primary fw-semibold"
                        onClick={handleApplyOptimizedOrder}
                      >
                        Apply Optimized Order
                      </button>
                      <button
                        type="button"
                        className="btn btn-sm btn-outline-secondary"
                        onClick={() => setShowOptBanner(false)}
                      >
                        Keep Original
                      </button>
                    </div>
                  </div>
                )}

                {/* Selected Fuel Highlight */}
                <div className="p-3 rounded-3 bg-primary bg-opacity-10 border border-primary border-opacity-25 mb-3 d-flex justify-content-between align-items-center flex-wrap gap-2">
                  <div>
                    <div className="small text-uppercase fw-semibold text-primary">
                      Selected Fuel ({result.selectedFuel.toUpperCase()})
                    </div>
                    <div className="fs-4 fw-bold font-monospace">₹{result.totalCost}</div>
                    <div className="small text-muted">
                      {result.fuelQuantity} {result.fuelUnit} &bull; ₹{result.costPerKm}/km &bull;{' '}
                      {result.co2EmissionsKg} kg CO₂
                    </div>
                  </div>
                  <div className="text-end">
                    <span className="badge bg-success fs-6">
                      CNG saves ₹{result.comparison.savingsVsPetrol} ({result.comparison.savingsPercent}%) vs Petrol
                    </span>
                  </div>
                </div>

                {/* 3-Way Comparison Matrix */}
                <div className="row g-2 mb-4">
                  {[
                    { key: 'petrol', label: 'Petrol', unit: 'L', badge: 'warning text-dark', data: result.comparison.petrol },
                    { key: 'diesel', label: 'Diesel', unit: 'L', badge: 'info text-dark', data: result.comparison.diesel },
                    { key: 'cng', label: 'CNG', unit: 'kg', badge: 'success', data: result.comparison.cng }
                  ].map((item) => (
                    <div className="col-md-4" key={item.key}>
                      <div className="p-3 border rounded-3 h-100">
                        <span className={`badge bg-${item.badge} mb-2`}>{item.label}</span>
                        <div className="fs-5 fw-bold font-monospace">₹{item.data.cost}</div>
                        <div className="small text-muted font-monospace">
                          {item.data.quantityL ?? item.data.quantityKg} {item.unit} &bull; ₹{item.data.costPerKm}/km
                        </div>
                        <div className="small text-muted">{item.data.co2Kg} kg CO₂</div>
                      </div>
                    </div>
                  ))}
                </div>

                {/* Save Trip Form */}
                <div className="border-top pt-3">
                  <div className="row g-2 align-items-end">
                    <div className="col-md-5">
                      <label className="form-label small fw-semibold mb-1">Trip Title</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        value={tripTitle}
                        maxLength={120}
                        onChange={(e) => setTripTitle(e.target.value)}
                      />
                    </div>
                    <div className="col-md-4">
                      <label className="form-label small fw-semibold mb-1">Notes (optional)</label>
                      <input
                        type="text"
                        className="form-control form-control-sm"
                        placeholder="Highway toll / fleet notes"
                        value={tripNotes}
                        maxLength={500}
                        onChange={(e) => setTripNotes(e.target.value)}
                      />
                    </div>
                    <div className="col-md-3">
                      <button
                        type="button"
                        className="btn btn-success btn-sm w-100 py-2 fw-semibold"
                        disabled={saving}
                        onClick={handleSaveTrip}
                      >
                        <i className="fas fa-bookmark me-1" />
                        {saving ? 'Saving...' : 'Save Trip'}
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </section>
  );
}
