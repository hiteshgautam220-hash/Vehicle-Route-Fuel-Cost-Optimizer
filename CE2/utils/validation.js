/**
 * RouteWise Backend — Centralized Input Validation & Query Sanitization (Zod)
 * Validates request payloads with strict types/bounds and sanitizes regex/pagination queries.
 */

const { z } = require('zod');

/**
 * Escapes special RegExp characters so user input is matched literally.
 */
function escapeRegex(value) {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Safely parses pagination & search query parameters.
 */
function parsePagination(query = {}, { defaultLimit = 20, maxLimit = 50, maxSearchLen = 60 } = {}) {
    const rawPage = typeof query.page === 'string' || typeof query.page === 'number'
        ? parseInt(query.page, 10)
        : 1;
    const rawLimit = typeof query.limit === 'string' || typeof query.limit === 'number'
        ? parseInt(query.limit, 10)
        : defaultLimit;

    const page = Number.isFinite(rawPage) && rawPage >= 1 ? rawPage : 1;
    const limit = Number.isFinite(rawLimit) && rawLimit >= 1
        ? Math.min(rawLimit, maxLimit)
        : defaultLimit;

    const rawSearch = typeof query.q === 'string' ? query.q.trim().slice(0, maxSearchLen) : '';
    const search = rawSearch ? escapeRegex(rawSearch) : '';

    return {
        page,
        limit,
        skip: (page - 1) * limit,
        rawSearch,
        search
    };
}

/**
 * Validates a value is a strictly positive finite number (accepts number or numeric string).
 */
function positiveFiniteNumber(label, max = Number.MAX_SAFE_INTEGER) {
    return z.preprocess(
        (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
        z.number({ message: `${label} must be a positive number.` })
            .finite(`${label} must be a finite number.`)
            .positive(`${label} must be a positive number.`)
            .max(max, `${label} exceeds maximum allowed value.`)
    );
}

/**
 * Validates a value is a finite number >= 0.
 */
function nonNegativeFiniteNumber(label, max = Number.MAX_SAFE_INTEGER) {
    return z.preprocess(
        (val) => (typeof val === 'string' && val.trim() !== '' ? Number(val) : val),
        z.number({ message: `${label} must be a valid number.` })
            .finite(`${label} must be a finite number.`)
            .min(0, `${label} cannot be negative.`)
            .max(max, `${label} exceeds maximum allowed value.`)
    );
}

// ── Auth Schemas ──────────────────────────────────────────────────
const registerSchema = z.object({
    name: z.string({ message: 'Full name must be a string.' }).trim().min(2, 'Name must be at least 2 characters long.').max(60, 'Name cannot exceed 60 characters.'),
    email: z.string({ message: 'Email must be a string.' }).trim().email('Please provide a valid email address.').max(254, 'Email is too long.'),
    password: z.string({ message: 'Password must be a string.' }).min(10, 'Password must be between 10 and 128 characters long.').max(128, 'Password must be between 10 and 128 characters long.'),
    fuelPreference: z.enum(['cng', 'petrol', 'diesel']).optional(),
    vehicleMileage: positiveFiniteNumber('Vehicle mileage', 500).optional()
});

const loginSchema = z.object({
    email: z.string({ message: 'Invalid input.' }).trim().email('Invalid input.').max(254, 'Invalid input.'),
    password: z.string({ message: 'Invalid input.' }).min(1, 'Invalid input.').max(128, 'Invalid input.')
});

const updateProfileSchema = z.object({
    name: z.string().trim().min(2).max(60).optional(),
    fuelPreference: z.enum(['cng', 'petrol', 'diesel']).optional(),
    vehicleMileage: positiveFiniteNumber('Vehicle mileage', 500).optional()
});

// ── Route Calculation Schemas ─────────────────────────────────────
const routeWaypointSchema = z.object({
    name: z.string().trim().max(120).optional(),
    lat: z.number({ message: 'Coordinate lat must be a number.' }).finite().min(-90, 'Coordinates out of range.').max(90, 'Coordinates out of range.'),
    lng: z.number({ message: 'Coordinate lng must be a number.' }).finite().min(-180, 'Coordinates out of range.').max(180, 'Coordinates out of range.')
});

const routeCalculateSchema = z.object({
    waypoints: z.array(routeWaypointSchema, { message: 'Waypoints must be an array.' })
        .min(2, 'At least 2 waypoints are required.')
        .max(25, 'At most 25 waypoints are allowed.'),
    fuelType: z.enum(['petrol', 'diesel', 'cng', 'compare']).optional(),
    priorityMode: z.enum(['balanced', 'fastest', 'cheapest', 'shortest']).optional(),
    fuelEfficiency: positiveFiniteNumber('Fuel efficiency', 500).optional(),
    fuelPrice: positiveFiniteNumber('Fuel price', 10000).optional(),
    rates: z.object({
        petrol: positiveFiniteNumber('Petrol rate', 10000),
        diesel: positiveFiniteNumber('Diesel rate', 10000),
        cng: positiveFiniteNumber('CNG rate', 10000)
    }).partial().optional(),
    efficiencies: z.object({
        petrol: positiveFiniteNumber('Petrol efficiency', 500),
        diesel: positiveFiniteNumber('Diesel efficiency', 500),
        cng: positiveFiniteNumber('CNG efficiency', 500)
    }).partial().optional()
});

// ── Trip Schemas ──────────────────────────────────────────────────
const tripWaypointSchema = z.object({
    name: z.string({ message: 'Waypoint name must be a string.' }).trim().min(1, 'Waypoint name is required.').max(120),
    lat: z.number({ message: 'Waypoint lat must be a number.' }).finite().min(-90).max(90),
    lng: z.number({ message: 'Waypoint lng must be a number.' }).finite().min(-180).max(180)
});

const createTripSchema = z.object({
    title: z.string({ message: 'Trip title must be a string.' }).trim().min(1, 'Trip title is required.').max(120, 'Title cannot exceed 120 characters.'),
    origin: tripWaypointSchema,
    destination: tripWaypointSchema,
    stops: z.array(tripWaypointSchema).max(23, 'At most 23 intermediate stops are allowed.').optional(),
    distanceKm: positiveFiniteNumber('Distance', 50000).optional(),
    durationMinutes: nonNegativeFiniteNumber('Duration', 100000).optional(),
    fuelType: z.enum(['petrol', 'diesel', 'cng', 'compare']).optional(),
    fuelEfficiency: positiveFiniteNumber('Fuel efficiency', 500).optional(),
    fuelPrice: positiveFiniteNumber('Fuel price', 10000).optional(),
    totalCost: nonNegativeFiniteNumber('Total cost', 10000000).optional(),
    fuelQuantity: nonNegativeFiniteNumber('Fuel quantity', 100000).optional(),
    co2EmissionsKg: nonNegativeFiniteNumber('CO2 emissions', 1000000).optional(),
    comparison: z.record(z.string(), z.unknown()).optional(),
    rates: z.object({
        petrol: positiveFiniteNumber('Petrol rate', 10000),
        diesel: positiveFiniteNumber('Diesel rate', 10000),
        cng: positiveFiniteNumber('CNG rate', 10000)
    }).partial().optional(),
    efficiencies: z.object({
        petrol: positiveFiniteNumber('Petrol efficiency', 500),
        diesel: positiveFiniteNumber('Diesel efficiency', 500),
        cng: positiveFiniteNumber('CNG efficiency', 500)
    }).partial().optional(),
    priorityMode: z.enum(['balanced', 'fastest', 'cheapest', 'shortest']).optional(),
    selectedRouteIndex: z.number().int().min(0).max(4).optional(),
    includeTolls: z.boolean().optional(),
    cityName: z.string().trim().max(100).optional(),
    notes: z.string().trim().max(500).optional()
});

const updateTripSchema = z.object({
    title: z.string().trim().min(1).max(120).optional(),
    notes: z.string().trim().max(500).optional(),
    fuelEfficiency: positiveFiniteNumber('Fuel efficiency', 500).optional(),
    fuelPrice: positiveFiniteNumber('Fuel price', 10000).optional(),
    includeTolls: z.boolean().optional()
});

const ALLOWED_TRIP_FUEL_FILTERS = ['petrol', 'diesel', 'cng', 'compare'];

/**
 * Validates optional `fuelType` query filter on GET /api/trips.
 */
function parseTripFuelFilter(raw) {
    if (raw === undefined || raw === null || raw === '') {
        return { fuelType: null, errorMessage: null };
    }
    if (typeof raw !== 'string') {
        return { fuelType: null, errorMessage: 'Invalid fuelType filter.' };
    }
    const normalized = raw.trim().toLowerCase();
    if (!normalized || normalized === 'all') {
        return { fuelType: null, errorMessage: null };
    }
    if (!ALLOWED_TRIP_FUEL_FILTERS.includes(normalized)) {
        return { fuelType: null, errorMessage: `Unsupported fuelType filter '${normalized}'.` };
    }
    return { fuelType: normalized, errorMessage: null };
}

// ── Feedback & Fuel Rate Schemas ──────────────────────────────────
const feedbackSchema = z.object({
    name: z.string({ message: 'Name must be a string.' }).trim().min(1, 'Name is required.').max(80),
    email: z.string({ message: 'Email must be a string.' }).trim().email('Please provide a valid email address.').max(254),
    topic: z.string({ message: 'Topic must be a string.' }).trim().min(1, 'Topic is required.').max(80),
    subject: z.string({ message: 'Subject must be a string.' }).trim().min(1, 'Subject is required.').max(150),
    message: z.string({ message: 'Message must be a string.' }).trim().min(1, 'Message is required.').max(2000)
});

const fuelRateSchema = z.object({
    city: z.string().trim().min(1).max(80),
    state: z.string().trim().min(1).max(80),
    petrol: positiveFiniteNumber('Petrol rate', 10000),
    diesel: positiveFiniteNumber('Diesel rate', 10000),
    cng: positiveFiniteNumber('CNG rate', 10000),
    trend: z.string().trim().max(40).optional()
});

/**
 * Parses req.body with a Zod schema, returning either { data } or { errorMessage }.
 */
function parseBody(schema, body) {
    const result = schema.safeParse(body && typeof body === 'object' ? body : {});
    if (result.success) {
        return { data: result.data, errorMessage: null };
    }
    const firstIssue = result.error.issues && result.error.issues[0];
    return {
        data: null,
        errorMessage: firstIssue ? firstIssue.message : 'Invalid input.'
    };
}

module.exports = {
    escapeRegex,
    parsePagination,
    parseTripFuelFilter,
    parseBody,
    registerSchema,
    loginSchema,
    updateProfileSchema,
    routeCalculateSchema,
    createTripSchema,
    updateTripSchema,
    feedbackSchema,
    fuelRateSchema
};
