/**
 * RouteWise Backend — Route & Fuel Calculation Service
 * Computes road network distances, travel duration, stop-reordering optimization (D1),
 * multi-fuel economics (Petrol vs Diesel vs CNG), CO2 emissions, and monetary savings.
 */

const https = require('https');

const ROUTE_CACHE_MAX = 200;
const ROUTE_CACHE_TTL_MS = 10 * 60 * 1000;
const routeCache = new Map();

const DEFAULT_RATES = { petrol: 94.72, diesel: 87.62, cng: 75.09 };
const DEFAULT_EFFICIENCIES = { petrol: 15, diesel: 20, cng: 25 };

/**
 * Calculates straight-line Haversine distance between two coordinates in kilometers.
 */
function haversineDistance(lat1, lon1, lat2, lon2) {
    const R = 6371; // Earth radius in km
    const dLat = (lat2 - lat1) * Math.PI / 180;
    const dLon = (lon2 - lon1) * Math.PI / 180;
    const a =
        Math.sin(dLat / 2) * Math.sin(dLat / 2) +
        Math.cos(lat1 * Math.PI / 180) * Math.cos(lat2 * Math.PI / 180) *
        Math.sin(dLon / 2) * Math.sin(dLon / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return R * c;
}

/**
 * Calculates total straight-line Haversine distance for an ordered list of waypoints.
 */
function totalHaversineDistance(waypoints) {
    let total = 0;
    for (let i = 0; i < waypoints.length - 1; i++) {
        total += haversineDistance(
            waypoints[i].lat, waypoints[i].lng,
            waypoints[i + 1].lat, waypoints[i + 1].lng
        );
    }
    return total;
}

function clamp(val, min, max) {
    return Math.min(max, Math.max(min, val));
}

function downsampleLatLngPath(coords, maxPoints = 500) {
    if (!Array.isArray(coords) || coords.length <= maxPoints) return coords || [];
    const step = (coords.length - 1) / (maxPoints - 1);
    const sampled = [];
    for (let i = 0; i < maxPoints - 1; i++) {
        sampled.push(coords[Math.round(i * step)]);
    }
    sampled.push(coords[coords.length - 1]);
    return sampled;
}

const HIGHWAY_NAME_REGEX = /\b(expressway|expy|highway|nh[-\s]?\d+|ne[-\s]?\d+|ah[-\s]?\d+|ring road|grand trunk|trunk|samruddhi|gt road|eperipheral|wpe|epe)\b/i;
const STATE_LOCAL_NAME_REGEX = /\b(old\s+.*bypass|village|link road|bazar|bazaar|marg|street|gali|lane|local|sh[-\s]?\d+)\b/i;
const HIGHWAY_REF_REGEX = /^(NE|NH|AH|EPE|WPE)(?:\b|\d|-)/i;
const STATE_REF_REGEX = /^(SH|MDR|ODR|VR)(?:\b|\d|-)/i;

/**
 * Analyzes an OSRM route candidate (distance, road-calibrated duration, GeoJSON geometry,
 * National Highway/Expressway vs State/Local road share, speed profile, turn density,
 * and real-world fuel efficiency multiplier).
 */
function analyzeOsrmRouteCandidate(route, waypoints = [], source = 'osrm_live_highway_engine') {
    const rawDistMeters = Number(route?.distance) || 0;
    const rawDurSeconds = Number(route?.duration) || 0;
    const distanceKm = Math.round((rawDistMeters / 1000) * 10) / 10;

    let geometry = [];
    if (route?.geometry?.type === 'LineString' && Array.isArray(route.geometry.coordinates)) {
        const latLngs = route.geometry.coordinates
            .filter(pt => Array.isArray(pt) && pt.length >= 2)
            .map(([lng, lat]) => [Math.round(lat * 100000) / 100000, Math.round(lng * 100000) / 100000]);
        geometry = downsampleLatLngPath(latLngs);
    } else if (Array.isArray(route?.geometry) && route.geometry.length >= 2) {
        geometry = downsampleLatLngPath(route.geometry);
    } else if (Array.isArray(waypoints) && waypoints.length >= 2) {
        geometry = waypoints.map(w => [w.lat, w.lng]);
    }

    let stepTotalDist = 0;
    let highwayDist = 0;
    let calibratedDurationSec = 0;
    let turnCount = 0;
    const corridorDistMap = new Map();

    if (Array.isArray(route?.legs)) {
        for (const leg of route.legs) {
            if (!Array.isArray(leg.steps)) continue;
            for (const step of leg.steps) {
                const sDist = Number(step.distance) || 0;
                const sDur = Number(step.duration) || 0;
                const sSpeedKmh = sDur > 0 ? (sDist / 1000) / (sDur / 3600) : 0;
                stepTotalDist += sDist;

                const maneuverType = step.maneuver?.type || '';
                if (maneuverType && maneuverType !== 'depart' && maneuverType !== 'arrive' && sDist > 30) {
                    turnCount += 1;
                }

                const ref = typeof step.ref === 'string' ? step.ref.trim() : '';
                const name = typeof step.name === 'string' ? step.name.trim() : '';

                const isExplicitStateOrLocal =
                    STATE_REF_REGEX.test(ref) || STATE_LOCAL_NAME_REGEX.test(ref) || STATE_LOCAL_NAME_REGEX.test(name);
                const isExplicitNationalHwy =
                    HIGHWAY_REF_REGEX.test(ref) || (!isExplicitStateOrLocal && HIGHWAY_NAME_REGEX.test(name));
                // OSRM assigns ~74-85+ km/h mainly to divided 4/6-lane NH/Expressways vs ~64 km/h on 2-lane state/rural roads
                const isHighSpeedExpressway = !isExplicitStateOrLocal && sSpeedKmh >= 74 && sDist >= 1000;

                if (isExplicitNationalHwy || isHighSpeedExpressway) {
                    highwayDist += sDist;
                    calibratedDurationSec += sDur;
                    const label = ref || name;
                    if (label) {
                        corridorDistMap.set(label, (corridorDistMap.get(label) || 0) + sDist);
                    }
                } else if (STATE_REF_REGEX.test(ref)) {
                    // Two-lane Indian State Highways travel slower in real life than OSRM's flat ~65 km/h tag
                    const paceFactor = sSpeedKmh >= 55 ? 1.38 : 1.15;
                    calibratedDurationSec += sDur * paceFactor;
                    corridorDistMap.set(ref, (corridorDistMap.get(ref) || 0) + sDist);
                } else {
                    // Unnamed / rural / urban local links experience intersections, traffic, and uneven surfaces
                    const paceFactor = sSpeedKmh >= 55 ? 1.52 : 1.15;
                    calibratedDurationSec += sDur * paceFactor;
                }
            }
        }
    }

    const effectiveDurSeconds = calibratedDurationSec > 0 ? Math.max(rawDurSeconds, calibratedDurationSec) : rawDurSeconds;
    const durationMinutes = Math.max(1, Math.round(effectiveDurSeconds / 60));
    const averageSpeedKmh = durationMinutes > 0
        ? Math.round((distanceKm / (durationMinutes / 60)) * 10) / 10
        : 55;

    let highwayPercent;
    if (stepTotalDist > 0) {
        highwayPercent = Math.round(clamp((highwayDist / stepTotalDist) * 100, 0, 100));
    } else if (typeof route?.highwayPercent === 'number') {
        highwayPercent = Math.round(clamp(route.highwayPercent, 0, 100));
    } else {
        highwayPercent = averageSpeedKmh >= 62 ? 80 : averageSpeedKmh >= 48 ? 55 : 22;
    }

    const turnsPer10Km = distanceKm > 0
        ? Math.round((turnCount / (distanceKm / 10)) * 10) / 10
        : 0;

    // Composite road quality score (0-100): National Highway share + real cruise speed + smoothness
    const highwayPts = (highwayPercent / 100) * 50;
    const speedPts = clamp((averageSpeedKmh - 22) / (75 - 22), 0, 1) * 35;
    const smoothnessPts = (1 - clamp(turnsPer10Km / 18, 0, 1)) * 15;
    const roadQualityScore = typeof route?.roadQualityScore === 'number'
        ? Math.round(clamp(route.roadQualityScore, 10, 99))
        : Math.round(clamp(highwayPts + speedPts + smoothnessPts, 10, 99));

    let roadClassLabel;
    let efficiencyMultiplier;
    if (roadQualityScore >= 72 || highwayPercent >= 65) {
        roadClassLabel = 'Expressway / NH Corridor';
        efficiencyMultiplier = 1.06;
    } else if (roadQualityScore >= 46 || highwayPercent >= 25) {
        roadClassLabel = 'State Highway / Mixed Roads';
        efficiencyMultiplier = 0.90;
    } else {
        roadClassLabel = 'Local / Slow Roads';
        efficiencyMultiplier = 0.78;
    }

    const corridorNames = Array.from(corridorDistMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 3)
        .map(([label]) => label);

    return {
        distanceKm,
        durationMinutes,
        source,
        geometry,
        roadSummary: {
            highwayPercent,
            averageSpeedKmh,
            turnsPer10Km,
            roadQualityScore,
            roadClassLabel,
            efficiencyMultiplier,
            corridorNames
        }
    };
}

/**
 * Fallback multi-stop road distance calculation using Haversine with a 1.25x road winding factor.
 * For 2-waypoint origin->destination pairs, also provides a shorter slower local-road candidate
 * so multi-route comparison remains available when OSRM is unreachable.
 */
function calculateFallbackDistance(waypoints) {
    const baseHaversine = totalHaversineDistance(waypoints);
    const totalKm = Math.round(baseHaversine * 1.25 * 10) / 10; // Indian highway alignment curvature factor
    const durationMinutes = Math.max(1, Math.round((totalKm / 65) * 60));

    const highwayCandidate = {
        distanceKm: totalKm,
        durationMinutes,
        source: 'haversine_formula_road_calibrated',
        geometry: waypoints.map(w => [w.lat, w.lng]),
        roadSummary: {
            highwayPercent: 78,
            averageSpeedKmh: 65,
            turnsPer10Km: 1.4,
            roadQualityScore: 82,
            roadClassLabel: 'Expressway / NH Corridor',
            efficiencyMultiplier: 1.06,
            corridorNames: ['Highway Corridor (Est.)']
        }
    };

    const routes = [highwayCandidate];
    if (Array.isArray(waypoints) && waypoints.length >= 2 && baseHaversine >= 15) {
        const directKm = Math.round(baseHaversine * 1.14 * 10) / 10;
        const directMinutes = Math.max(1, Math.round((directKm / 34) * 60));
        const altGeometry = [[waypoints[0].lat, waypoints[0].lng]];
        for (let i = 0; i < waypoints.length - 1; i++) {
            const p1 = waypoints[i];
            const p2 = waypoints[i + 1];
            const dLat = p2.lat - p1.lat;
            const dLng = p2.lng - p1.lng;
            const offsetLat = (p1.lat + p2.lat) / 2 + dLng * 0.08;
            const offsetLng = (p1.lng + p2.lng) / 2 - dLat * 0.08;
            altGeometry.push([Math.round(offsetLat * 100000) / 100000, Math.round(offsetLng * 100000) / 100000]);
            altGeometry.push([p2.lat, p2.lng]);
        }

        routes.push({
            distanceKm: directKm,
            durationMinutes: directMinutes,
            source: 'haversine_formula_road_calibrated',
            geometry: altGeometry,
            roadSummary: {
                highwayPercent: 18,
                averageSpeedKmh: 34,
                turnsPer10Km: 9.2,
                roadQualityScore: 34,
                roadClassLabel: 'Local / Slow Roads',
                efficiencyMultiplier: 0.78,
                corridorNames: ['Direct Local / State Roads (Est.)']
            }
        });
    }

    return {
        distanceKm: totalKm,
        durationMinutes,
        source: 'haversine_formula_road_calibrated',
        routes
    };
}

/**
 * Optimizes intermediate stop order (preserving start and end) using nearest-neighbor + 2-opt on Haversine distance.
 */
function optimizeIntermediateStopsHaversine(waypoints) {
    if (!Array.isArray(waypoints) || waypoints.length < 4) {
        // With 2 or 3 waypoints (0 or 1 intermediate stop), order cannot change when start & end are fixed.
        return [...(waypoints || [])];
    }

    const start = waypoints[0];
    const end = waypoints[waypoints.length - 1];
    const remaining = waypoints.slice(1, -1);

    // 1. Nearest-neighbor pass starting from origin
    const orderedMiddle = [];
    let current = start;
    const pool = [...remaining];

    while (pool.length > 0) {
        let bestIdx = 0;
        let bestDist = Infinity;
        for (let i = 0; i < pool.length; i++) {
            const d = haversineDistance(current.lat, current.lng, pool[i].lat, pool[i].lng);
            if (d < bestDist) {
                bestDist = d;
                bestIdx = i;
            }
        }
        const [chosen] = pool.splice(bestIdx, 1);
        orderedMiddle.push(chosen);
        current = chosen;
    }

    // 2. 2-opt local improvement on intermediate stops (keeping start and end fixed)
    const route = [start, ...orderedMiddle, end];
    let improved = true;
    while (improved) {
        improved = false;
        let currentDist = totalHaversineDistance(route);
        for (let i = 1; i < route.length - 2; i++) {
            for (let j = i + 1; j < route.length - 1; j++) {
                const candidate = [
                    ...route.slice(0, i),
                    ...route.slice(i, j + 1).reverse(),
                    ...route.slice(j + 1)
                ];
                const candDist = totalHaversineDistance(candidate);
                if (candDist < currentDist - 1e-6) {
                    route.splice(0, route.length, ...candidate);
                    currentDist = candDist;
                    improved = true;
                }
            }
        }
    }

    return route;
}

function getCachedRoute(key) {
    const entry = routeCache.get(key);
    if (!entry) return null;
    if (Date.now() > entry.expiresAt) {
        routeCache.delete(key);
        return null;
    }
    return entry.value;
}

function setCachedRoute(key, value) {
    if (routeCache.size >= ROUTE_CACHE_MAX) {
        const oldestKey = routeCache.keys().next().value;
        routeCache.delete(oldestKey);
    }
    routeCache.set(key, {
        value,
        expiresAt: Date.now() + ROUTE_CACHE_TTL_MS
    });
}

function fetchJsonHttps(url, timeoutMs = 8000) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, {
            timeout: timeoutMs,
            headers: {
                'User-Agent': 'RouteWise-RouteOptimizer/2.0',
                'Accept': 'application/json'
            }
        }, (res) => {
            if (res.statusCode !== 200) {
                res.resume();
                return reject(new Error(`OSRM status ${res.statusCode}`));
            }
            let data = '';
            res.on('data', chunk => { data += chunk; });
            res.on('end', () => {
                try {
                    resolve(JSON.parse(data));
                } catch (err) {
                    reject(err);
                }
            });
        });
        req.on('error', reject);
        req.on('timeout', () => {
            req.destroy();
            reject(new Error('OSRM request timed out'));
        });
    });
}

