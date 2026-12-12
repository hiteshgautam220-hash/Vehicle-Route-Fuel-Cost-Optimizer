/**
 * RouteWise Backend — Route Calculation Controller
 * Exposes REST API to calculate route road distances and complete multi-fuel economics.
 */

const { calculateRouteAndFuel } = require('../services/routeService');
const { parseBody, routeCalculateSchema } = require('../utils/validation');

const DEFAULT_RATES = { petrol: 94.72, diesel: 87.62, cng: 75.09 };
const DEFAULT_EFFICIENCIES = { petrol: 15, diesel: 20, cng: 25 };

// @desc    Calculate distance and fuel prices for waypoints
// @route   POST /api/routes/calculate
// @access  Public
async function calculateRoute(req, res, next) {
    try {
        const { data, errorMessage } = parseBody(routeCalculateSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const fuelType = data.fuelType || 'cng';
        const mergedRates = { ...DEFAULT_RATES, ...(data.rates || {}) };
        const mergedEfficiencies = { ...DEFAULT_EFFICIENCIES, ...(data.efficiencies || {}) };
        const defaultEffForType = mergedEfficiencies[fuelType] || DEFAULT_EFFICIENCIES.cng;
        const defaultPriceForType = mergedRates[fuelType] || DEFAULT_RATES.cng;

        const result = await calculateRouteAndFuel({
            waypoints: data.waypoints.map(w => ({
                name: w.name || 'Waypoint',
                lat: w.lat,
                lng: w.lng
            })),
            priorityMode: data.priorityMode || 'balanced',
            fuelParams: {
                fuelType,
                fuelEfficiency: data.fuelEfficiency !== undefined ? data.fuelEfficiency : defaultEffForType,
                fuelPrice: data.fuelPrice !== undefined ? data.fuelPrice : defaultPriceForType,
                rates: mergedRates,
                efficiencies: mergedEfficiencies
            }
        });

        res.status(200).json({
            success: true,
            data: result
        });
    } catch (err) {
        next(err);
    }
}

module.exports = {
    calculateRoute
};
