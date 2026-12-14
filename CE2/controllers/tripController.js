/**
 * RouteWise Backend — Trip Controller
 * Implements complete CRUD REST APIs for user-saved journeys and multi-fuel calculations.
 * Demonstrates Mongoose queries (find, findById, create, update, delete, populate).
 */

const fs = require('fs');
const Trip = require('../models/Trip');
const FuelRate = require('../models/FuelRate');
const appEvents = require('../utils/appEvents');
const { requireDbOrFallback } = require('../config/db');
const { DEFAULT_CITY_RATES } = require('./fuelRateController');
const { calculateRouteAndFuel, computeFuelEconomics } = require('../services/routeService');
const {
    deleteUploadedFile,
    deleteStoredUpload,
    resolveStoredUploadPath
} = require('../middleware/upload');
const {
    escapeRegex,
    parsePagination,
    parseTripFuelFilter,
    parseBody,
    createTripSchema,
    updateTripSchema
} = require('../utils/validation');

const DEFAULT_RATES = { petrol: 94.72, diesel: 87.62, cng: 75.09 };
const DEFAULT_EFFICIENCIES = { petrol: 15, diesel: 20, cng: 25 };

// In-memory fallback cache when database is disconnected in development/test
const memoryTripsFallback = [];

function hasTripAccess(trip, user) {
    const ownerId = trip.user && trip.user._id ? trip.user._id : trip.user;
    return String(ownerId) === String(user._id) || user.role === 'admin';
}

function summarizeTrips(tripsList = []) {
    const fuelBreakdown = { cng: 0, petrol: 0, diesel: 0, compare: 0 };
    let totalDistanceKm = 0;
    let totalFuelCost = 0;
    let totalTollCost = 0;
    let totalTrueCost = 0;
    let totalCo2Kg = 0;
    let totalCngSavings = 0;

    for (const trip of tripsList) {
        const fuel = String(trip.fuelType || 'cng').toLowerCase();
        if (Object.prototype.hasOwnProperty.call(fuelBreakdown, fuel)) {
            fuelBreakdown[fuel] += 1;
        }
        const fuelCost = Number(trip.totalCost) || 0;
        const tollCost = trip.includeTolls ? (Number(trip.estimatedTollCost) || 0) : 0;
        const trueCost = trip.includeTolls
            ? (Number(trip.trueTripCost) > 0 ? Number(trip.trueTripCost) : fuelCost + tollCost)
            : fuelCost;

        totalDistanceKm += Number(trip.distanceKm) || 0;
        totalFuelCost += fuelCost;
        totalTollCost += tollCost;
        totalTrueCost += trueCost;
        totalCo2Kg += Number(trip.co2EmissionsKg) || 0;
        totalCngSavings += Number(trip.comparison?.savingsVsPetrol) || 0;
    }

    const round1 = (n) => Math.round(n * 10) / 10;
    const round2 = (n) => Math.round(n * 100) / 100;

    return {
        totalTrips: tripsList.length,
        totalDistanceKm: round1(totalDistanceKm),
        totalFuelCost: round2(totalFuelCost),
        totalTollCost: round2(totalTollCost),
        totalTrueCost: round2(totalTrueCost),
        totalCo2Kg: round1(totalCo2Kg),
        totalCngSavings: round2(totalCngSavings),
        fuelBreakdown
    };
}