function stitchLegRoutes(legRoutes) {
    let distance = 0;
    let duration = 0;
    const legs = [];
    const coords = [];

    for (const r of legRoutes) {
        distance += Number(r.distance) || 0;
        duration += Number(r.duration) || 0;
        if (Array.isArray(r.legs)) legs.push(...r.legs);
        const legCoords = r.geometry?.coordinates;
        if (Array.isArray(legCoords)) {
            if (coords.length > 0 && legCoords.length > 0) {
                coords.push(...legCoords.slice(1));
            } else {
                coords.push(...legCoords);
            }
        }
    }

    return {
        distance,
        duration,
        legs,
        geometry: {
            type: 'LineString',
            coordinates: coords
        }
    };
}

async function fetchCorridorAlternative(p1, p2, primaryDistMeters) {
    const dLat = p2.lat - p1.lat;
    const dLng = p2.lng - p1.lng;
    const midOffsets = [
        { lat: (p1.lat + p2.lat) / 2 + dLng * 0.14, lng: (p1.lng + p2.lng) / 2 - dLat * 0.14 },
        { lat: (p1.lat + p2.lat) / 2 - dLng * 0.14, lng: (p1.lng + p2.lng) / 2 + dLat * 0.14 }
    ];

    const settled = await Promise.allSettled(
        midOffsets.map((mid) => {
            const c = `${p1.lng},${p1.lat};${mid.lng.toFixed(4)},${mid.lat.toFixed(4)};${p2.lng},${p2.lat}`;
            const altUrl = `https://router.project-osrm.org/route/v1/driving/${c}?overview=full&steps=true&geometries=geojson`;
            return fetchJsonHttps(altUrl, 7000);
        })
    );

    const valid = settled
        .filter((s) => s.status === 'fulfilled' && s.value?.code === 'Ok' && Array.isArray(s.value.routes) && s.value.routes[0])
        .map((s) => s.value.routes[0])
        .filter((r) => r.distance >= primaryDistMeters * 1.02 && r.distance <= primaryDistMeters * 1.45)
        .sort((a, b) => a.duration - b.duration || a.distance - b.distance);

    return valid[0] || null;
}

