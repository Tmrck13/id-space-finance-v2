<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>ID•SPACE Finance Hub — v2.0.3 (Revised README)</title>
  <style>
    :root {
      --bg-deep: #050806;
      --bg-card: rgba(11, 26, 18, 0.88);
      --bg-secondary: #12351D;
      --emerald-glow: #56FF76;
      --gold: #FFD76A;
      --gold-soft: #C7A650;
      --border-gold: rgba(255, 220, 120, 0.16);
      --text-main: #F7FAF8;
      --text-muted: #B6C7BC;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
    }

    body {
      background:
        radial-gradient(circle at 12% 10%, rgba(86, 255, 118, 0.10), transparent 38%),
        radial-gradient(circle at 88% 15%, rgba(255, 215, 106, 0.12), transparent 42%),
        radial-gradient(circle at 50% 90%, rgba(18, 53, 29, 0.50), transparent 50%),
        var(--bg-deep);
      color: var(--text-main);
      min-height: 100vh;
      line-height: 1.65;
      padding: 28px 16px 56px;
    }

    .container {
      max-width: 960px;
      margin: 0 auto;
    }

    .glass-card {
      background: var(--bg-card);
      border: 1px solid var(--border-gold);
      border-radius: 18px;
      padding: 24px;
      margin-bottom: 18px;
      backdrop-filter: blur(14px);
      box-shadow:
        0 12px 32px rgba(0, 0, 0, 0.45),
        inset 0 1px 0 rgba(255, 215, 106, 0.10);
    }

    .hero {
      text-align: center;
      padding: 36px 24px;
    }

    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      background: rgba(86, 255, 118, 0.12);
      border: 1px solid rgba(86, 255, 118, 0.35);
      color: var(--emerald-glow);
      padding: 6px 14px;
      border-radius: 999px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.08em;
      text-transform: uppercase;
      margin-bottom: 14px;
    }

    .dot {
      width: 8px;
      height: 8px;
      border-radius: 50%;
      background: var(--emerald-glow);
      box-shadow: 0 0 10px var(--emerald-glow);
    }

    h1 {
      font-size: 2.1rem;
      background: linear-gradient(135deg, var(--gold) 0%, #FFF2C2 50%, var(--emerald-glow) 100%);
      -webkit-background-clip: text;
      -webkit-text-fill-color: transparent;
      margin-bottom: 6px;
    }

    .subtitle {
      color: var(--text-muted);
      font-size: 0.98rem;
      margin-bottom: 18px;
    }

    .bismillah {
      font-size: 1.3rem;
      color: var(--gold);
      margin-bottom: 14px;
      opacity: 0.92;
    }

    .cta-row {
      display: flex;
      flex-wrap: wrap;
      justify-content: center;
      gap: 10px;
      margin-top: 16px;
    }

    .btn {
      display: inline-flex;
      align-items: center;
      justify-content: center;
      text-decoration: none;
      padding: 10px 18px;
      border-radius: 12px;
      font-weight: 600;
      font-size: 0.9rem;
      transition: transform 0.2s ease;
    }

    .btn:hover {
      transform: translateY(-2px);
    }

    .btn-primary {
      background: linear-gradient(135deg, var(--gold), var(--gold-soft));
      color: #050806;
    }

    .btn-outline {
      background: rgba(18, 53, 29, 0.55);
      border: 1px solid var(--border-gold);
      color: var(--gold);
    }

    h2 {
      font-size: 1.15rem;
      color: var(--gold);
      margin-bottom: 12px;
      border-bottom: 1px solid rgba(255, 220, 120, 0.14);
      padding-bottom: 8px;
    }

    h3 {
      font-size: 0.98rem;
      color: var(--emerald-glow);
      margin: 14px 0 8px;
    }

    p {
      color: var(--text-main);
      font-size: 0.93rem;
      margin-bottom: 8px;
    }

    .muted {
      color: var(--text-muted);
    }

    .grid-2 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
      gap: 16px;
    }

    .grid-3 {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
      gap: 12px;
    }

    .mini-box {
      background: rgba(18, 53, 29, 0.35);
      border: 1px solid var(--border-gold);
      border-radius: 12px;
      padding: 12px 14px;
      font-size: 0.89rem;
    }

    ul.clean-list {
      list-style: none;
      display: grid;
      gap: 7px;
      font-size: 0.92rem;
    }

    ul.clean-list li {
      position: relative;
      padding-left: 18px;
    }

    ul.clean-list li::before {
      content: "✦";
      position: absolute;
      left: 0;
      color: var(--emerald-glow);
      font-size: 0.8rem;
    }

    .swatch-row {
      display: flex;
      flex-wrap: wrap;
      gap: 10px;
      margin-top: 8px;
    }

    .swatch {
      display: flex;
      align-items: center;
      gap: 8px;
      background: rgba(5, 8, 6, 0.6);
      border: 1px solid var(--border-gold);
      border-radius: 10px;
      padding: 6px 10px;
      font-size: 0.82rem;
    }

    .color-dot {
      width: 14px;
      height: 14px;
      border-radius: 4px;
      border: 1px solid rgba(255,255,255,0.2);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.9rem;
      margin-top: 8px;
    }

    th, td {
      text-align: left;
      padding: 10px 12px;
      border-bottom: 1px solid rgba(255, 220, 120, 0.12);
      vertical-align: top;
    }

    th {
      color: var(--gold);
      font-weight: 600;
      background: rgba(18, 53, 29, 0.4);
    }

    code {
      background: rgba(86, 255, 118, 0.10);
      color: var(--emerald-glow);
      padding: 2px 6px;
      border-radius: 6px;
      font-size: 0.86em;
    }

    pre {
      background: #030604;
      border: 1px solid var(--border-gold);
      border-radius: 12px;
      padding: 14px;
      overflow-x: auto;
      font-size: 0.85rem;
      color: var(--emerald-glow);
      margin-top: 8px;
    }

    a {
      color: var(--gold);
      text-decoration: none;
    }

    a:hover {
      text-decoration: underline;
    }

    .footer {
      text-align: center;
      color: var(--text-muted);
      font-size: 0.83rem;
      margin-top: 24px;
    }
  </style>
