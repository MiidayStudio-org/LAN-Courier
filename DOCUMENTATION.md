# CourierStudio (LAN-Courier) — Comprehensive Technical Documentation & Project Overview

> **Zero-Cloud, High-Speed Peer-to-Peer File Beam Engine & End-to-End Encrypted Secret Vault**

---

## 1. Executive Summary

**CourierStudio** (internal project name: `LAN-Courier`) is a zero-installation, browser-native peer-to-peer (P2P) file transfer and encrypted communication system designed for devices on the same Local Area Network (Wi-Fi or Ethernet).

### The Problem
Transferring high-resolution video clips, camera dumps, software archives, or confidential passwords between mixed operating systems (e.g., iPhone to Windows PC, Mac to Android, or Linux to iPad) is notoriously cumbersome. Standard consumer workarounds rely on cloud intermediaries (Google Drive, Slack self-messages, WhatsApp Web, or email attachments). These services:
- Waste external internet bandwidth and throttle speeds to cloud upload caps.
- Expose sensitive production files to third-party servers.
- Introduce artificial file size restrictions and round-trip cloud latency.

### The Solution
CourierStudio leverages direct **WebRTC DataChannels (SCTP over UDP)** coordinated by a lightweight **Go WebSocket signaling hub**. Devices discover each other automatically through local subnet CIDR hashing, negotiate a peer-to-peer data channel within milliseconds, and stream files directly between browsers at native LAN/Wi-Fi speeds (typically 300–800+ Mbps on modern 802.11ax/Wi-Fi 6 networks). Payload bytes **never touch a central server or cloud storage**.

---

## 2. Key Features Implemented

