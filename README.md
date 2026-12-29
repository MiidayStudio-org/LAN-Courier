# CourierStudio (LAN-Courier) 🚀

> **High-Speed Peer-to-Peer LAN File Beaming & Zero-Knowledge Encrypted Secret Vault**

CourierStudio is a zero-install, zero-cloud web application that enables high-speed file, directory, and secret sharing directly between devices on the same local network using WebRTC DataChannels.

---

## 📖 Complete Documentation
For an in-depth architectural breakdown, protocol specifications, security analysis, and step-by-step implementation details, please see:
👉 **[DOCUMENTATION.md](file:///c:/Users/miiday_repo_work/LAN-Courier/DOCUMENTATION.md)**

---

## ⚡ Quick Start

### 1. Start the Backend Signaling Hub
```bash
cd server
go run ./cmd/api
# Or use the Node.js fallback: npm start
```

### 2. Start the Frontend
```bash
cd client
npm install
npm run dev
```

Open `http://localhost:5173` in your browser.

---

## ✨ Features at a Glance
- **Direct P2P Speed**: Streams files directly device-to-device over WebRTC DataChannel (up to 300–800 Mbps on Wi-Fi 6).
- **Zero Cloud Storage**: Payload files never touch a server or third-party cloud.
- **Auto-Discovery**: Subnet hashing (`/24` CIDR) automatically pairs devices on the same Wi-Fi into the `#STUDIO-LAN` mesh.
- **AirDrop-Style Consent**: Recipient must explicitly approve incoming transfers with metadata review.
- **Directory Tree Beams**: Preserves folder hierarchies during drag-and-drop.
- **AES-256-GCM Vault**: End-to-end encrypted notes with PBKDF2 key derivation and zero server-side decryptability.
- **Procedural Web Audio**: 100% code-synthesized harmonic chimes (no MP3/WAV assets).
- **Mobile QR Pairing**: One-scan pairing for phones and tablets.
