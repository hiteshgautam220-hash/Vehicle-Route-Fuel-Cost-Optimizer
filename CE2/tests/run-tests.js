/**
 * RouteWise Backend — Automated API & Integration Test Suite
 * Executes end-to-end testing against all Express REST endpoints,
 * validating status codes, input validations, JWT authentication,
 * protected routes, CRUD operations, and error formats.
 */

const path = require('path');
const fs = require('fs');
const { execFileSync } = require('child_process');
const dotenv = require('dotenv');
dotenv.config({ path: path.join(__dirname, '..', '.env') });

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    process.env.JWT_SECRET = 'test_only_ephemeral_jwt_secret_minimum_32_characters_long';
}
if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'development';
}

const request = require('supertest');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../app');
const mongoose = require('mongoose');
const { connectDB } = require('../config/db');
const {
    computeFuelEconomics,
    estimateHighwayToll,
    calculateFallbackDistance,
    analyzeOsrmRouteCandidate,
    calculateRouteAndFuel,
    setOsrmClientForTesting
} = require('../services/routeService');

// Colors for terminal output
const green = '\x1b[32m';
const red = '\x1b[31m';
const cyan = '\x1b[36m';
const yellow = '\x1b[33m';
const reset = '\x1b[0m';

let passedCount = 0;
let failedCount = 0;
const testResults = [];

function assert(condition, testName, details = '') {
    if (condition) {
        passedCount++;
        console.log(`  ${green}✔${reset} ${testName}`);
        testResults.push({ name: testName, status: 'PASSED', details });
    } else {
        failedCount++;
        console.log(`  ${red}✖${reset} ${testName} ${details ? '(' + details + ')' : ''}`);
        testResults.push({ name: testName, status: 'FAILED', details });
    }
}

