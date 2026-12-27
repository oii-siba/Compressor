<div align="center">

<!-- Animated Capsule Render Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:FF6D00,50:F4511E,100:9333EA&height=210&section=header&text=Compressor&fontSize=58&fontColor=ffffff&fontAlignY=38&desc=Compress.%20Convert.%20Share.%20Across%20Any%20Device.&descAlignY=60&descSize=18&animation=fadeIn" width="100%" alt="Compressor Banner" />

<p align="center">
  <a href="https://compressor-app-theta.vercel.app">
    <img src="https://img.shields.io/badge/Live%20Demo-compressor--app--theta.vercel.app-F4511E?style=for-the-badge&logo=vercel&logoColor=white" alt="Live Demo" />
  </a>
  <a href="https://github.com/oii-siba/Compressor">
    <img src="https://img.shields.io/github/stars/oii-siba/Compressor?style=for-the-badge&color=FF6D00&logo=github" alt="GitHub Stars" />
  </a>
  <a href="https://github.com/oii-siba/Compressor/commits/main">
    <img src="https://img.shields.io/github/last-commit/oii-siba/Compressor?style=for-the-badge&color=9333EA&logo=git&logoColor=white" alt="Last Commit" />
  </a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 18" />
  <img src="https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white" alt="Vite 6" />
  <img src="https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS" />
  <img src="https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black" alt="Firebase" />
  <img src="https://img.shields.io/badge/MongoDB-Atlas%20M0-47A248?style=flat-square&logo=mongodb&logoColor=white" alt="MongoDB Atlas" />
  <img src="https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white" alt="PWA Ready" />
</p>

**A modern, privacy-focused web platform to compress, convert, and instantly share files across devices — built with React, Vite, Express, Firebase, and MongoDB Atlas.**

