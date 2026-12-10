/**
 * RouteWise Backend — Express Application Setup
 * Configures middleware, static file serving, CORS, REST routes,
 * health status, and centralized error handling.
 */

const express = require('express');
const fs = require('fs');
const path = require('path');
const cors = require('cors');
const helmet = require('helmet');
const rateLimit = require('express-rate-limit');
const mongoSanitize = require('express-mongo-sanitize');
const { notFound, errorHandler } = require('./middleware/errorHandler');
const { isDbConnected, isFallbackAllowed } = require('./config/db');

// Route handlers
const authRoutes = require('./routes/authRoutes');
const tripRoutes = require('./routes/tripRoutes');
const fuelRateRoutes = require('./routes/fuelRateRoutes');
const cityRoutes = require('./routes/cityRoutes');
const routeRoutes = require('./routes/routeRoutes');
const feedbackRoutes = require('./routes/feedbackRoutes');
const demoRoutes = require('./routes/demoRoutes');

const app = express();

app.disable('x-powered-by');
app.set('trust proxy', 1);

// 1. Security Headers (Helmet + strict CSP for locally bundled Vite React + OSM tiles)
app.use(helmet({
    crossOriginEmbedderPolicy: false,
    contentSecurityPolicy: {
        directives: {
            defaultSrc: ["'self'"],
            scriptSrc: ["'self'"],
            styleSrc: ["'self'", "'unsafe-inline'", 'https://fonts.googleapis.com'],
            fontSrc: ["'self'", 'data:', 'https://fonts.gstatic.com'],
            imgSrc: ["'self'", 'data:', 'blob:', 'https://*.tile.openstreetmap.org'],
            connectSrc: [
                "'self'",
                'https://router.project-osrm.org',
                'https://vehicle-route-fuel-cost-optimizer.onrender.com',
                'http://localhost:5000',
                'http://127.0.0.1:5000'
            ],
            objectSrc: ["'none'"],
            frameAncestors: ["'self'"]
        }
    }
}));

// 2. Strict CORS Middleware
const configuredOrigins = process.env.CLIENT_URL
    ? process.env.CLIENT_URL.split(',').map(o => o.trim()).filter(Boolean)
    : [];
const devOrigins = ['http://localhost:5000', 'http://127.0.0.1:5000', 'http://localhost:5173', 'http://localhost:3000'];
const allowedOrigins = process.env.NODE_ENV === 'production'
    ? (configuredOrigins.length > 0 ? configuredOrigins : ['https://vehicle-route-fuel-cost-optimizer.onrender.com'])
    : Array.from(new Set([...configuredOrigins, ...devOrigins]));

app.use(cors({
    origin(origin, callback) {
        if (!origin || allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        return callback(null, false);
    },
    credentials: true
}));

// 3. Request Body Parsing & NoSQL Injection Sanitization
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: true, limit: '100kb' }));
app.use(mongoSanitize());

// 4. Rate Limiting
const authLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many authentication attempts. Please try again in 15 minutes.'
    }
});

const routeLimiter = rateLimit({
    windowMs: 60 * 1000,
    max: 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
        success: false,
        message: 'Too many route calculation requests. Please wait a minute and try again.'
    }
});

app.use('/api/auth/login', authLimiter);
app.use('/api/auth/register', authLimiter);
app.use('/api/routes', routeLimiter);

// 5. Static Files Serving
// Keep avatars public; keep trip receipts private behind authenticated /api/trips/:id/attachment
const uploadsDir = path.join(__dirname, 'uploads');
app.use('/uploads/avatars', express.static(path.join(uploadsDir, 'avatars')));
app.use('/uploads/trips', (req, res) => {
    res.status(401).json({
        success: false,
        message: 'Authentication required to access trip attachments.'
    });
});

// Frontend static assets (React Vite production build in FE/dist)
const frontendDir = path.join(__dirname, '..', 'FE', 'dist');
app.use(express.static(frontendDir));

// 4. API Health & System Status Endpoint
app.get('/api/health', (req, res) => {
    res.status(200).json({
        success: true,
        service: 'RouteWise Vehicle Route & Multi-Fuel Cost Optimizer API',
        version: '2.0.0',
        environment: process.env.NODE_ENV || 'development',
        uptimeSeconds: Math.round(process.uptime()),
        database: {
            connected: isDbConnected(),
            provider: 'MongoDB via Mongoose',
            status: isDbConnected()
                ? 'Online'
                : (isFallbackAllowed() ? 'Fallback (In-Memory / Development)' : 'Disconnected (Required in Production)')
        },
        syllabusTopics: [
            'Asynchronous JavaScript (Promises, Async/Await)',
            'Node.js Runtime & V8 Engine Concepts',
            'EventEmitter, Streams, Buffers, File System (fs)',
            'Express REST API & CRUD Operations',
            'JWT Authentication & bcrypt Password Hashing',
            'Mongoose Models, Schema Validation & populate()',
            'Multer Safe File Uploads'
        ]
    });
});

// 5. API Routes Registration
app.use('/api/auth', authRoutes);
app.use('/api/trips', tripRoutes);
app.use('/api/fuel-rates', fuelRateRoutes);
app.use('/api/cities', cityRoutes);
app.use('/api/routes', routeRoutes);
app.use('/api/feedback', feedbackRoutes);
app.use('/api/demo', demoRoutes);

// 6. Serve Frontend index.html for Root and Non-API Single-Page Routing
const frontendIndexPath = path.join(frontendDir, 'index.html');
app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) {
        return next();
    }
    if (!fs.existsSync(frontendIndexPath)) {
        return res.status(503).json({
            success: false,
            message: 'Frontend build (FE/dist) not found. Run npm run build first.'
        });
    }
    res.sendFile(frontendIndexPath);
});

// 7. 404 & Centralized Error Handlers
app.use(notFound);
app.use(errorHandler);

module.exports = app;
