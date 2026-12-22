# MiddleGround

An AI-powered, real-time group meetup fairness optimizer.

Initial demonstration city: **Bengaluru, India** (approximate demo participant locations: Indiranagar, Jayanagar, and Yelahanka).

## Architecture

MiddleGround is organized as an **npm workspaces** monorepo with three cleanly separated packages:

- **`shared/` (`@middleground/shared`)**: Canonical TypeScript types, Bengaluru demo constants, and Zod runtime validation schemas imported by both client and server.
- **`server/` (`@middleground/server`)**: Express + Socket.io backend API with validated environment configuration, request logging, centralized error handling, and `/api/health`.
- **`client/` (`@middleground/client`)**: Next.js (App Router) + React + TypeScript + Tailwind CSS + Lucide icons frontend shell.

## Technology Stack

- **Frontend**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS, Lucide icons
- **Backend**: Node.js, Express 4, TypeScript, Socket.io 4
- **Shared**: TypeScript, Zod 3
- **Testing**: Vitest
- **Tooling**: npm workspaces, ESLint (`eslint-config-next`), Concurrently

## Repository Structure

```text
MiddleGround/
├── client/
│   ├── public/
│   ├── src/
│   │   ├── app/
│   │   │   ├── layout.tsx
│   │   │   ├── page.tsx                 # Landing page
│   │   │   ├── workspace/page.tsx       # Workspace placeholder
│   │   │   └── room/[roomId]/page.tsx   # Redirects to /workspace
│   │   ├── components/
│   │   │   ├── Navbar.tsx
│   │   │   └── WorkspaceCard.tsx
│   │   ├── features/
│   │   │   ├── landing/LandingActions.tsx
│   │   │   └── workspace/
│   │   │       ├── MapPlaceholder.tsx
│   │   │       ├── ParticipantsPlaceholder.tsx
│   │   │       ├── VenuesPlaceholder.tsx
│   │   │       └── MediatorPlaceholder.tsx
│   │   ├── hooks/
│   │   ├── lib/
│   │   ├── styles/globals.css
│   │   └── types/
│   ├── .eslintrc.json
│   ├── next.config.ts
│   ├── package.json
│   └── tsconfig.json
├── server/
│   ├── src/
│   │   ├── config/env.ts                # Zod-validated env config
│   │   ├── controllers/healthController.ts
│   │   ├── fairness/                    # Preserved from initial pre-Batch-1 scaffold
│   │   ├── middleware/
│   │   │   ├── errorHandler.ts
│   │   │   └── requestLogger.ts
│   │   ├── routes/health.ts
│   │   ├── services/
│   │   ├── sockets/index.ts             # Socket.io foundation
│   │   ├── types/
│   │   ├── utils/
│   │   ├── app.ts
│   │   └── index.ts
│   ├── tests/health.test.ts
│   ├── package.json
│   ├── tsconfig.json
│   └── vitest.config.ts
├── shared/
│   ├── src/
│   │   ├── constants/index.ts           # Bengaluru demo city & participants
│   │   ├── schemas/index.ts             # Zod runtime schemas
│   │   ├── types/index.ts               # Canonical domain contracts
│   │   └── index.ts
│   ├── tests/schemas.test.ts
│   ├── package.json
│   └── tsconfig.json
├── .env.example
├── .gitignore
├── package.json
├── package-lock.json
├── tsconfig.base.json
└── README.md
```

## Installation

From inside `MiddleGround/`:

```bash
npm install
```

## Environment Setup

Copy `.env.example` if you want to customize local settings (no API keys are required for Batch 1):

```bash
cp .env.example .env
```

Environment variables:

- `GEMINI_API_KEY`: Server-side only (optional in Batch 1; never expose via `NEXT_PUBLIC_*`)
- `CLIENT_ORIGIN`: Allowed CORS origin(s) for Express & Socket.io (default: `http://localhost:3000`)
- `PORT`: Backend server port (default: `4000`)
- `NODE_ENV`: `development` | `test` | `production`
- `NEXT_PUBLIC_API_URL`: Backend URL used by the frontend (default: `http://localhost:4000`)
- `NEXT_PUBLIC_SOCKET_URL`: Socket.io URL used by the frontend (default: `http://localhost:4000`)

## Development Commands

Run all commands from `MiddleGround/`:

| Command | Description |
| --- | --- |
| `npm run dev` | Build `shared` and run frontend + backend together |
| `npm run dev:client` | Build `shared` and run only the Next.js frontend (`http://localhost:3000`) |
| `npm run dev:server` | Build `shared` and run only the Express + Socket.io backend (`http://localhost:4000`) |
| `npm run build` | Build `shared`, `server`, and `client` in order |
| `npm run test` | Run Vitest suites in `shared` and `server` |
| `npm run lint` | Run ESLint on `client` |
| `npm run typecheck` | Run TypeScript checks across `shared`, `server`, and `client` |

## Current Implementation Status (Batch 1)

### Implemented
- npm workspaces monorepo (`shared`, `client`, `server`) with shared `tsconfig.base.json`
- Canonical shared TypeScript types (`Participant`, `ParsedConstraint`, `Venue`, `TravelTimeResult`, `RankedVenue`, `RoomState`, `HealthResponse`)
- Reusable Zod runtime validation schemas and Bengaluru demo constants
- Express backend with CORS, JSON parsing, request logging, centralized error handling, 404 handler, and `GET /api/health`
- Socket.io initialization on the shared HTTP server (connection & disconnect logging)
- Dark-mode Next.js landing page (`/`) and modular workspace placeholder (`/workspace`)
- Note: `server/src/fairness/` from the initial pre-Batch-1 scaffold is preserved on disk and untouched.

### Planned (Not Yet Implemented)
- **Batch 2**: Production fairness solver integration wired to shared canonical types
- **Real-time rooms**: Live room creation, joining, presence, and veto synchronization over Socket.io
- **Geospatial services**: Nominatim geocoding, Overpass venue discovery, OSRM road travel times
- **Interactive map**: Leaflet map rendering routes, participant origins, and candidate venues
- **AI mediation**: Gemini API structured preference parsing and natural-language explanations