[🌐 Launch Live App](https://compressor-app-theta.vercel.app) • [📦 QuickDrop](https://compressor-app-theta.vercel.app/quickdrop) • [🐛 Report Bug](https://github.com/oii-siba/Compressor/issues)

</div>

---

## ✨ Features

### ⚡ File Compression & Conversion
- **Multi-Format Processing:** Compress and convert **Images** (PNG, JPG, WebP, AVIF), **PDFs**, **Videos**, **Documents**, and **ZIP archives** with real-time progress.
- **Browser-First Speed:** Client-side processing powered by Web Workers, `pdf-lib`, `pdfjs-dist`, `jszip`, and `@ffmpeg/ffmpeg`, paired with Express + `sharp` server endpoints where needed.
- **Cloud Import:** Optional Google Drive & Dropbox OAuth import support.

### 📡 QuickDrop — Cross-Device File Transfer
- **Instant Pairing:** Connect laptop, desktop, tablet, and mobile browsers using a **QR code**, **6-digit pairing code**, or **shareable link**.
- **Real-Time Device Detection & Custom Names:** Automatically detects OS & device type (`Windows Laptop`, `MacBook`, `Android Phone`, `iPhone`, `iPad`, `Linux`) and lets users set a custom device name synced live across paired devices.
- **Curved Bird-Flight Transfer Animation:** Synchronized sender and receiver SVG Bézier flight animation displaying live image thumbnails or file-type badges (`PDF`, `ZIP`, etc.) and completion pulses.
- **Sender Confirmation & Safety:** Explicit receiver `Accept / Decline` + sender `Confirm to Send` workflow, optional one-time burn-after-download mode, and automatic **5-minute expiry** cleanup.
- **Serverless-Safe Sequential Uploads:** Uploads up to **10 files** (`4 MB` max per file on Vercel Hobby) sequentially with per-file and overall progress, retry support, and **Download All (ZIP)** bundling.

### 🔐 Firebase Authentication & Multi-Account Switcher
- **Standard Auth Flows:** Email/Password sign-up with email verification, Google Sign-In, Password Reset, and Email/Google account linking.
- **Add Account & Switch Account:** Sign into multiple accounts simultaneously using isolated Firebase App slots (`Auth`, `Firestore`, and `Storage` per account) — switch accounts in one click without re-entering passwords or storing tokens/credentials in `localStorage`.
- **Safe Account Management:** Remove individual accounts from the switcher without deleting cloud files or Firebase accounts, or perform a clean global Sign Out.

### 📊 Dashboard, History & Experience
- **Dashboard & Processing History:** Real-time Firestore operation tracking, search, operation-type & format filters, sorting, and cloud file downloads.
- **Light & Dark Mode:** Crisp, Stripe/Linear-inspired SaaS interface with persistent theme switching across all pages and modals.
- **PWA Ready:** Installable Progressive Web App with offline-ready shell and service worker (`public/sw.js`).

---

## 🛠️ Tech Stack

<div align="center">

<a href="https://skillicons.dev">
  <img src="https://skillicons.dev/icons?i=react,vite,tailwind,nodejs,express,firebase,mongodb,vercel,git,github" alt="Tech Stack Icons" />
</a>

</div>

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 6, React Router 7, Tailwind CSS 3, Lucide Icons, QRCode |
| **Auth & Cloud Data** | Firebase Authentication, Cloud Firestore, Firebase Storage |
| **Backend & Serverless** | Node.js, Express 5, Multer, Sharp, JSZip, Vercel Serverless Functions |
| **Shared Session Store** | MongoDB Atlas (Mongoose) with TTL auto-expiry for QuickDrop |

---

## 📁 Project Structure

```text
compressor/
├── api/                    # Vercel serverless API entrypoints
├── public/                 # Static assets, manifest, and PWA service worker (sw.js)
├── server/
│   ├── config/             # MongoDB connection pooling & store configuration
│   ├── routes/             # Express API routes (auth, files, history, quickdrop, cloud)
│   └── services/           # File processing & QuickDrop MongoDB/local storage
├── src/
│   ├── components/         # Navbar, AccountSwitcherModal, QuickDropDeviceTransfer, etc.
│   ├── config/             # Firebase multi-slot initialization (firebase.js)
│   ├── context/            # AuthContext, SettingsContext, PwaContext
│   ├── pages/              # Home, Compress, Convert, QuickDrop, Dashboard, History, Profile
│   ├── services/           # QuickDrop API client, Firestore history, Cloud Storage
│   └── utils/              # Client-side compression, formatting & prefetch helpers
├── firestore.rules         # Cloud Firestore security rules
├── storage.rules           # Firebase Storage security rules
├── vercel.json             # Vercel rewrites & headers
└── vite.config.js          # Vite build & dev proxy configuration
```

---

## 🚀 Installation & Local Setup

### 1. Clone the Repository
```bash
git clone https://github.com/oii-siba/Compressor.git
cd Compressor
```

### 2. Install Dependencies
```bash
npm install
```

### 3. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your Firebase and server variables:
```bash
cp .env.example .env
```

Key variables:
- `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`
- `MONGODB_URI` *(required in production for shared QuickDrop sessions across serverless instances; local development falls back to local disk when omitted)*

### 4. Run Locally
Start the backend Express server and Vite dev server in separate terminals:
```bash
# Terminal 1 — Backend API
npm run serve

# Terminal 2 — Frontend (Vite)
npm run dev
```

### 5. Build for Production
```bash
npm run build
```

---

## ☁️ Deployment (Vercel)

1. Push your repository to GitHub (`main` branch) and import it in **Vercel**.
2. Add the required Environment Variables in **Vercel Project Settings → Environment Variables**:
   - All `VITE_FIREBASE_*` keys from `.env.example`
   - `MONGODB_URI` (MongoDB Atlas connection string)
   - `APP_URL=https://compressor-app-theta.vercel.app`
3. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can connect.
4. In **Firebase Console → Authentication → Settings → Authorized domains**, ensure your Vercel domain is listed.
5. Deploy — Vercel automatically builds the Vite frontend and routes `/api/*` via [vercel.json](vercel.json).

---

## 👨‍💻 Developer

<div align="center">

Built and maintained by **Siba**

<a href="https://github.com/oii-siba">
  <img src="https://img.shields.io/badge/GitHub-oii--siba-181717?style=for-the-badge&logo=github&logoColor=white" alt="GitHub Profile" />
</a>
<a href="https://compressor-app-theta.vercel.app">
  <img src="https://img.shields.io/badge/Website-Compressor-F4511E?style=for-the-badge&logo=googlechrome&logoColor=white" alt="Compressor Website" />
</a>

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:FF6D00,50:F4511E,100:9333EA&height=110&section=footer" width="100%" alt="Footer Wave" />

</div>
