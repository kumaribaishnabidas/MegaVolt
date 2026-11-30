# MegaVolt frontend
React.js + Tailwind CSS + Chart.js dashboard.

## Local development
1. Start PostgreSQL and the FastAPI backend.
2. From this directory run:
   ```bash
   npm install
   npm run dev
   ```
3. The default API base URL is `http://localhost:8000`. Override it with `VITE_API_URL` when required.

## Screens
- Dashboard: API/database status, fleet count, site capacity, and latest load comparison.
- EV Management: register, list, and remove EVs.
- Load Profile: save building load slots and view Pandas/NumPy summary metrics.
- Simulation: fetch the synthetic API scenario, run OR-Tools, and inspect load curves and per-EV charging results.
