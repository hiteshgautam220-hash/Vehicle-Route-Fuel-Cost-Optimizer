# RouteWise — Vehicle Route & Multi-Fuel Cost Optimizer

RouteWise is a full-stack web application for planning multi-stop road journeys across India, optimizing intermediate stop order, and comparing trip fuel economics across **Petrol**, **Diesel**, and **CNG**.

---

## Repository Structure

```text
Vehicle-Route-Fuel-Cost-Optimizer/
├── CE1/                                # Evaluation 1: Vanilla HTML, CSS & JS static project
│   ├── css/
│   ├── data/cities.csv
│   ├── js/
│   ├── index.html
│   └── README.md
├── CE2/                                # Evaluation 2: Hardened Node.js + Express + MongoDB MVC API
│   ├── config/db.js
│   ├── controllers/
│   ├── data/cities.csv
│   ├── middleware/
│   ├── models/
│   ├── routes/
│   ├── services/routeService.js
│   ├── tests/run-tests.js
│   ├── utils/
│   ├── app.js
│   ├── server.js
│   └── package.json
├── FE/                                 # React 19 + Vite Frontend
│   ├── src/
│   │   ├── api/client.js
│   │   ├── components/
│   │   ├── context/
│   │   ├── data/
│   │   ├── styles/
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── index.html
│   ├── package.json
│   └── vite.config.js
├── .github/workflows/ci.yml            # GitHub Actions CI (React build + automated API tests)
├── .env.example                        # Root environment template (placeholders only)
├── .gitignore
├── package.json                        # Root scripts to build FE, start CE2, and run tests
├── RouteWise.postman_collection.json   # Importable Postman API collection
└── README.md
```

- **`CE1/`** — Phase 1 static frontend (HTML5, CSS3, modular JavaScript, Leaflet map, local city dataset).
- **`CE2/`** — Production MVC backend (Express, Mongoose, JWT authentication, bcrypt hashing, Helmet CSP, CORS allowlist, rate limiting, Zod validation, `express-mongo-sanitize`, Multer magic-byte upload checks, private receipt storage, server-side trip cost recalculation, and OSRM/2-opt stop-reordering).
- **`FE/`** — React 19 + Vite client converting the vanilla JS frontend into modular React components with context-based auth/theme/toast state and authenticated receipt previews.

---

## Key Features

- **Multi-Stop Indian Highway Journey Planner**:
  - Keyboard-accessible autocomplete search across 4,200+ Indian cities streamed from `CE2/data/cities.csv` (prioritizing exact and prefix matches).
  - Intermediate via-stop reordering (move stops up/down), Leaflet.js interactive map rendering real OpenStreetMap road polylines across selectable alternative routes.
  - Multi-route road-quality & highway scoring (Expressway / NH share, speed calibration, priority sorting by Best Overall / Fastest / Lowest Real Fuel / Shortest), 2-opt intermediate stop-reordering, and calibrated fallback.
- **Multi-Fuel Economics, Tolls & Trip Reports**:
  - Vehicle class presets (*Hatchback*, *Sedan*, *SUV / MPV*, *2-Wheeler*, *Commercial LCV*), AC/Load efficiency modifiers, and single-tank refuel range alerts.
  - Side-by-side Petrol, Diesel, and CNG cost (`₹`), quantity (`L` / `kg`), CO₂ emissions, and optional Indian FASTag highway toll estimation.
  - Interactive Fuel Cost Simulator with vehicle & city presets and live CO₂ comparison, Daily Commute Savings Calculator, Metro City Fuel Rates matrix, and printable/CSV/copyable **Trip Cost Reports**.
- **User Accounts, Saved Trips & Private Receipts**:
  - Register and sign in using bcrypt-hashed passwords and signed JWT Bearer tokens.
  - Save, edit (title, notes, mileage, fuel price, and toll toggle), filter by fuel type, search, reload, and delete trips in MongoDB with aggregated portfolio stats (`/api/trips/stats`), server-side cost verification, and strict owner authorization (`403 Forbidden` on cross-user access).
  - Upload profile avatars and private trip receipts verified by file magic bytes (`JPEG`, `PNG`, `WebP`, `PDF`).

---

## Quick Start (Local Development)

### Prerequisites
- **Node.js** v18+ (v20+ recommended)
- **npm** v9+
- **MongoDB** (MongoDB Atlas URI or local `mongod`; in `development`, an in-memory fallback with ownership checks is used if MongoDB is offline; `production` strictly requires MongoDB and returns HTTP `503` if disconnected)

### 1. Install Dependencies
```bash
npm install
npm --prefix FE install
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` (never commit `.env` files to Git) and replace placeholders with your own values:
```env
PORT=5000
NODE_ENV=development
MONGODB_URI=mongodb://127.0.0.1:27017/routewise
JWT_SECRET=<replace-with-strong-random-32-plus-char-secret>
JWT_EXPIRE=7d
MAX_FILE_SIZE_MB=2
UPLOAD_DIR=uploads
CLIENT_URL=http://localhost:5000,http://localhost:5173
```

### 3. Run in Development (2 Terminals)
```bash
# Terminal 1: Start Express API (http://localhost:5000)
npm run dev

# Terminal 2: Start Vite React dev server (http://localhost:5173)
npm run dev:client
```

### 4. Production Build & Single-Server Start
```bash
npm run build   # Builds FE/ into FE/dist/
npm start       # Serves FE/dist/ and CE2 API on http://localhost:5000
```

---

## REST API Overview (`CE2/`)

| Area | Endpoints | Access |
| :--- | :--- | :--- |
| **Health** | `GET /api/health` | Public |
| **Auth & Profile** | `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`, `PUT /api/auth/profile`, `POST /api/auth/avatar` | Public (`register`/`login`/`logout`) / Bearer JWT |
| **Trips CRUD & Receipts** | `GET /api/trips` (supports `q`, `fuelType`, `page`, `limit`), `GET /api/trips/stats`, `POST /api/trips`, `GET /api/trips/:id`, `PUT /api/trips/:id`, `DELETE /api/trips/:id`, `POST /api/trips/:id/attachment`, `GET /api/trips/:id/attachment` | Bearer JWT (Owner-only) |
| **Route Calculation** | `POST /api/routes/calculate` | Public |
| **City Fuel Rates** | `GET /api/fuel-rates`, `GET /api/fuel-rates/:city`, `POST /api/fuel-rates` | Public (`GET`) / Admin & Fleet (`POST`) |
| **Cities GIS** | `GET /api/cities`, `GET /api/cities/stats` | Public |
| **Feedback** | `POST /api/feedback`, `GET /api/feedback` | Public (`POST`) / Admin (`GET`) |

---

## Testing & Verification

Run the automated backend integration & security test suite (uses `mongodb-memory-server`, Supertest, mocked OSRM tests, upload magic-byte checks, ownership checks, and production `503` checks):

```bash
npm test
```

You can also import [RouteWise.postman_collection.json](RouteWise.postman_collection.json) into Postman and point `baseUrl` to `http://localhost:5000` or your deployed Render URL.
