# Accounts — M.K. Fisheries Billing & Account Management App

Complete Android mobile application (`frontend/`) + REST API (`backend/`) replacing handwritten Bill of Supply books, weight/amount calculations, expenses, and customer balance ledgers.

> **Configurable App Name:** Change `EXPO_PUBLIC_APP_NAME` in `frontend/.env` or edit **App Name** directly inside the app's **Settings** screen (stored in MongoDB `Settings`).

---

## Project Structure

```text
accounts/
├── backend/    # Node.js + Express + TypeScript + Mongoose (10 collections)
└── frontend/   # Expo SDK 52 + React Native + TypeScript + React Native Paper
```

---

## 1. Backend Setup & Run

```powershell
cd backend
Copy-Item .env.example .env
# Edit .env with your MONGODB_URI (local MongoDB or MongoDB Atlas) and strong JWT_SECRET
npm.cmd install
npm.cmd run seed       # Creates default Settings (M.K. Fisheries) + initial admin user
npm.cmd run dev        # Starts REST API on http://localhost:5000/api
```

> **Windows PowerShell tip:** If `npm.ps1` is blocked by execution policy, use `npm.cmd` and `npx.cmd`.

### Verify Calculations Without a Database
```powershell
cd backend
npm.cmd run test:calc
```

### API Endpoints
- **Auth:** `GET /api/auth/status`, `POST /api/auth/setup`, `POST /api/auth/login`, `POST /api/auth/register` (admin), `GET /api/auth/me`
- **Dashboard:** `GET /api/dashboard?range=today|yesterday|week|month|custom&from=&to=`
- **Settings:** `GET /api/settings/public`, `GET /api/settings`, `PUT /api/settings` (admin)
- **Customers & Ledger:** `GET /api/customers`, `POST /api/customers`, `GET/PUT /api/customers/:id`, `GET /api/customers/:id/ledger`, `POST /api/customers/:id/ledger/adjustment`
- **Payments:** `GET /api/payments`, `POST /api/payments` (idempotent `clientRequestId`), `DELETE /api/payments/:id` (admin)
- **Bills (Pages 1–4):** `GET /api/bills/next-number`, `GET /api/bills`, `POST /api/bills`, `GET/PUT /api/bills/:id`, `PUT /api/bills/:id/calculation`, `PUT /api/bills/:id/expenses`, `POST /api/bills/:id/finalize`, `POST /api/bills/:id/lock` (admin), `POST /api/bills/:id/duplicate`, `DELETE /api/bills/:id` (admin)
- **Reports & Backup:** `GET /api/reports/expenses`, `GET /api/reports/summary?period=daily|monthly|yearly`, `GET /api/reports/backup` (admin JSON snapshot)

---

## 2. Frontend Setup & Run

```powershell
cd frontend
Copy-Item .env.example .env
# Android Emulator: EXPO_PUBLIC_API_URL=http://10.0.2.2:5000/api
# Real Android Phone (same Wi-Fi): EXPO_PUBLIC_API_URL=http://<YOUR_PC_LAN_IP>:5000/api
npm.cmd install --legacy-peer-deps
npm.cmd start
```

Press `a` to open on Android Emulator, or scan the QR code with **Expo Go** on Android.  
You can also update the server URL anytime from **Configure Server URL** on the Login screen or inside **Settings**.

---

## 3. Building an Android APK / AAB (EAS Build)

```powershell
cd frontend
npm.cmd install -g eas-cli
eas login
eas build:configure
# Standalone installable APK for testing
eas build -p android --profile preview
# Production AAB for Google Play Store
eas build -p android --profile production
```

> **Note on PDF & Sharing:** Single complete A4 PDF generation (`expo-print`), native Android share sheet (`expo-sharing` — supports WhatsApp, Email, Drive, etc.), direct print, WhatsApp short text summary, Excel-ready UTF-8 CSV reports, and JSON database backups all work out of the box inside Expo Go and standalone APK/AAB builds.
