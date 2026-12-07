# UNLIMITED — Share Without Limits.

A next-generation, production-oriented file-sharing and private communication platform combining nearby device discovery, global WebRTC peer-to-peer transfers, QR invitations, private messaging, and invite-only private rooms.

## Architecture

- **Frontend (`client/`)**: React 19 + TypeScript + Vite, responsive dark/light/system themes, WebRTC DataChannel chunked streaming engine (`256 KB`–`1 MB` chunks with backpressure), IndexedDB local file store, and Service Worker notifications.
- **Backend (`server/`)**: Node.js + Express + TypeScript + Socket.IO + Prisma ORM (PostgreSQL), JWT access/refresh session rotation, optional user-controlled TOTP 2FA, rate limiting, and WebRTC signaling + relay fallback.
- **Shared (`shared/`)**: Shared TypeScript interfaces and transfer/brand constants.

## Local Development

1. Copy `.env.example` to `.env` and configure `DATABASE_URL` (PostgreSQL).
2. Install dependencies:
   ```bash
   npm install
   ```
3. Generate Prisma client and run migrations:
   ```bash
   npm run db:generate
   npm run db:migrate
   ```
4. Start both backend and frontend:
   ```bash
   npm run dev
   ```

## Production Deployment

- **Frontend (Vercel)**: Root directory `client`, build command `npm run build`, output directory `dist`. Set `VITE_API_URL` and `VITE_SOCKET_URL` to your Render backend URL. SPA fallback is configured in `client/vercel.json`.
- **Backend (Render)**: Configured in `render.yaml`. Set `DATABASE_URL` (Managed PostgreSQL), `CLIENT_URL`, `CORS_ORIGINS`, and TURN credentials.
- **TURN Infrastructure**: Direct WebRTC P2P works across many networks via STUN, but symmetric NATs / restrictive firewalls require a TURN server (e.g., self-hosted `coturn`, Metered, or Cloudflare Calls TURN). Configure `TURN_URLS`, `TURN_USERNAME`, and `TURN_CREDENTIAL` in Render. When direct P2P cannot connect, UNLIMITED automatically falls back to Socket.IO memory-streamed relay.