async function runTests() {
    console.log(`\n${cyan}====================================================${reset}`);
    console.log(`${cyan}      RouteWise Automated REST API Test Suite       ${reset}`);
    console.log(`${cyan}====================================================${reset}\n`);

    const randomSuffix = Math.floor(Math.random() * 100000);
    const testUser = {
        name: 'Test Student',
        email: `student_${randomSuffix}@routewise.test`,
        password: 'RouteWiseTest#2026',
        fuelPreference: 'cng',
        vehicleMileage: 26
    };
    const otherUser = {
        name: 'Other Student',
        email: `other_${randomSuffix}@routewise.test`,
        password: 'OtherUserTest#2026',
        fuelPreference: 'petrol',
        vehicleMileage: 16
    };

    let authToken = null;
    let otherAuthToken = null;
    let createdTripId = null;
    let mongod = null;

    try {
        // Start in-memory MongoDB so tests exercise real Mongoose schemas, queries & ownership
        mongod = await MongoMemoryServer.create();
        await connectDB(mongod.getUri());
        assert(mongoose.connection.readyState === 1, 'Connected to real MongoDB via mongodb-memory-server');

        // Mock OSRM calls so tests run deterministically offline without network access
        setOsrmClientForTesting({
            fetchRoute: async (wps) => calculateFallbackDistance(wps),
            fetchTrip: async () => { throw new Error('Simulated OSRM offline'); }
        });
        // ----------------------------------------------------
        // 1. Health & System Status Tests
        // ----------------------------------------------------
        console.log(`${yellow}1. Health & System Status Endpoints:${reset}`);
        const healthRes = await request(app).get('/api/health');
        assert(healthRes.status === 200, 'GET /api/health returns 200 OK');
        assert(healthRes.body.success === true, 'GET /api/health body.success is true');

        const rootRes = await request(app).get('/');
        assert(
            rootRes.status === 200 && rootRes.text.includes('<div id="root"></div>'),
            'GET / serves the built React SPA bundle'
        );

        // ----------------------------------------------------
        // 2. Indian Cities GIS Endpoints
        // ----------------------------------------------------
        console.log(`\n${yellow}2. Indian Cities GIS Endpoints:${reset}`);
        const citiesRes = await request(app).get('/api/cities?q=delhi&limit=5');
        assert(citiesRes.status === 200, 'GET /api/cities?q=delhi returns 200 OK');
        assert(Array.isArray(citiesRes.body.cities) && citiesRes.body.cities.length > 0, 'Cities search returns matching results');
        assert(citiesRes.body.cities.some(c => c.name.toLowerCase().includes('delhi')), 'Search result contains "Delhi"');

        const exactCityRes = await request(app).get('/api/cities?q=agra&limit=5');
        assert(
            exactCityRes.status === 200 && exactCityRes.body.cities[0]?.name.toLowerCase() === 'agra',
            'GET /api/cities?q=agra prioritizes exact city match first'
        );

        const cityStatsRes = await request(app).get('/api/cities/stats');
        assert(cityStatsRes.status === 200, 'GET /api/cities/stats returns 200 OK');
        assert(cityStatsRes.body.totalCities > 0, `Total cities indexed: ${cityStatsRes.body.totalCities}`);

        // ----------------------------------------------------
        // 4. Fuel Rates Endpoints
        // ----------------------------------------------------
        console.log(`\n${yellow}4. City Fuel Rates Endpoints:${reset}`);
        const ratesRes = await request(app).get('/api/fuel-rates');
        assert(ratesRes.status === 200, 'GET /api/fuel-rates returns 200 OK');
        assert(Array.isArray(ratesRes.body.rates) && ratesRes.body.rates.length >= 10, 'Returns 10+ metro city fuel rates');

        const mumbaiRateRes = await request(app).get('/api/fuel-rates/mumbai');
        assert(mumbaiRateRes.status === 200, 'GET /api/fuel-rates/mumbai returns 200 OK');
        assert(mumbaiRateRes.body.rate.petrol > 0, `Mumbai Petrol rate: ₹${mumbaiRateRes.body.rate.petrol}`);

        // ----------------------------------------------------
        // 5. Route & Multi-Fuel Calculation API
        // ----------------------------------------------------
        console.log(`\n${yellow}5. Route & Multi-Fuel Calculation API:${reset}`);
        const invalidCalcRes = await request(app).post('/api/routes/calculate').send({ waypoints: [] });
        assert(invalidCalcRes.status === 400, 'POST /api/routes/calculate rejects empty waypoints with 400');

        const calcRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
                ],
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09
            });
        assert(calcRes.status === 200, 'POST /api/routes/calculate returns 200 OK for Delhi ➔ Jaipur');
        assert(calcRes.body.data.distanceKm > 100, `Calculated road distance: ${calcRes.body.data.distanceKm} km`);
        assert(calcRes.body.data.totalCost > 0, `CNG total cost: ₹${calcRes.body.data.totalCost}`);
        assert(calcRes.body.data.comparison.savingsVsPetrol > 0, `CNG savings vs Petrol: ₹${calcRes.body.data.comparison.savingsVsPetrol}`);

        // ----------------------------------------------------
        // 6. User Authentication & Authorization APIs
        // ----------------------------------------------------
        console.log(`\n${yellow}6. Authentication & Authorization APIs:${reset}`);
        const missingFieldsRes = await request(app).post('/api/auth/register').send({});
        assert(missingFieldsRes.status === 400, 'POST /api/auth/register rejects missing fields with 400');

        const shortPwRes = await request(app).post('/api/auth/register').send({
            name: testUser.name,
            email: testUser.email,
            password: 'short1234'
        });
        assert(shortPwRes.status === 400, 'POST /api/auth/register rejects password shorter than 10 chars');

        const commonPwRes = await request(app).post('/api/auth/register').send({
            name: testUser.name,
            email: testUser.email,
            password: 'password123'
        });
        assert(commonPwRes.status === 400, 'POST /api/auth/register rejects common password');

        const demoLoginRes = await request(app).post('/api/auth/login').send({
            email: 'driver@routewise.in',
            password: 'password123'
        });
        assert(demoLoginRes.status === 401, 'POST /api/auth/login rejects removed hardcoded demo user');

        const registerRes = await request(app).post('/api/auth/register').send(testUser);
        assert(registerRes.status === 201, 'POST /api/auth/register registers user with 201 Created');
        assert(registerRes.body.token !== undefined, 'Registration returns signed JWT token');
        assert(registerRes.body.user.password === undefined, 'Password hash is NEVER exposed in API response');
        authToken = registerRes.body.token;

        const otherRegisterRes = await request(app).post('/api/auth/register').send(otherUser);
        assert(otherRegisterRes.status === 201, 'Second test user registers with 201 Created');
        otherAuthToken = otherRegisterRes.body.token;

        const dupRes = await request(app).post('/api/auth/register').send(testUser);
        assert(dupRes.status === 409, 'POST /api/auth/register rejects duplicate email with 409 Conflict');

        const unknownEmailRes = await request(app).post('/api/auth/login').send({
            email: `nonexistent_${randomSuffix}@routewise.test`,
            password: 'SomePassword#2026'
        });
        const wrongPwRes = await request(app).post('/api/auth/login').send({
            email: testUser.email,
            password: 'wrongpassword123'
        });
        assert(wrongPwRes.status === 401, 'POST /api/auth/login rejects incorrect password with 401');
        assert(
            unknownEmailRes.status === 401 && unknownEmailRes.body.message === wrongPwRes.body.message,
            'POST /api/auth/login returns identical message for unknown email and wrong password'
        );

        const loginRes = await request(app).post('/api/auth/login').send({
            email: testUser.email,
            password: testUser.password
        });
        assert(loginRes.status === 200, 'POST /api/auth/login succeeds with 200 OK');
        assert(loginRes.body.token !== undefined, 'Login returns valid JWT token');

        // Test Protected /api/auth/me
        const unauthMeRes = await request(app).get('/api/auth/me');
        assert(unauthMeRes.status === 401, 'GET /api/auth/me rejects unauthenticated request with 401');

        const authMeRes = await request(app)
            .get('/api/auth/me')
            .set('Authorization', `Bearer ${authToken}`);
        assert(authMeRes.status === 200, 'GET /api/auth/me succeeds with valid Bearer token');
        assert(authMeRes.body.user.email === testUser.email, 'Current user email matches authenticated identity');

        // ----------------------------------------------------
        // 7. Trips CRUD APIs (Protected)
        // ----------------------------------------------------
        console.log(`\n${yellow}7. Trips CRUD Operations (Protected):${reset}`);
        const unauthTripsRes = await request(app).get('/api/trips');
        assert(unauthTripsRes.status === 401, 'GET /api/trips without token returns 401 Unauthorized');

        const createTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: 'Delhi to Jaipur Golden Triangle',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.2090 },
                destination: { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
                stops: [{ name: 'Agra', lat: 27.1767, lng: 78.0081 }],
                distanceKm: 280,
                durationMinutes: 270,
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09,
                totalCost: 841.01,
                notes: 'Academic test trip'
            });
        assert(createTripRes.status === 201, 'POST /api/trips creates new trip with 201 Created');
        assert(createTripRes.body.trip && createTripRes.body.trip._id, 'Trip was assigned an ID');
        createdTripId = createTripRes.body.trip._id;

        const getTripsRes = await request(app)
            .get('/api/trips')
            .set('Authorization', `Bearer ${authToken}`);
        assert(getTripsRes.status === 200, 'GET /api/trips returns 200 OK');
        assert(getTripsRes.body.trips.length >= 1, 'GET /api/trips contains created trip');

        const getSingleTripRes = await request(app)
            .get(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${authToken}`);
        assert(getSingleTripRes.status === 200, `GET /api/trips/${createdTripId} returns single trip with 200 OK`);
        assert(getSingleTripRes.body.trip.title === 'Delhi to Jaipur Golden Triangle', 'Trip title verified');

        const updateTripRes = await request(app)
            .put(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${authToken}`)
            .send({ notes: 'Updated notes from test suite' });
        assert(updateTripRes.status === 200, `PUT /api/trips/${createdTripId} updates trip notes with 200 OK`);

        // Cross-user ownership enforcement in fallback mode (A3)
        const crossGetRes = await request(app)
            .get(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${otherAuthToken}`);
        assert(crossGetRes.status === 403, 'Cross-user GET /api/trips/:id returns 403 Forbidden');

        const crossPutRes = await request(app)
            .put(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${otherAuthToken}`)
            .send({ title: 'Hijacked Title', notes: 'Should not update' });
        assert(crossPutRes.status === 403, 'Cross-user PUT /api/trips/:id returns 403 Forbidden');

        const crossDeleteRes = await request(app)
            .delete(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${otherAuthToken}`);
        assert(crossDeleteRes.status === 403, 'Cross-user DELETE /api/trips/:id returns 403 Forbidden');

        const tripsUploadDir = path.join(__dirname, '..', 'uploads', 'trips');
        const beforeUploads = new Set(fs.existsSync(tripsUploadDir) ? fs.readdirSync(tripsUploadDir) : []);
        const crossAttachRes = await request(app)
            .post(`/api/trips/${createdTripId}/attachment`)
            .set('Authorization', `Bearer ${otherAuthToken}`)
            .attach('attachment', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), 'test-receipt.png');
        assert(crossAttachRes.status === 403, 'Cross-user POST /api/trips/:id/attachment returns 403 Forbidden');
        if (fs.existsSync(tripsUploadDir)) {
            for (const f of fs.readdirSync(tripsUploadDir)) {
                if (!beforeUploads.has(f)) {
                    fs.unlinkSync(path.join(tripsUploadDir, f));
                }
            }
        }

        const verifyUnchangedRes = await request(app)
            .get(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${authToken}`);
        assert(
            verifyUnchangedRes.status === 200 && verifyUnchangedRes.body.trip.title === 'Delhi to Jaipur Golden Triangle',
            'Owner trip remained unchanged after cross-user edit/delete attempts'
        );

        const deleteTripRes = await request(app)
            .delete(`/api/trips/${createdTripId}`)
            .set('Authorization', `Bearer ${authToken}`);
        assert(deleteTripRes.status === 200, `DELETE /api/trips/${createdTripId} removes trip with 200 OK`);

        // ----------------------------------------------------
        // 8. Community Feedback API
        // ----------------------------------------------------
        console.log(`\n${yellow}8. Community Feedback API:${reset}`);
        const feedbackMissing = await request(app).post('/api/feedback').send({});
        assert(feedbackMissing.status === 400, 'POST /api/feedback rejects empty payload with 400');

        const feedbackRes = await request(app)
            .post('/api/feedback')
            .send({
                name: 'Anil Mehta',
                email: 'anil@example.com',
                topic: '✨ Feature Suggestion',
                subject: 'Add EV charging cost comparison',
                message: 'It would be great to also compare EV kWh electricity cost per km alongside CNG!'
            });
        assert(feedbackRes.status === 201, 'POST /api/feedback submits feedback with 201 Created');
        assert(feedbackRes.body.feedbackId !== undefined, 'Feedback returned tracking ID');

        // ----------------------------------------------------
        // 9. Error Handling & 404 Route Tests
        // ----------------------------------------------------
        console.log(`\n${yellow}9. Centralized Error & 404 Route Tests:${reset}`);
        const notFoundRes = await request(app).get('/api/non-existent-endpoint-xyz');
        assert(notFoundRes.status === 404, 'GET /api/non-existent-endpoint-xyz returns 404');
        assert(notFoundRes.body.success === false, '404 returns uniform { success: false, message } JSON error');

        let jwtStartupFailed = false;
        try {
            const authModulePath = path.join(__dirname, '..', 'middleware', 'auth');
            execFileSync(
                process.execPath,
                ['-e', `delete process.env.JWT_SECRET; require(${JSON.stringify(authModulePath)});`],
                { cwd: path.join(__dirname, '..', '..'), stdio: 'pipe' }
            );
        } catch (err) {
            const stderr = err.stderr ? err.stderr.toString() : '';
            jwtStartupFailed = stderr.includes('JWT_SECRET must be set');
        }
        assert(jwtStartupFailed, 'Server auth middleware refuses to start without a strong JWT_SECRET');

        // ----------------------------------------------------
        // 11. Step 3 Security: Headers, CORS, Rate Limits, Zod & Bounds
        // ----------------------------------------------------
        console.log(`\n${yellow}11. Security Headers, CORS, Rate Limits, Zod Validation & Route Bounds:${reset}`);
        const { parsePagination } = require('../utils/validation');

        // B1: Helmet headers & no X-Powered-By
        const secHeadersRes = await request(app).get('/api/health');
        assert(
            secHeadersRes.headers['x-content-type-options'] === 'nosniff' &&
            secHeadersRes.headers['referrer-policy'] === 'strict-origin-when-cross-origin' &&
            Boolean(secHeadersRes.headers['content-security-policy']) &&
            secHeadersRes.headers['x-powered-by'] === undefined,
            'Helmet sets X-Content-Type-Options, Referrer-Policy & CSP headers and hides X-Powered-By'
        );

        // B1: Strict CORS
        const allowedCorsRes = await request(app)
            .get('/api/health')
            .set('Origin', 'http://localhost:5000');
        assert(
            allowedCorsRes.headers['access-control-allow-origin'] === 'http://localhost:5000',
            'CORS allows configured local origin'
        );
        const blockedCorsRes = await request(app)
            .get('/api/health')
            .set('Origin', 'https://evil.example.com');
        assert(
            blockedCorsRes.headers['access-control-allow-origin'] === undefined,
            'CORS rejects disallowed external origin'
        );

        // B1: 100kb JSON body cap
        const hugeBodyRes = await request(app)
            .post('/api/feedback')
            .send({
                name: 'Huge',
                email: 'huge@example.com',
                topic: 'Test',
                subject: 'Oversize',
                message: 'A'.repeat(150 * 1024)
            });
        assert(hugeBodyRes.status === 413, 'Express rejects JSON bodies larger than 100kb with 413');

        // B3: Non-string / NoSQL-operator input returns 400 instead of 500
        const objEmailLoginRes = await request(app)
            .post('/api/auth/login')
            .send({ email: { $ne: null }, password: 'RouteWiseTest#2026' });
        assert(objEmailLoginRes.status === 400, 'POST /api/auth/login rejects object email ($ne) with 400');

        const objNameRegisterRes = await request(app)
            .post('/api/auth/register')
            .send({ name: { $gt: '' }, email: 'valid@example.com', password: 'RouteWiseTest#2026' });
        assert(objNameRegisterRes.status === 400, 'POST /api/auth/register rejects non-string name with 400');

        const objTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: { $gt: '' },
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
                distanceKm: 280,
                totalCost: 840
            });
        assert(objTripRes.status === 400, 'POST /api/trips rejects non-string title with 400');

        // B4: Regex escaping & unbounded limit clamp
        const parsedQuery = parsePagination({ q: '  (a+)+$  ', limit: '100000', page: '-5' });
        assert(
            parsedQuery.search === '\\(a\\+\\)\\+\\$' && parsedQuery.limit === 50 && parsedQuery.page === 1,
            'parsePagination escapes regex metacharacters and caps limit at 50'
        );
        const searchRegexRes = await request(app)
            .get('/api/trips?q=(a%2B)%2B%24&limit=100000')
            .set('Authorization', `Bearer ${authToken}`);
        assert(searchRegexRes.status === 200, 'GET /api/trips handles regex metacharacters and huge limit safely');

        // B5: Waypoint count, coordinate range, and positive number bounds
        const twentySixWaypoints = Array.from({ length: 26 }, (_, i) => ({
            name: `Stop ${i + 1}`,
            lat: 28.6 + i * 0.01,
            lng: 77.2 + i * 0.01
        }));
        const tooManyWpRes = await request(app)
            .post('/api/routes/calculate')
            .send({ waypoints: twentySixWaypoints });
        assert(tooManyWpRes.status === 400, 'POST /api/routes/calculate rejects 26 waypoints with 400');

        const outOfRangeWpRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Invalid', lat: 95, lng: 77.2 },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
                ]
            });
        assert(outOfRangeWpRes.status === 400, 'POST /api/routes/calculate rejects out-of-range coordinates with 400');

        const negEffRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
                ],
                fuelEfficiency: -5
            });
        assert(negEffRes.status === 400, 'POST /api/routes/calculate rejects negative fuelEfficiency with 400');

        const zeroEffMapRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
                ],
                efficiencies: { petrol: 0 }
            });
        assert(zeroEffMapRes.status === 400, 'POST /api/routes/calculate rejects zero in efficiencies map with 400');

        // B1: Rate limiting (isolated client IP via X-Forwarded-For)
        let got429 = false;
        for (let i = 1; i <= 21; i++) {
            const rlRes = await request(app)
                .post('/api/auth/login')
                .set('X-Forwarded-For', '203.0.113.50')
                .send({ email: 'ratelimit@routewise.test', password: 'WrongPassword#2026' });
            if (i <= 20 && rlRes.status === 429) {
                break;
            }
            if (i === 21 && rlRes.status === 429) {
                got429 = true;
            }
        }
        assert(got429, 'POST /api/auth/login enforces rate limit and returns 429 on 21st attempt');

        // ----------------------------------------------------
        // 12. Step 4 & 5: Uploads, Private Receipts, C1/C2 & D1 Optimizer
        // ----------------------------------------------------
        console.log(`\n${yellow}12. Upload Magic-Bytes, Private Receipts, Server Totals (C1/C2) & Stop Optimizer (D1):${reset}`);

        // C2 & C1: Spoofed client totals are ignored and nested comparison is saved & read back from MongoDB
        const spoofedTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: 'Spoofed Cost Test Trip',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
                distanceKm: 1,
                totalCost: 1,
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09
            });
        assert(spoofedTripRes.status === 201, 'POST /api/trips succeeds with server recalculation');
        const spoofedTrip = spoofedTripRes.body.trip;
        const fetchedSpoofedRes = await request(app)
            .get(`/api/trips/${spoofedTrip._id}`)
            .set('Authorization', `Bearer ${authToken}`);
        const persistedTrip = fetchedSpoofedRes.body.trip;
        assert(
            persistedTrip.distanceKm > 100 && persistedTrip.totalCost > 100,
            `Server ignored spoofed totalCost:1 and persisted ₹${persistedTrip.totalCost} over ${persistedTrip.distanceKm} km`
        );
        assert(
            persistedTrip.comparison &&
            persistedTrip.comparison.petrol &&
            typeof persistedTrip.comparison.petrol.cost === 'number' &&
            persistedTrip.comparison.diesel &&
            typeof persistedTrip.comparison.diesel.cost === 'number' &&
            persistedTrip.comparison.cng &&
            typeof persistedTrip.comparison.cng.cost === 'number',
            'Saved trip read back from MongoDB preserves nested comparison structure (C1)'
        );

        // B6: Fake PNG (text content) is rejected and leaves zero orphan files
        const uploadDir = path.join(__dirname, '..', 'uploads', 'trips');
        const listTripUploads = () => (fs.existsSync(uploadDir) ? fs.readdirSync(uploadDir).filter(f => f !== '.gitkeep') : []);
        const beforeFakeCount = listTripUploads().length;

        const fakePngRes = await request(app)
            .post(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${authToken}`)
            .attach('attachment', Buffer.from('not really a png file'), {
                filename: 'fake.png',
                contentType: 'image/png'
            });
        assert(fakePngRes.status === 400, 'POST /api/trips/:id/attachment rejects fake PNG text file with 400');
        assert(listTripUploads().length === beforeFakeCount, 'Rejected fake upload leaves no orphan file on disk');

        // B6: Valid PNG uploaded by non-owner returns 403 and leaves zero orphan files
        const validPngBuf = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d]);
        const nonOwnerAttachRes = await request(app)
            .post(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${otherAuthToken}`)
            .attach('attachment', validPngBuf, {
                filename: 'receipt.png',
                contentType: 'image/png'
            });
        assert(nonOwnerAttachRes.status === 403, 'Non-owner upload returns 403');
        assert(listTripUploads().length === beforeFakeCount, 'Rejected non-owner upload leaves no orphan file on disk');

        // B6: Owner uploads valid PNG, receipt is private
        const ownerUploadRes = await request(app)
            .post(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${authToken}`)
            .attach('attachment', validPngBuf, {
                filename: 'receipt.png',
                contentType: 'image/png'
            });
        assert(
            ownerUploadRes.status === 200 && ownerUploadRes.body.attachment === `/api/trips/${spoofedTrip._id}/attachment`,
            'Owner valid PNG upload succeeds and returns private attachment route'
        );

        const unauthReceiptRes = await request(app).get(`/api/trips/${spoofedTrip._id}/attachment`);
        assert(unauthReceiptRes.status === 401, 'Unauthenticated GET /api/trips/:id/attachment returns 401');

        const staticReceiptRes = await request(app).get('/uploads/trips/any-receipt.png');
        assert(staticReceiptRes.status === 401, 'Direct GET /uploads/trips/* returns 401 (no public static access)');

        const otherReceiptRes = await request(app)
            .get(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${otherAuthToken}`);
        assert(otherReceiptRes.status === 403, 'Cross-user GET /api/trips/:id/attachment returns 403');

        const ownerReceiptRes = await request(app)
            .get(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${authToken}`);
        assert(ownerReceiptRes.status === 200, 'Owner GET /api/trips/:id/attachment returns 200 OK');

        // B6: Replacing attachment deletes previous file; deleting trip deletes remaining file
        const validPdfBuf = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF');
        const replaceUploadRes = await request(app)
            .post(`/api/trips/${spoofedTrip._id}/attachment`)
            .set('Authorization', `Bearer ${authToken}`)
            .attach('attachment', validPdfBuf, {
                filename: 'toll-receipt.pdf',
                contentType: 'application/pdf'
            });
        assert(
            replaceUploadRes.status === 200 && listTripUploads().length === beforeFakeCount + 1,
            'Replacing attachment deletes previous receipt file cleanly'
        );

        await request(app)
            .delete(`/api/trips/${spoofedTrip._id}`)
            .set('Authorization', `Bearer ${authToken}`);
        assert(listTripUploads().length === beforeFakeCount, 'Deleting trip deletes its receipt attachment from disk');

        // D1 & C3 unit checks: exact fuel math + Haversine 2-opt stop reordering
        const exactFuel = computeFuelEconomics({
            distanceKm: 100,
            durationMinutes: 90,
            selectedFuel: 'petrol',
            userEfficiency: 20,
            userPrice: 90
        });
        assert(
            exactFuel.fuelQuantity === 5 && exactFuel.totalCost === 450,
            'computeFuelEconomics computes exact cost (100 km / 20 km/L * ₹90/L = ₹450)'
        );

        const zigZagWaypoints = [
            { name: 'Delhi', lat: 28.6139, lng: 77.209 },
            { name: 'Mumbai', lat: 19.076, lng: 72.8777 },
            { name: 'Jaipur', lat: 26.9124, lng: 75.7873 },
            { name: 'Bengaluru', lat: 12.9716, lng: 77.5946 }
        ];
        const optRes = await calculateRouteAndFuel({
            waypoints: zigZagWaypoints,
            fuelParams: { fuelType: 'cng', fuelEfficiency: 25, fuelPrice: 75.09 }
        });
        assert(
            optRes.optimization &&
            optRes.optimization.reordered === true &&
            optRes.optimization.optimizedWaypoints[0].name === 'Delhi' &&
            optRes.optimization.optimizedWaypoints[1].name === 'Jaipur' &&
            optRes.optimization.optimizedWaypoints[2].name === 'Mumbai' &&
            optRes.optimization.optimizedWaypoints[3].name === 'Bengaluru' &&
            optRes.optimization.savedKm > 100 &&
            optRes.optimization.savedCost > 0,
            `D1 stop optimizer reordered zig-zag route and saved ${optRes.optimization?.savedKm} km (₹${optRes.optimization?.savedCost})`
        );

        // Stage 1: Multi-route alternatives & highway vs poor-road scoring
        assert(
            Array.isArray(calcRes.body.data.routes) && calcRes.body.data.routes.length === 2,
            'Fallback 2-waypoint calculation exposes 2 route options for comparison'
        );

        const viaCalcRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Agra', lat: 27.1767, lng: 78.0081 },
                    { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
                ],
                fuelType: 'petrol'
            });
        assert(
            viaCalcRes.status === 200 &&
            Array.isArray(viaCalcRes.body.data.routes) &&
            viaCalcRes.body.data.routes.length === 2,
            'Multi-stop (via) calculation also returns 2 route options for comparison'
        );

        const expresswayRaw = {
            distance: 130000, // 130 km
            duration: 6900,   // 115 mins (~67.8 km/h)
            geometry: {
                type: 'LineString',
                coordinates: [[77.209, 28.6139], [77.55, 27.95], [78.0081, 27.1767]]
            },
            legs: [{
                steps: [
                    { distance: 110000, duration: 5400, ref: 'NE2', name: 'Yamuna Expressway', maneuver: { type: 'continue' } },
                    { distance: 20000, duration: 1500, ref: 'NH44', name: 'Agra Bypass Highway', maneuver: { type: 'turn' } }
                ]
            }]
        };
        const poorRoadRaw = {
            distance: 100000, // 100 km (shorter distance)
            duration: 11100,  // 185 mins (~32.4 km/h)
            geometry: {
                type: 'LineString',
                coordinates: [[77.209, 28.6139], [77.15, 27.85], [78.0081, 27.1767]]
            },
            legs: [{
                steps: [
                    { distance: 35000, duration: 4000, name: 'Village Link Road', maneuver: { type: 'turn' } },
                    { distance: 35000, duration: 4000, name: 'Single Lane Bazar Marg', maneuver: { type: 'turn' } },
                    { distance: 30000, duration: 3100, name: '', maneuver: { type: 'turn' } }
                ]
            }]
        };

        setOsrmClientForTesting({
            fetchRoute: async (wps) => ({
                distanceKm: 100,
                durationMinutes: 185,
                source: 'osrm_live_highway_engine',
                // Deliberately put poor road first to prove ranking chooses expressway
                routes: [
                    analyzeOsrmRouteCandidate(poorRoadRaw, wps, 'osrm_live_highway_engine'),
                    analyzeOsrmRouteCandidate(expresswayRaw, wps, 'osrm_live_highway_engine')
                ]
            }),
            fetchTrip: async () => { throw new Error('Simulated OSRM offline'); }
        });

        const multiRouteRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Agra', lat: 27.1767, lng: 78.0081 }
                ],
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09
            });
        assert(multiRouteRes.status === 200, 'POST /api/routes/calculate returns 200 OK with multi-route analysis');
        const mrData = multiRouteRes.body.data;
        assert(
            mrData.routes.length === 2 &&
            mrData.distanceKm === 130 &&
            mrData.routes[0].isRecommended === true &&
            mrData.routes[0].roadSummary.highwayPercent >= 80 &&
            mrData.routes[1].distanceKm === 100 &&
            mrData.routes[1].roadSummary.roadQualityScore < mrData.routes[0].roadSummary.roadQualityScore,
            `Stage 1 recommends 130 km Expressway (${mrData.routes?.[0]?.roadSummary?.highwayPercent}% highway) over 100 km poor road`
        );
        assert(
            Array.isArray(mrData.geometry) && mrData.geometry.length === 3 && mrData.geometry[0][0] === 28.6139,
            'Stage 1 converts GeoJSON [lng, lat] geometry into Leaflet [lat, lng] coordinates'
        );
        assert(
            typeof mrData.recommendationReason === 'string' && mrData.recommendationReason.includes('+30 km'),
            'Stage 1 returns clear recommendation reason explaining extra distance vs speed & road quality'
        );

        const shortestModeRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Agra', lat: 27.1767, lng: 78.0081 }
                ],
                priorityMode: 'shortest',
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09
            });
        assert(
            shortestModeRes.status === 200 && shortestModeRes.body.data.distanceKm === 100,
            'priorityMode="shortest" ranks the 100 km shortest route first when explicitly requested'
        );

        const badPriorityRes = await request(app)
            .post('/api/routes/calculate')
            .send({
                waypoints: [
                    { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                    { name: 'Agra', lat: 27.1767, lng: 78.0081 }
                ],
                priorityMode: 'teleport'
            });
        assert(badPriorityRes.status === 400, 'POST /api/routes/calculate rejects invalid priorityMode with 400');

        // Stage 2: FASTag toll estimator + saving selected route & routeSummary to MongoDB
        const hwyToll = estimateHighwayToll({ distanceKm: 130, highwayPercent: 85, roadQualityScore: 88 });
        const localToll = estimateHighwayToll({ distanceKm: 100, highwayPercent: 18, roadQualityScore: 34 });
        assert(
            hwyToll.hasTolls === true && hwyToll.estimatedTollCost === 171 && localToll.hasTolls === false && localToll.estimatedTollCost === 0,
            `Stage 2 FASTag toll estimator charges ₹${hwyToll.estimatedTollCost} on 85% highway vs ₹0 on local road`
        );

        const stage2ExpTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: 'Delhi Agra Expressway Choice',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Agra', lat: 27.1767, lng: 78.0081 },
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09,
                priorityMode: 'balanced',
                selectedRouteIndex: 0,
                includeTolls: true
            });
        assert(stage2ExpTripRes.status === 201, 'POST /api/trips saves Route 1 (Expressway) with tolls');
        const expTrip = stage2ExpTripRes.body.trip;
        assert(
            expTrip.distanceKm === 130 &&
            expTrip.estimatedTollCost > 0 &&
            expTrip.includeTolls === true &&
            expTrip.trueTripCost === Math.round((expTrip.totalCost + expTrip.estimatedTollCost) * 100) / 100 &&
            expTrip.routeSummary?.highwayPercent >= 80 &&
            expTrip.routeSummary?.selectedRouteIndex === 0,
            `Stage 2 persisted Expressway routeSummary & trueTripCost (₹${expTrip.trueTripCost} = ₹${expTrip.totalCost} + ₹${expTrip.estimatedTollCost} toll)`
        );

        const stage2AltTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: 'Delhi Agra Shorter Local Choice',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Agra', lat: 27.1767, lng: 78.0081 },
                fuelType: 'cng',
                fuelEfficiency: 25,
                fuelPrice: 75.09,
                priorityMode: 'balanced',
                selectedRouteIndex: 1,
                includeTolls: false
            });
        assert(
            stage2AltTripRes.status === 201 &&
            stage2AltTripRes.body.trip.distanceKm === 100 &&
            stage2AltTripRes.body.trip.estimatedTollCost === 0 &&
            stage2AltTripRes.body.trip.routeSummary?.selectedRouteIndex === 1,
            'Stage 2 server recalculates and saves chosen alternative route (100 km local road, ₹0 toll)'
        );

        // Server-side fuelType filtering, GET /api/trips/stats, and PUT trueTripCost recalculation
        const petrolStatsTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
                title: 'Delhi Agra Petrol Run',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Agra', lat: 27.1767, lng: 78.0081 },
                fuelType: 'petrol',
                fuelEfficiency: 15,
                fuelPrice: 94.72,
                selectedRouteIndex: 0,
                includeTolls: false
            });
        assert(petrolStatsTripRes.status === 201, 'Creates petrol trip for fuelType filter & stats verification');
        const petrolTrip = petrolStatsTripRes.body.trip;

        const cngFilterRes = await request(app)
            .get('/api/trips?fuelType=cng')
            .set('Authorization', `Bearer ${authToken}`);
        assert(
            cngFilterRes.status === 200 &&
            cngFilterRes.body.total === 2 &&
            cngFilterRes.body.trips.every(t => t.fuelType === 'cng'),
            'GET /api/trips?fuelType=cng filters saved trips server-side'
        );

        const invalidFuelFilterRes = await request(app)
            .get('/api/trips?fuelType=rocket')
            .set('Authorization', `Bearer ${authToken}`);
        assert(invalidFuelFilterRes.status === 400, 'GET /api/trips rejects invalid fuelType filter with 400');

        const unauthStatsRes = await request(app).get('/api/trips/stats');
        assert(unauthStatsRes.status === 401, 'GET /api/trips/stats without token returns 401');

        const tripStatsRes = await request(app)
            .get('/api/trips/stats')
            .set('Authorization', `Bearer ${authToken}`);
        const statsBody = tripStatsRes.body.stats;
        assert(
            tripStatsRes.status === 200 &&
            statsBody.totalTrips === 3 &&
            statsBody.totalDistanceKm === 360 &&
            statsBody.totalTollCost === expTrip.estimatedTollCost &&
            statsBody.fuelBreakdown.cng === 2 &&
            statsBody.fuelBreakdown.petrol === 1 &&
            statsBody.totalCngSavings > 0,
            `GET /api/trips/stats aggregates ${statsBody.totalTrips} trips (${statsBody.totalDistanceKm} km, toll ₹${statsBody.totalTollCost})`
        );

        const recalcUpdateRes = await request(app)
            .put(`/api/trips/${expTrip._id}`)
            .set('Authorization', `Bearer ${authToken}`)
            .send({ fuelEfficiency: 20, fuelPrice: 80, includeTolls: true });
        const updatedExpTrip = recalcUpdateRes.body.trip;
        const expectedUpdatedFuelCost = 520; // 130 km / 20 * 80
        const expectedUpdatedTrueCost = expectedUpdatedFuelCost + expTrip.estimatedTollCost;
        assert(
            recalcUpdateRes.status === 200 &&
            updatedExpTrip.totalCost === expectedUpdatedFuelCost &&
            updatedExpTrip.trueTripCost === expectedUpdatedTrueCost,
            `PUT /api/trips/:id recalculates totalCost (₹${updatedExpTrip.totalCost}) and trueTripCost (₹${updatedExpTrip.trueTripCost})`
        );

        await request(app).delete(`/api/trips/${expTrip._id}`).set('Authorization', `Bearer ${authToken}`);
        await request(app).delete(`/api/trips/${stage2AltTripRes.body.trip._id}`).set('Authorization', `Bearer ${authToken}`);
        await request(app).delete(`/api/trips/${petrolTrip._id}`).set('Authorization', `Bearer ${authToken}`);

        setOsrmClientForTesting({
            fetchRoute: async (wps) => calculateFallbackDistance(wps),
            fetchTrip: async () => { throw new Error('Simulated OSRM offline'); }
        });

        // ----------------------------------------------------
        // 13. Disconnected Modes: Dev Fallback Ownership (A3) & Prod 503
        // ----------------------------------------------------
        console.log(`\n${yellow}13. Disconnected Modes (Dev Fallback Ownership & Production 503):${reset}`);
        await mongoose.disconnect();

        // Development fallback mode ownership checks
        const fbUserA = await request(app).post('/api/auth/register').send({
            name: 'Fallback User A',
            email: `fba_${randomSuffix}@routewise.test`,
            password: 'FallbackUserA#2026'
        });
        const fbUserB = await request(app).post('/api/auth/register').send({
            name: 'Fallback User B',
            email: `fbb_${randomSuffix}@routewise.test`,
            password: 'FallbackUserB#2026'
        });
        const fbTripRes = await request(app)
            .post('/api/trips')
            .set('Authorization', `Bearer ${fbUserA.body.token}`)
            .send({
                title: 'Fallback Ownership Trip',
                origin: { name: 'Delhi', lat: 28.6139, lng: 77.209 },
                destination: { name: 'Jaipur', lat: 26.9124, lng: 75.7873 }
            });
        const fbTripId = fbTripRes.body.trip._id;
        const fbCrossPut = await request(app)
            .put(`/api/trips/${fbTripId}`)
            .set('Authorization', `Bearer ${fbUserB.body.token}`)
            .send({ title: 'Hijack' });
        const fbCrossDel = await request(app)
            .delete(`/api/trips/${fbTripId}`)
            .set('Authorization', `Bearer ${fbUserB.body.token}`);
        assert(
            fbCrossPut.status === 403 && fbCrossDel.status === 403,
            'Development fallback mode enforces 403 cross-user PUT and DELETE ownership checks'
        );

        // Production disconnected mode returns 503
        const prevNodeEnv = process.env.NODE_ENV;
        process.env.NODE_ENV = 'production';
        try {
            const prodHealthRes = await request(app).get('/api/health');
            assert(
                prodHealthRes.status === 200 && prodHealthRes.body.database.status.includes('Required in Production'),
                'GET /api/health reports production DB requirement when disconnected'
            );

            const prodTripsRes = await request(app)
                .get('/api/trips')
                .set('Authorization', `Bearer ${fbUserA.body.token}`);
            assert(prodTripsRes.status === 503, 'GET /api/trips returns 503 when MongoDB disconnected in production');

            const prodLoginRes = await request(app)
                .post('/api/auth/login')
                .send({ email: testUser.email, password: testUser.password });
            assert(prodLoginRes.status === 503, 'POST /api/auth/login returns 503 when MongoDB disconnected in production');

            const prodRegisterRes = await request(app)
                .post('/api/auth/register')
                .send(testUser);
            assert(prodRegisterRes.status === 503, 'POST /api/auth/register returns 503 when MongoDB disconnected in production');

            const prodRatesRes = await request(app).get('/api/fuel-rates');
            assert(prodRatesRes.status === 503, 'GET /api/fuel-rates returns 503 when MongoDB disconnected in production');

            const prodFeedbackRes = await request(app)
                .post('/api/feedback')
                .send({
                    name: 'Prod Test',
                    email: 'prod@example.com',
                    topic: 'Bug',
                    subject: 'DB down test',
                    message: 'Should return 503 in production'
                });
            assert(prodFeedbackRes.status === 503, 'POST /api/feedback returns 503 when MongoDB disconnected in production');
        } finally {
            process.env.NODE_ENV = prevNodeEnv;
        }

    } catch (err) {
        console.error(`${red}[Test Runner Exception]${reset}`, err);
        failedCount++;
    } finally {
        setOsrmClientForTesting(null);
        if (mongoose.connection.readyState !== 0) {
            await mongoose.disconnect().catch(() => {});
        }
        if (mongod) {
            await mongod.stop().catch(() => {});
        }
    }

    // Summary
    console.log(`\n${cyan}====================================================${reset}`);
    console.log(`Test Execution Summary:`);
    console.log(`  Passed: ${green}${passedCount}${reset}`);
    console.log(`  Failed: ${failedCount > 0 ? red : green}${failedCount}${reset}`);
    console.log(`  Total:  ${passedCount + failedCount}`);
    console.log(`${cyan}====================================================${reset}\n`);

    if (failedCount > 0) {
        process.exit(1);
    } else {
        process.exit(0);
    }
}

if (require.main === module) {
    runTests();
}

module.exports = { runTests };
