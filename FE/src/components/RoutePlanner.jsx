import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { attachBaseTileLayer } from '../utils/mapTiles';

const TripReportModal = lazy(() => import('./TripReportModal'));
import { api } from '../api/client';
import {
  AC_LOAD_MODIFIERS,
  CITY_FUEL_RATES,
  FALLBACK_CITIES,
  FEATURED_ROUTES,
  FUEL_DEFAULTS,
  VEHICLE_CLASSES
} from '../data/defaults';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

function CityAutocompleteInput({ id, value, onChangeText, onSelectCity, placeholder, className = 'form-control' }) {
  const [suggestions, setSuggestions] = useState([]);
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const listboxId = `${id}-listbox`;

  useEffect(() => {
    const q = value.trim();
    if (q.length < 2) {
      setSuggestions([]);
      setActiveIndex(-1);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      try {
        const res = await api.cities.search(q, 8);
        if (!cancelled && Array.isArray(res.cities)) {
          setSuggestions(res.cities);
          setActiveIndex(-1);
          return;
        }
      } catch {
        // Fallback to local city dataset
      }
      if (!cancelled) {
        const lower = q.toLowerCase();
        setSuggestions(FALLBACK_CITIES.filter((c) => c.name.toLowerCase().includes(lower)).slice(0, 8));
        setActiveIndex(-1);
      }
    }, 180);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [value]);

  const handleKeyDown = (e) => {
    if (!suggestions.length) return;
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (prev + 1) % suggestions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setOpen(true);
      setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
    } else if (e.key === 'Enter' && open && activeIndex >= 0 && suggestions[activeIndex]) {
      e.preventDefault();
      onSelectCity(suggestions[activeIndex]);
      setOpen(false);
      setActiveIndex(-1);
    } else if (e.key === 'Escape' && open) {
      setOpen(false);
      setActiveIndex(-1);
    }
  };

  return (
    <div className="position-relative">
      <input
        id={id}
        type="text"
        className={className}
        placeholder={placeholder}
        value={value}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listboxId}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => { setOpen(false); setActiveIndex(-1); }, 180)}
        onKeyDown={handleKeyDown}
        onChange={(e) => {
          onChangeText(e.target.value);
          setOpen(true);
        }}
      />
      {open && suggestions.length > 0 && (
        <div id={listboxId} role="listbox" className="list-group city-autocomplete-dropdown">
          {suggestions.map((city, idx) => (
            <button
              key={`${city.name}-${city.lat}-${idx}`}
              type="button"
              role="option"
              aria-selected={idx === activeIndex}
              className={`list-group-item list-group-item-action py-2 px-3 d-flex justify-content-between align-items-center ${
                idx === activeIndex ? 'active' : ''
              }`}
              onMouseEnter={() => setActiveIndex(idx)}
              onMouseDown={(e) => {
                e.preventDefault();
                onSelectCity(city);
                setOpen(false);
                setActiveIndex(-1);
              }}
            >
              <span className="small fw-semibold">{city.name}</span>
              <span className={idx === activeIndex ? 'opacity-75' : 'text-muted'} style={{ fontSize: '0.75rem' }}>
                {city.state || ''}
              </span>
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

function getAdjustedEfficiencies(vehicleClassId, loadModeId) {
  const vc = VEHICLE_CLASSES.find((v) => v.id === vehicleClassId) || VEHICLE_CLASSES[1];
  const mod = AC_LOAD_MODIFIERS.find((m) => m.id === loadModeId) || AC_LOAD_MODIFIERS[0];
  return {
    petrol: Math.round(vc.efficiencies.petrol * mod.factor * 10) / 10,
    diesel: Math.round(vc.efficiencies.diesel * mod.factor * 10) / 10,
    cng: Math.round(vc.efficiencies.cng * mod.factor * 10) / 10
  };
}

function formatDuration(minutes) {
  const total = Math.max(0, Math.round(Number(minutes) || 0));
  const hrs = Math.floor(total / 60);
  const mins = total % 60;
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins} mins`;
}

const PRIORITY_OPTIONS = [
  { id: 'balanced', label: 'Best Overall', icon: 'fa-award' },
  { id: 'fastest', label: 'Fastest', icon: 'fa-tachometer-alt' },
  { id: 'cheapest', label: 'Lowest Real Fuel', icon: 'fa-rupee-sign' },
  { id: 'shortest', label: 'Shortest', icon: 'fa-compress-arrows-alt' }
];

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
  const [vehicleClass, setVehicleClass] = useState('sedan');
  const [loadMode, setLoadMode] = useState('standard');
  const [fuelEfficiency, setFuelEfficiency] = useState('25');
  const [fuelPrice, setFuelPrice] = useState('75.09');

  const [calculating, setCalculating] = useState(false);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);
  const [priorityMode, setPriorityMode] = useState('balanced');
  const [selectedRouteIdx, setSelectedRouteIdx] = useState(0);
  const [includeTolls, setIncludeTolls] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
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

    attachBaseTileLayer(map, { showAttribution: true });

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

  // Draw waypoints & real-road / multi-route polylines
  useEffect(() => {
    const map = mapRef.current;
    const group = layerGroupRef.current;
    if (!map || !group) return;

    group.clearLayers();
    const wps = result?.waypoints || [originWp, ...stops, destWp].filter(Boolean);
    if (wps.length === 0) return;

    const boundsPoints = [];
    const routesList = result?.routes?.length ? result.routes : [];

    if (routesList.length > 0) {
      // Draw inactive alternative routes underneath so user can click or compare visually
      routesList.forEach((routeOpt, idx) => {
        if (idx === selectedRouteIdx) return;
        const path = routeOpt.geometry?.length >= 2 ? routeOpt.geometry : wps.map((w) => [w.lat, w.lng]);
        path.forEach((pt) => boundsPoints.push(pt));
        L.polyline(path, {
          color: '#0f172a',
          weight: 7,
          opacity: 0.22,
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(group);
        const altLine = L.polyline(path, {
          color: '#94a3b8',
          weight: 4.5,
          opacity: 0.82,
          dashArray: '8, 8',
          lineCap: 'round',
          lineJoin: 'round'
        }).addTo(group);
        altLine.bindTooltip(
          `Route ${idx + 1}: ${routeOpt.distanceKm.toFixed(1)} km • ${formatDuration(routeOpt.durationMinutes)} • ${routeOpt.roadSummary?.highwayPercent ?? 0}% Hwy (Click to view)`,
          { sticky: true, className: 'route-polyline-tooltip' }
        );
        altLine.on('mouseover', () => altLine.setStyle({ color: '#f59e0b', weight: 6.5, opacity: 0.98 }));
        altLine.on('mouseout', () => altLine.setStyle({ color: '#94a3b8', weight: 4.5, opacity: 0.82 }));
        altLine.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          setSelectedRouteIdx(idx);
        });
      });

      const activeOpt = routesList[selectedRouteIdx] || routesList[0];
      const activePath = activeOpt.geometry?.length >= 2 ? activeOpt.geometry : wps.map((w) => [w.lat, w.lng]);
      activePath.forEach((pt) => boundsPoints.push(pt));
      L.polyline(activePath, {
        color: '#93c5fd',
        weight: 11,
        opacity: 0.38,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);
      const activeLine = L.polyline(activePath, {
        color: '#2563eb',
        weight: 5.5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(group);
      activeLine.bindTooltip(
        `Route ${selectedRouteIdx + 1}: ${activeOpt.distanceKm.toFixed(1)} km • ${formatDuration(activeOpt.durationMinutes)} • ${activeOpt.roadSummary?.highwayPercent ?? 0}% Hwy`,
        { sticky: true, className: 'route-polyline-tooltip' }
      );
    } else {
      const coords = wps.map((w) => [w.lat, w.lng]);
      coords.forEach((pt) => boundsPoints.push(pt));
      if (coords.length >= 2) {
        L.polyline(coords, {
          color: '#93c5fd',
          weight: 8,
          opacity: 0.3,
          lineCap: 'round'
        }).addTo(group);
        L.polyline(coords, {
          color: '#3b82f6',
          weight: 4.5,
          opacity: 0.9,
          dashArray: '7, 7',
          lineCap: 'round'
        }).addTo(group);
      }
    }

    wps.forEach((wp, idx) => {
      boundsPoints.push([wp.lat, wp.lng]);
      const isOrigin = idx === 0;
      const isDest = idx === wps.length - 1;
      const pinVariant = isOrigin ? 'origin' : isDest ? 'dest' : 'via';
      const pinLabel = isOrigin ? 'A' : isDest ? 'B' : String(idx);
      const roleText = isOrigin ? 'Origin' : isDest ? 'Destination' : `Via Stop #${idx}`;

      const icon = L.divIcon({
        className: 'custom-leaflet-pin',
        html: `<div class="map-pin-badge ${pinVariant}">${pinLabel}</div>`,
        iconSize: [30, 30],
        iconAnchor: [15, 15]
      });

      const tipEl = document.createElement('span');
      tipEl.textContent = `${wp.name} (${roleText})`;

      L.marker([wp.lat, wp.lng], { icon })
        .bindTooltip(tipEl, { direction: 'top', offset: [0, -12], className: 'route-polyline-tooltip' })
        .addTo(group);
    });

    if (boundsPoints.length >= 2) {
      map.fitBounds(L.latLngBounds(boundsPoints), { padding: [40, 40], maxZoom: 12 });
    }
  }, [originWp, destWp, stops, result, selectedRouteIdx]);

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
    const nextPriority = presetTrigger.priorityMode || priorityMode;
    if (presetTrigger.priorityMode) setPriorityMode(presetTrigger.priorityMode);
    if (typeof presetTrigger.includeTolls === 'boolean') setIncludeTolls(presetTrigger.includeTolls);
    runCalculation(
      [presetTrigger.origin, ...(presetTrigger.stops || []), presetTrigger.destination],
      nextPriority,
      presetTrigger.selectedRouteIndex
    );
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
    const key = nextFuel === 'compare' ? 'cng' : nextFuel;
    const adj = getAdjustedEfficiencies(vehicleClass, loadMode);
    setFuelEfficiency(String(adj[key] || FUEL_DEFAULTS[key].efficiency));
    const cityObj = activeRates.find((c) => c.city.toLowerCase() === selectedCityRate.toLowerCase());
    setFuelPrice(String(cityObj ? cityObj[key] : FUEL_DEFAULTS[key].price));
  };

  const handleVehicleClassChange = (nextClass) => {
    setVehicleClass(nextClass);
    const key = fuelType === 'compare' ? 'cng' : fuelType;
    const adj = getAdjustedEfficiencies(nextClass, loadMode);
    setFuelEfficiency(String(adj[key]));
  };

  const handleLoadModeChange = (nextLoad) => {
    setLoadMode(nextLoad);
    const key = fuelType === 'compare' ? 'cng' : fuelType;
    const adj = getAdjustedEfficiencies(vehicleClass, nextLoad);
    setFuelEfficiency(String(adj[key]));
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

  const handleMoveStop = (idx, delta) => {
    const target = idx + delta;
    if (target < 0 || target >= stops.length) return;
    setStops((prev) => {
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next;
    });
  };

  const runCalculation = async (overrideWaypoints = null, overridePriority = null, overrideSelectedIdx = null) => {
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

    const activePriority = overridePriority || priorityMode;
    const efficienciesPayload = getAdjustedEfficiencies(vehicleClass, loadMode);
    setCalculating(true);
    try {
      const res = await api.routes.calculate({
        waypoints: waypoints.map((w) => ({ name: w.name, lat: Number(w.lat), lng: Number(w.lng) })),
        priorityMode: activePriority,
        fuelType,
        fuelEfficiency: eff,
        fuelPrice: price,
        rates: ratesPayload,
        efficiencies: efficienciesPayload
      });
      setResult(res.data);
      const routesCount = Array.isArray(res.data.routes) ? res.data.routes.length : 0;
      const nextIdx =
        overrideSelectedIdx !== null &&
        overrideSelectedIdx !== undefined &&
        overrideSelectedIdx >= 0 &&
        overrideSelectedIdx < routesCount
          ? overrideSelectedIdx
          : (res.data.recommendedRouteIndex ?? 0);
      setSelectedRouteIdx(nextIdx);
      setShowOptBanner(true);
      showToast(
        routesCount > 1
          ? `Found ${routesCount} route options — ready to compare!`
          : `RouteWise Distance: ${res.data.distanceKm} km calculated!`,
        'success'
      );
    } catch (err) {
      showToast(err.message || 'Route calculation failed.', 'error');
    } finally {
      setCalculating(false);
    }
  };

  const handlePriorityChange = (nextMode) => {
    setPriorityMode(nextMode);
    if (result?.waypoints?.length >= 2) {
      runCalculation(result.waypoints, nextMode);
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
    const routesList = result?.routes?.length ? result.routes : [];
    const activeOpt = routesList[selectedRouteIdx] || routesList[0];
    const pts = activeOpt?.geometry?.length >= 2
      ? activeOpt.geometry
      : (result?.waypoints || [originWp, ...stops, destWp].filter(Boolean)).map((w) => [w.lat, w.lng]);
    if (map && pts.length >= 2) {
      map.fitBounds(L.latLngBounds(pts), { padding: [40, 40] });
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
        efficiencies: getAdjustedEfficiencies(vehicleClass, loadMode),
        priorityMode,
        selectedRouteIndex: selectedRouteIdx,
        includeTolls,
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

  const routesList = result?.routes?.length ? result.routes : [];
  const activeRoute = routesList[selectedRouteIdx] || routesList[0] || null;
  const activeDistanceKm = activeRoute ? activeRoute.distanceKm : (result?.distanceKm || 0);
  const activeDurationMinutes = activeRoute ? activeRoute.durationMinutes : (result?.durationMinutes || 0);
  const activeEconomics = activeRoute?.economics || result;
  const activeComparison = activeEconomics?.comparison || result?.comparison;
  const activeRoadSummary = activeRoute?.roadSummary || result?.roadSummary;
  const activeTollCost = Number(activeEconomics?.estimatedTollCost) || 0;
  const appliedToll = includeTolls ? activeTollCost : 0;
  const durationText = formatDuration(activeDurationMinutes);
  const activeVehicleObj = VEHICLE_CLASSES.find((v) => v.id === vehicleClass) || VEHICLE_CLASSES[1];
  const activeFuelKey = fuelType === 'compare' ? 'cng' : fuelType;
  const activeLoadObj = AC_LOAD_MODIFIERS.find((m) => m.id === loadMode) || AC_LOAD_MODIFIERS[0];
  const singleTankRangeKm = activeVehicleObj.tankRangeKm[activeFuelKey] || 240;
  const needsRefuelAlert = Boolean(result && activeDistanceKm > singleTankRangeKm);
  const estimatedRefuelStops = needsRefuelAlert ? Math.max(1, Math.ceil(activeDistanceKm / singleTankRangeKm) - 1) : 0;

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
          <div className="glass-card route-inputs-card mb-4 animate-fade-in">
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
                          className="d-flex justify-content-between align-items-center p-2 mb-1 bg-white rounded border small gap-2"
                        >
                          <div className="text-truncate">
                            <span className="badge bg-secondary me-1">Via {idx + 1}</span>
                            <strong>{stop.name}</strong>
                          </div>
                          <div className="d-flex align-items-center gap-1 flex-shrink-0">
                            {stops.length > 1 && (
                              <>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-secondary py-0 px-2"
                                  title="Move stop up"
                                  aria-label={`Move ${stop.name} up`}
                                  disabled={idx === 0}
                                  onClick={() => handleMoveStop(idx, -1)}
                                >
                                  <i className="fas fa-arrow-up" />
                                </button>
                                <button
                                  type="button"
                                  className="btn btn-sm btn-outline-secondary py-0 px-2"
                                  title="Move stop down"
                                  aria-label={`Move ${stop.name} down`}
                                  disabled={idx === stops.length - 1}
                                  onClick={() => handleMoveStop(idx, 1)}
                                >
                                  <i className="fas fa-arrow-down" />
                                </button>
                              </>
                            )}
                            <button
                              type="button"
                              className="btn btn-sm btn-outline-danger py-0 px-2"
                              aria-label={`Remove ${stop.name}`}
                              onClick={() => setStops((prev) => prev.filter((_, i) => i !== idx))}
                            >
                              <i className="fas fa-times" />
                            </button>
                          </div>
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
              <span className="badge bg-light text-dark border" style={{ fontSize: '0.7rem' }}>
                {activeVehicleObj.label} &bull; ~{singleTankRangeKm} km tank
              </span>
            </div>
            <div className="card-body-custom">
              <div className="mb-3">
                <label className="form-label small fw-semibold text-muted mb-1">Vehicle Class Preset</label>
                <div className="priority-pill-group">
                  {VEHICLE_CLASSES.map((vc) => (
                    <button
                      key={vc.id}
                      type="button"
                      className={`priority-pill-btn ${vehicleClass === vc.id ? 'active' : ''}`}
                      onClick={() => handleVehicleClassChange(vc.id)}
                    >
                      <i className={`fas ${vc.icon} me-1`} />
                      {vc.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mb-3">
                <label className="form-label small fw-semibold text-muted mb-1">Driving Load / AC Mode</label>
                <div className="priority-pill-group">
                  {AC_LOAD_MODIFIERS.map((mod) => (
                    <button
                      key={mod.id}
                      type="button"
                      className={`priority-pill-btn ${loadMode === mod.id ? 'active' : ''}`}
                      onClick={() => handleLoadModeChange(mod.id)}
                    >
                      {mod.label}
                    </button>
                  ))}
                </div>
              </div>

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
                    <i className="fas fa-route text-primary" />
                    <span>
                      {result.waypoints[0].name} ➔ {result.waypoints[result.waypoints.length - 1].name}
                    </span>
                  </div>
                  <div className="map-header-meta">
                    <div className="map-distance-pill">
                      <i className="fas fa-road" />
                      <span>{activeDistanceKm.toFixed(1)} km</span>
                    </div>
                    {durationText && (
                      <span className="map-meta-chip">
                        <i className="far fa-clock" /> {durationText}
                      </span>
                    )}
                    {activeRoadSummary && (
                      <span className="map-meta-chip">
                        <i className="fas fa-highway" /> {activeRoadSummary.highwayPercent}% Hwy
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="map-canvas-stage">
                <div ref={mapElRef} id="map" />

                <div className="map-controls-overlay">
                  <button type="button" className="map-control-btn" onClick={handleFitMap} title="Fit route to screen">
                    <i className="fas fa-expand" /> Fit Route
                  </button>
                  <button type="button" className="map-control-btn" onClick={() => handleSwap(true)} title="Swap origin and destination">
                    <i className="fas fa-exchange-alt" /> Reverse
                  </button>
                  {stops.length > 0 && (
                    <button
                      type="button"
                      className="map-control-btn"
                      title="Remove intermediate via stops"
                      onClick={() => {
                        setStops([]);
                        if (originWp && destWp) runCalculation([originWp, destWp]);
                      }}
                    >
                      <i className="fas fa-times-circle text-warning" /> Clear {stops.length} {stops.length === 1 ? 'Stop' : 'Stops'}
                    </button>
                  )}
                </div>
              </div>

              <div className="map-footer-bar">
                {routesList.length > 1 && (
                  <div className="map-route-quick-pills" role="group" aria-label="Switch route on map">
                    {routesList.map((r, idx) => (
                      <button
                        key={`map-pill-${r.routeId || idx}`}
                        type="button"
                        className={`map-route-pill-btn ${idx === selectedRouteIdx ? 'active' : ''}`}
                        onClick={() => setSelectedRouteIdx(idx)}
                      >
                        <i className={`fas ${idx === selectedRouteIdx ? 'fa-check-circle' : 'fa-code-branch'}`} />
                        <span>Route {idx + 1}</span>
                        <span>&middot;</span>
                        <span>{r.distanceKm.toFixed(1)} km</span>
                        <span className="opacity-75">({formatDuration(r.durationMinutes)})</span>
                      </button>
                    ))}
                  </div>
                )}

                <div className="map-legend-row">
                  <div className="map-legend-items">
                    <span className="map-legend-item">
                      <span className="map-legend-dot" style={{ background: '#2563eb' }} />
                      Origin (A)
                    </span>
                    <span className="map-legend-item">
                      <span className="map-legend-dot" style={{ background: '#f59e0b' }} />
                      Via Stop
                    </span>
                    <span className="map-legend-item">
                      <span className="map-legend-dot" style={{ background: '#10b981' }} />
                      Destination (B)
                    </span>
                    <span className="map-legend-item">
                      <span className="map-legend-line" style={{ background: '#2563eb' }} />
                      Active Route
                    </span>
                    {routesList.length > 1 && (
                      <span className="map-legend-item">
                        <span className="map-legend-line alt" />
                        Alt Route (click line)
                      </span>
                    )}
                  </div>
                  <span>
                    <i className="fas fa-hand-pointer me-1 text-primary" />
                    Click map to drop a Via stop
                  </span>
                </div>
              </div>
            </div>
          </div>

          <div className="glass-card mb-4 results-card-active animate-fade-in" id="results-card">
            <div className="card-header-custom bg-transparent border-bottom">
              <div className="d-flex align-items-center justify-content-between w-100 flex-wrap gap-2">
                <h6 className="m-0 fw-bold">
                  <i className="fas fa-flag-checkered me-2" />Distance, fuel quantity &amp; cost
                </h6>
                <div className="d-flex gap-2">
                  <button
                    type="button"
                    className="btn btn-sm btn-outline-secondary"
                    disabled={!result}
                    onClick={() => setReportOpen(true)}
                  >
                    <i className="fas fa-file-invoice me-1" /> Trip Report
                  </button>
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
                      <div className="d-flex flex-wrap align-items-center gap-2 mb-1">
                        <span className="badge bg-primary text-white rounded-pill px-2 py-1" style={{ fontSize: '0.72rem' }}>
                          {routesList.length > 1
                            ? `ROUTE ${selectedRouteIdx + 1} OF ${routesList.length}`
                            : 'ROUTE DISTANCE'}
                        </span>
                        <span
                          className="badge rounded-pill px-2 py-1"
                          style={{
                            fontSize: '0.68rem',
                            background: result.calculationEngine === 'osrm_live_highway_engine' ? 'rgba(16,185,129,0.22)' : 'rgba(245,158,11,0.22)',
                            color: result.calculationEngine === 'osrm_live_highway_engine' ? '#6ee7b7' : '#fcd34d',
                            border: '1px solid rgba(255,255,255,0.18)'
                          }}
                        >
                          {result.calculationEngine === 'osrm_live_highway_engine' ? 'Live OSM Roads' : 'Offline Estimate'}
                        </span>
                      </div>
                      <div className="route-distance-hero-title">
                        <i className="fas fa-map-marker-alt text-danger" />
                        <span>
                          {result.waypoints[0].name} ➔ {result.waypoints[result.waypoints.length - 1].name}
                        </span>
                      </div>
                      <small className="text-light opacity-75">
                        Estimated Drive Time: <strong>{durationText}</strong>
                        {activeRoadSummary && (
                          <> &bull; {activeRoadSummary.highwayPercent}% Highway (Quality {activeRoadSummary.roadQualityScore}/100)</>
                        )}
                      </small>
                    </div>
                    <div className="route-distance-hero-stat">
                      <div className="route-distance-large-num">
                        {activeDistanceKm.toFixed(1)} <span className="fs-6 fw-normal text-light">km</span>
                      </div>
                      <small className="text-light opacity-75">
                        {activeRoute?.label || 'Road Distance'}
                      </small>
                    </div>

                    {routesList.length > 1 && (
                      <div className="hero-pad-distances">
                        {routesList.map((r, idx) => (
                          <button
                            key={`pad-opt-${r.routeId || idx}`}
                            type="button"
                            className={`hero-pad-dist-chip ${idx === selectedRouteIdx ? 'active' : ''}`}
                            onClick={() => setSelectedRouteIdx(idx)}
                          >
                            <span>Route {idx + 1}:</span>
                            <strong>{r.distanceKm.toFixed(1)} km</strong>
                            <span className="opacity-75">
                              ({formatDuration(r.durationMinutes)} &bull; {r.roadSummary?.highwayPercent ?? 0}% Hwy &bull; ₹{r.economics?.totalCost?.toFixed(0)})
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Stage 1: Multi-Route Interactive Comparison */}
                  {routesList.length > 0 && (
                    <div className="mb-3">
                      {routesList.length > 1 && (
                        <div className="route-rec-banner mb-2 d-flex justify-content-between align-items-center flex-wrap gap-2">
                          <div>
                            <i className="fas fa-route text-primary me-2" />
                            <strong>Distance vs. Road Trade-off:</strong>{' '}
                            {(() => {
                              const sortedByDist = [...routesList].sort((a, b) => a.distanceKm - b.distanceKm);
                              const shorter = sortedByDist[0];
                              const longer = sortedByDist[sortedByDist.length - 1];
                              const extraKm = (longer.distanceKm - shorter.distanceKm).toFixed(1);
                              const fuelDiff = Math.round(longer.economics.totalCost - shorter.economics.totalCost);
                              const timeDiff = shorter.durationMinutes - longer.durationMinutes;
                              return timeDiff > 0
                                ? `${longer.label} is +${extraKm} km (+₹${Math.abs(fuelDiff)} distance fuel), but saves ${formatDuration(timeDiff)} with ${longer.roadSummary.highwayPercent}% highway vs ${shorter.roadSummary.highwayPercent}%.`
                                : `${shorter.label} is ${extraKm} km shorter and saves ${formatDuration(Math.abs(timeDiff))} (${shorter.roadSummary.highwayPercent}% highway).`;
                            })()}
                          </div>
                        </div>
                      )}

                      <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                        <div className="fw-bold small">
                          <i className="fas fa-code-branch text-primary me-1" />
                          Compare Route Options ({routesList.length}) <span className="text-muted fw-normal">— click a card or map line</span>
                        </div>
                        <div className="d-flex flex-wrap align-items-center gap-2">
                          <button
                            type="button"
                            className={`priority-pill-btn toll-toggle-btn ${includeTolls ? 'active' : ''}`}
                            onClick={() => setIncludeTolls((v) => !v)}
                            title="Add estimated Indian FASTag highway toll to total cost"
                          >
                            <i className="fas fa-road me-1" />
                            FASTag Tolls: {includeTolls ? 'Included' : 'Off'}
                          </button>
                          <div className="priority-pill-group">
                            {PRIORITY_OPTIONS.map((opt) => (
                              <button
                                key={`res-${opt.id}`}
                                type="button"
                                className={`priority-pill-btn ${priorityMode === opt.id ? 'active' : ''}`}
                                onClick={() => handlePriorityChange(opt.id)}
                              >
                                {opt.label}
                              </button>
                            ))}
                          </div>
                        </div>
                      </div>

                      <div className="route-options-grid">
                        {routesList.map((routeOpt, idx) => {
                          const q = routeOpt.roadSummary?.roadQualityScore ?? 0;
                          const qColor = q >= 72 ? '#10b981' : q >= 48 ? '#f59e0b' : '#ef4444';
                          const isSelected = idx === selectedRouteIdx;
                          const visibleBadges = (routeOpt.badges || []).filter((b) => b !== 'Recommended').slice(0, 3);
                          return (
                            <button
                              key={routeOpt.routeId || idx}
                              type="button"
                              className={`route-option-card ${isSelected ? 'active' : ''}`}
                              onClick={() => setSelectedRouteIdx(idx)}
                            >
                              <div className="d-flex justify-content-between align-items-start gap-2">
                                <span className="small fw-bold">
                                  Route {idx + 1}: {routeOpt.label}
                                </span>
                                <span className="badge bg-light text-dark border" style={{ fontSize: '0.68rem' }}>
                                  Score {routeOpt.score}
                                </span>
                              </div>

                              <div className="d-flex align-items-baseline justify-content-between gap-2">
                                <div>
                                  <span className="fs-5 fw-bold">{routeOpt.distanceKm.toFixed(1)} km</span>
                                  <span className="small text-muted"> &bull; {formatDuration(routeOpt.durationMinutes)}</span>
                                </div>
                                <span className="small fw-semibold text-primary">
                                  {isSelected ? 'Viewing ✓' : 'Select'}
                                </span>
                              </div>

                              {visibleBadges.length > 0 && (
                                <div className="d-flex flex-wrap gap-1">
                                  {visibleBadges.map((badge) => (
                                    <span
                                      key={badge}
                                      className={`rw-route-badge ${
                                        badge === 'Slower / Local Roads'
                                          ? 'rw-route-badge-warn'
                                          : 'rw-route-badge-info'
                                      }`}
                                    >
                                      {badge}
                                    </span>
                                  ))}
                                </div>
                              )}

                              <div>
                                <div className="small text-muted d-flex justify-content-between">
                                  <span>{routeOpt.roadSummary?.highwayPercent ?? 0}% Hwy &bull; Q{q}/100</span>
                                  <span>Avg {routeOpt.roadSummary?.averageSpeedKmh ?? 0} km/h</span>
                                </div>
                                <div className="route-quality-track">
                                  <div
                                    className="route-quality-fill"
                                    style={{ width: `${q}%`, backgroundColor: qColor }}
                                  />
                                </div>
                              </div>

                              <div className="route-card-fuel-split">
                                <div>
                                  <div className="text-muted">
                                    {includeTolls ? 'Fuel + Toll' : `Distance Fuel (${(fuelType === 'compare' ? 'cng' : fuelType).toUpperCase()})`}
                                  </div>
                                  <strong>
                                    ₹{(
                                      (routeOpt.economics?.selectedFuel === fuelType
                                        ? routeOpt.economics?.totalCost
                                        : routeOpt.economics?.comparison?.[fuelType === 'compare' ? 'cng' : fuelType]?.cost ?? routeOpt.economics?.totalCost) +
                                      (includeTolls ? (routeOpt.economics?.estimatedTollCost || 0) : 0)
                                    )?.toFixed(0)}
                                  </strong>
                                </div>
                                <div className="text-end" title="Adjusted for highway vs stop-and-go traffic mileage">
                                  <div className="text-muted">
                                    {routeOpt.economics?.estimatedTollCost > 0
                                      ? `Est. Toll: ₹${routeOpt.economics.estimatedTollCost}`
                                      : 'Toll-Free Est.'}
                                  </div>
                                  <strong>
                                    Real Fuel ~₹{(
                                      (routeOpt.economics?.selectedFuel === fuelType
                                        ? routeOpt.economics?.effectiveTotalCost
                                        : (routeOpt.economics?.comparison?.[fuelType === 'compare' ? 'cng' : fuelType]?.cost ?? routeOpt.economics?.totalCost) / (routeOpt.roadSummary?.efficiencyMultiplier || 1))
                                    )?.toFixed(0)}
                                  </strong>
                                </div>
                              </div>

                              {routeOpt.roadSummary?.corridorNames?.length > 0 && (
                                <div className="text-muted text-truncate" style={{ fontSize: '0.7rem' }}>
                                  Via: {routeOpt.roadSummary.corridorNames.join(', ')}
                                </div>
                              )}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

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

                  {needsRefuelAlert && (
                    <div className="alert alert-warning border-warning d-flex align-items-start gap-2 mb-3 small">
                      <i className="fas fa-gas-pump mt-1 text-warning" />
                      <div>
                        <strong>Tank Range Notice ({activeVehicleObj.label} &bull; {activeFuelKey.toUpperCase()}):</strong>{' '}
                        This {activeDistanceKm.toFixed(0)} km route exceeds a typical single-tank range (~{singleTankRangeKm} km). Plan at least{' '}
                        <strong>{estimatedRefuelStops} refuel stop{estimatedRefuelStops > 1 ? 's' : ''}</strong> along the way.
                      </div>
                    </div>
                  )}

                  <div className="d-flex justify-content-between align-items-center mb-2 flex-wrap gap-2">
                    <div className="fw-bold text-dark small">
                      <i className="fas fa-gas-pump text-primary me-1" />
                      {includeTolls ? 'Fuel + Toll' : 'Fuel Cost'} for Route {selectedRouteIdx + 1} ({activeDistanceKm.toFixed(1)} km)
                      {appliedToll > 0 && (
                        <span className="badge bg-info-subtle text-dark border ms-2" style={{ fontSize: '0.68rem' }}>
                          Incl. ₹{appliedToll} Toll
                        </span>
                      )}
                      {routesList.length > 1 && (
                        <span className="text-muted fw-normal"> &mdash; click a card to focus fuel</span>
                      )}
                    </div>
                    <span className="badge bg-light text-muted border" style={{ fontSize: '0.7rem' }}>
                      <i className="fas fa-map-pin me-1" />
                      {selectedCityRate === 'custom' ? 'Custom' : selectedCityRate} Rates
                    </span>
                  </div>

                  <div className="fuel-comp-grid">
                    <div
                      className={`fuel-card petrol is-interactive ${fuelType === 'petrol' ? 'is-selected-fuel' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleFuelTypeChange('petrol')}
                      onKeyDown={(e) => e.key === 'Enter' && handleFuelTypeChange('petrol')}
                    >
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-gas-pump" /> Petrol</div>
                        <div className="fuel-card-cost">₹{(activeComparison.petrol.cost + appliedToll).toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong>{activeComparison.petrol.quantityL.toFixed(1)} L</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span>₹{activeComparison.petrol.costPerKm.toFixed(2)} / km</span></div>
                        {appliedToll > 0 && <div className="fuel-card-row"><span>FASTag Toll Est.:</span><span>+₹{appliedToll}</span></div>}
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{activeComparison.petrol.co2Kg} kg</span></div>
                      </div>
                    </div>

                    <div
                      className={`fuel-card diesel is-interactive ${fuelType === 'diesel' ? 'is-selected-fuel' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleFuelTypeChange('diesel')}
                      onKeyDown={(e) => e.key === 'Enter' && handleFuelTypeChange('diesel')}
                    >
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-truck" /> Diesel</div>
                        <div className="fuel-card-cost">₹{(activeComparison.diesel.cost + appliedToll).toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong>{activeComparison.diesel.quantityL.toFixed(1)} L</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span>₹{activeComparison.diesel.costPerKm.toFixed(2)} / km</span></div>
                        {appliedToll > 0 && <div className="fuel-card-row"><span>FASTag Toll Est.:</span><span>+₹{appliedToll}</span></div>}
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{activeComparison.diesel.co2Kg} kg</span></div>
                      </div>
                    </div>

                    <div
                      className={`fuel-card cng is-interactive ${fuelType === 'cng' ? 'is-selected-fuel' : ''}`}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleFuelTypeChange('cng')}
                      onKeyDown={(e) => e.key === 'Enter' && handleFuelTypeChange('cng')}
                    >
                      <span className="fuel-best-badge">BEST VALUE</span>
                      <div>
                        <div className="fuel-card-title"><i className="fas fa-leaf" /> CNG</div>
                        <div className="fuel-card-cost">₹{(activeComparison.cng.cost + appliedToll).toFixed(2)}</div>
                      </div>
                      <div className="fuel-card-details-box">
                        <div className="fuel-card-row"><span>Amount Needed:</span><strong className="text-success">{activeComparison.cng.quantityKg.toFixed(1)} kg</strong></div>
                        <div className="fuel-card-row"><span>Running Cost:</span><span className="text-success fw-bold">₹{activeComparison.cng.costPerKm.toFixed(2)} / km</span></div>
                        {appliedToll > 0 && <div className="fuel-card-row"><span>FASTag Toll Est.:</span><span>+₹{appliedToll}</span></div>}
                        <div className="fuel-card-row"><span>CO₂ Impact:</span><span>{activeComparison.cng.co2Kg} kg</span></div>
                      </div>
                    </div>
                  </div>

                  <div className="savings-banner">
                    <div className="savings-banner-text">
                      <i className="fas fa-leaf me-1 text-success" />
                      <strong>CNG Green Savings:</strong> Save{' '}
                      <span className="fw-bold">₹{activeComparison.savingsVsPetrol.toFixed(2)}</span> (
                      {activeComparison.savingsPercent}%) vs Petrol on this {activeDistanceKm.toFixed(0)} km journey!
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

      <Suspense fallback={null}>
        <TripReportModal
          open={reportOpen}
          onClose={() => setReportOpen(false)}
          result={result}
          activeRoute={activeRoute}
          routesList={routesList}
          selectedRouteIdx={selectedRouteIdx}
          includeTolls={includeTolls}
          appliedToll={appliedToll}
          vehicleLabel={activeVehicleObj.label}
          loadLabel={activeLoadObj.label}
          fuelType={fuelType}
          selectedCityRate={selectedCityRate}
          durationText={durationText}
        />
      </Suspense>
    </section>
  );
}
