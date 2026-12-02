# Hotel RM DSS — Web Frontend

Next.js frontend for the Hotel Revenue Management Decision Support System.
It talks to the FastAPI backend in `../hotel-rm-app` (five models: demand
forecasting, group decision, allocation, overbooking, and pricing by goal
seeking).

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
| `/`        | Revenue overview: KPIs with a period selector, monthly revenue/ADR, segment mix, daily occupancy by year, weekday pattern, month-of-year scorecard, group share and booking lead time |
| `/forecast`| Demand forecast: forecast length (1–56 nights), method selector, forecast chart, rolling-backtest comparison |
| `/what-if`  | Four what-if tasks: group accept/reject, offer allocation with minimum rates, overbooking limit, and required-ADR pricing with sensitivity |
| `/history` | Run log of every model execution with a side-by-side comparison of 2+ selected runs |
| `/olap`    | Explore: roll-up, drill-down, slice and dice on the revenue star schema |
| `/models`  | Model catalog: the registry's purpose, method, assumptions and limitations per model |

## Stack

- Next.js (App Router, TypeScript, src dir)
- Tailwind CSS v4 + shadcn/ui components (Base UI primitives)
- recharts for visualisation, next-themes for dark/light mode (light by default)
- lucide-react icons, Inter typeface