/**
 * Fetch real road routes (with alternatives, steps, and GeoJSON polyline) from OSRM HTTPS Route API with caching.
 * For 3-5 waypoint ("via stop") routes, queries leg-by-leg alternatives and stitches primary + alternative corridors.
 */
async function fetchOsrmRoute(waypoints) {
    const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';');
    const cacheKey = `route:v4:${coordStr}`;
    const cached = getCachedRoute(cacheKey);
    if (cached) return cached;

    if (waypoints.length >= 3 && waypoints.length <= 5) {
        const legResponses = await Promise.all(
            waypoints.slice(0, -1).map((wp, idx) => {
                const next = waypoints[idx + 1];
                const legCoord = `${wp.lng},${wp.lat};${next.lng},${next.lat}`;
                const legUrl = `https://router.project-osrm.org/route/v1/driving/${legCoord}?alternatives=2&steps=true&overview=full&geometries=geojson`;
                return fetchJsonHttps(legUrl, 12000);
            })
        );

        if (legResponses.every(j => j.code === 'Ok' && Array.isArray(j.routes) && j.routes.length > 0)) {
            const primaryLegs = legResponses.map(j => j.routes[0]);
            const rawCandidates = [stitchLegRoutes(primaryLegs)];

            const hasAnyAlt = legResponses.some(j => j.routes.length > 1);
            if (hasAnyAlt) {
                const altLegs = legResponses.map(j => j.routes[1] || j.routes[0]);
                rawCandidates.push(stitchLegRoutes(altLegs));
            }

            const analyzedRoutes = rawCandidates.map(r => analyzeOsrmRouteCandidate(r, waypoints, 'osrm_live_highway_engine'));
            const result = {
                distanceKm: analyzedRoutes[0].distanceKm,
                durationMinutes: analyzedRoutes[0].durationMinutes,
                source: 'osrm_live_highway_engine',
                routes: analyzedRoutes
            };
            setCachedRoute(cacheKey, result);
            return result;
        }
    }

    const wantAlternatives = waypoints.length === 2 ? '3' : 'false';
    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?alternatives=${wantAlternatives}&steps=true&overview=full&geometries=geojson`;
    const json = await fetchJsonHttps(url, 12000);

    if (json.code === 'Ok' && Array.isArray(json.routes) && json.routes.length > 0) {
        const rawList = json.routes.slice(0, 3);
        if (waypoints.length === 2 && rawList.length === 1 && rawList[0].distance >= 50000) {
            const corridorAlt = await fetchCorridorAlternative(waypoints[0], waypoints[1], rawList[0].distance);
            if (corridorAlt) {
                rawList.push(corridorAlt);
            }
        }

        const analyzedRoutes = rawList.map(r => analyzeOsrmRouteCandidate(r, waypoints, 'osrm_live_highway_engine'));

        const result = {
            distanceKm: analyzedRoutes[0].distanceKm,
            durationMinutes: analyzedRoutes[0].durationMinutes,
            source: 'osrm_live_highway_engine',
            routes: analyzedRoutes
        };
        setCachedRoute(cacheKey, result);
        return result;
    }
    throw new Error('No route returned by OSRM');
}

/**
 * Fetch stop-reordered trip from OSRM HTTPS Trip API (fixed first and last waypoints).
 */
async function fetchOsrmTrip(waypoints) {
    const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';');
    const cacheKey = `trip:${coordStr}`;
    const cached = getCachedRoute(cacheKey);
    if (cached) return cached;

    const url = `https://router.project-osrm.org/trip/v1/driving/${coordStr}?roundtrip=false&source=first&destination=last&overview=false`;
    const json = await fetchJsonHttps(url);

    if (
        json.code === 'Ok' &&
        Array.isArray(json.trips) &&
        json.trips.length > 0 &&
        Array.isArray(json.waypoints) &&
        json.waypoints.length === waypoints.length
    ) {
        const reordered = new Array(waypoints.length);
        for (let inputIdx = 0; inputIdx < json.waypoints.length; inputIdx++) {
            const targetIdx = json.waypoints[inputIdx].waypoint_index;
            if (typeof targetIdx === 'number' && targetIdx >= 0 && targetIdx < waypoints.length) {
                reordered[targetIdx] = waypoints[inputIdx];
            }
        }

        if (reordered.every(Boolean)) {
            const result = {
                distanceKm: Math.round((json.trips[0].distance / 1000) * 10) / 10,
                durationMinutes: Math.round(json.trips[0].duration / 60),
                waypoints: reordered,
                source: 'osrm_trip_optimizer'
            };
            setCachedRoute(cacheKey, result);
            return result;
        }
    }
    throw new Error('No optimized trip returned by OSRM');
}

