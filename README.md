<div align="center">

### بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ

# ◈ ID•SPACE Finance Hub
**Version 2.0.3** — *The First Islamic Web3 Finance Super App*  
Halal • Secure • Decentralized • For Ummah

Developed by **PT Indonesia Digital Pioneer (IDPI)** • Built for the **Pi Network Ecosystem**

`Mainnet Ready (Guardrailed)` · `Supabase: qpkxhwijzevijjcxxxxx` · `PiNet: idspacefinance3726.pinet.com`

---

[**Official Mainnet (PiNet)**](https://idspacefinance3726.pinet.com) · [**Live App (Lovable)**](https://id-space-finance-v2.lovable.app) · [**IDPI V2 Community**](https://t.me/+mVnZftKdX1o0NzI1) · [**Support**](mailto:support.idpi@gmail.com)

</div>

> **Keamanan:** Admin resmi tidak pernah meminta *passphrase*, *private key*, atau kata sandi Anda dalam bentuk apa pun.

---

## ✦ Pembaruan & Revisi — v2.0.3
- **Versi Aplikasi:** Ditingkatkan dari `Version 1.0.0` menjadi `Version 2.0.3` di seluruh dokumentasi & UI sidebar.
- **Autentikasi Pi Network Aktif:** `PI_VALIDATION_KEY` terpasang di server runtime bersama `APP_SECRETS_ENC_KEY` dan `PI_AUTH_SIGNING_SECRET`.
- **URL Publik Resmi Dikunci:** `https://idspacefinance3726.pinet.com` ditetapkan sebagai satu-satunya URL publik/Mainnet resmi (Pi Next).
- **Dompet Pi (`G...`):** Penyimpanan alamat dompet terpusat melalui RPC `set_pi_wallet_address(p_address)` (validasi format Stellar/Pi 56 karakter) dan dibaca dari `wallet_balances_view`.
- **Mode Fail-Soft U2A:** Saat App Wallet Mainnet belum aktif, transaksi tidak merusak *state* maupun mengubah saldo `idpoints_reward` atau `idpoints_deposit`.
- **About & Support Diseragamkan:** Kontak resmi menggunakan `support.idpi@gmail.com` dan Telegram **IDPI V2 Community** (tautan lama telah dihapus).

---

## ◈ Pemetaan URL Resmi & Lingkungan

| Lingkungan | URL / Referensi | Status / Keterangan |
| :--- | :--- | :--- |
| **Mainnet Resmi (Publik / Pi Next)** | https://idspacefinance3726.pinet.com | URL publik utama (Video Promo, About & Support) |
| **Live App (Lovable)** | https://id-space-finance-v2.lovable.app | Deployment Lovable (sinkron dengan branch `main`) |
| **Backend Supabase** | `https://qpkxhwijzevijjcxxxxx.supabase.co` | Database, RPC, View & Edge Functions (tanpa ekspos `service_role` key) |
| **App Studio (Testnet)** | `https://idspacefinanceu9077.pinet.com` | Arsip / pengujian internal |
| **Develop (Testnet)** | `https://idspace2492.pinet.com` | Staging developer internal |

---

## ✦ Design System — Cyber-Islamic Glassmorphism
Nuansa **Matte Black • Emerald Green • Metallic Gold** (tanpa warna biru, ungu, atau merah).

| Token | Kode Warna | Penggunaan |
| :--- | :--- | :--- |
| **Deep Background** | `#050806` | Latar utama aplikasi |
| **Card Surface** | `#0B1A12` | Permukaan *glass-card* |
| **Secondary Surface** | `#12351D` | Elemen sekunder & tombol *outline* |
| **Emerald Glow** | `#56FF76` | Aksen aktif, status & *highlight* |
| **Luxury Gold** | `#FFD76A` | Judul utama, aksen VIP & batas penting |
| **Soft Gold** | `#C7A650` | Gradasi & elemen pendukung |

---

## ◈ Navigasi & Modul Utama

| Kategori | Modul |
| :--- | :--- |
| **Core Finance** | Dashboard · Wallet · IDPoints · Finance · Swap |
| **Mining & Rewards** | ID-Mine · Lunar Mining · Rewards Center · Missions |
| **Ecosystem** | Marketplace · Entertainment · Hangar · Profile & Settings |

**Bottom Navigation:** `Home` • `Chart` • `Swap` • **`Center IDPI Button`** • `Assets` • `Notifications` • `Menu`

### Fitur Inti
- **Live Pi Market:** PI Price (USD & IDR), 24H High/Low, Volume, Market Cap, sumber OKX (auto-refresh 60 detik).
- **Pi Converter:** PI ↔ USD dan PI ↔ IDR dengan tombol swap teranimasi.
- **Daily Check-In:** Siklus hadiah **30 hari** (`checkin_schedule_30d`) dengan pemisahan saldo `idpoints_reward` & `idpoints_deposit`.
- **Islamic Finance Status:** Shariah Compliant · Riba Free · Halal Earnings · Ethical Investment.
- **Entertainment:** **PineDrama** dan **Melolo** (kode referral: `BA975428108`).

---

## ✦ Tech Stack & Arsitektur Supabase
- **Frontend:** React, TypeScript, Vite, TailwindCSS, Framer Motion, React Query, Chart.js, Recharts, Pi SDK.
- **Database & View Utama:** `wallets`, `wallet_balances_view`, `idpoint_ledger`, `daily_checkins`, `checkin_schedule_30d`, `pi_payment_events`, `pi_payments_log`.
- **RPC & Edge Functions:** `set_pi_wallet_address`, `credit_pi_deposit_payment`, `pi-payment-approve`, `pi-payment-complete`.

---

## ◈ Local Development & Sync (GitHub ↔ Lovable)
Setiap perubahan yang di-push ke branch `main` di GitHub akan tersinkron dengan proyek Lovable (`7c8cdbec-837c-4024-b24b-6297cf269318`).

```bash
git clone <this-repository-url>
cd id-space-finance-v2
npm i
npm run dev
