<div align="center">

# 💬 Chit Chat

### Real-Time Encrypted Messaging, Voice & Video Communication Platform

A high-performance Progressive Web App (PWA) delivering secure, end-to-end encrypted messaging, group chat, and WebRTC-powered voice/video calling — with a native-app experience on any device, no app store required.

![Version](https://img.shields.io/badge/version-1.0.0-blue.svg)
![Status](https://img.shields.io/badge/status-production--ready-brightgreen.svg)
![License](https://img.shields.io/badge/license-MIT-yellow.svg)
![PWA](https://img.shields.io/badge/PWA-installable-5A0FC8.svg?logo=pwa)
![Firebase](https://img.shields.io/badge/backend-Firebase-FFCA28.svg?logo=firebase&logoColor=black)
![Encryption](https://img.shields.io/badge/encryption-AES--256-critical.svg)

</div>

---

## 📖 Overview

**Chit Chat** is a real-time, event-driven communication platform built on Firebase as the backend-as-a-service (BaaS), ensuring low-latency data synchronization across every connected client. It combines **end-to-end encrypted messaging**, **role-based group management**, and **high-fidelity voice/video calling** into a single, installable web app with full offline support.

Built entirely with vanilla HTML5, CSS3, and ES6+ JavaScript — no framework, no build step, just fast and deployable anywhere static hosting is available.

---

## 📱 App Preview

| Login | OTP Verification | Signup |
|:---:|:---:|:---:|
| ![Login](./assets/Login_Screen.jpeg) | ![OTP](./assets/OTP_Screen.jpeg) | ![Signup](./assets/Signup_Screen.jpeg) |

| Continue with Google | Main Home | Live Chat |
|:---:|:---:|:---:|
| ![Google](./assets/Continue_With_Google_Screen.jpeg) | ![Home](./assets/Main_Home_Screen.jpeg) | ![Live Chat](./assets/Live_Chat.jpeg) |

| Group Text | Voice/Video Call | Admin Permissions |
|:---:|:---:|:---:|
| ![Group](./assets/Group_Text.jpeg) | ![Call](./assets/Call_Screen.jpeg) | ![Admin](./assets/Admin_Permissions_Screen.jpeg) |

---

## ✨ Core Features

- 🔐 **Secure Authentication** — Email/password & Google OAuth sign-in, OTP verification, and password recovery
- ⚡ **Real-Time Messaging** — Instant delivery with Sent/Delivered/Seen status indicators and live typing indicators
- 🔒 **End-to-End Encryption (E2EE)** — All text messages encrypted client-side with **AES-256** before transmission; only sender and recipient can decrypt
- 👥 **Group Chat with RBAC** — Dynamic group creation with role-based access control; admins manage members, members can leave freely
- 📸 **Multimedia Messaging** — Built-in camera module with a Preview → Confirm → Send workflow for photos and videos
- 📞 **Voice & Video Calling** — High-quality WebRTC calling powered by ZegoCloud, integrated directly into the chat UI
- 📡 **Offline-First** — Firestore's persistent cache (IndexedDB) keeps chats viewable without an internet connection
- 📲 **Installable PWA** — Installs as a native app on Android, iOS, and Desktop, no app store required
- 🗑️ **Data Control** — Users can purge chat data locally or globally, honoring a right-to-be-forgotten policy

---

## 🏗️ System Architecture

Chit Chat follows a real-time, event-driven architecture with Firebase as the backend, enabling low-latency sync across all connected clients.

```
┌──────────────────────────────────────────────────────────┐
│                      Client (PWA)                          │
│   HTML5 · CSS3 (Flexbox/Grid) · Vanilla ES6+ JavaScript     │
└───────────────┬─────────────────────────┬──────────────────┘
                │                         │
     ┌──────────▼──────────┐   ┌──────────▼───────────┐
     │  Firebase Auth        │   │  Cloud Firestore       │
     │  Email/Pass · Google   │   │  Real-time NoSQL DB    │
     │  OTP via EmailJS       │   │  Offline Persistence   │
     └────────────────────────┘   └────────────────────────┘
                │                         │
     ┌──────────▼──────────┐   ┌──────────▼───────────┐
     │  Cloudinary API        │   │  ZegoCloud SDK          │
     │  Image/Video Storage    │   │  WebRTC Voice/Video     │
     └────────────────────────┘   └────────────────────────┘
                │
     ┌──────────▼──────────┐
     │  CryptoJS (AES-256)    │
     │  E2E Message Encryption │
     └────────────────────────┘
```

---

## 🛠️ Tech Stack

| Layer | Technology |
|---|---|
| **Frontend** | HTML5, CSS3 (Flexbox/Grid), JavaScript (ES6+) |
| **Authentication** | Firebase Authentication (Email/Password, Google OAuth) |
| **Database** | Cloud Firestore (real-time NoSQL, offline persistence) |
| **Media Storage** | Cloudinary API |
| **Voice/Video Calling** | ZegoCloud SDK (WebRTC) |
| **Encryption** | CryptoJS (AES-256) |
| **OTP Delivery** | EmailJS |
| **App Type** | Progressive Web App (PWA) with Service Worker |

---

## 📂 Project Structure

```
chit-chat/
├── assets/               # Screenshots & static image assets
├── app.js                # Core application logic (auth, chat, calls, encryption)
├── index.html             # App entry point / shell
├── style.css              # Global styling (responsive Flexbox/Grid layout)
├── manifest.json           # PWA manifest (installability config)
├── sw.js                   # Service Worker (offline caching & updates)
└── README.md
```

---

## 🔐 Security & Compliance

- **Encryption in Transit & at Rest** — All traffic secured via TLS; message content additionally encrypted at the application layer with AES-256
- **Role-Based Access Control** — Group admin privileges enforced at the database level, restricting member management to authorized admins
- **Data Integrity** — Local and global chat purge options supported for user data control

> ⚠️ **Security Note:** The `SECRET_KEY` in `app.js` is critical for E2EE — if lost, previously encrypted messages become permanently undecryptable; if compromised, encryption integrity is void. For production/enterprise deployments, it's recommended to move the `ZegoServerSecret` to a backend (Node.js) proxy rather than storing it client-side.

---

## ⚙️ Environment Configuration

The following credentials must be configured in `app.js` / `index.html` before running the app:

**Firebase**
```
apiKey, authDomain, projectId, storageBucket, messagingSenderId, appId
```

**EmailJS** (OTP verification)
```
serviceID, templateID, publicKey
```

**Cloudinary** (media storage)
```
upload_preset
```

**ZegoCloud** (voice/video)
```
ZegoAppID, ZegoServerSecret
```

---

## 🚀 Deployment

- **Hosting:** Optimized for static hosting — Netlify, Vercel, or Firebase Hosting
- **Build Process:** None required — pure static web app, deploy as-is
- **Updating:** Increment the Service Worker (`sw.js`) cache version to force a client-side refresh on update

---

## 📊 Project Status

| | |
|---|---|
| **Version** | 1.0.0 (Production-Ready) |
| **Last Updated** | May 26, 2026 |
| **Compatibility** | Android (Chrome) · iOS (Safari) · Windows/macOS (Chrome, Edge, Firefox) |

---

<div align="center">

*Engineered for high-performance real-time communication, offline resilience, and cryptographic message security.*

</div>