// Mutable transport hooks for offline unit/integration testing
const osrmClient = {
    fetchRoute: fetchOsrmRoute,
    fetchTrip: fetchOsrmTrip
};

function setOsrmClientForTesting(overrides = null) {
    osrmClient.fetchRoute = overrides?.fetchRoute || fetchOsrmRoute;
    osrmClient.fetchTrip = overrides?.fetchTrip || fetchOsrmTrip;
    routeCache.clear();
}

function waypointsMatchOrder(a, b) {
    if (a.length !== b.length) return false;
    return a.every((wp, i) => wp.lat === b[i].lat && wp.lng === b[i].lng);
}

/**
 * Calculates complete multi-fuel economics given distance and parameters.
 */
function computeFuelEconomics({
    distanceKm,
    durationMinutes,
    selectedFuel = 'cng',
    userEfficiency = 25,
    userPrice = 75.09,
    rates = DEFAULT_RATES,
    efficiencies = DEFAULT_EFFICIENCIES
}) {
    const petrolQty = distanceKm / efficiencies.petrol;
    const petrolCost = Math.round(petrolQty * rates.petrol * 100) / 100;
    const petrolCo2 = Math.round(petrolQty * 2.31 * 10) / 10;

    const dieselQty = distanceKm / efficiencies.diesel;
    const dieselCost = Math.round(dieselQty * rates.diesel * 100) / 100;
    const dieselCo2 = Math.round(dieselQty * 2.68 * 10) / 10;

    const cngQty = distanceKm / efficiencies.cng;
    const cngCost = Math.round(cngQty * rates.cng * 100) / 100;
    const cngCo2 = Math.round(cngQty * 1.85 * 10) / 10;

    const cngSavingsVsPetrol = Math.round((petrolCost - cngCost) * 100) / 100;
    const cngSavingsPct = petrolCost > 0 ? Math.round((cngSavingsVsPetrol / petrolCost) * 1000) / 10 : 0;

    let totalCost, fuelQuantity, costPerKm, co2EmissionsKg, fuelUnit;

    switch (selectedFuel) {
        case 'petrol':
            fuelQuantity = Math.round((distanceKm / (userEfficiency || efficiencies.petrol)) * 10) / 10;
            totalCost = Math.round(fuelQuantity * (userPrice || rates.petrol) * 100) / 100;
            costPerKm = distanceKm > 0 ? Math.round((totalCost / distanceKm) * 100) / 100 : 0;
            co2EmissionsKg = Math.round(fuelQuantity * 2.31 * 10) / 10;
            fuelUnit = 'L';
            break;
        case 'diesel':
            fuelQuantity = Math.round((distanceKm / (userEfficiency || efficiencies.diesel)) * 10) / 10;
            totalCost = Math.round(fuelQuantity * (userPrice || rates.diesel) * 100) / 100;
            costPerKm = distanceKm > 0 ? Math.round((totalCost / distanceKm) * 100) / 100 : 0;
            co2EmissionsKg = Math.round(fuelQuantity * 2.68 * 10) / 10;
            fuelUnit = 'L';
            break;
        case 'cng':
        default:
            fuelQuantity = Math.round((distanceKm / (userEfficiency || efficiencies.cng)) * 10) / 10;
            totalCost = Math.round(fuelQuantity * (userPrice || rates.cng) * 100) / 100;
            costPerKm = distanceKm > 0 ? Math.round((totalCost / distanceKm) * 100) / 100 : 0;
            co2EmissionsKg = Math.round(fuelQuantity * 1.85 * 10) / 10;
            fuelUnit = 'kg';
            break;
    }

    return {
        distanceKm,
        durationMinutes,
        selectedFuel,
        totalCost,
        fuelQuantity,
        fuelUnit,
        costPerKm,
        co2EmissionsKg,
        comparison: {
            petrol: {
                quantityL: Math.round(petrolQty * 10) / 10,
                cost: petrolCost,
                costPerKm: distanceKm > 0 ? Math.round((petrolCost / distanceKm) * 100) / 100 : 0,
                co2Kg: petrolCo2
            },
            diesel: {
                quantityL: Math.round(dieselQty * 10) / 10,
                cost: dieselCost,
                costPerKm: distanceKm > 0 ? Math.round((dieselCost / distanceKm) * 100) / 100 : 0,
                co2Kg: dieselCo2
            },
            cng: {
                quantityKg: Math.round(cngQty * 10) / 10,
                cost: cngCost,
                costPerKm: distanceKm > 0 ? Math.round((cngCost / distanceKm) * 100) / 100 : 0,
                co2Kg: cngCo2
            },
            savingsVsPetrol: cngSavingsVsPetrol,
            savingsPercent: cngSavingsPct
        }
    };
}

