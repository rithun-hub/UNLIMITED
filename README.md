# UNLIMITED
### Share Without Limits.

UNLIMITED is a cross-platform file-sharing and communication platform designed to make sharing large files between devices simple, private, and seamless.

Unlike traditional sharing platforms, UNLIMITED focuses on transferring massive files without compromising their original quality, while bringing private messaging, QR-based connections, and secure sharing rooms into one place.

---

## ✨ Key Features

### 📁 Large File Sharing
- Designed for transferring very large files.
- Preserve original file quality and content.
- No intentional compression or format conversion.
- Chunk-based transfer architecture.
- Transfer progress tracking.

### 🌐 Global Sharing
- Connect and share files across different locations.
- WebRTC-based peer-to-peer communication.
- Real-time connection signalling.
- STUN/TURN support for network connectivity.

### 📱 Nearby Sharing
- Connect devices through QR-based pairing.
- Discover and connect with available sharing sessions.
- Share files between supported devices.

### 🔒 Private Communication
- Private messaging between users.
- Invite-only sharing rooms.
- Secure room access and membership.
- Share files while communicating.

### 📲 QR Code Connections
- Generate QR codes for device pairing.
- Create sharing invitations.
- Join private rooms through invitations.

### ⚡ Transfer Management
- Monitor file transfer progress.
- Manage incoming and outgoing transfers.
- Track transfer status.
- Designed for reliable large-file transfers.

---

## 🛠️ Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, TypeScript, Vite |
| Backend | Node.js, Express.js |
| Real-time Communication | Socket.IO |
| File Transfer | WebRTC DataChannels |
| Database | PostgreSQL |
| ORM | Prisma |
| Authentication | JWT, secure password hashing |
| Networking | STUN / TURN |
| Package Management | npm Workspaces |

---

## 📂 Project Structure

```text
UNLIMITED/
│
├── client/          # React frontend
│
├── server/          # Node.js backend
│
├── shared/          # Shared types and utilities
│
├── package.json     # Root workspace configuration
├── render.yaml      # Render deployment configuration
├── vercel.json      # Vercel routing configuration
└── README.md
```

---

## 🚀 Getting Started

### Prerequisites

Make sure you have installed:

- Node.js
- npm
- PostgreSQL

### 1. Clone the Repository

```bash
git clone https://github.com/rithun-hub/UNLIMITED.git
```

### 2. Navigate to the Project

```bash
cd UNLIMITED
```

### 3. Install Dependencies

```bash
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the `server` directory.

Configure the following variables:

```env
NODE_ENV=development
PORT=4000

DATABASE_URL=postgresql://USERNAME:PASSWORD@localhost:5432/unlimited

JWT_ACCESS_SECRET=your_access_secret
JWT_REFRESH_SECRET=your_refresh_secret

CLIENT_URL=http://localhost:5173
CORS_ORIGINS=http://localhost:5173

COOKIE_SECURE=false
COOKIE_SAME_SITE=lax

STUN_SERVERS=stun:stun.l.google.com:19302

TURN_URLS=
TURN_USERNAME=
TURN_CREDENTIAL=
```

Configure the frontend environment in `client/.env`:

```env
VITE_API_URL=http://localhost:4000
VITE_SOCKET_URL=http://localhost:4000
```

### 5. Set Up the Database

Generate Prisma Client:

```bash
npm run db:generate
```

Apply database migrations:

```bash
npm run db:migrate
```

### 6. Start the Application

```bash
npm run dev
```

The frontend and backend development servers will start through the root workspace scripts.

---

## 🌍 Deployment

UNLIMITED uses:

- **Frontend:** Vercel
- **Backend:** Render
- **Database:** PostgreSQL

Production deployment requires correctly configured environment variables, database connectivity, CORS settings, and STUN/TURN infrastructure.

---

## 🔐 Security & Privacy

UNLIMITED is designed with privacy and secure communication in mind.

- Password hashing.
- Token-based authentication.
- Protected API routes.
- Private room access controls.
- Secure connection configuration.
- Environment-based secret management.

Never commit `.env` files, passwords, database credentials, or authentication secrets to GitHub.

---

## 🎯 Our Vision

We believe sharing should not be restricted by traditional file-size limitations or unnecessary quality compromises.

UNLIMITED aims to bring file sharing, device connectivity, and private communication together in one seamless experience.

**One platform. Every device. No unnecessary limits.**

---

## 👨‍💻 Developer

Developed by **Rithun**.

GitHub: https://github.com/rithun-hub

---

### UNLIMITED
**Share Without Limits.**
