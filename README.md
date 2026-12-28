# SplitLedger

A clean-room, production-ready shared-expense ledger inspired by Splitwise's core workflows—built with **Next.js 15**, **React 19**, **Tailwind CSS v4**, **Firebase Auth (Google Sign-In + Email/Password)**, and **Cloud Firestore**.

## Features

- **5 Split Strategies (Exact Integer Minor-Unit Math)**
  - Equal, Exact, Percentage, Shares, and Adjustment splits with deterministic remainder distribution (zero floating-point drift).
- **Min-Cash-Flow Debt Simplification**
  - Toggle `Simplify debts` per group to collapse tangled debt graphs into the minimum number of transfers while preserving every member's exact net balance.
- **Multi-Currency Isolation**
  - Tracks `INR`, `USD`, `EUR`, `GBP`, `AED`, and `JPY` separately so distinct currencies are never silently summed.
- **Firebase Auth & Cloud Firestore**
  - Google Sign-In (`signInWithPopup`) and Email/Password authentication.
  - Real-time `onSnapshot` sync across groups, expenses, settlements, and threaded comments.
  - Hardened `firestore.rules` with membership checks and immutable settlement records.
- **Zero-Config Local Workspace Fallback**
  - If Firebase env vars are not yet configured, the app gracefully runs in a full local preview mode persisted in `localStorage`.
- **RFC-4180 CSV Export & Keyboard Shortcuts**
  - Export any group or the full ledger history; press `N` to quickly log an expense.

## Architecture & Design Docs

- [Clean-Room Reverse-Engineering Analysis](docs/SPLITWISE_RE_ANALYSIS.md)
- [Anti-AI-Slop Design System](docs/DESIGN_SYSTEM.md)

## Quick Start

```bash
npm install
npm test        # Run integer-cent split & debt simplification unit tests
npm run dev     # Start local dev server
```

## Firebase Setup

1. Create a Firebase project and enable **Authentication → Google & Email/Password** and **Cloud Firestore**.
2. Copy `.env.example` to `.env.local` and fill in your Firebase Web App credentials:
   ```env
   NEXT_PUBLIC_FIREBASE_API_KEY=...
   NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=...
   NEXT_PUBLIC_FIREBASE_PROJECT_ID=...
   NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=...
   NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=...
   NEXT_PUBLIC_FIREBASE_APP_ID=...
   ```
3. Deploy Firestore rules & indexes:
   ```bash
   npx firebase-tools deploy --only firestore
   ```
4. Add your Vercel deployment domain to **Firebase Console → Authentication → Settings → Authorized domains**.

## Deploy to Vercel

1. Push this repository to GitHub.
2. Import it in Vercel, add the `NEXT_PUBLIC_FIREBASE_*` environment variables, and click **Deploy**.
