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
- **Batch 1**: npm workspaces monorepo (`shared`, `client`, `server`), shared TypeScript contracts & Zod schemas, Express + Socket.io foundation, dark-mode Next.js landing & workspace shell
- **Batch 2**: Standalone deterministic fairness optimizer (`weighted_normalized`, `minimax`, `regret_lexicographic`), preference evaluator, veto service, `POST /api/fairness/solve`
- **Batch 3**: Nominatim geocoding, Overpass venue discovery, OSRM Table routing, TTL cache with in-flight deduplication, throttling, `POST /api/geospatial/*`
- **Batch 4**: Server-issued temporary guest sessions (SHA-256 hashed tokens, 12h default TTL), invite-code room access, authenticated Socket.IO (`room:state`, `room:participant-joined`, `room:participant-left`, `room:presence`, `room:error`, `room:preference:update`, `room:veto:create`, `room:leave`), `/api/rooms/*` endpoints, versioned authoritative room state with generation-counter stale-result protection. See [docs/REALTIME_SECURITY.md](./docs/REALTIME_SECURITY.md) for limitations.
- **Batch 5–6**: Dark-mode cinematic landing page & workspace, Leaflet interactive map, Compromise Meter, tabbed Venue Details, Toast notifications, 3-client E2E integration tests.
- **Batch 7**: Server-side Gemini AI Mediator (`@google/genai`, `gemini-2.5-flash` default), Zod-validated natural-language preference parsing, advisory veto interpretation, grounded conversational mediation, prompt-injection separation, bounded conversation memory, per-session rate limiting. See [docs/AI_ARCHITECTURE.md](./docs/AI_ARCHITECTURE.md).
- **Batch 8**: Integrated AI preference review-and-confirm UX (`PreferenceEditor`), advisory veto interpretation in `VetoConfirmDialog`, and full verification of the collaborative workspace.

### Three-Person Bengaluru Demo Guide

1. Start both apps from `MiddleGround/` via `npm run dev` (or visit `/workspace?demo=true` for the instant synthetic demo powered by `POST /api/fairness/solve`).
2. For a **live 3-person room**:
   - **Participant A (Indiranagar — `12.977817, 77.639294`)**: Create a room; preference: *"Quiet cafe, budget under ₹500"*.
   - **Participant B (Jayanagar — `12.921687, 77.587821`)**: Join via invite code; preference: *"Vegetarian-friendly, budget under ₹400"*.
   - **Participant C (Yelahanka New Town — `13.09687, 77.58099`)**: Join via invite code; preference: *"Avoid crowded places, prefer max 35 min travel (soft)"*.
3. Click **Discover & Rank Venues** to query live Overpass cafes/restaurants and OSRM driving travel times.
4. Set `GEMINI_API_KEY` in `server/.env` (optional) to enable **Parse with AI**, **Analyze reason with AI**, and conversational **AI Mediator** chat. Without `GEMINI_API_KEY`, all core room, map, discovery, fairness ranking, deterministic preference editing, and veto features remain fully functional.

### Planned (Not Yet Implemented)
- **Production persistence**: Redis/database-backed rooms, rate limiting, and horizontal scaling
- **Full OSRM polyline geometry** on the interactive map