function buildTripUpdates(existingTrip, data) {
    const updates = {};
    if (data.title !== undefined) updates.title = data.title;
    if (data.notes !== undefined) updates.notes = data.notes;
    if (data.fuelEfficiency !== undefined) updates.fuelEfficiency = data.fuelEfficiency;
    if (data.fuelPrice !== undefined) updates.fuelPrice = data.fuelPrice;
    if (data.includeTolls !== undefined) updates.includeTolls = data.includeTolls;

    const effChanged = data.fuelEfficiency !== undefined || data.fuelPrice !== undefined;
    const tollChanged = data.includeTolls !== undefined;
    if (!effChanged && !tollChanged) {
        return updates;
    }

    const nextEfficiency = data.fuelEfficiency !== undefined ? data.fuelEfficiency : existingTrip.fuelEfficiency;
    const nextPrice = data.fuelPrice !== undefined ? data.fuelPrice : existingTrip.fuelPrice;
    const nextIncludeTolls = data.includeTolls !== undefined ? data.includeTolls : Boolean(existingTrip.includeTolls);
    const fuelType = existingTrip.fuelType || 'cng';
    const estimatedToll = Number(existingTrip.estimatedTollCost) || 0;

    if (effChanged) {
        const recomputed = computeFuelEconomics({
            distanceKm: existingTrip.distanceKm,
            durationMinutes: existingTrip.durationMinutes,
            selectedFuel: fuelType,
            userEfficiency: nextEfficiency,
            userPrice: nextPrice
        });
        updates.totalCost = recomputed.totalCost;
        updates.fuelQuantity = recomputed.fuelQuantity;
        updates.co2EmissionsKg = recomputed.co2EmissionsKg;
        updates.trueTripCost = nextIncludeTolls
            ? Math.round((recomputed.totalCost + estimatedToll) * 100) / 100
            : recomputed.totalCost;
    } else {
        const baseFuelCost = Number(existingTrip.totalCost) || 0;
        updates.trueTripCost = nextIncludeTolls
            ? Math.round((baseFuelCost + estimatedToll) * 100) / 100
            : baseFuelCost;
    }

    return updates;
}

async function resolveCityRates(cityName, mode) {
    if (!cityName || typeof cityName !== 'string') return { ...DEFAULT_RATES };
    const clean = cityName.trim();
    if (!clean) return { ...DEFAULT_RATES };

    if (mode === 'db') {
        try {
            const dbRate = await FuelRate.findOne({
                city: { $regex: new RegExp(`^${escapeRegex(clean)}$`, 'i') }
            });
            if (dbRate) {
                return { petrol: dbRate.petrol, diesel: dbRate.diesel, cng: dbRate.cng };
            }
        } catch (e) {
            // Fall through to reference table
        }
    }

    const lower = clean.toLowerCase();
    const matched = DEFAULT_CITY_RATES.find(
        r => r.city.toLowerCase() === lower || lower.includes(r.city.toLowerCase())
    );
    return matched
        ? { petrol: matched.petrol, diesel: matched.diesel, cng: matched.cng }
        : { ...DEFAULT_RATES };
}

