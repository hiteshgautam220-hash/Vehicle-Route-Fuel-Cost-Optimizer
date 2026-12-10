import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { api } from '../api/client';
import { CITY_FUEL_RATES, FALLBACK_CITIES, FEATURED_ROUTES, FUEL_DEFAULTS } from '../data/defaults';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function CityAutocompleteInput({ id, value, onChangeText, onSelectCity, placeholder, className = 'form-control' }) {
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
        setSuggestions(FALLBACK_CITIES.filter((c) => c.name.toLowerCase().includes(lower)).slice(0, 8));
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  return (
    <div className="position-relative">
      <input
        id={id}
        type="text"
        className={className}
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
          style={{ zIndex: 1050, maxHeight: 210, overflowY: 'auto' }}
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
  if (!clean) return null;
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

const QUICK_CHIPS = ['Delhi', 'Mumbai', 'Bengaluru', 'Jaipur', 'Chandigarh', 'Kolkata', 'Hyderabad', 'Pune'];

export default function RoutePlanner({
  fuelRates,
  presetTrigger,
  cityPriceTrigger,
  savedCount,
  onOpenSavedModal,
  onTripSaved
}) {
  const { user, openAuthModal } = useAuth();
  const { showToast } = useToast();

  const [originText, setOriginText] = useState('Delhi');
  const [originWp, setOriginWp] = useState(FALLBACK_CITIES[0]);
  const [destText, setDestText] = useState('Mumbai');
  const [destWp, setDestWp] = useState(FALLBACK_CITIES[2]);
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
  const [tripNotes, setTripNotes] = useState('');
  const [pendingSaveAfterAuth, setPendingSaveAfterAuth] = useState(false);

  const mapElRef = useRef(null);
  const mapRef = useRef(null);
  const layerGroupRef = useRef(null);

  const activeRates = fuelRates?.length ? fuelRates : CITY_FUEL_RATES;

  // Initialize Leaflet Map
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;
    const map = L.map(mapElRef.current).setView([20.5937, 78.9629], 5);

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
        return [...prev, { name: `Pin (${lat.toFixed(2)}, ${lng.toFixed(2)})`, lat, lng }];
      });
      showToast('Added intermediate waypoint on map', 'info');
    });

    const timer = setTimeout(() => map.invalidateSize(), 200);
    return () => {
      clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      layerGroupRef.current = null;
    };
  }, [showToast]);

  // Draw waypoints & polyline
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const wps = result?.waypoints || [originWp, ...stops, destWp].filter(Boolean);
    if (wps.length === 0) return;

    const coords = wps.map((w) => [w.lat, w.lng]);
    if (coords.length >= 2) {
      L.polyline(coords, { color: '#2563eb', weight: 5, opacity: 0.9 }).addTo(group);
    }

    wps.forEach((wp, idx) => {
      const isOrigin = idx === 0;
      const isDest = idx === wps.length - 1;
      const pinColor = isOrigin ? '#2563eb' : isDest ? '#10b981' : '#64748b';
      const pinLabel = isOrigin ? '▶' : isDest ? '⚑' : String(idx + 1);
      const roleText = isOrigin ? 'From (Origin)' : isDest ? 'To (Destination)' : `Via Stop #${idx}`;

      const icon = L.divIcon({
        className: 'custom-leaflet-pin',
        html: `<div style="background-color:${pinColor};width:30px;height:30px;border-radius:50%;display:flex;align-items:center;justify-content:center;color:white;font-weight:bold;font-size:11px;box-shadow:0 4px 10px rgba(0,0,0,0.35);border:2.5px solid white;">${pinLabel}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      L.marker([wp.lat, wp.lng], { icon })
        .bindTooltip(`${wp.name} (${roleText})`, { direction: 'top', offset: [0, -10] })
        .addTo(group);
    });

    if (coords.length >= 2) {
      map.fitBounds(L.latLngBounds(coords), { padding: [40, 40], maxZoom: 12 });
    }
  }, [originWp, destWp, stops, result]);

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

  useEffect(() => {
    if (!cityPriceTrigger) return;
    setSelectedCityRate(cityPriceTrigger.city);
    const key = fuelType === 'compare' ? 'cng' : fuelType;
    if (cityPriceTrigger[key]) {
      setFuelPrice(String(cityPriceTrigger[key]));
    }
  }, [cityPriceTrigger, fuelType]);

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
    if (cityName === 'custom') return;
    const cityObj = activeRates.find((c) => c.city.toLowerCase() === cityName.toLowerCase());
    if (cityObj) {
      const key = fuelType === 'compare' ? 'cng' : fuelType;
      setFuelPrice(String(cityObj[key]));
    }
  };

  const handleSwap = (recalculate = false) => {
    const nextOriginText = destText;
    const nextOriginWp = destWp;
    const nextDestText = originText;
    const nextDestWp = originWp;
    setOriginText(nextOriginText);
    setOriginWp(nextOriginWp);
    setDestText(nextDestText);
    setDestWp(nextDestWp);
    if (recalculate && nextOriginWp && nextDestWp) {
      const reversedStops = [...stops].reverse();
      setStops(reversedStops);
      runCalculation([nextOriginWp, ...reversedStops, nextDestWp]);
    } else {
      showToast('Swapped Origin & Destination', 'info');
    }
  };

  const handleQuickChip = async (cityName) => {
    const found = await resolveCityByName(cityName, null);
    if (!found) return;
    if (!originText.trim()) {
      setOriginText(found.name);
      setOriginWp(found);
    } else if (!destText.trim()) {
      setDestText(found.name);
      setDestWp(found);
    } else if (stops.length < 23) {
      setStops((prev) => [...prev, found]);
      showToast(`Added ${found.name} as intermediate stop`, 'info');
    }
  };

  const handleAddStop = async () => {
    if (!newStopText.trim()) return;
    if (stops.length >= 23) {
      showToast('At most 23 intermediate stops are allowed (25 total waypoints).', 'warning');
      return;
    }
    const found = await resolveCityByName(newStopText, null);
    if (!found) {
      showToast(`Could not locate city "${newStopText}".`, 'warning');
      return;
    }
    setStops((prev) => [...prev, found]);
    setNewStopText('');
  };

  const runCalculation = async (overrideWaypoints = null) => {
    const eff = Number(fuelEfficiency);
    const price = Number(fuelPrice);
    if (!Number.isFinite(eff) || eff <= 0 || !Number.isFinite(price) || price <= 0) {
      showToast('Efficiency and fuel price must be positive numbers.', 'warning');
      return;
    }

    let waypoints = overrideWaypoints;
    if (!waypoints) {
      const resolvedOrigin = await resolveCityByName(originText, originWp);
      const resolvedDest = await resolveCityByName(destText, destWp);
      if (!resolvedOrigin || !resolvedDest) {
        showToast('Please enter valid Origin and Destination cities.', 'warning');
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
      showToast(`RouteWise Distance: ${res.data.distanceKm} km calculated!`, 'success');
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

  const handleFitMap = () => {
    const map = mapRef.current;
    const wps = result?.waypoints || [originWp, ...stops, destWp].filter(Boolean);
    if (map && wps.length >= 2) {
      map.fitBounds(L.latLngBounds(wps.map((w) => [w.lat, w.lng])), { padding: [40, 40] });
    }
  };

  const handleSaveTrip = async () => {
    if (!result) {
      showToast('Please calculate a route first before saving.', 'warning');
      return;
    }
    if (!user) {
      setPendingSaveAfterAuth(true);
      openAuthModal('signin');
      showToast('Saving trips requires an account. Please sign in or register.', 'info');
      return;
    }

    const wps = result.waypoints;
    setSaving(true);
    try {
      const res = await api.trips.create({
        title: `${wps[0].name} to ${wps[wps.length - 1].name}`,
        origin: wps[0],
        destination: wps[wps.length - 1],
        stops: wps.slice(1, -1),
        fuelType,
        fuelEfficiency: Number(fuelEfficiency),
        fuelPrice: Number(fuelPrice),
        cityName: selectedCityRate === 'custom' ? 'Reference (Delhi)' : selectedCityRate,
        notes: tripNotes.trim()
      });
      showToast(`Saved trip "${res.trip.title}" to your account!`, 'success');
      setTripNotes('');
      if (onTripSaved) onTripSaved(res.trip);
    } catch (err) {
      showToast(err.message || 'Failed to save trip.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const hours = result ? Math.floor(result.durationMinutes / 60) : 0;
  const mins = result ? result.durationMinutes % 60 : 0;
  const durationText = hours > 0 ? `${hours}h ${mins}m` : `${mins} mins`;

  return (
    <section id="view-optimizer" className="tab-view-container active-tab">
      <div className="rw-section-head d-flex justify-content-between align-items-center mb-3 flex-wrap gap-2">
        <div>
          <span className="rw-kicker">Step 1 &middot; Route</span>
          <h3 className="mb-1 fw-bold text-dark">From &rarr; To route &amp; multi-fuel cost</h3>
          <p className="text-muted small mb-0">
            Enter a starting place and a destination. The map returns exact road distance, and the panel below breaks down petrol, diesel and CNG quantity and cost.
          </p>
        </div>

        <div className="d-flex gap-2 flex-wrap align-items-center">
          <div className="dropdown">
            <button
              className="btn btn-sm btn-outline-primary dropdown-toggle fw-semibold"
              type="button"
              data-bs-toggle="dropdown"
              aria-expanded="false"
            >
              <i className="fas fa-magic me-1" /> Featured Route Presets
            </button>
            <ul className="dropdown-menu dropdown-menu-end shadow-sm" style={{ minWidth: 280 }}>
              <li><h6 className="dropdown-header">⚡ 1-Click Highway Corridors</h6></li>
              {FEATURED_ROUTES.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className="dropdown-item small"
                    onClick={() => {
                      setOriginText(r.origin.name);
                      setOriginWp(r.origin);
                      setDestText(r.destination.name);
                      setDestWp(r.destination);
                      setStops(r.stops);
                      runCalculation([r.origin, ...r.stops, r.destination]);
                    }}
                  >
                    <i className={`fas ${r.badgeIcon} me-2 text-primary`} />
                    {r.title} ({r.origin.name} ➔ {r.destination.name})
                  </button>
                </li>
              ))}
            </ul>
          </div>

          <button type="button" className="btn btn-sm btn-outline-secondary" onClick={onOpenSavedModal}>
            <i className="fas fa-bookmark me-1" /> Saved Trips (<span>{savedCount}</span>)
          </button>
        </div>
      </div>

      <div className="row g-4">
        {/* Left Column */}
        <div className="col-lg-5">
          {/* Card 1: Journey Places */}
          <div className="glass-card mb-4 animate-fade-in">
            <div className="card-header-custom">
              <div>
                <span className="section-tag"><i className="fas fa-map-marked-alt" /> Step 1: Select Journey Places</span>
                <h5 className="m-0 fw-bold">From where to where?</h5>
              </div>
            </div>
            <div className="card-body-custom">
              <div className={`from-to-container mb-3 ${calculating ? 'is-calculating' : ''}`}>
                <div className="journey-connector-line" />

                <div className="from-to-row">
                  <div className="journey-point-box">
                    <div className="point-icon-badge point-origin" title="Starting Point (Origin)">
                      <i className="fas fa-circle" />
                    </div>
                    <div className="flex-grow-1">
                      <label className="form-label small fw-semibold text-muted mb-1">
                        From: Starting Place / City
                      </label>
                      <CityAutocompleteInput
                        id="origin-city-input"
                        placeholder="Type starting place (e.g. Delhi)..."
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
                  </div>

                  <div className="journey-point-box">
                    <div className="point-icon-badge point-destination" title="Final Destination">
                      <i className="fas fa-flag-checkered" />
                    </div>
                    <div className="flex-grow-1">
                      <label className="form-label small fw-semibold text-muted mb-1">
                        To: Destination Place / City
                      </label>
                      <CityAutocompleteInput
                        id="dest-city-input"
                        placeholder="Type destination place (e.g. Mumbai)..."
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
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-swap-locations"
                  title="Swap Origin & Destination"
                  onClick={() => handleSwap(false)}
                >
                  <i className="fas fa-exchange-alt" />
                </button>

                <div className={`from-to-calc-progress ${calculating ? 'active' : ''}`}>
                  <div className="calc-stream-bar" />
                </div>
              </div>

              {/* Intermediate Stops */}
              <div className="mb-3">
                <div className="d-flex justify-content-between align-items-center mb-2">
                  <button
                    className="btn btn-sm btn-outline-secondary"
                    type="button"
                    data-bs-toggle="collapse"
                    data-bs-target="#extraStopsCollapse"
                    aria-expanded="false"
                  >
                    <i className="fas fa-plus-circle me-1" /> Add Intermediate Stops / Via Cities
                  </button>
                  <span className="badge bg-light text-muted border">{2 + stops.length} places</span>
                </div>

                <div className="collapse show" id="extraStopsCollapse">
                  <div className="p-3 bg-light rounded-3 border">
                    <label className="form-label small fw-semibold text-muted">Add Via City</label>
                    <div className="d-flex gap-2 mb-2">
                      <div className="flex-grow-1">
                        <CityAutocompleteInput
                          id="intermediate-city-input"
                          className="form-control form-control-sm"
                          placeholder="Search intermediate city (e.g. Jaipur)..."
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
                      <button type="button" className="btn btn-sm btn-primary-custom" onClick={handleAddStop}>
                        <i className="fas fa-plus" /> Add Stop
                      </button>
                    </div>

                    <ul className="list-unstyled mb-0">
                      {stops.map((stop, idx) => (
                        <li
                          key={`${stop.name}-${idx}`}
                          className="d-flex justify-content-between align-items-center p-2 mb-1 bg-white rounded border small"
                        >
                          <div>
                            <span className="badge bg-secondary me-1">Via {idx + 1}</span>
                            <strong>{stop.name}</strong>
                          </div>
                          <button
                            type="button"
                            className="btn btn-sm btn-outline-danger py-0 px-2"
                            onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                          >
                            <i className="fas fa-times" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>

              {/* Quick Add City Chips */}
              <div>
                <small className="rw-label mb-1">Quick add place hubs</small>
                <div className="quick-chips-wrapper">
                  {QUICK_CHIPS.map((city) => (
                    <span key={city} className="city-chip" onClick={() => handleQuickChip(city)}>
                      <i className="fas fa-plus-circle text-muted me-1" />
                      {city}
                    </span>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Fuel Parameters */}
          <div className="glass-card mb-4 animate-fade-in" style={{ animationDelay: '0.1s' }}>
            <div className="card-header-custom">
              <div>
                <span className="section-tag" style={{ background: '#ecfdf5', color: '#059669' }}>
                  <i className="fas fa-gas-pump" /> Step 2: Fuel Economics
                </span>
                <h5 className="m-0 fw-bold">Vehicle &amp; fuel rates</h5>
              </div>
            </div>
            <div className="card-body-custom">
              <label className="form-label small fw-semibold text-muted mb-2">Primary Vehicle Fuel</label>
              <div className="fuel-type-selector">
                {[
                  ['petrol', 'fa-gas-pump text-warning', 'Petrol'],
                  ['diesel', 'fa-truck text-info', 'Diesel'],
                  ['cng', 'fa-leaf text-success', 'CNG'],
                  ['compare', 'fa-layer-group text-primary', 'Compare All']
                ].map(([id, icon, label]) => (
                  <div
                    key={id}
                    className={`fuel-btn ${fuelType === id ? 'active' : ''}`}
                    role="button"
                    tabIndex={0}
                    onClick={() => handleFuelTypeChange(id)}
                    onKeyDown={(e) => e.key === 'Enter' && handleFuelTypeChange(id)}
                  >
                    <i className={`fas ${icon}`} />
                    <span>{label}</span>
                  </div>
                ))}
              </div>

              <div className="row g-3 mb-3">
                <div className="col-6">
                  <label className="form-label small fw-semibold text-muted">
                    Mileage ({FUEL_DEFAULTS[fuelType].unit})
                  </label>
                  <div className="input-group">
                    <input
                      type="number"
                      className="form-control"
                      value={fuelEfficiency}
                      step="0.5"
                      min="0.1"
                      onChange={(e) => setFuelEfficiency(e.target.value)}
                    />
                    <span className="input-group-text bg-light text-muted small">
                      {FUEL_DEFAULTS[fuelType].unit}
                    </span>
                  </div>
                </div>
                <div className="col-6">
                  <label className="form-label small fw-semibold text-muted">
                    Fuel Price ({FUEL_DEFAULTS[fuelType].priceUnit})
                  </label>
                  <div className="input-group">
                    <span className="input-group-text bg-light text-muted">₹</span>
                    <input
                      type="number"
                      className="form-control"
                      value={fuelPrice}
                      step="0.1"
                      min="0.1"
                      onChange={(e) => setFuelPrice(e.target.value)}
                    />
                  </div>
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-muted">Auto-Fetch Price from Metro City</label>
                <select
                  className="form-select form-select-sm"
                  value={selectedCityRate}
                  onChange={(e) => handleCityRateChange(e.target.value)}
                >
                  {activeRates.map((r) => (
                    <option key={r.city} value={r.city}>
                      {r.city} (Petrol: ₹{r.petrol.toFixed(2)} | Diesel: ₹{r.diesel.toFixed(2)} | CNG: ₹{r.cng.toFixed(2)})
                    </option>
                  ))}
                  <option value="custom">Custom User Price</option>
                </select>
              </div>

              <button
                type="button"
                className="btn btn-success-custom w-100 py-2 fs-6"
                disabled={calculating}
                onClick={() => runCalculation(null)}
              >
                <i className="fas fa-bolt me-2" />
                {calculating ? 'Calculating Distance & Rates...' : 'Calculate Distance & Fuel Prices'}
              </button>
              <div className={`btn-calc-progress ${calculating ? 'active' : ''}`}>
                <div className="calc-stream-bar" />
              </div>
            </div>
          </div>
        </div>

        {/* Right Column */}
        <div className="col-lg-7">
          <div className="glass-card mb-4 p-0 overflow-hidden animate-fade-in">
            <div className="map-card-wrapper">
              {result && (
                <div className="map-distance-header-banner" style={{ display: 'flex' }}>
                  <div className="map-distance-route-title">
                    <i className="fas fa-map-marker-alt text-danger" />
                    <span>
                      {result.waypoints[0].name} ➔ {result.waypoints[result.waypoints.length - 1].name}
                    </span>
                  </div>
                  <div className="map-distance-pill">
                    <i className="fas fa-road" />
                    <span>{result.distanceKm.toFixed(1)} km</span>
                  </div>
                </div>
              )}

              <div ref={mapElRef} id="map" />

              <div className="map-controls-overlay">
                <button type="button" className="map-control-btn" onClick={handleFitMap}>
                  <i className="fas fa-expand" /> Reset View
                </button>
                <button type="button" className="map-control-btn" onClick={() => handleSwap(true)}>
                  <i className="fas fa-exchange-alt" /> Reverse
                </button>
              </div>
            </div>
          </div>

          <div className="glass-card mb-4 results-card-active animate-fade-in" id="results-card">
            <div className="card-header-custom bg-transparent border-bottom">
              <div className="d-flex align-items-center justify-content-between w-100 flex-wrap gap-2">
                <h6 className="m-0 fw-bold">
                  <i className="fas fa-flag-checkered me-2" />Distance, fuel quantity &amp; cost
                </h6>
                <button
                  type="button"
                  className="btn btn-sm btn-outline-primary"
                  disabled={saving}
                  onClick={handleSaveTrip}
                >
                  <i className="fas fa-save me-1" /> {saving ? 'Saving...' : 'Save Trip'}
                </button>
              </div>
            </div>

            <div className="card-body-custom" id="results-container">
              {!result ? (
                <div className="text-center text-muted py-4">
                  <i className="fas fa-route fa-2x text-muted mb-2 opacity-50 d-block" />
                  <p className="mb-0">
                    Enter your <strong>From (Starting Place)</strong> and <strong>To (Destination)</strong> places and click{' '}
                    <strong>Calculate Distance &amp; Fuel Prices</strong> to compute the exact road distance, amount of fuel required, and total price of Petrol, Diesel, and CNG.
                  </p>
                </div>
              ) : (
                <div className="animate-fade-in">
                  <div className="route-distance-hero-box">
                    <div>
                      <span className="badge bg-primary text-white rounded-pill px-2 py-1 mb-1" style={{ fontSize: '0.72rem' }}>
                        ROAD DISTANCE
                      </span>
                      <div className="route-distance-hero-title">
                        <i className="fas fa-map-marker-alt text-danger" />
                        <span>
                          {result.waypoints[0].name} ➔ {result.waypoints[result.waypoints.length - 1].name}
                        </span>
                      </div>
                      <small className="text-light opacity-75">
                        Estimated Drive Time: <strong>{durationText}</strong> &bull; Engine:{' '}
                        <span className="font-monospace">{result.calculationEngine}</span>
                      </small>
                    </div>
                    <div className="route-distance-hero-stat">
                      <div className="route-distance-large-num">
                        {result.distanceKm.toFixed(1)} <span className="fs-6 fw-normal text-light">km</span>
                      </div>
                      <small className="text-light opacity-75">Total Road Distance</small>
                    </div>
                  </div>

                  {/* D1 Optimization Suggestion Banner */}
                  {showOptBanner && result.optimization?.reordered && (
                    <div className="alert alert-info border-info d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
                      <div className="small">
                        <strong>
                          <i className="fas fa-magic me-1" />
                          Optimised stop order saves {result.optimization.savedKm} km &amp; ₹
                          {result.optimization.savedCost}
                        </strong>
                        <div className="mt-1">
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
                          Apply Order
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

                  <div className="p-2 bg-light rounded border mb-3 small">
                    <div className="text-muted fw-bold mb-1">
                      <i className="fas fa-directions text-primary me-1" /> Waypoint Sequence:
                    </div>
                    <div className="d-flex flex-wrap align-items-center gap-1">
                      {result.waypoints.map((wp, idx) => (
                        <span key={`${wp.name}-${idx}`} className="d-inline-flex align-items-center gap-1">
                          <span
                            className={`badge ${
                              idx === 0
                                ? 'bg-primary'
                                : idx === result.waypoints.length - 1
                                ? 'bg-success'
                                : 'bg-light text-dark border'
                            }`}
                          >
                            {idx + 1}. {wp.name}
                          </span>
                          {idx < result.waypoints.length - 1 && (
                            <i className="fas fa-arrow-right text-muted small" />
                          )}
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="d-flex justify-content-between align-items-center mb-2">
                    <div className="fw-bold text-dark small">
                      <i className="fas fa-gas-pump text-primary me-1" /> Fuel Amount, Unit Price &amp; Total Trip Cost:
                    </div>
                    <span className="badge bg-light text-muted border" style={{ fontSize: '0.7rem' }}>
                      <i className="fas fa-map-pin me-1" />
                      {selectedCityRate === 'custom' ? 'Custom' : selectedCityRate} Rates
                    </span>
                  </div>

                  <div className="fuel-comp-grid">
                    <div className="fuel-card petrol">
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-gas-pump" /> Petrol</div>
                        <div className="fuel-card-cost">₹{result.comparison.petrol.cost.toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong>{result.comparison.petrol.quantityL.toFixed(1)} L</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span>₹{result.comparison.petrol.costPerKm.toFixed(2)} / km</span></div>
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{result.comparison.petrol.co2Kg} kg</span></div>
                      </div>
                    </div>

                    <div className="fuel-card diesel">
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-truck" /> Diesel</div>
                        <div className="fuel-card-cost">₹{result.comparison.diesel.cost.toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong>{result.comparison.diesel.quantityL.toFixed(1)} L</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span>₹{result.comparison.diesel.costPerKm.toFixed(2)} / km</span></div>
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{result.comparison.diesel.co2Kg} kg</span></div>
                      </div>
                    </div>

                    <div className="fuel-card cng">
                      <span className="fuel-best-badge">BEST VALUE</span>
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-leaf" /> CNG</div>
                        <div className="fuel-card-cost">₹{result.comparison.cng.cost.toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong className="text-success">{result.comparison.cng.quantityKg.toFixed(1)} kg</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span className="text-success fw-bold">₹{result.comparison.cng.costPerKm.toFixed(2)} / km</span></div>
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{result.comparison.cng.co2Kg} kg</span></div>
                      </div>
                    </div>
                  </div>

                  <div className="savings-banner">
                    <div className="savings-banner-text">
                      <i className="fas fa-leaf me-1 text-warning" />
                      <strong>CNG Green Savings:</strong> Save{' '}
                      <span className="fw-bold text-white">₹{result.comparison.savingsVsPetrol.toFixed(2)}</span> (
                      {result.comparison.savingsPercent}%) vs Petrol on this {result.distanceKm.toFixed(0)} km journey!
                    </div>
                    <div className="savings-banner-amount">Save Budget</div>
                  </div>

                  <div className="mt-3 pt-3 border-top d-flex gap-2 align-items-center">
                    <input
                      type="text"
                      className="form-control form-control-sm"
                      placeholder="Optional trip notes (e.g. Toll receipts, NH-48)..."
                      maxLength={500}
                      value={tripNotes}
                      onChange={(e) => setTripNotes(e.target.value)}
                    />
                    <button
                      type="button"
                      className="btn btn-sm btn-success text-nowrap"
                      disabled={saving}
                      onClick={handleSaveTrip}
                    >
                      <i className="fas fa-bookmark me-1" /> {saving ? 'Saving...' : 'Save to MongoDB'}
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