| Category | Feature | Implementation Detail |
| :--- | :--- | :--- |
| **Discovery** | **Zero-Config Subnet Mesh** | Automatically hashes the client's `/24` (IPv4) or `/64` (IPv6) subnet mask to pair devices on the same Wi-Fi into the `#STUDIO-LAN` room. |
| **Discovery** | **Custom PIN Rooms** | Manual 6-character room codes for segmented networks, studio stages, or cross-VLAN isolation. |
| **Discovery** | **QR Code Mobile Pairing** | Generates real-time QR codes of the local host IP/URL for one-click mobile device onboarding. |
| **Transfers** | **AirDrop-Style Consent** | Non-intrusive modal prompt displaying sender name, file names, batch count, and total byte size prior to transmission. |
| **Transfers** | **64 KB Chunk Streaming** | High-performance binary streaming using `ArrayBuffer` slices over WebRTC `RTCDataChannel`. |
| **Transfers** | **Backpressure Flow Control** | Active throttling when `bufferedAmount > 8 MB` until the channel signals `bufferedamountlow (< 2 MB)` to eliminate memory leaks on multi-gigabyte transfers. |
| **Transfers** | **Directory Tree Traversal** | Recursive scanning of dropped folders via `FileSystemDirectoryEntry` / `webkitGetAsEntry`, preserving relative paths. |
| **Transfers** | **Auto-Save & Receiver Drawer** | Programmatic browser download trigger with a fallback "Received Files" sliding drawer. |
| **Security** | **AES-256-GCM Secret Vault** | Client-side Web Crypto API encryption using PBKDF2 (100,000 SHA-256 iterations) with 12-byte IV and 16-byte salt. Zero server-side decryptability. |
| **Audio** | **Harmonic Audio Synthesizer** | 100% Web Audio API procedural oscillator chimes (C Major 9 chord on connect, harp arpeggio on start, celestial F# Maj7 on completion) with zero audio assets. |
| **Metrics** | **Transfer Audit Ledger** | Real-time session ledger with speed (MB/s), duration, and status, with optional asynchronous push to Neon PostgreSQL. |
| **Deployment** | **Edge & Cloud Native** | Cloudflare Workers static asset hosting with SPA routing + Render Go backend orchestration. |

---

## 3. High-Level System Architecture

```mermaid
flowchart TD
    subgraph LAN_Subnet["Local Network (Wi-Fi / Ethernet Subnet)"]
        subgraph Browser_A["Sender Node (e.g. MacBook Pro M3)"]
            UI_A["Editorial Canvas & Staging Bay"]
            RTC_A["WebRTC RTCDataChannel"]
            Crypto_A["Web Crypto AES-256-GCM"]
            Audio_A["Web Audio Synthesizer"]
        end

        subgraph Browser_B["Receiver Node (e.g. iPhone / PC)"]
            UI_B["Radar View & Consent Modal"]
            RTC_B["WebRTC RTCDataChannel"]
            Drawer_B["Auto-Save & Received Files Drawer"]
        end

        RTC_A <== "Direct P2P Binary Stream (64KB Chunks @ 300-800 Mbps)" ==> RTC_B
    end

    subgraph Infrastructure["Signaling & Persistence Infrastructure"]
        WS_Hub["Go WebSocket Hub (gorilla/websocket)<br/>Port 8080 / Render"]
        Worker["Cloudflare Worker<br/>Vite SPA Static Assets"]
        NeonDB[("Neon Serverless PostgreSQL<br/>Transfer Metrics & Rooms")]
    end

    Browser_A -- "1. Subnet Hash Handshake (/ws)" --> WS_Hub
    Browser_B -- "1. Subnet Hash Handshake (/ws)" --> WS_Hub
    WS_Hub -- "2. SDP Offer/Answer & ICE Candidates" --> Browser_A
    WS_Hub -- "2. SDP Offer/Answer & ICE Candidates" --> Browser_B
    WS_Hub -. "Optional Audit Logging" .-> NeonDB
    Browser_A -. "Metrics POST /api/transfers" .-> WS_Hub
    Worker -- "Serves Web Client" --> Browser_A
    Worker -- "Serves Web Client" --> Browser_B
```

---

## 4. Subsystem Deep Dive

### 4.1. Automatic Subnet Discovery & Signaling Engine (`server/`)
- **Language**: Go 1.22 (`github.com/miidaystudio/lan-courier/server`)
- **Key Modules**:
  - `server/cmd/api/main.go` & `server/cmd/server/main.go`: HTTP server, WebSocket upgrader (`gorilla/websocket`), CORS filters, and REST endpoints.
  - `server/internal/subnet/subnet.go`: Extract real client IP (inspecting `X-Real-IP`, `X-Forwarded-For`, or `RemoteAddr`), resolves private LAN interfaces (`192.168.x.x`, `10.x.x.x`, `172.16-31.x.x`), and computes CIDR masks (`/24` for IPv4, `/64` for IPv6) hashed with SHA-256 (`lan-courier-subnet:<cidr>`).
  - `server/internal/websocket/hub.go`: Thread-safe, in-memory room hub (eliminating external Redis dependencies). Broadcasts `peer-list` updates, manages room switching, and routes signaling envelopes (`offer`, `answer`, `candidate`, `consent-request`, `consent-response`).
  - `server/internal/websocket/client.go`: WebSocket pump managing ping/pong heartbeats (30-second deadlines), connection termination, and message buffer limits (512 KB).
  - `server/server.mjs`: Lightweight standalone Node.js fallback server implementing the identical protocol for environments without Go installed.

#### REST Endpoints
- `GET /ping`: Plaintext `pong` response used by mobile devices to verify network reachability.
- `GET /api/health`: JSON health check returning active engine status, default room, and UTC timestamp.
- `POST /api/transfers`: Asynchronously accepts non-sensitive transfer audit records (`file_name`, `file_size_bytes`, `mime_type`, `sender_device`, `receiver_device`, `duration_ms`, `status`).

---

### 4.2. WebRTC Data Channel Engine (`client/src/hooks/useWebRTC.ts`)
The WebRTC communication layer orchestrates the complete P2P lifecycle:
1. **Dynamic Signaling Handshake**: Connects to the signaling server with fallback resolution (`VITE_WS_URL` $\rightarrow$ direct port 8080 $\rightarrow$ relative `/ws` proxy).
2. **Interactive Consent Negotiation**: When sending files, a `consent-request` envelope is dispatched. The recipient sees a modal with metadata and accepts or declines before any data channel buffer is filled.
3. **DataChannel Initialization**: An ordered `RTCDataChannel` is created (`file-transfer`) with `binaryType = 'arraybuffer'`.
4. **Binary Slicing & Backpressure Management**:
   ```typescript
   // 64 KB binary chunking
   const CHUNK_SIZE = 64 * 1024;
   // Backpressure thresholds
   const MAX_BUFFERED_AMOUNT = 8 * 1024 * 1024;   // 8 MB
   const LOW_BUFFERED_THRESHOLD = 2 * 1024 * 1024; // 2 MB
   ```
   If `channel.bufferedAmount` exceeds 8 MB, the transmission loop yields using an event listener for `bufferedamountlow` to avoid choking the browser process.
5. **Metadata Preservation**: Initial control packet sends JSON metadata (filename, relative folder path, exact MIME type, file size). Upon completion, a `{ type: 'done' }` control message triggers assembly.
6. **Byte Assembly & Automatic Download**: The receiver concatenates incoming `ArrayBuffer` slices into a `Blob` typed to the source MIME format, generates a revocable object URL, and triggers an automated programmatic click.

---

### 4.3. Client-Side Cryptographic Vault (`client/src/utils/crypto.ts`)
For sensitive notes, passwords, and API keys, CourierStudio provides end-to-end encryption with zero server exposure:
- **Cipher**: AES-256-GCM (Galois/Counter Mode).
- **Key Derivation**: PBKDF2 with 100,000 iterations of SHA-256.
- **Parameters**: 16-byte cryptographically secure random salt, 12-byte initialization vector (IV).
- **Data Structure**:
  ```typescript
  export interface EncryptedPayload {
    ciphertext: string; // Base64
    iv: string;         // Base64
    salt: string;       // Base64
  }
  ```
- **Security Guarantee**: Unencrypted passphrases and plaintext never traverse the network. Even the signaling server only routes ciphertext envelopes.

---

### 4.4. Procedural Web Audio Engine (`client/src/lib/audio.ts`)
To eliminate external MP3/WAV asset dependencies, all application chimes are synthesized in real-time via the browser's native `AudioContext`:
- **Peer Connect Chime**: C Major 9 chord ($C_4, E_4, G_4, D_5$) synthesized with sine waves and gentle exponential decay.
- **Transfer Start Chime**: Ascending triangle wave harp arpeggio ($A_4, C^\#_5, E_5$).
- **Transfer Complete Chime**: Celestial F# Maj7 bell chime ($D_5, F^\#_5, A_5, D_6$) with smooth gain envelope.
- **Secret Note Chime**: Soft dual-frequency tone confirming encrypted transmission.

---

### 4.5. User Interface & Experience (`client/src/`)
Designed with a clean, editorial studio visual hierarchy:
- **Concentric Radar Canvas**: Animated CSS radar rings representing the local Wi-Fi space, with the user's device node at the center.
- **Peer Cards**: Dynamic avatar initials, status indicators, device icons (desktop, smartphone, tablet), and local IP badges.
- **Staging Bay**: Drag-and-drop bay allowing users to stage multiple files or whole folder structures before selecting a target peer.
- **Real-Time HUD**: Floating transfer progress bar with real-time transfer speed (MB/s), percentage, and estimated time remaining.
- **Transfer Ledger**: Tabular session history of all completed and rejected file transfers with instant search and clear actions.
- **Responsive Layout**: Full support for touch interactions on iOS Safari, Android Chrome, and desktop environments.

---

## 5. Repository File Map

```text
LAN-Courier/
├── client/                               # Frontend Single Page Application
│   ├── public/
│   │   ├── favicon.svg                   # Vector brand favicon
│   │   └── logo.svg                      # CourierStudio studio emblem
│   ├── src/
│   │   ├── components/
│   │   │   ├── ClipboardBeam.tsx         # Instant text/clipboard beam modal
│   │   │   ├── PeerCard.tsx              # Discovered peer avatar card
│   │   │   ├── QRCodeModal.tsx           # QR Code pairing modal for mobile devices
│   │   │   ├── ReceivedFilesDrawer.tsx   # Slide-out drawer for downloaded files
│   │   │   ├── RoomCodeSwitcher.tsx      # 6-digit room PIN switcher & reset
│   │   │   ├── SecretBeamModal.tsx       # AES-256 encrypted secret vault UI
│   │   │   ├── TransferHUD.tsx           # Active streaming speed & progress HUD
│   │   │   ├── TransferLedger.tsx        # Session transfer history table
│   │   │   ├── TransferModal.tsx         # AirDrop consent prompt modal
│   │   │   └── TransferProgress.tsx      # Individual transfer gauge component
│   │   ├── hooks/
│   │   │   └── useWebRTC.ts              # Core WebRTC, signaling, & state hook
│   │   ├── lib/
│   │   │   └── audio.ts                  # Web Audio synthesizer chime engine
│   │   ├── types/
│   │   │   └── index.ts                  # TypeScript interfaces and signatures
│   │   ├── utils/
│   │   │   ├── audio.ts                  # Audio utility exports
│   │   │   ├── crypto.ts                 # Web Crypto AES-256-GCM implementation
│   │   │   ├── fileTree.ts               # Recursive directory traversal parser
│   │   │   └── names.ts                  # Device identity and color themes
│   │   ├── App.tsx                       # Main application layout and canvas
│   │   ├── index.css                     # Tailwind directives and radar keyframes
│   │   ├── main.tsx                      # React root entry
│   │   └── vite-env.d.ts                 # Vite environment definitions
│   ├── .env                              # Default frontend environment
│   ├── .env.production                   # Production environment overrides
│   ├── index.html                        # Application HTML shell
│   ├── package.json                      # React, Vite, Lucide, Tailwind config
│   ├── tailwind.config.js                # Editorial color palette and shadows
│   ├── tsconfig.json                     # TypeScript compiler configuration
│   └── vite.config.ts                    # Vite build configuration
│
├── server/                               # Backend Signaling Services
│   ├── cmd/
│   │   ├── api/main.go                   # Primary Go WebSocket signaling server
│   │   └── server/main.go                # Alternative standalone Go entry
│   ├── internal/
│   │   ├── db/db.go                      # Neon PostgreSQL pgxpool connection & schema
│   │   ├── subnet/subnet.go              # IP extraction & SHA-256 CIDR hashing
│   │   └── websocket/
│   │       ├── client.go                 # Client connection pump & envelope decoding
│   │       └── hub.go                    # In-memory thread-safe room registry
│   ├── go.mod                            # Go module definition
│   ├── go.sum                            # Dependency checksums
│   ├── package.json                      # Node fallback dependencies (ws)
│   ├── server.mjs                        # Zero-dependency Node.js fallback server
│   └── .env.example                      # Backend environment variable template
│
├── worker/
│   └── index.ts                          # Cloudflare Worker static assets fetcher
│
├── schema.sql                            # PostgreSQL DDL for Neon serverless database
├── render.yaml                           # Render cloud deployment blueprint
├── wrangler.toml                         # Cloudflare Workers configuration
└── LAN_Courier_Project_Specification.docx# Original product specification
```

---

## 6. Database Schema (`schema.sql`)

When configured with a `DATABASE_URL` pointing to **Neon Serverless PostgreSQL**, the server records room activity and non-sensitive transfer audit metrics:

```sql
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Virtual LAN Rooms
CREATE TABLE IF NOT EXISTS rooms (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code VARCHAR(64) NOT NULL UNIQUE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    last_active TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rooms_room_code ON rooms(room_code);

-- Transfer Audit Ledger (Metadata Only — No payload bytes stored)
CREATE TABLE IF NOT EXISTS transfer_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    room_code VARCHAR(64) NOT NULL,
    file_name TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    mime_type VARCHAR(120),
    sender_device TEXT NOT NULL,
    receiver_device TEXT NOT NULL,
    duration_ms INT NOT NULL,
    status VARCHAR(30) DEFAULT 'COMPLETED',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_transfer_logs_created_at ON transfer_logs(created_at DESC);
CREATE INDEX IF NOT EXISTS idx_transfer_logs_room_code ON transfer_logs(room_code);
```

---

## 7. How to Run Locally

### Prerequisites
- Node.js 18+ and npm
- Go 1.22+ *(optional if using the Node fallback server)*

### 1. Start the Signaling Hub
#### Option A: Native Go Hub (Recommended)
```bash
cd server
go run ./cmd/api
# Listening on http://0.0.0.0:8080 (WebSocket endpoint at ws://0.0.0.0:8080/ws)
```

#### Option B: Portable Node.js Fallback
```bash
cd server
npm install
npm start
# Listening on http://0.0.0.0:5000
```

### 2. Start the Frontend Client
```bash
cd client
npm install
npm run dev
# Vite dev server running at http://localhost:5173
```

### 3. Cross-Device Testing on Local Wi-Fi
1. Ensure your computer and phone are connected to the same Wi-Fi router.
2. Check your computer's local IP address (e.g., `192.168.1.50`).
3. Click the **Pair Phone** button in the header to display the QR code, or navigate to `http://<YOUR_LAN_IP>:5173` on mobile.
4. Both devices will appear in each other's radar view. Drop or select a file to beam.
5. Alternatively, click **Simulate Peer** in the header to test transfers within a single browser tab.

---

## 8. Production Deployment

### Frontend (Cloudflare Workers)
The client compiles to a static bundle distributed via Cloudflare Workers Static Assets binding:
```bash
cd client
npm run build
cd ..
npx wrangler deploy
```

### Backend (Render Web Service)
Configured via `render.yaml`:
```yaml
services:
  - type: web
    name: courier-studio-api
    runtime: go
    rootDir: server
    buildCommand: go build -o bin/api ./cmd/api
    startCommand: ./bin/api
    envVars:
      - key: PORT
        value: 8080
      - key: DATABASE_URL
        sync: false
```

---

## 9. Summary of Completed Milestones

- [x] **Lightweight Go WebSocket Hub** with thread-safe room registry and sub-millisecond dispatch.
- [x] **Automatic Subnet Hashing** (`/24` IPv4 and `/64` IPv6) for zero-configuration neighbor pairing.
- [x] **WebRTC RTCDataChannel Pipeline** with 64 KB binary chunking and 8 MB backpressure flow control.
- [x] **AirDrop-Style Transfer Consent** modal preventing unwanted file pushes.
- [x] **Folder Drag-and-Drop** with recursive entry resolution preserving folder trees.
- [x] **AES-256-GCM Secret Vault** with PBKDF2 key derivation for confidential text/passphrase sharing.
- [x] **Harmonic Web Audio Synthesizer** generating major chords and bell arpeggios procedurally.
- [x] **QR Code Modal** for mobile pairing.
- [x] **Transfer Audit Ledger** with local session caching and optional PostgreSQL persistence.
- [x] **Portable Node.js Fallback Server** for zero-Go environments.
- [x] **Multi-Cloud Deployment Configurations** for Cloudflare Workers and Render.
