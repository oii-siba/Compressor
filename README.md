<div align="center">

<!-- Animated Capsule Render Header -->
<img src="https://capsule-render.vercel.app/api?type=waving&color=0:FF6D00,50:F4511E,100:9333EA&height=190&section=header&text=Compressor&fontSize=56&fontColor=ffffff&fontAlignY=38&desc=Compress.%20Convert.%20Share.%20Across%20Any%20Device.&descAlignY=62&descSize=17&animation=fadeIn" width="100%" alt="Compressor Banner" />

<br />

<!-- Original Compressor Logo -->
<img src="public/icon-192x192.png" width="84" height="84" alt="Compressor Logo" />

# Compressor

**Free Online File Compressor, Format Converter & Cross-Device QuickDrop Platform**

[![Live Website](https://img.shields.io/badge/Live%20Website-Compressor-F4511E?style=for-the-badge&logo=vercel&logoColor=white)](https://compressor-app-theta.vercel.app/)
[![GitHub Repository](https://img.shields.io/badge/GitHub-oii--siba%2FCompressor-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/oii-siba/Compressor)

![React 18](https://img.shields.io/badge/React-18-61DAFB?style=flat-square&logo=react&logoColor=black)
![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS 3](https://img.shields.io/badge/Tailwind%20CSS-3-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-Auth%20%26%20Firestore-FFCA28?style=flat-square&logo=firebase&logoColor=black)
![MongoDB Atlas](https://img.shields.io/badge/MongoDB-Atlas%20M0-47A248?style=flat-square&logo=mongodb&logoColor=white)
![PWA Ready](https://img.shields.io/badge/PWA-Ready-5A0FC8?style=flat-square&logo=pwa&logoColor=white)
[![Last Commit](https://img.shields.io/github/last-commit/oii-siba/Compressor?style=flat-square&color=F4511E)](https://github.com/oii-siba/Compressor/commits/main)

</div>

---

## 📖 About the Project

**Compressor** is a fast, privacy-focused SaaS web application built for compressing, converting, and sharing files effortlessly across devices. Most compression and conversion workflows run **100% client-side in your browser** so your files stay private on your device, while **QuickDrop** enables instant cross-device transfers using QR codes or 6-digit pairing codes.

<div align="center">
  <img src="docs/screenshots/compressor.png" width="92%" alt="Compressor Main Homepage Interface" />
  <p><em>Main Homepage &amp; Client-Side File Compression Workspace</em></p>
</div>

---

## ✨ Feature Showcase

### 🎛️ Compression Options & File Format Converter
Fine-tune compression presets (**Low**, **Medium**, **High**), output quality, max width, output format, and metadata preservation — or switch to the **Converter** to transform **JPG, PNG, WebP, AVIF, PDF, and DOCX** files locally in your browser.

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/compress-options.png" alt="Compression Options Panel" />
      <br />
      <sub><strong>Compression Options</strong> — Presets, quality slider, resize &amp; metadata controls</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/converter.png" alt="File Format Converter Interface" />
      <br />
      <sub><strong>Format Converter</strong> — Image, PDF &amp; Document conversion in-browser</sub>
    </td>
  </tr>
</table>

---

### 📡 QuickDrop — Cross-Device File Transfer
Transfer files between your laptop, desktop, tablet, and phone without cables using a **QR code**, **6-digit pairing code**, or **shareable link**.

- **Real-Time Device Detection & Custom Names:** Automatically detects OS & device type (`Windows Laptop`, `MacBook`, `Android Phone`, `iPhone`, `iPad`, `Linux`) and syncs custom device names live between sender and receiver.
- **Curved Bird-Flight Transfer Animation:** Synchronized SVG Bézier dotted flight path with live image thumbnails or file-type badges (`PDF`, `ZIP`, etc.) and arrival pulse animations.
- **Safe Confirmation & Expiry:** Receiver `Accept / Decline` + sender `Confirm to Send`, sequential 4 MB per-file uploads on Vercel + MongoDB Atlas shared sessions, optional one-time burn-after-download mode, **Download All (ZIP)**, and **5-minute auto-expiry**.

<div align="center">
  <img src="docs/screenshots/quickdrop.png" width="92%" alt="QuickDrop Cross-Device File Transfer Interface" />
  <p><em>QuickDrop — Real-Time Device Detection, Custom Device Name &amp; Two-Column Transfer Workspace</em></p>
</div>

---

### 🌙 Dark Mode & 🔐 Authentication
Seamless **Light & Dark Mode** across every page and modal, paired with **Firebase Authentication** (Email/Password with verification, Google Sign-In, Password Reset, and Email/Google account linking).

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/dark-mode.png" alt="Compressor Dark Mode Interface" />
      <br />
      <sub><strong>Dark Mode</strong> — Consistent slate surfaces with orange-purple accents</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/login.png" alt="Compressor Authentication Interface" />
      <br />
      <sub><strong>Authentication</strong> — Email/Password &amp; Google Sign-In with Firebase</sub>
    </td>
  </tr>
</table>

---

## 📊 Dashboard, File History & Multi-Account Management

- **Dashboard & Processing History:** Real-time Firestore statistics, smart file-type folders, operation-type & format filters, filename search, sorting, and Firebase Storage downloads for authenticated users.
- **Add Account & Switch Account:** Sign into multiple accounts simultaneously using isolated Firebase App slots (`Auth`, `Firestore`, and `Storage` per account) without storing passwords or tokens in `localStorage`, and switch accounts in one click from the profile menu.
- **Progressive Web App (PWA):** Installable on desktop and mobile with offline fallback (`public/offline.html`) and service worker (`public/sw.js`).

<div align="center">
  <img src="docs/screenshots/dashboard.png" width="92%" alt="Compressor User Dashboard" />
  <p><em>User Dashboard — Real-time Firestore statistics, smart file folders &amp; cloud files</em></p>
</div>

<table>
  <tr>
    <td width="50%" align="center">
      <img src="docs/screenshots/history.png" alt="Processing History Page" />
      <br />
      <sub><strong>File History</strong> — Filter by operation, format, search &amp; sort</sub>
    </td>
    <td width="50%" align="center">
      <img src="docs/screenshots/account-switcher.png" alt="Add Account & Switch Account Modal" />
      <br />
      <sub><strong>Multi-Account Switcher</strong> — Add &amp; switch isolated Firebase accounts</sub>
    </td>
  </tr>
</table>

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
| **Browser Engines** | Web Workers, `pdf-lib`, `pdfjs-dist`, `jszip`, `@ffmpeg/ffmpeg`, `tesseract.js` |
| **Auth & Cloud Data** | Firebase Authentication (multi-slot), Cloud Firestore, Firebase Storage |
| **Backend & Serverless** | Node.js, Express 5, Multer, Sharp, JSZip, Vercel Serverless Functions |
| **Shared Session Store** | MongoDB Atlas (Mongoose) with TTL auto-expiry for QuickDrop |

---

## 🏗️ Architecture Overview

- **Client-Side Processing:** Images, PDFs, ZIPs, and videos are processed directly in the browser using Web Workers and WASM/Canvas APIs, avoiding unnecessary server uploads.
- **Multi-Slot Firebase Isolation:** `src/config/firebase.js` manages independent named `FirebaseApp` slots (`default` + `acct_*`) with live ES module bindings (`auth`, `db`, `storage`) so switching accounts isolates user sessions and Firestore/Storage access cleanly.
- **QuickDrop Serverless Coordination:** `server/routes/quickdrop.js` and `server/services/quickdropStore.js` coordinate pairing, device metadata, sequential per-file uploads, and 5-minute TTL cleanup in MongoDB Atlas.

---

## 📁 Project Structure

```text
compressor/
├── api/                    # Vercel serverless API entrypoints
├── docs/
│   └── screenshots/        # Real website screenshots used in README
├── public/                 # App icons, logo (icon-192x192.png), manifest & sw.js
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
Copy `.env.example` to `.env` and fill in your Firebase and server values:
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
2. Add the required Environment Variables in **Vercel Project Settings → Environment Variables** (`VITE_FIREBASE_*`, `MONGODB_URI`, `APP_URL`).
3. In **MongoDB Atlas → Network Access**, allow `0.0.0.0/0` so Vercel serverless functions can connect.
4. In **Firebase Console → Authentication → Settings → Authorized domains**, ensure your Vercel domain is listed.
5. Deploy — Vercel builds the Vite frontend and routes `/api/*` via [`vercel.json`](vercel.json).

---

## 👨‍💻 Developer

<div align="center">

Built and maintained by **Siba**

[![GitHub Profile](https://img.shields.io/badge/GitHub-oii--siba-181717?style=for-the-badge&logo=github&logoColor=white)](https://github.com/oii-siba)
[![Compressor Live Demo](https://img.shields.io/badge/Live%20Demo-Compressor-F4511E?style=for-the-badge&logo=googlechrome&logoColor=white)](https://compressor-app-theta.vercel.app/)

<img src="https://capsule-render.vercel.app/api?type=waving&color=0:FF6D00,50:F4511E,100:9333EA&height=110&section=footer" width="100%" alt="Footer Wave" />

</div>
