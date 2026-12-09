# CE1 — First Continuous Evaluation (HTML, CSS, JavaScript + Storage API)

This folder preserves the initial RouteWise web implementation:
- `frontend/`: Vanilla HTML5, CSS3, and modular JavaScript (`index.html`, `css/`, `js/`, `data/cities.csv`).
- `backend/`: Express + Mongoose REST API used for user accounts, trips, city rates, and feedback storage.

## Running CE1 Locally
1. Create a `.env` file with `MONGODB_URI` and a `JWT_SECRET` (minimum 32 characters).
2. From `CE1/backend`, install dependencies and start the server:
   ```bash
   npm install
   node server.js
   ```
3. Open `http://localhost:5000`.