</head>
<body>
  <div class="container">
    <!-- Hero -->
    <section class="glass-card hero">
      <div class="badge"><span class="dot"></span> ID•SPACE Finance Hub • Version 2.0.3</div>
      <div class="bismillah">بِسْمِ اللَّهِ الرَّحْمَٰنِ الرَّحِيمِ</div>
      <h1>ID•SPACE Finance</h1>
      <p class="subtitle">
        The First Islamic Web3 Finance Super App — Halal • Secure • Decentralized • For Ummah<br />
        Developed by <strong>PT Indonesia Digital Pioneer (IDPI)</strong> • Built for the Pi Network Ecosystem
      </p>
      <div class="cta-row">
        <a class="btn btn-primary" href="https://idspacefinance3726.pinet.com" target="_blank" rel="noopener">Official Mainnet (PiNet)</a>
        <a class="btn btn-outline" href="https://t.me/+mVnZftKdX1o0NzI1" target="_blank" rel="noopener">IDPI V2 Community</a>
        <a class="btn btn-outline" href="mailto:support.idpi@gmail.com">support.idpi@gmail.com</a>
      </div>
    </section>

    <!-- What's New in 2.0.3 -->
    <section class="glass-card">
      <h2>Pembaruan & Revisi README — v2.0.3</h2>
      <ul class="clean-list">
        <li><strong>Versi Aplikasi Diperbarui:</strong> Ditingkatkan dari <code>Version 1.0.0</code> menjadi <code>Version 2.0.3</code> di seluruh dokumentasi & UI sidebar.</li>
        <li><strong>Autentikasi Pi Network Aktif:</strong> <code>PI_VALIDATION_KEY</code> telah terpasang di server runtime bersama <code>APP_SECRETS_ENC_KEY</code> dan <code>PI_AUTH_SIGNING_SECRET</code>; login akun Pi sudah terautentikasi.</li>
        <li><strong>URL Publik Resmi Dikunci:</strong> <code>https://idspacefinance3726.pinet.com</code> ditetapkan sebagai satu-satunya URL publik/Mainnet resmi (Pi Next).</li>
        <li><strong>Halaman About & Support Diseragamkan:</strong> Baris website lama dihapus; kontak resmi menggunakan <code>support.idpi@gmail.com</code> dan Telegram <code>IDPI V2 Community</code>.</li>
        <li><strong>Pemisahan Lingkungan Internal:</strong> URL Testnet & backend Supabase dipisahkan dari dokumentasi publik agar tidak membingungkan pengguna.</li>
      </ul>
    </section>

    <!-- Official Links & Environment Mapping -->
    <section class="glass-card">
      <h2>Pemetaan URL Resmi & Lingkungan</h2>
      <table>
        <thead>
          <tr>
            <th>Lingkungan</th>
            <th>URL / Referensi</th>
            <th>Status / Keterangan</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td><strong>Mainnet Resmi (Publik / Pi Next)</strong></td>
            <td><a href="https://idspacefinance3726.pinet.com" target="_blank" rel="noopener">https://idspacefinance3726.pinet.com</a></td>
            <td>URL publik utama (Video Promo, About & Support)</td>
          </tr>
          <tr>
            <td><strong>App Studio (Testnet)</strong></td>
            <td><code>https://idspacefinanceu9077.pinet.com</code></td>
            <td>Arsip / pengujian internal (tidak dipublikasikan)</td>
          </tr>
          <tr>
            <td><strong>Develop (Testnet)</strong></td>
            <td><code>https://idspace2492.pinet.com</code></td>
            <td>Staging developer internal</td>
          </tr>
          <tr>
            <td><strong>Live App (Lovable)</strong></td>
            <td><a href="https://id-space-finance-v2.lovable.app" target="_blank" rel="noopener">https://id-space-finance-v2.lovable.app</a></td>
            <td>Deployment Lovable (sinkron dengan branch <code>main</code>)</td>
          </tr>
          <tr>
            <td><strong>Backend Supabase</strong></td>
            <td><code>https://gvtllcmynrwdavpjshks.supabase.co</code></td>
            <td>Database & API backend (jangan tampilkan service_role key)</td>
          </tr>
        </tbody>
      </table>
    </section>

    <!-- Design System -->
    <section class="glass-card">
      <h2>Design System & Color Theme</h2>
      <p class="muted">Cyber-Islamic Glassmorphism — Emerald & Luxury Gold (tanpa warna biru, ungu, atau merah).</p>
      <div class="swatch-row">
        <div class="swatch"><span class="color-dot" style="background:#050806"></span>Background <code>#050806</code></div>
        <div class="swatch"><span class="color-dot" style="background:#0B1A12"></span>Cards <code>#0B1A12</code></div>
        <div class="swatch"><span class="color-dot" style="background:#12351D"></span>Secondary <code>#12351D</code></div>
        <div class="swatch"><span class="color-dot" style="background:#56FF76"></span>Primary Glow <code>#56FF76</code></div>
        <div class="swatch"><span class="color-dot" style="background:#FFD76A"></span>Luxury Gold <code>#FFD76A</code></div>
        <div class="swatch"><span class="color-dot" style="background:#C7A650"></span>Soft Gold <code>#C7A650</code></div>
      </div>
    </section>

    <!-- Modules & Navigation -->
    <div class="grid-2">
      <section class="glass-card">
        <h2>Navigasi & Modul Utama</h2>
        <div class="grid-3">
          <div class="mini-box">Dashboard</div>
          <div class="mini-box">Wallet</div>
          <div class="mini-box">IDPoints</div>
          <div class="mini-box">ID-Mine</div>
          <div class="mini-box">Lunar Mining</div>
          <div class="mini-box">Marketplace</div>
          <div class="mini-box">Entertainment</div>
          <div class="mini-box">Finance</div>
          <div class="mini-box">Rewards Center</div>
          <div class="mini-box">Missions</div>
          <div class="mini-box">Hangar</div>
          <div class="mini-box">Profile & Settings</div>
        </div>
        <h3>Bottom Navigation</h3>
        <p class="muted">Home • Chart • Swap • <strong>Center IDPI Button</strong> • Assets • Notifications • Menu</p>
      </section>

      <section class="glass-card">
        <h2>Live Pi Market & Fitur Inti</h2>
        <ul class="clean-list">
          <li><strong>Live Pi Market:</strong> PI Price (USD & IDR), 24H High/Low, Volume, Market Cap, sumber OKX (auto-refresh 60 detik).</li>
          <li><strong>Pi Converter:</strong> PI ↔ USD dan PI ↔ IDR dengan tombol swap teranimasi.</li>
          <li><strong>Daily Check-In:</strong> Siklus hadiah 7 hari dengan timer & animasi klaim.</li>
          <li><strong>Islamic Finance Status:</strong> Shariah Compliant, Riba Free, Halal Earnings, Ethical Investment.</li>
          <li><strong>Entertainment:</strong> PineDrama & ShortPro (kode referral: <code>F20744139</code>).</li>
        </ul>
      </section>
    </div>

    <!-- About & Support + Database -->
    <div class="grid-2">
      <section class="glass-card">
        <h2>About & Support (Resmi v2.0.3)</h2>
        <ul class="clean-list">
          <li><strong>Support Email:</strong> <a href="mailto:support.idpi@gmail.com">support.idpi@gmail.com</a></li>
          <li><strong>Telegram Community:</strong> <a href="https://t.me/+mVnZftKdX1o0NzI1" target="_blank" rel="noopener">IDPI V2 Community</a></li>
          <li><strong>Official PiNet App:</strong> <a href="https://idspacefinance3726.pinet.com" target="_blank" rel="noopener">https://idspacefinance3726.pinet.com</a></li>
        </ul>
        <p class="muted" style="margin-top:10px; font-size:0.84rem;">Catatan: Baris tautan website lama (<code>idpi.app</code>) telah dihapus.</p>
      </section>

      <section class="glass-card">
        <h2>Tech Stack & Database Supabase</h2>
        <p><strong>Frontend:</strong> React, TypeScript, Vite, TailwindCSS, Framer Motion, React Query, Chart.js, Recharts, Pi SDK.</p>
        <p><strong>Tabel Supabase:</strong> <code>users</code>, <code>wallet</code>, <code>transactions</code>, <code>idpoints</code>, <code>daily_checkin</code>, <code>missions</code>, <code>leaderboard</code>, <code>inventory</code>, <code>market</code>, <code>news</code>, <code>support_messages</code>.</p>
      </section>
    </div>

    <!-- Development -->
    <section class="glass-card">
      <h2>Local Development & Sync (GitHub ↔ Lovable)</h2>
      <p class="muted">Setiap perubahan yang di-push ke branch <code>main</code> di GitHub akan tersinkron kembali ke proyek Lovable (<code>7c8cdbec-837c-4024-b24b-6297cf269318</code>).</p>
      <pre>git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev</pre>
    </section>

    <footer class="footer">
      <p>© 2026 PT Indonesia Digital Pioneer (IDPI) — ID•SPACE Finance Hub v2.0.3</p>
      <p style="margin-top:4px; font-size:0.78rem;">Keamanan: Admin resmi tidak pernah meminta passphrase, private key, atau kata sandi Anda.</p>
    </footer>
  </div>
</body>
</html>
```[cite: 13]

Klik ikon **Copy** di pojok kanan atas blok kode tersebut untuk menyalin seluruhnya dalam 1× klik, lalu tempel ke file `.html` baru Anda (misalnya `index.html` atau `readme-v2.0.3.html`).
