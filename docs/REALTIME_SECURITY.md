# Real-Time Collaboration & Guest Session Security

This document explains the security design and known limitations of MiddleGround's Batch 4 real-time collaboration backend.

## Implemented Safeguards (Batch 4)

### 1. Temporary Guest Sessions
- Session tokens are generated with `crypto.randomBytes(32).toString("base64url")` (256 bits of entropy).
- **Raw tokens are never stored on the server.** Only their SHA-256 hash is stored and compared using `crypto.timingSafeEqual`.
- Tokens are returned once when creating (`POST /api/rooms`) or joining (`POST /api/rooms/join`) a room, and are **never** included in room snapshots, broadcasts, or logs.
- Sessions are **room-scoped** — a token issued for Room A cannot read or mutate Room B (`ROOM_ACCESS_DENIED`).
- Sessions have a configurable TTL (`GUEST_SESSION_TTL_HOURS`, default **12 hours**).
- Expired or explicitly revoked tokens (`room:leave`) are rejected with distinct error codes (`GUEST_SESSION_EXPIRED`, `GUEST_SESSION_REVOKED`).
- **Active Socket.IO expiry & revalidation**:
  - Every authenticated Socket.IO mutation (`room:preference:update`, `room:veto:create`, `room:leave`) and the corresponding room-service mutations revalidate the server-side session record inside the room lock (existence, SHA-256 hash match, revocation, expiry, room existence, participant membership, and matching room/participant IDs).
  - On connection, the server schedules a per-socket expiry timer computed strictly from the server-side `expiresAt` timestamp (chunked safely under Node.js's 32-bit `setTimeout` cap and cleaned up on disconnect/eviction).
  - When a session expires, each active socket for that session receives `room:error` (`GUEST_SESSION_EXPIRED`), is evicted from `room:{roomId}`, and is disconnected so it stops receiving room broadcasts.
  - Explicit `room:leave` revokes the session and immediately evicts/disconnects **all** sockets belonging to that `(roomId, participantId)` before broadcasting the departure.
  - Note: in-process timers rely on the local server clock and single-process memory; multi-instance deployments should enforce expiry in a shared store (e.g. Redis TTL).

### 2. Server-Authoritative Identity & Permissions
- Room IDs, participant IDs, and unpredictable 8-character invite codes are generated exclusively by the server with collision checking.
- Every authenticated HTTP and Socket.IO mutation resolves identity solely from the verified session (`session.participantId`), never from client-supplied fields.
- Request schemas use Zod `.strict()` so unexpected fields (`participantId`, `role`, `organizer`, `version`, etc.) are rejected with `VALIDATION_ERROR`.
- Clients cannot supply venue rankings or travel times as authoritative room state.

### 3. Concurrency & Consistency
- Each room starts at `version: 1` and increments monotonically on every committed mutation.
- Mutations on a room are serialized via a per-room async lock to prevent lost updates.
- Asynchronous geospatial discovery operations capture a `mutationSeq` generation counter; if participants or preferences change while discovery is in flight, the stale result is discarded with `ROOM_VERSION_CONFLICT`.
- Provider failures preserve the previous valid room state.

## Explicit Limitations

### In-Memory Storage
Room state and guest sessions are currently stored in process memory (`Map` instances).

Therefore:
- **Restarting the server loses all rooms and guest sessions.**
- **Multiple server instances do not share room state.**
- **Horizontal scaling is not safe** without shared storage and coordination.
- Reconnection works only while the same server process retains the session.
- Automated room TTL eviction/cleanup is not yet implemented, so long-running processes could accumulate memory over time.

### Guest Session Limitations
- Guest credentials are **bearer tokens**: anyone who obtains a valid token can act as that guest until expiry or revocation.
- There is **no permanent account identity** or account recovery flow.
- Invite codes grant access to a room; they do **not** verify real-world identity.
- Guest sessions are temporary and strictly scoped to a single room.

## Recommendations for Production Hardening

1. Persist rooms, sessions, and veto records in **Redis or a relational database**.
2. Add **distributed locking or optimistic concurrency control** across instances.
3. Add the **Socket.IO Redis adapter** for multi-instance broadcasting.
4. Enforce **rate limiting** on room creation, invite-code joining, and discovery endpoints to prevent abuse.
5. Deploy exclusively over **TLS (HTTPS / WSS)** so bearer tokens and invite codes are encrypted in transit.
6. Implement **background room TTL cleanup** to prevent unbounded memory growth.
7. Integrate a **persistent identity provider** (OAuth / magic link) if long-lived accounts and audit trails are required.
