# Hotel RM DSS — Web Frontend

Next.js frontend for the Hotel Revenue Management Decision Support System.
It talks to the FastAPI backend in `../hotel-rm-app` (5 models: M1 demand
forecasting, M2 Littlewood group decision, M3 LP allocation, M4 overbooking,
M5 pricing by goal seeking).

## Getting started

1. Start the backend (from the `hotel-rm-app` directory):

   ```bash
   uvicorn api:app --port 8000
   ```

   The backend allows CORS from `http://localhost:3000`, so run the frontend
   dev server on port 3000.

2. Install and run the frontend:

   ```bash
   npm install
   npm run dev
   ```

   Open http://localhost:3000.

The API base URL defaults to `http://localhost:8000`; override it with
`NEXT_PUBLIC_API_BASE_URL` in `.env.local` if needed.

## Pages

| Route      | Purpose                                                                 |
| ---------- | ----------------------------------------------------------------------- |
| `/`        | Revenue overview: KPIs, monthly revenue/ADR, segment mix, occupancy scatter, OLAP drill (year/month/season × segment) |
| `/forecast`| M1 demand forecast: horizon (7–56d), method selector, forecast chart, rolling-backtest comparison |
| `/what-if`  | M2 group accept/reject, M3 offer allocation with bid prices, M4 overbooking limit, M5 required-ADR pricing with tornado sensitivity |
| `/history` | Run log of every model execution with a side-by-side comparison of 2+ selected runs |
| `/olap`    | OLAP explorer on the star schema: roll-up, drill-down, slice and dice |
| `/models`  | Model catalog: the registry's purpose, method, assumptions and limitations per model |

## Stack

- Next.js (App Router, TypeScript, src dir)
- Tailwind CSS v4 + shadcn/ui components (Base UI primitives)
- recharts for visualisation, next-themes for dark/light mode (light by default)
- lucide-react icons, Inter typeface
