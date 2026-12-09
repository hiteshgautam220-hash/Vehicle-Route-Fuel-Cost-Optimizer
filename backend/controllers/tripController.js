/**
 * RouteWise Backend — Trip Controller
 * Implements complete CRUD REST APIs for user-saved journeys and multi-fuel calculations.
 * Demonstrates Mongoose queries (find, findById, create, update, delete, populate).
 */

const Trip = require('../models/Trip');
const appEvents = require('../utils/appEvents');
const { requireDbOrFallback } = require('../config/db');
const {
    parsePagination,
    parseBody,
    createTripSchema,
    updateTripSchema
} = require('../utils/validation');

// In-memory fallback cache when database is disconnected in development/test
const memoryTripsFallback = [];

function hasTripAccess(trip, user) {
    const ownerId = trip.user && trip.user._id ? trip.user._id : trip.user;
    return String(ownerId) === String(user._id) || user.role === 'admin';
}

// @desc    Create and save a new trip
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

        const tripData = {
            user: req.user._id,
            title: data.title,
            origin: data.origin,
            destination: data.destination,
            stops: data.stops || [],
            distanceKm: data.distanceKm,
            durationMinutes: data.durationMinutes !== undefined ? Math.round(data.durationMinutes) : 0,
            fuelType: data.fuelType || 'cng',
            fuelEfficiency: data.fuelEfficiency !== undefined ? data.fuelEfficiency : 25,
            fuelPrice: data.fuelPrice !== undefined ? data.fuelPrice : 75.09,
            totalCost: data.totalCost,
            fuelQuantity: data.fuelQuantity !== undefined ? data.fuelQuantity : 0,
            co2EmissionsKg: data.co2EmissionsKg !== undefined ? data.co2EmissionsKg : 0,
            comparison: data.comparison || {},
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

// @desc    Get all saved trips for the authenticated user
// @route   GET /api/trips
// @access  Private (Protected)
async function getTrips(req, res, next) {
    try {
        const mode = requireDbOrFallback(res);
        if (!mode) return;

        const { page, limit, skip, rawSearch, search } = parsePagination(req.query, {
            defaultLimit: 20,
            maxLimit: 50,
            maxSearchLen: 60
        });

        if (mode === 'fallback') {
            const needle = rawSearch.toLowerCase();
            const filtered = memoryTripsFallback.filter(t => {
                if (String(t.user) !== String(req.user._id)) return false;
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

        const { title, notes, fuelEfficiency, fuelPrice } = data;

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

            if (title !== undefined) existingTrip.title = title;
            if (notes !== undefined) existingTrip.notes = notes;
            if (fuelEfficiency !== undefined) existingTrip.fuelEfficiency = fuelEfficiency;
            if (fuelPrice !== undefined) existingTrip.fuelPrice = fuelPrice;
            existingTrip.updatedAt = new Date().toISOString();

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

        const updates = {};
        if (title !== undefined) updates.title = title;
        if (notes !== undefined) updates.notes = notes;
        if (fuelEfficiency !== undefined) updates.fuelEfficiency = fuelEfficiency;
        if (fuelPrice !== undefined) updates.fuelPrice = fuelPrice;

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
        if (!mode) return;

        if (!req.file) {
            return res.status(400).json({
                success: false,
                message: 'Please provide a file attachment.'
            });
        }

        const attachmentUrl = `/uploads/trips/${req.file.filename}`;

        if (mode === 'fallback') {
            const trip = memoryTripsFallback.find(t => String(t._id) === req.params.id);
            if (!trip) {
                return res.status(404).json({ success: false, message: 'Trip not found.' });
            }
            if (!hasTripAccess(trip, req.user)) {
                return res.status(403).json({ success: false, message: 'Forbidden.' });
            }

            trip.attachment = attachmentUrl;
            trip.updatedAt = new Date().toISOString();

            return res.status(200).json({
                success: true,
                message: 'Trip attachment uploaded successfully!',
                attachment: attachmentUrl,
                trip
            });
        }

        const trip = await Trip.findById(req.params.id);
        if (!trip) {
            return res.status(404).json({ success: false, message: 'Trip not found.' });
        }

        if (!hasTripAccess(trip, req.user)) {
            return res.status(403).json({ success: false, message: 'Forbidden.' });
        }

        trip.attachment = attachmentUrl;
        await trip.save();

        res.status(200).json({
            success: true,
            message: 'Trip attachment uploaded successfully!',
            attachment: attachmentUrl,
            trip
        });
    } catch (err) {
        next(err);
    }
}

module.exports = {
    createTrip,
    getTrips,
    getTripById,
    updateTrip,
    deleteTrip,
    uploadTripAttachment
};