// @desc    Create and save a new trip (C2: recomputes distance, cost, CO2 & comparison server-side)
// @route   POST /api/trips
// @access  Private (Protected)
async function createTrip(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(createTripSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        const fuelType = data.fuelType || 'cng';
        const cityRates = await resolveCityRates(data.cityName, mode);
        const mergedRates = { ...cityRates, ...(data.rates || {}) };
        const mergedEfficiencies = { ...DEFAULT_EFFICIENCIES, ...(data.efficiencies || {}) };
        const fuelEfficiency = data.fuelEfficiency !== undefined
            ? data.fuelEfficiency
            : (mergedEfficiencies[fuelType] || DEFAULT_EFFICIENCIES.cng);
        const fuelPrice = data.fuelPrice !== undefined
            ? data.fuelPrice
            : (mergedRates[fuelType] || cityRates.cng);

        const waypoints = [data.origin, ...(data.stops || []), data.destination];
        const priorityMode = data.priorityMode || 'balanced';
        const calculated = await calculateRouteAndFuel({
            waypoints,
            priorityMode,
            fuelParams: {
                fuelType,
                fuelEfficiency,
                fuelPrice,
                rates: mergedRates,
                efficiencies: mergedEfficiencies
            },
            includeOptimization: false
        });

        const hasChosenIndex =
            Array.isArray(calculated.routes) &&
            data.selectedRouteIndex !== undefined &&
            data.selectedRouteIndex >= 0 &&
            data.selectedRouteIndex < calculated.routes.length;
        const chosenIdx = hasChosenIndex ? data.selectedRouteIndex : 0;
        const chosenRoute = Array.isArray(calculated.routes) ? calculated.routes[chosenIdx] : null;
        const chosenEcon = chosenRoute?.economics || calculated;
        const chosenRoad = chosenRoute?.roadSummary || calculated.roadSummary || {};
        const chosenDistKm = chosenRoute ? chosenRoute.distanceKm : calculated.distanceKm;
        const chosenDurMin = chosenRoute ? chosenRoute.durationMinutes : calculated.durationMinutes;
        const estimatedTollCost = Number(chosenEcon.estimatedTollCost) || 0;
        const includeTolls = Boolean(data.includeTolls);
        const trueTripCost = includeTolls
            ? Math.round((chosenEcon.totalCost + estimatedTollCost) * 100) / 100
            : chosenEcon.totalCost;

        const tripData = {
            user: req.user._id,
            title: data.title,
            origin: data.origin,
            destination: data.destination,
            stops: data.stops || [],
            distanceKm: chosenDistKm > 0 ? chosenDistKm : 0.1,
            durationMinutes: chosenDurMin,
            fuelType,
            fuelEfficiency,
            fuelPrice,
            totalCost: chosenEcon.totalCost,
            estimatedTollCost,
            trueTripCost,
            includeTolls,
            routeSummary: {
                routeLabel: chosenRoute?.label || chosenRoad.roadClassLabel || '',
                roadQualityScore: chosenRoad.roadQualityScore || 0,
                highwayPercent: chosenRoad.highwayPercent || 0,
                averageSpeedKmh: chosenRoad.averageSpeedKmh || 0,
                corridorNames: Array.isArray(chosenRoad.corridorNames) ? chosenRoad.corridorNames : [],
                calculationEngine: chosenRoute?.source || calculated.calculationEngine || '',
                priorityMode,
                selectedRouteIndex: chosenIdx
            },
            fuelQuantity: chosenEcon.fuelQuantity,
            co2EmissionsKg: chosenEcon.co2EmissionsKg,
            comparison: chosenEcon.comparison,
            cityName: data.cityName || 'Reference',
            notes: data.notes || ''
        };

        let savedTrip;
        if (mode === 'db') {
            savedTrip = await Trip.create(tripData);
        } else {
            // Memory fallback with mock ID
            savedTrip = {
                _id: 'mem_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
                ...tripData,
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            memoryTripsFallback.unshift(savedTrip);
        }

        // Emit application event
        appEvents.emit('trip:saved', {
            tripId: savedTrip._id,
            userId: req.user._id,
            title: savedTrip.title,
            distanceKm: savedTrip.distanceKm,
            totalCost: savedTrip.totalCost
        });

        res.status(201).json({
            success: true,
            message: `Trip "${savedTrip.title}" saved successfully!`,
            trip: savedTrip
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get aggregated trip portfolio statistics for the authenticated user
// @route   GET /api/trips/stats
// @access  Private (Protected)
async function getTripStats(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const userTrips = mode === 'fallback'
            ? memoryTripsFallback.filter(t => String(t.user) === String(req.user._id))
            : await Trip.find({ user: req.user._id })
                .select('distanceKm totalCost estimatedTollCost trueTripCost includeTolls co2EmissionsKg fuelType comparison.savingsVsPetrol')
                .lean();

        res.status(200).json({
            success: true,
            stats: summarizeTrips(userTrips)
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get all saved trips for the authenticated user
// @route   GET /api/trips
// @access  Private (Protected)
async function getTrips(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { fuelType, errorMessage: fuelFilterError } = parseTripFuelFilter(req.query.fuelType);
        if (fuelFilterError) {
            return res.status(400).json({
                success: false,
                message: fuelFilterError
            });
        }

        const { page, limit, skip, rawSearch, search } = parsePagination(req.query, {
            defaultLimit: 20,
            maxLimit: 50,
            maxSearchLen: 60
        });

        if (mode === 'fallback') {
            const needle = rawSearch.toLowerCase();
            const filtered = memoryTripsFallback.filter(t => {
                if (String(t.user) !== String(req.user._id)) return false;
                if (fuelType && String(t.fuelType || 'cng').toLowerCase() !== fuelType) return false;
                if (!needle) return true;
                return (
                    (t.title || '').toLowerCase().includes(needle) ||
                    (t.origin?.name || '').toLowerCase().includes(needle) ||
                    (t.destination?.name || '').toLowerCase().includes(needle)
                );
            });
            const pagedTrips = filtered.slice(skip, skip + limit);
            return res.status(200).json({
                success: true,
                count: pagedTrips.length,
                total: filtered.length,
                page,
                pages: Math.ceil(filtered.length / limit) || 1,
                trips: pagedTrips
            });
        }

        const query = { user: req.user._id };
        if (fuelType) {
            query.fuelType = fuelType;
        }
        if (search) {
            query.$or = [
                { title: { $regex: search, $options: 'i' } },
                { 'origin.name': { $regex: search, $options: 'i' } },
                { 'destination.name': { $regex: search, $options: 'i' } }
            ];
        }

        const total = await Trip.countDocuments(query);
        const trips = await Trip.find(query)
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('user', 'name email');

        res.status(200).json({
            success: true,
            count: trips.length,
            total,
            page,
            pages: Math.ceil(total / limit) || 1,
            trips
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Get a single trip by ID
// @route   GET /api/trips/:id
// @access  Private (Protected)
async function getTripById(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        if (mode === 'fallback') {
            const trip = memoryTripsFallback.find(t => String(t._id) === req.params.id);
            if (!trip) {
                return res.status(404).json({ success: false, message: 'Trip not found.' });
            }
            if (!hasTripAccess(trip, req.user)) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: You do not have permission to view this trip.'
                });
            }
            return res.status(200).json({ success: true, trip });
        }

        const trip = await Trip.findById(req.params.id).populate('user', 'name email role');

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: `Trip with ID '${req.params.id}' not found.`
            });
        }

        // Authorization check: User can only view their own trips (unless admin)
        if (!hasTripAccess(trip, req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: You do not have permission to view this trip.'
            });
        }

        res.status(200).json({
            success: true,
            trip
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Update a trip's details or notes
// @route   PUT /api/trips/:id
// @access  Private (Protected)
async function updateTrip(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { data, errorMessage } = parseBody(updateTripSchema, req.body);
        if (errorMessage) {
            return res.status(400).json({
                success: false,
                message: errorMessage
            });
        }

        if (mode === 'fallback') {
            const index = memoryTripsFallback.findIndex(t => String(t._id) === req.params.id);
            if (index === -1) return res.status(404).json({ success: false, message: 'Trip not found.' });

            const existingTrip = memoryTripsFallback[index];
            if (!hasTripAccess(existingTrip, req.user)) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: You do not have permission to modify this trip.'
                });
            }

            const updates = buildTripUpdates(existingTrip, data);
            Object.assign(existingTrip, updates, { updatedAt: new Date().toISOString() });

            return res.status(200).json({ success: true, message: 'Trip updated successfully!', trip: existingTrip });
        }

        let trip = await Trip.findById(req.params.id);

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: `Trip with ID '${req.params.id}' not found.`
            });
        }

        // Authorization check
        if (!hasTripAccess(trip, req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: You do not have permission to modify this trip.'
            });
        }

        const updates = buildTripUpdates(trip, data);

        trip = await Trip.findByIdAndUpdate(req.params.id, updates, {
            new: true,
            runValidators: true
        });

        res.status(200).json({
            success: true,
            message: 'Trip updated successfully!',
            trip
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Delete a saved trip
// @route   DELETE /api/trips/:id
// @access  Private (Protected)
async function deleteTrip(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        if (mode === 'fallback') {
            const idx = memoryTripsFallback.findIndex(t => String(t._id) === req.params.id);
            if (idx === -1) return res.status(404).json({ success: false, message: 'Trip not found.' });

            const existingTrip = memoryTripsFallback[idx];
            if (!hasTripAccess(existingTrip, req.user)) {
                return res.status(403).json({
                    success: false,
                    message: 'Forbidden: You do not have permission to delete this trip.'
                });
            }

            if (existingTrip.attachment) {
                deleteStoredUpload(existingTrip.attachment);
            }
            memoryTripsFallback.splice(idx, 1);
            return res.status(200).json({ success: true, message: `Trip "${existingTrip.title}" deleted successfully.` });
        }

        const trip = await Trip.findById(req.params.id);

        if (!trip) {
            return res.status(404).json({
                success: false,
                message: `Trip with ID '${req.params.id}' not found.`
            });
        }

        // Authorization check
        if (!hasTripAccess(trip, req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: You do not have permission to delete this trip.'
            });
        }

        if (trip.attachment) {
            deleteStoredUpload(trip.attachment);
        }
        await Trip.findByIdAndDelete(req.params.id);

        res.status(200).json({
            success: true,
            message: `Trip "${trip.title}" deleted successfully.`
        });
    } catch (err) {
        next(err);
    }
}

// @desc    Upload an attachment / receipt for a trip
// @route   POST /api/trips/:id/attachment
// @access  Private (Protected)
async function uploadTripAttachment(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) {
            if (req.file) deleteUploadedFile(req.file.path);
            return;
        }

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a file attachment.'
            });
        }

        const storedPath = `/uploads/trips/${req.file.filename}`;

        if (mode === 'fallback') {
            const trip = memoryTripsFallback.find(t => String(t._id) === req.params.id);
            if (!trip) {
                deleteUploadedFile(req.file.path);
                return res.status(404).json({ success: false, message: 'Trip not found.' });
            }
            if (!hasTripAccess(trip, req.user)) {
                deleteUploadedFile(req.file.path);
                return res.status(403).json({ success: false, message: 'Forbidden.' });
            }

            if (trip.attachment && trip.attachment !== storedPath) {
                deleteStoredUpload(trip.attachment);
            }
            trip.attachment = storedPath;
            trip.updatedAt = new Date().toISOString();

            return res.status(200).json({
                success: true,
                message: 'Trip attachment uploaded successfully!',
                attachment: `/api/trips/${trip._id}/attachment`,
                trip
            });
        }

        const trip = await Trip.findById(req.params.id);
        if (!trip) {
            deleteUploadedFile(req.file.path);
            return res.status(404).json({ success: false, message: 'Trip not found.' });
        }

        if (!hasTripAccess(trip, req.user)) {
            deleteUploadedFile(req.file.path);
            return res.status(403).json({ success: false, message: 'Forbidden.' });
        }

        const previousAttachment = trip.attachment;
        trip.attachment = storedPath;
        await trip.save();
        if (previousAttachment && previousAttachment !== storedPath) {
            deleteStoredUpload(previousAttachment);
        }

        res.status(200).json({
            success: true,
            message: 'Trip attachment uploaded successfully!',
            attachment: `/api/trips/${trip._id}/attachment`,
            trip
        });
    } catch (err) {
        if (req.file) deleteUploadedFile(req.file.path);
        next(err);
    }
}

// @desc    Download / view a private trip receipt attachment (owner or admin only)
// @route   GET /api/trips/:id/attachment
// @access  Private (Protected)
async function getTripAttachment(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const trip = mode === 'fallback'
            ? memoryTripsFallback.find(t => String(t._id) === req.params.id)
            : await Trip.findById(req.params.id);

        if (!trip) {
            return res.status(404).json({ success: false, message: 'Trip not found.' });
        }

        if (!hasTripAccess(trip, req.user)) {
            return res.status(403).json({
                success: false,
                message: 'Forbidden: You do not have permission to access this attachment.'
            });
        }

        const filePath = resolveStoredUploadPath(trip.attachment);
        if (!filePath || !fs.existsSync(filePath)) {
            return res.status(404).json({
                success: false,
                message: 'Trip attachment not found.'
            });
        }

        return res.sendFile(filePath);
    } catch (err) {
        next(err);
    }
}

module.exports = {
    createTrip,
    getTrips,
    getTripStats,
    getTripById,
    updateTrip,
    deleteTrip,
    uploadTripAttachment,
    getTripAttachment
};
