# MegaVolt React Dashboard
React + Tailwind CSS + Chart.js frontend.
## Run locally
```bash
npm install
npm run dev
```
Set `VITE_API_URL` to the FastAPI base URL if it is not `http://localhost:8000`.
The dashboard calls `GET /health` and `POST /api/simulation/run`.