/**
 * Estimates Indian FASTag highway toll cost based on expressway / NH share and distance.
 */
function estimateHighwayToll({ distanceKm = 0, highwayPercent = 0, roadQualityScore = 0 }) {
    const cleanDist = Math.max(0, Number(distanceKm) || 0);
    const cleanHwyPct = clamp(Number(highwayPercent) || 0, 0, 100);
    const highwayDistanceKm = Math.round(cleanDist * (cleanHwyPct / 100) * 10) / 10;

    let tollRatePerKm = 0;
    if (cleanHwyPct >= 25 && highwayDistanceKm >= 15) {
        tollRatePerKm = (roadQualityScore >= 72 || cleanHwyPct >= 65) ? 1.55 : 1.10;
    }

    const estimatedTollCost = Math.round(highwayDistanceKm * tollRatePerKm);
    return {
        estimatedTollCost,
        highwayDistanceKm,
        tollRatePerKm,
        hasTolls: estimatedTollCost > 0
    };
}

/**
 * Scores, ranks, and annotates route alternatives with road-adjusted fuel economics
 * and a clear recommendation reason (e.g., why a longer expressway outperforms a shorter poor road).
 */
function scoreAndRankRoutes(candidates, econParams, priorityMode = 'balanced') {
    const normalizedPriority = ['balanced', 'fastest', 'cheapest', 'shortest'].includes(priorityMode)
        ? priorityMode
        : 'balanced';

    const enriched = candidates.map((cand, idx) => {
        const roadSummary = cand.roadSummary || analyzeOsrmRouteCandidate({
            distance: cand.distanceKm * 1000,
            duration: (cand.durationMinutes || 1) * 60,
            geometry: cand.geometry
        }, [], cand.source).roadSummary;

        const baseEconomics = computeFuelEconomics({
            distanceKm: cand.distanceKm,
            durationMinutes: cand.durationMinutes,
            ...econParams
        });

        const mult = roadSummary.efficiencyMultiplier || 1;
        const effectiveFuelQuantity = Math.round((baseEconomics.fuelQuantity / mult) * 10) / 10;
        const unitPrice = baseEconomics.fuelQuantity > 0
            ? baseEconomics.totalCost / baseEconomics.fuelQuantity
            : (econParams.userPrice || DEFAULT_RATES[econParams.selectedFuel] || DEFAULT_RATES.cng);
        const effectiveTotalCost = Math.round(effectiveFuelQuantity * unitPrice * 100) / 100;
        const effectiveCostPerKm = cand.distanceKm > 0
            ? Math.round((effectiveTotalCost / cand.distanceKm) * 100) / 100
            : 0;

        const tollSummary = estimateHighwayToll({
            distanceKm: cand.distanceKm,
            highwayPercent: roadSummary.highwayPercent,
            roadQualityScore: roadSummary.roadQualityScore
        });
        const estimatedTollCost = tollSummary.estimatedTollCost;
        const trueTripCost = Math.round((baseEconomics.totalCost + estimatedTollCost) * 100) / 100;
        const effectiveTrueTripCost = Math.round((effectiveTotalCost + estimatedTollCost) * 100) / 100;

        return {
            rawIndex: idx,
            distanceKm: cand.distanceKm,
            durationMinutes: cand.durationMinutes,
            source: cand.source,
            geometry: cand.geometry || [],
            roadSummary: {
                ...roadSummary,
                tollSummary
            },
            economics: {
                ...baseEconomics,
                effectiveFuelQuantity,
                effectiveTotalCost,
                effectiveCostPerKm,
                estimatedTollCost,
                trueTripCost,
                effectiveTrueTripCost
            }
        };
    });

    const minDur = Math.min(...enriched.map(r => r.durationMinutes));
    const maxDur = Math.max(...enriched.map(r => r.durationMinutes));
    const minDist = Math.min(...enriched.map(r => r.distanceKm));
    const maxDist = Math.max(...enriched.map(r => r.distanceKm));
    const minCost = Math.min(...enriched.map(r => r.economics.effectiveTotalCost));
    const maxCost = Math.max(...enriched.map(r => r.economics.effectiveTotalCost));
    const minQuality = Math.min(...enriched.map(r => r.roadSummary.roadQualityScore));
    const maxQuality = Math.max(...enriched.map(r => r.roadSummary.roadQualityScore));

    const normLowBetter = (val, min, max) => (max - min < 1e-6 ? 1 : (max - val) / (max - min));
    const normHighBetter = (val, min, max) => (max - min < 1e-6 ? 1 : (val - min) / (max - min));

    const weightsByMode = {
        balanced: { speed: 0.38, quality: 0.34, cost: 0.28, dist: 0.0 },
        fastest: { speed: 0.72, quality: 0.18, cost: 0.10, dist: 0.0 },
        cheapest: { speed: 0.12, quality: 0.16, cost: 0.72, dist: 0.0 },
        shortest: { speed: 0.10, quality: 0.10, cost: 0.0, dist: 0.80 }
    };
    const w = weightsByMode[normalizedPriority];

    const scored = enriched.map(r => {
        const sSpeed = normLowBetter(r.durationMinutes, minDur, maxDur);
        const sQuality = normHighBetter(r.roadSummary.roadQualityScore, minQuality, maxQuality);
        const sCost = normLowBetter(r.economics.effectiveTotalCost, minCost, maxCost);
        const sDist = normLowBetter(r.distanceKm, minDist, maxDist);

        // Absolute road quality anchor keeps clearly superior highways ahead of close local tie-breakers
        const qualityAnchor = r.roadSummary.roadQualityScore / 100;
        const composite = normalizedPriority === 'balanced'
            ? (w.speed * sSpeed + w.quality * (0.5 * sQuality + 0.5 * qualityAnchor) + w.cost * sCost)
            : (w.speed * sSpeed + w.quality * sQuality + w.cost * sCost + w.dist * sDist);

        return {
            ...r,
            score: Math.round(composite * 100)
        };
    });

    // Put the recommended route first so consumers reading routes[0] or top-level fields get the best pick
    scored.sort((a, b) => b.score - a.score || b.roadSummary.roadQualityScore - a.roadSummary.roadQualityScore);

    const best = scored[0];
    const shortestRoute = scored.reduce((acc, r) => (r.distanceKm < acc.distanceKm ? r : acc), scored[0]);
    const fastestRoute = scored.reduce((acc, r) => (r.durationMinutes < acc.durationMinutes ? r : acc), scored[0]);
    const cheapestEffectiveRoute = scored.reduce(
        (acc, r) => (r.economics.effectiveTotalCost < acc.economics.effectiveTotalCost ? r : acc),
        scored[0]
    );

    const routes = scored.map((r, idx) => {
        const badges = [];
        if (idx === 0) badges.push('Recommended');
        if (r === fastestRoute && scored.length > 1) badges.push('Fastest');
        if (r === shortestRoute && scored.length > 1) badges.push('Shortest Distance');
        if (r === cheapestEffectiveRoute && scored.length > 1) badges.push('Lowest Real Fuel');
        if (r.roadSummary.roadQualityScore < 48 && scored.length > 1) badges.push('Slower / Local Roads');

        return {
            routeIndex: idx,
            routeId: `route-${idx + 1}`,
            label: r.roadSummary.roadClassLabel,
            isRecommended: idx === 0,
            badges,
            score: r.score,
            distanceKm: r.distanceKm,
            durationMinutes: r.durationMinutes,
            source: r.source,
            geometry: r.geometry,
            roadSummary: r.roadSummary,
            economics: r.economics
        };
    });

    let recommendationReason;
    if (routes.length === 1) {
        recommendationReason = `${best.roadSummary.roadClassLabel} (${best.roadSummary.highwayPercent}% highway, avg ${best.roadSummary.averageSpeedKmh} km/h).`;
    } else if (normalizedPriority === 'shortest') {
        const alt = routes.find(r => r.distanceKm > best.distanceKm) || routes[1];
        const diffKm = Math.round((alt.distanceKm - best.distanceKm) * 10) / 10;
        const extraMins = Math.max(0, best.durationMinutes - alt.durationMinutes);
        recommendationReason = `Shortest distance selected (${best.distanceKm} km vs ${alt.distanceKm} km): saves ${diffKm} km on distance (${best.roadSummary.highwayPercent}% highway, quality ${best.roadSummary.roadQualityScore}/100)${extraMins > 0 ? `, though it takes ${extraMins} mins longer than the ${alt.label}` : ''}.`;
    } else if (best.distanceKm > shortestRoute.distanceKm + 0.5) {
        const extraKm = Math.round((best.distanceKm - shortestRoute.distanceKm) * 10) / 10;
        const savedMins = Math.max(0, shortestRoute.durationMinutes - best.durationMinutes);
        const effDiff = Math.round((shortestRoute.economics.effectiveTotalCost - best.economics.effectiveTotalCost) * 100) / 100;
        const costPhrase = effDiff > 0
            ? ` and ~₹${effDiff.toFixed(0)} lower real-world fuel burn`
            : '';
        recommendationReason = `Recommended despite +${extraKm} km longer path: ${best.roadSummary.highwayPercent}% ${best.roadSummary.roadClassLabel} (avg ${best.roadSummary.averageSpeedKmh} km/h) saves ${savedMins} mins${costPhrase} vs. the shorter ${shortestRoute.distanceKm} km route.`;
    } else {
        const slowestOrAlt = routes[1];
        const savedMins = Math.max(0, slowestOrAlt.durationMinutes - best.durationMinutes);
        const prefix = normalizedPriority === 'fastest'
            ? 'Fastest route selected'
            : normalizedPriority === 'cheapest'
                ? 'Lowest real-world fuel route selected'
                : 'Best overall choice';
        recommendationReason = `${prefix} (${best.roadSummary.highwayPercent}% highway, quality ${best.roadSummary.roadQualityScore}/100, avg ${best.roadSummary.averageSpeedKmh} km/h)${savedMins > 0 ? `, saving ${savedMins} mins vs. alternative` : ''}.`;
    }

    return {
        routes,
        recommendedRouteIndex: 0,
        priorityMode: normalizedPriority,
        recommendationReason
    };
}

