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

/**
 * Fallback multi-stop road distance calculation using Haversine with a 1.25x road winding factor.
 */
function calculateFallbackDistance(waypoints) {
    const totalKm = totalHaversineDistance(waypoints) * 1.25; // Indian highway alignment curvature factor
    const durationMinutes = Math.round((totalKm / 65) * 60);
    return {
        distanceKm: Math.round(totalKm * 10) / 10,
        durationMinutes,
        source: 'haversine_formula_road_calibrated'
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

function fetchJsonHttps(url, timeoutMs = 4000) {
    return new Promise((resolve, reject) => {
        const req = https.get(url, { timeout: timeoutMs }, (res) => {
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

/**
 * Fetch real road distance from OSRM HTTPS Route API with caching.
 */
async function fetchOsrmRoute(waypoints) {
    const coordStr = waypoints.map(w => `${w.lng},${w.lat}`).join(';');
    const cacheKey = `route:${coordStr}`;
    const cached = getCachedRoute(cacheKey);
    if (cached) return cached;

    const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=false&steps=false`;
    const json = await fetchJsonHttps(url);

    if (json.code === 'Ok' && json.routes && json.routes.length > 0) {
        const result = {
            distanceKm: Math.round((json.routes[0].distance / 1000) * 10) / 10,
            durationMinutes: Math.round(json.routes[0].duration / 60),
            source: 'osrm_live_highway_engine'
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
 * Primary calculation orchestration function (with D1 stop-reordering optimization for >= 3 waypoints).
 */
async function calculateRouteAndFuel({ waypoints, fuelParams = {}, includeOptimization = true }) {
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

    const economics = computeFuelEconomics({
        distanceKm: routeDistanceResult.distanceKm,
        durationMinutes: routeDistanceResult.durationMinutes,
        ...econParams
    });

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
                        const scale = routeDistanceResult.source === 'osrm_live_highway_engine' && fallbackBase.distanceKm > 0
                            ? routeDistanceResult.distanceKm / fallbackBase.distanceKm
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
        calculationEngine: routeDistanceResult.source,
        waypoints,
        ...(optimization ? { optimization } : {})
    };
}

module.exports = {
    haversineDistance,
    totalHaversineDistance,
    calculateFallbackDistance,
    optimizeIntermediateStopsHaversine,
    computeFuelEconomics,
    calculateRouteAndFuel,
    setOsrmClientForTesting
};