/**
 * Primary calculation orchestration function (with multi-route road scoring and D1 stop-reordering optimization).
 */
async function calculateRouteAndFuel({ waypoints, fuelParams = {}, priorityMode = 'balanced', includeOptimization = true }) {
    if (!waypoints || waypoints.length < 2) {
        throw new Error('At least two valid waypoints (origin and destination) are required.');
    }

    const selectedFuel = fuelParams.fuelType || 'cng';
    const econParams = {
        selectedFuel,
        userEfficiency: fuelParams.fuelEfficiency,
        userPrice: fuelParams.fuelPrice,
        rates: fuelParams.rates || DEFAULT_RATES,
        efficiencies: fuelParams.efficiencies || DEFAULT_EFFICIENCIES
    };

    let routeDistanceResult;
    try {
        routeDistanceResult = await osrmClient.fetchRoute(waypoints);
    } catch (err) {
        routeDistanceResult = calculateFallbackDistance(waypoints);
    }

    const rawCandidates = Array.isArray(routeDistanceResult?.routes) && routeDistanceResult.routes.length > 0
        ? routeDistanceResult.routes
        : [{
            distanceKm: routeDistanceResult.distanceKm,
            durationMinutes: routeDistanceResult.durationMinutes,
            source: routeDistanceResult.source,
            geometry: routeDistanceResult.geometry || waypoints.map(w => [w.lat, w.lng]),
            roadSummary: routeDistanceResult.roadSummary
        }];

    const ranked = scoreAndRankRoutes(rawCandidates, econParams, priorityMode);
    const primaryRoute = ranked.routes[ranked.recommendedRouteIndex];
    const economics = primaryRoute.economics;

    let optimization = null;
    if (includeOptimization) {
        if (waypoints.length < 4) {
            optimization = {
                reordered: false,
                originalWaypoints: waypoints,
                optimizedWaypoints: waypoints,
                originalDistanceKm: economics.distanceKm,
                optimizedDistanceKm: economics.distanceKm,
                savedKm: 0,
                savedMinutes: 0,
                originalTotalCost: economics.totalCost,
                optimizedTotalCost: economics.totalCost,
                savedCost: 0,
                engine: waypoints.length === 3 ? 'already_optimal' : 'not_applicable'
            };
        } else {
            let optRoute = null;
            try {
                optRoute = await osrmClient.fetchTrip(waypoints);
            } catch (err) {
                const candidateOrder = optimizeIntermediateStopsHaversine(waypoints);
                if (!waypointsMatchOrder(waypoints, candidateOrder)) {
                    const fallbackBase = calculateFallbackDistance(waypoints);
                    const fallbackOpt = calculateFallbackDistance(candidateOrder);
                    if (fallbackOpt.distanceKm < fallbackBase.distanceKm) {
                        const scale = primaryRoute.source === 'osrm_live_highway_engine' && fallbackBase.distanceKm > 0
                            ? economics.distanceKm / fallbackBase.distanceKm
                            : 1;
                        optRoute = {
                            distanceKm: Math.round(fallbackOpt.distanceKm * scale * 10) / 10,
                            durationMinutes: Math.round(fallbackOpt.durationMinutes * scale),
                            waypoints: candidateOrder,
                            source: 'haversine_2opt_optimizer'
                        };
                    }
                }
            }

            if (optRoute && !waypointsMatchOrder(waypoints, optRoute.waypoints) && optRoute.distanceKm < economics.distanceKm) {
                const optEconomics = computeFuelEconomics({
                    distanceKm: optRoute.distanceKm,
                    durationMinutes: optRoute.durationMinutes,
                    ...econParams
                });
                optimization = {
                    reordered: true,
                    originalWaypoints: waypoints,
                    optimizedWaypoints: optRoute.waypoints,
                    originalDistanceKm: economics.distanceKm,
                    optimizedDistanceKm: optEconomics.distanceKm,
                    savedKm: Math.round((economics.distanceKm - optEconomics.distanceKm) * 10) / 10,
                    savedMinutes: Math.max(0, economics.durationMinutes - optEconomics.durationMinutes),
                    originalTotalCost: economics.totalCost,
                    optimizedTotalCost: optEconomics.totalCost,
                    savedCost: Math.round((economics.totalCost - optEconomics.totalCost) * 100) / 100,
                    engine: optRoute.source
                };
            } else {
                optimization = {
                    reordered: false,
                    originalWaypoints: waypoints,
                    optimizedWaypoints: waypoints,
                    originalDistanceKm: economics.distanceKm,
                    optimizedDistanceKm: economics.distanceKm,
                    savedKm: 0,
                    savedMinutes: 0,
                    originalTotalCost: economics.totalCost,
                    optimizedTotalCost: economics.totalCost,
                    savedCost: 0,
                    engine: 'already_optimal'
                };
            }
        }
    }

    return {
        ...economics,
        calculationEngine: primaryRoute.source,
        waypoints,
        geometry: primaryRoute.geometry,
        roadSummary: primaryRoute.roadSummary,
        routes: ranked.routes,
        recommendedRouteIndex: ranked.recommendedRouteIndex,
        priorityMode: ranked.priorityMode,
        recommendationReason: ranked.recommendationReason,
        ...(optimization ? { optimization } : {})
    };
}

module.exports = {
    haversineDistance,
    totalHaversineDistance,
    calculateFallbackDistance,
    optimizeIntermediateStopsHaversine,
    computeFuelEconomics,
    estimateHighwayToll,
    analyzeOsrmRouteCandidate,
    scoreAndRankRoutes,
    calculateRouteAndFuel,
    setOsrmClientForTesting
};
