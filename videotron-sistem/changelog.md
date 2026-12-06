# Changelog — VISITIGA MEDIA (NOC, Gudang, Servis Klien & Company Profile)

Seluruh perubahan penting pada proyek **Sistem Terpadu Company Profile, Servis Klien, Inventaris Gudang & NOC Videotron (PRD v1.1 — Tanpa Rental)** dicatat secara kronologis di dalam dokumen ini.

Format pencatatan mengacu pada prinsip [Keep a Changelog](https://keepachangelog.com/id-ID/1.0.0/) dengan pengelompokan kategori:
- **Added** — Fitur, modul, model database, atau berkas baru.
- **Changed** — Perubahan pada logika, skema, atau konfigurasi yang sudah ada.
- **Fixed** — Perbaikan *bug*, struktur direktori, atau ketidaksesuaian spesifikasi.
- **Removed** — Penghapusan kode/fitur usang (termasuk pembersihan prototipe lama).
- **Security** — Autentikasi, otorisasi (RBAC), dan validasi keamanan input/berkas.

---

## [Unreleased]
> Antrean pengembangan lanjutan:
- Integrasi direktori lokasi cabang dinamis ke halaman publik `/contact`.
- Audit & pengujian *end-to-end* skenario penuh lintas role (`SUPER_ADMIN`, `ADMIN`, `GUDANG`, `PIC`).

---

## [0.5.0] - 2026-12-05 — Manajemen Lokasi Kantor Cabang Dinamis

### Added
- **[Database / `BranchOffice` Model]** Mengganti `enum Branch` statis menjadi model `BranchOffice` (`code`, `name`, `city`, `address`, `phone`, `latitude`, `longitude`, `isHeadOffice`, `isActive`) di `backend/prisma/schema.prisma`, serta menambahkan *seed* 4 kantor cabang awal (`BANDUNG`, `JAKARTA`, `YOGYAKARTA`, `SURABAYA`) di `backend/prisma/seed.ts`.
- **[Backend / `BranchesModule`]** Menambahkan modul global `backend/src/branches/branches.module.ts` (`BranchesService` dengan auto-seed `OnModuleInit` + `BranchesController`):
  - Endpoint `GET /branches`, `GET /branches/manage` (dilengkapi ringkasan jumlah akun staf, SKU gudang, dan tiket per cabang), `GET /branches/:id`, `POST /branches`, `PATCH /branches/:id`, dan `DELETE /branches/:id` (khusus `SUPER_ADMIN`).
  - Memancarkan event WebSocket `data.changed` (`entity: "branch"`) setiap ada penambahan, pembaruan, atau penghapusan kantor cabang.
- **[Frontend / Halaman `/portal/branches`]** Menambahkan halaman manajemen **Kantor Cabang** (`frontend/src/app/portal/branches/page.tsx`) pada grup navigasi `ADMINISTRASI` khusus `SUPER_ADMIN`:
  - Daftar kartu cabang beserta status aktif/pusat, kode cabang otomatis/kustom, detail alamat & telepon, serta jumlah staf/SKU/tiket yang terhubung.
  - Modal tambah & edit cabang dengan pemilih titik koordinat peta interaktif (`NocLocationPickerMap`), pencarian alamat/kota via OpenStreetMap Nominatim, dan deteksi koordinat GPS perangkat.
  - Kontrol aktifkan/nonaktifkan cabang dan proteksi penghapusan agar cabang pusat atau cabang yang masih memiliki data terikat tidak terhapus sembarangan.
- **[Frontend / Branch API & Context]** Menambahkan client CRUD cabang (`fetchBranches`, `fetchBranchesForManagement`, `createBranchOffice`, `updateBranchOffice`, `deleteBranchOffice`) di `frontend/src/lib/portal-api.ts`, helper `formatBranchLabel` di `frontend/src/lib/auth.ts`, serta state sinkron `branches`, `branchOptions`, `getBranchLabel`, dan auto-refresh WebSocket di `PortalContext` (`frontend/src/components/portal/portal-shell.tsx`).

### Changed
- **[Backend / Validasi Cabang Dinamis]** Mengganti tipe `Branch` enum menjadi `string` dan menerapkan validasi kode cabang dinamis melalui `BranchesService.assertValidBranchCode` pada `current-user.decorator.ts`, `create-user.dto.ts`, `users.controller.ts`, `users.service.ts`, `warehouse.module.ts`, `tickets.module.ts`, dan `service-orders.module.ts`.
- **[Frontend / Sinkronisasi Dropdown & Label Cabang]** Menghubungkan seluruh tampilan cabang ke `usePortalContext()` pada `portal-shell.tsx`, `portal/users/page.tsx`, `portal/profile/page.tsx`, `portal/tickets/page.tsx`, `portal/tickets/new/page.tsx`, `components/portal/warehouse-views.tsx`, dan *preset* koordinat cabang cepat di `portal/noc/sites/new/page.tsx`.

---

## [0.4.0] - 2026-12-04 — Phase 2 (Bagian 3): Portal Internal RBAC, NOC/CCTV/Tiket, Gudang, CMS & Pengaturan Profil

### Added
- **[Frontend / Portal Internal RBAC]** Membangun `PortalShell` (`frontend/src/components/portal/portal-shell.tsx`) dengan navigasi berbasis peran (`SUPER_ADMIN`, `ADMIN`, `GUDANG`, `PIC`), notifikasi *real-time* Socket.io (`notification` & `data.changed`), serta rute portal terpadu:
  - Dashboard per role (`/portal/super-admin`, `/portal/admin`, `/portal/gudang`, `/portal/pic`).
  - **NOC & Pemetaan**: `/portal/noc`, `/portal/noc/[id]`, `/portal/noc/sites`, `/portal/noc/sites/new` lengkap dengan peta Indonesia Leaflet (`noc-indonesia-map.tsx`), pemilih lokasi (`noc-location-picker-map.tsx`), pemutar Live CCTV HLS (`cctv-hls-player.tsx`), dan aksi RustDesk.
  - **Servis & Tiket Lapangan**: `/portal/service-requests`, `/portal/service-requests/[id]`, `/portal/tickets`, `/portal/tickets/new`, dan `/portal/tickets/[id]`.
  - **Gudang & Laporan**: `/portal/warehouse` (`master`, `movements`, `opname`, `reports`) melalui `warehouse-views.tsx` dengan cetak laporan dokumen & unduh Excel/PDF.
  - **CMS & Manajemen Akun**: `/portal/cms` dan `/portal/users` (pengelolaan pengguna, peran, penempatan cabang, kata sandi, dan buka blokir lockout).
- **[Frontend / Halaman Profil & Dropdown Akun]** Menambahkan halaman pengaturan akun mandiri di `/portal/profile` (`frontend/src/app/portal/profile/page.tsx`) yang menampilkan data diri (nama, username, email 2FA, penempatan cabang, peran), unggah foto profil, dan ubah kata sandi, serta menempatkan menu dropdown profil ringkas (nama, `@username`, tautan *Setting*, dan *Logout*) di header portal.

### Changed
- **[Frontend / Tipografi]** Menggunakan font `Plus Jakarta Sans` pada `frontend/src/app/layout.tsx` sebagai jenis huruf utama antarmuka.

---

## [0.3.7] - 2026-11-25 — Hero Slider Rata Tengah & Penghapusan Breadcrumb Sub-Halaman

### Changed
- **[Frontend / Centered Hero Slider]** Konten *Hero Slide Bar* pada `frontend/src/components/public/hero-carousel.tsx` (badge, judul, subjudul, tombol CTA) kini rata tengah horizontal & vertikal, indikator progres slide beserta penomoran `01 / 04` dipusatkan di bagian bawah, dan *vignette* kiri diganti *radial vignette* tengah agar teks tetap terbaca.

### Removed
- **[Frontend / Breadcrumb Sub-Halaman]** Menghapus *breadcrumb pill* (`Home / ...`) dari `PublicSubpageHeader` di `frontend/src/components/public/public-shell.tsx` pada halaman `/about`, `/our-solution`, `/our-services`, `/product`, dan `/contact`.

---

## [0.3.6] - 2026-11-25 — Topbar, Navbar & Logo Transparan

### Changed
- **[Frontend / Transparent Topbar & Navbar]** `PublicTopEditorialBar` dan `PublicHeader` pada `frontend/src/components/public/public-shell.tsx` kini `fixed` dan transparan di posisi atas halaman, sehingga hero (`/`) maupun gradasi oranye → putih (sub-halaman) mengalir hingga tepi atas layar. Saat digulir (`scrollY > 24`), topbar terlipat dan navbar berubah menjadi *frosted glass* putih.
- **[Frontend / Logo Navbar Transparan]** Menghapus kotak latar putih di belakang logo navbar; logo PNG (sudah ber-*alpha channel*) tampil langsung di atas hero/gradasi dengan *soft glow* tipis di atas hero gelap agar huruf gelapnya tetap terbaca.

---

## [0.3.5] - 2026-11-25 — Header Gradasi Oranye-ke-Putih untuk Seluruh Halaman Selain Home

### Changed
- **[Frontend / Subpage Gradient Header]** Memperbarui `frontend/src/components/public/public-shell.tsx` sehingga *Hero Slide Bar* (`HeroCarousel`) ditampilkan khusus pada halaman utama (`/`), sedangkan seluruh halaman publik lainnya (`/about`, `/our-solution`, `/our-services`, `/product`, `/contact`) menggunakan komponen **`PublicSubpageHeader`** bergradasi vertikal mulus dari **Oranye Visitiga (`#f25f22`) di atas menuju Putih bersih (`#ffffff`) di bawah** lengkap dengan *frosted breadcrumb pill* (`Home / ...`), judul utama, dan subjudul kontekstual.
- **[Frontend / Harmonisasi Transisi Sub-Halaman]** Menyesuaikan seksi teratas pada `about/page.tsx`, `our-solution/page.tsx`, `our-services/page.tsx`, `product/page.tsx`, dan `contact-service-portal.tsx` agar menyatu mulus dengan ujung putih gradasi header tanpa duplikasi judul `<h1>` maupun garis batas kaku.

---

## [0.3.4] - 2026-11-25 — Slide Bar Transparan & Elevasi Estetika Arsitektural Landing Page

### Changed
- **[Frontend / Transparent Hero Slide Bar]** Menghapus bar berlatar hitam (`bg-black/80` & `border-t`) pada indikator slide bawah serta *pill* hitam pada badge `frontend/src/components/public/hero-carousel.tsx` sehingga indikator slide melayang secara **transparan** di atas visual foto, dengan *directional vignette* lembut dan penomoran `01 / 04`.
- **[Frontend / Soft Architectural Landing Page Upgrade]** Meredesain tampilan beranda `frontend/src/app/page.tsx` dan memperhalus garis batas pada `frontend/src/components/public/public-shell.tsx` agar elegan, proporsional, dan tidak kaku tanpa kesan ramai/norak:
  - Mengganti kotak-kotak ber-border abu-abu kaku (`border-[#e4e7ec]`) menjadi *soft elevation* (`rounded-2xl`, `ring-1 ring-slate-900/[0.05]`, dan *diffused shadow* halus) serta menghapus garis pemisah horizontal kasar antar-seksi.
  - Menyusun ulang **Brand Ethos** menjadi satu pita permukaan terpadu (*unified ribbon*) yang bersih dengan pembagi vertikal tipis.
  - Menyempurnakan **Solusi Layanan Terpadu** ke dalam tata letak *asymmetric 6-column Bento* penuh (`3 + 2` sejajar rapi tanpa ruang kosong canggung di sisi kiri/kanan), dilengkapi ringkasan nilai layanan dan tautan mikro *Pelajari Solusi*.
  - Menambahkan pita metrik kredibilitas teknis (`2014`, `24/7 NOC`, `< 2 Jam`, `100% OEM`), pratinjau **Implementasi di Berbagai Sektor** (3 sorotan instalasi), kartu mitra klien beraksen *soft-surface*, serta banner konsultasi teknis arsitektural di bagian penutup.

---

## [0.3.3] - 2026-11-25 — Penyempurnaan Tombol WhatsApp Minimalis & Animasi Interaktif UI

### Changed & Added
- **[Frontend / Floating WhatsApp Minimalis]** Mengganti *floating pill* lebar (`TECH WHATSAPP DESK`) di pojok kanan bawah pada `frontend/src/components/public/public-shell.tsx` menjadi tombol lingkaran minimalis berlogo resmi **WhatsApp** (`#25D366`) lengkap dengan animasi *pulse aura* lembut (`animate-wa-ring`) dan efek angkat saat *hover*.
- **[Frontend / Animasi Scroll-Reveal & Micro-Interactions]** Menambahkan komponen `<Reveal>` berbasis `IntersectionObserver` (`frontend/src/components/ui/motion-reveal.tsx`) serta *keyframes* kustom berpelindung `prefers-reduced-motion` (`frontend/src/app/globals.css`) di seluruh halaman publik dan `/login` agar antarmuka terasa hidup dan tidak kaku:
  - **Hero Slide Bar (`hero-carousel.tsx`):** Efek *Ken Burns* (*slow zoom*) pada gambar slide aktif, animasi masuk teks judul/subjudul (`animate-hero-text`), serta indikator progres bar berjalan otomatis 6 detik (`animate-hero-fill`).
  - **Navigasi & Komponen Publik (`public-shell.tsx`, `project-showcase.tsx`, `/`, `/about`, `/our-solution`, `/our-services`, `/product`, `/contact`):** Garis bawah meluncur (*sliding underline*) pada menu header, animasi *scroll-reveal* bertahap (*staggered*) pada kartu layanan/produk/nilai perusahaan, transisi halus perpindahan kategori portofolio & tab formulir servis, serta interaksi *hover lift* dan geser ikon panah.
  - **Halaman `/login` (`login/page.tsx`):** Animasi mengambang halus (`animate-float-gentle`) pada ilustrasi vektor di sisi kiri serta transisi halus saat berpindah antara Tahap 1 (Kredensial) dan Tahap 2 (2FA OTP).

---

## [0.3.2] - 2026-11-25 — Phase 2 (Bagian 2): Halaman `/login` (2FA Email OTP + Progressive Lockout) & Session Gate

### Added & Security
- **[Frontend / Auth Client]** Menambahkan modul manajemen sesi autentikasi di `frontend/src/lib/auth.ts` yang mencakup penyimpanan token JWT, mekanisme **auto-refresh token transparan** saat Access Token kedaluwarsa (`POST /auth/refresh`), pengecekan profil `GET /auth/me`, dan `POST /auth/logout`.
- **[Frontend / Halaman `/login` 2FA & Lockout]** Membangun halaman masuk staf internal berformat **Full-Page Split Screen** (sisi kiri panel ilustrasi vektor ekosistem NOC & 2FA *edge-to-edge*, sisi kanan area form bersih tanpa *floating card*) di `frontend/src/app/login/page.tsx` (diakses langsung via URL `/login` tanpa tombol di portal publik):
  - **Tahap 1 (Kredensial):** Mendukung login menggunakan *username* maupun *email*, fitur tampil/sembunyikan password, serta indikator sisa kesempatan (`remainingAttemptsBeforeLock`) sebelum akun terkunci.
  - **Tahap 2 (2FA Email OTP):** Input 6 kotak digit interaktif (mendukung navigasi panah, *backspace*, dan *paste* 6 digit langsung), penghitung mundur masa berlaku OTP (5 menit), serta tombol **Kirim Ulang Kode OTP** dengan *cooldown* 60 detik dan info sisa kuota *resend*.
  - **Perisai Progressive Lockout (`429 Too Many Requests`):** Menampilkan *countdown timer* `MM:SS` secara langsung beserta progres bar dan keterangan tier kunci (`5x → 5m`, `8x → 15m`, `10x+ → 60m`), mengunci input selama masa penalti, dan otomatis membuka kembali input begitu hitungan mencapai `00:00`.
- **[Frontend / Session Gate `/portal`]** Menambahkan halaman gerbang sesi terautentikasi di `frontend/src/app/portal/page.tsx` untuk memverifikasi keberhasilan login 2FA, menampilkan identitas & role RBAC (`ADMIN`, `GUDANG`, `PIC`), status koneksi real-time Socket.io, serta tombol *Logout* sambil menunggu integrasi modul Dashboard Gudang & NOC.

---

## [0.3.1] - 2026-11-25 — Optimasi Skala Visual, Kepadatan UI & Kenyamanan UX Web Publik

### Changed
- **[Frontend / UX Density & Proportions]** Menyesuaikan skala elemen yang sebelumnya terlalu besar akibat konversi mentah piksel kanvas Figma agar proporsional dan nyaman pada layar laptop/desktop (termasuk Windows scaling 100%–150%):
  - Penyeragaman lebar kontainer utama ke `max-w-[1140px]` pada `public-shell.tsx`, `hero-carousel.tsx`, `project-showcase.tsx`, serta seluruh 6 rute halaman publik.
  - Perampingan tinggi *Top Editorial Bar* (`text-[11px] py-1.5`), *Sticky Header* (`h-16` dengan menu `13px`), *Hero Carousel* (`430px–510px`), dan *Footer Monolith* beserta tombol mengambang *WhatsApp Desk* (`h-9`).
  - Penyesuaian skala judul (`24px–42px`), teks paragraf (`13.5px–15px`), boks ikon layanan (`56px` dari sebelumnya `96px`), tinggi gambar kartu produk/proyek (`172px–180px`), serta jarak vertikal antar-seksi (`py-12` s/d `py-16`).
  - Perampingan tinggi kolom input & dropdown formulir `/contact` menjadi ergonomis (`h-9`, `13.5px`) pada `visitiga-ui.tsx` dan `contact-service-portal.tsx`.
  - Menampilkan komponen *Hero Slide Bar* (`HeroCarousel`) secara global di seluruh halaman publik melalui `public-shell.tsx` serta menghapus gambar banner statis Visitiga di bagian atas halaman `/about`.

---

## [0.3.0] - 2026-11-25 — Phase 2 (Bagian 1): Setup UI Kit & Frontend Web Publik (FR-01 & FR-02)

### Added
- **[Frontend / Dependencies & Config]** Instalasi dan konfigurasi **Shadcn UI** (`components.json`, `@radix-ui/*`, `class-variance-authority`, `lucide-react`, `clsx`, `tailwind-merge`), **Leaflet** (`leaflet`, `react-leaflet`, `@types/leaflet`), dan **Socket.io Client** (`socket.io-client`) pada `frontend/`.
- **[Frontend / Design Tokens & Assets]** Konfigurasi tipografi resmi Figma (`Plus Jakarta Sans` & `JetBrains Mono`) pada `frontend/src/app/layout.tsx`, variabel warna Visitiga Orange (`#f25f22`) pada `frontend/src/app/globals.css`, serta pengunduhan lokal **66 aset gambar & ikon SVG resmi Figma** ke `frontend/public/figma/`.
- **[Frontend / API & Socket Client]** Menambahkan helper komunikasi API publik (`fetchPublicLandingBundle`, `submitPublicServiceOrder`, `trackPublicServiceOrder`) di `frontend/src/lib/api.ts` dan klien WebSocket bersama di `frontend/src/lib/socket.ts`.
- **[Frontend / Public Web Shell]** Membangun komponen layout bersama pada `frontend/src/components/public/public-shell.tsx` sesuai desain Figma (`Top Editorial Bar`, `Sticky Glass Header` 6-menu responsif tanpa tombol akses portal staf pada area publik, `Footer Monolith` 12-kolom dengan *Go to Top*, serta tombol mengambang *Tech WhatsApp Desk*).
- **[Frontend / 6 Halaman Company Profile & Servis Klien (`FR-01` & `FR-02`)]**:
  1. **`/` (`Landing Page Service` — `frontend/src/app/page.tsx`):** *Hero Carousel* 4-slide interaktif (`hero-carousel.tsx`), 4 kartu *Brand Ethos*, seksi **Solusi Layanan Kami** (terhubung ke CMS `HERO` & `SERVICES`), dan seksi mitra **Our Client**.
  2. **`/about` (`About Us` — `frontend/src/app/about/page.tsx`):** Banner utama, pengenalan *Since 2014* (terhubung ke CMS `ABOUT`), profil Direktur, *Vision & Mission*, 4 nilai utama kerja, dokumentasi foto perusahaan, dan banner kemitraan.
  3. **`/our-solution` (`Our Solution` — `frontend/src/app/our-solution/page.tsx`):** Hero kapsul teknisi, penjabaran 5 kategori solusi servis secara *zig-zag*, banner highlight oranye, dan grid **6 Core Operational Pillars**.
  4. **`/our-services` (`Our Services` — `frontend/src/app/our-services/page.tsx`):** Grid Bento 3×2 layanan utama beraksen garis atas `#f25f22`.
  5. **`/product` (`Product & Our Project` — `frontend/src/app/product/page.tsx`):** Hero sistem inti, grid 2×3 spesialisasi hardware, serta komponen interaktif **Project Showcase** (`project-showcase.tsx`) dengan filter kategori (`Project Category` Figma `1:2054`) dan integrasi dinamis ke API `GET /cms/portfolios`.
  6. **`/contact` (`Contact Us & Service Order Portal` — `frontend/src/app/contact/page.tsx` & `contact-service-portal.tsx`):** Formulir interaktif pengajuan servis klien (`Nama`, `Perusahaan`, `Telepon/WhatsApp`, `Email`, `Lokasi Videotron`, `Subject`, `Message`, verifikasi penjumlahan) yang terhubung ke `POST /service-orders`, tab **Lacak Status Servis** (`GET /service-orders/track/:id`), kartu HQ Antapani Bandung dengan **Peta Live Leaflet** (`hq-leaflet-map.tsx`), serta kartu 4 Depo Regional.

---

## [0.2.1] - 2026-11-24 — Keamanan Lanjutan: Wajib 2FA Email OTP & Progressive Login Lockout

### Added & Security
- **[Database / Schema]** Menambahkan field `email` (`@unique`), `twoFactorEnabled` (`@default(true)`), `failedLoginAttempts`, `lockedUntil`, dan `lastLoginAt` pada model `User` di `backend/prisma/schema.prisma`, serta memperbarui data awal di `backend/prisma/seed.ts`.
- **[Backend / Mail OTP]** Menambahkan `MailModule` & `MailService` (`backend/src/mail/mail.module.ts`) berbasis `nodemailer` untuk pengiriman kode OTP 6 digit berformat HTML & teks via SMTP (dilengkapi *console preview* otomatis saat `SMTP_HOST` kosong di mode *local development*).
- **[Auth / Mandatory 2FA Email OTP]** Memperbarui `AuthModule` (`backend/src/auth/auth.module.ts`) agar **wajib bagi seluruh role (`ADMIN`, `GUDANG`, `PIC`)**:
  - `POST /auth/login`: Memvalidasi kredensial (mendukung input *username* atau *email*), menerbitkan `tempToken` berdurasi 5 menit, menyimpan hash OTP sekali pakai (`bcrypt`) di Redis, dan mengirimkan kode OTP 6 digit ke email terdaftar.
  - `POST /auth/2fa/verify`: Memvalidasi kode OTP 6 digit sekali pakai (maks. 5 percobaan per kode), mereset penghitung kegagalan login, serta menerbitkan Access Token (24 jam) & Refresh Token (7 hari).
  - `POST /auth/2fa/resend`: Mengirim ulang kode OTP baru dengan batas *cooldown* 60 detik dan maksimal 3 kali kirim ulang per sesi login.
- **[Security / Progressive Login Lockout]** Menerapkan pembatasan & penguncian akun sementara secara bertahap (`429 Too Many Requests` beserta countdown `retryAfterSeconds` & `lockedUntil`), baik pada kegagalan password, kegagalan kode OTP, maupun percobaan username asing per IP di Redis:
  - **5x gagal berturut-turut** $\rightarrow$ kunci sementara **5 menit**.
  - **8x gagal berturut-turut** $\rightarrow$ kunci sementara **15 menit**.
  - **10x+ gagal berturut-turut** $\rightarrow$ kunci sementara **60 menit** pada setiap kegagalan berikutnya hingga login sukses atau di-*unlock* Admin.
- **[Admin Security Management]** Menambahkan validasi wajib `email` pada pembuatan akun (`CreateUserDto`) serta endpoint khusus Admin `PATCH /users/:id/unlock` pada `UsersController` untuk membuka kembali akun staf yang terkunci sementara.
- **[Testing]** Memperluas pengujian unit (`users.service.spec.ts`) dan pengujian integrasi E2E (`backend/test/app.e2e-spec.ts` — 6 skenario penuh) untuk memverifikasi alur 2FA Email OTP, *cooldown* resend, *single-use* OTP, eskalasi *lockout* 5m $\rightarrow$ 15m $\rightarrow$ 60m, dan fitur *unlock* Admin.

---

## [0.2.0] - 2026-11-24 — Phase 1 Selesai: Database PRD v1.1 & Seluruh Core Backend APIs

### Added
- **[Database]** Sinkronisasi penuh `backend/prisma/schema.prisma` (Prisma v5) dengan **9 model PRD v1.1**:
  1. `User` (`Role`: `ADMIN`, `GUDANG`, `PIC`)
  2. `LandingContent` (`sectionKey` unik: `HERO`, `ABOUT`, `SERVICES`, `CONTACT`)
  3. `PortfolioProject`
  4. `ServiceOrder` (`PENDING`, `APPROVED`, `REJECTED`, `COMPLETED`)
  5. `WarehouseSubCategory` (`minStockPercent` dinamis)
  6. `InventoryItem` (`SPAREPART_ASSET`, `TOOLS_EQUIPMENT`, `CONSUMABLE`; `availableStock` & `installedStock`)
  7. `StockMovement` (`IN`, `SERVICE_PART_OUT`, `DAMAGED_OUT`, `WEEKLY_OPNAME`)
  8. `VideotronSite` (Koordinat GIS, `status`: `NORMAL` / `NEEDS_ATTENTION`, `cctvUrl`, `rustdeskId`, `lastPingAt`)
  9. `Ticket` (`NOC_INTERNAL` & `CLIENT_SERVICE`; `OPEN`, `IN_PROGRESS`, `RESOLVED`; `problemPhotoUrl` & `resolvedPhotoUrl`)
- **[Database]** Menambahkan skrip `backend/prisma/seed.ts` (`pnpm prisma:seed`) untuk pengisian akun awal RBAC (`admin`, `gudang`, `pic`, serta mempertahankan akun `ejakbarr14` terenkripsi `bcrypt`), konten awal CMS, master sub-kategori & barang gudang, serta titik videotron NOC contoh.
- **[Backend / Realtime]** Menambahkan `RedisModule` (`backend/src/redis/redis.module.ts`) untuk sesi Refresh Token & caching *heartbeat* NOC, serta `EventsModule` / `EventsGateway` Socket.io (`backend/src/events/events.module.ts`) untuk push notification *zero-refresh* per-role (`serviceOrder.created`, `serviceOrder.reviewed`, `stock.lowAlert`, `site.statusChanged`, `ticket.created`, `ticket.inProgress`, `ticket.resolved`).
- **[Backend / Uploads]** Menambahkan `UploadsModule` (`POST /uploads/photo`, `POST /uploads/cms`), `MulterExceptionFilter`, dan static file serving `/uploads/*` pada `backend/src/main.ts`.
- **[Backend / CMS — FR-01]** Menambahkan `CmsModule` (`backend/src/cms/cms.module.ts`) untuk endpoint publik (`GET /cms/landing`, `GET /cms/sections`, `GET /cms/portfolios`) dan CRUD khusus `ADMIN`.
- **[Backend / Servis Klien — FR-02]** Menambahkan `ServiceOrdersModule` (`backend/src/service-orders/service-orders.module.ts`):
  - `POST /service-orders` (Publik -> status `PENDING` + emit notifikasi WebSocket ke `ADMIN`) & `GET /service-orders/track/:id` (pelacakan status publik).
  - `PATCH /service-orders/:id/review` (`ADMIN`: tolak `REJECTED`, atau setujui `APPROVED` wajib `estimatedPrice > 0` yang otomatis membuat `Ticket` `CLIENT_SERVICE` berstatus `OPEN` dalam `prisma.$transaction`).
  - `PATCH /service-orders/:id/complete` (`ADMIN`: mengunci penyelesaian order hanya setelah tiket terkait berstatus `RESOLVED`).
- **[Backend / Gudang & Laporan — FR-03, FR-04, FR-05, FR-11]** Menambahkan `WarehouseModule` (`backend/src/warehouse/warehouse.module.ts`):
  - Kalkulasi otomatis `minStockAlert = ceil(installedStock * (minStockPercent / 100))`, `totalStock`, dan status `isLowStock` beserta endpoint `GET /warehouse/alerts`.
  - Transaksi atomik (`prisma.$transaction`) pada `POST /warehouse/movements` (`IN`, `SERVICE_PART_OUT`, `DAMAGED_OUT`, `WEEKLY_OPNAME`) dan alur Stock Opname berkala `POST /warehouse/opname` (otomatis memperbarui `lastOpnameAt` dan mengirim peringatan WebSocket jika stok di bawah batas minimum).
  - Ekspor laporan bulanan gudang ke format **Excel (`.xlsx` via ExcelJS)** pada `GET /warehouse/reports/monthly/excel` dan **PDF (`.pdf` via PDFKit)** pada `GET /warehouse/reports/monthly/pdf`.
- **[Backend / NOC & Tiket Foto Wajib — FR-06 s/d FR-10]** Menambahkan `NocModule` (`backend/src/noc/noc.module.ts`) dan `TicketsModule` (`backend/src/tickets/tickets.module.ts`):
  - CRUD titik videotron (`GET/POST/PATCH/DELETE /noc/sites`), ringkasan status (`GET /noc/sites/summary`), *heartbeat* agent (`POST /noc/sites/:id/heartbeat`), helper URI `rustdesk://[rustdeskId]`, dan URL stream WebRTC/HLS MediaMTX.
  - Penegakan keras bukti foto wajib: menolak (`400 Bad Request`) pembuatan tiket NOC / transisi `IN_PROGRESS` tanpa `problemPhotoUrl`, dan menolak transisi `RESOLVED` tanpa `resolvedPhotoUrl`.
  - Pemotongan stok permanen suku cadang via `POST /tickets/:id/spareparts` (`SERVICE_PART_OUT`) dan pemulihan otomatis status `VideotronSite` menjadi `NORMAL` saat seluruh tiket gangguan titik tersebut `RESOLVED`.
- **[Testing]** Menambahkan pengujian integrasi End-to-End menyeluruh pada `backend/test/app.e2e-spec.ts` yang memverifikasi Auth, RBAC, WebSocket real-time, alur Service Order, validasi foto wajib, NOC site sync, Stock Opname, serta unduhan `.xlsx` dan `.pdf`.

### Security
- **[Auth & RBAC]** Implementasi `AuthModule` (`POST /auth/login`, `POST /auth/refresh`, `POST /auth/logout`, `GET /auth/me`) dengan Access Token JWT berdurasi **24 jam**, rotasi Refresh Token 7 hari di Redis, hashing password `bcrypt`, serta proteksi global `JwtAuthGuard` & `RolesGuard` (`@Public()`, `@Roles()`).
- **[Validation]** Mengaktifkan `ValidationPipe` global (`whitelist`, `forbidNonWhitelisted`, `transform`), CORS ke Frontend (`http://localhost:3000`), penyaringan field `password` dari seluruh respons `/users`, serta pembatasan ketat unggahan berkas hanya `.jpg`, `.jpeg`, `.png` maksimal **5MB**.

### Changed & Removed
- **[Infra]** Menyesuaikan path workspace pada `pnpm-workspace.yaml` menjadi `videotron-sistem/frontend` dan `videotron-sistem/backend`, serta membersihkan sisa berkas konfigurasi Prisma 7 (`backend/prisma.config.ts`) dan tabel prototipe lama (`Inventory`).

---

## [0.1.1] - 2026-11-24 — Inisialisasi Pelacakan Perubahan & Audit PRD v1.1

### Added
- **[Docs]** Membuat `changelog.md` sebagai pusat pencatatan riwayat perubahan teknis lintas *Infrastructure*, *Database*, *Backend*, dan *Frontend*.

### Notes (Hasil Audit Awal Repositori sebelum Eksekusi Phase 1)
- `backend/prisma/schema.prisma` saat ini masih berisi skema prototipe awal (3 model: `User` dengan enum `WAREHOUSE`, `Inventory`, dan `Ticket` dengan status `CLOSED`) — siap dimigrasikan ke 9 model PRD v1.1.
- Berkas `docker-compose.yml` dan `pnpm-workspace.yaml` berada pada direktori induk `c:/EJ4/Project/`.

---

## [0.1.0] - 2026-11-23 — Fondasi Monorepo, Docker & Prototipe Koneksi Awal

### Added
- **[Infra]** Menambahkan konfigurasi `docker-compose.yml` untuk container **PostgreSQL 16 Alpine** (`videotron-postgres`, port `5432`) dan **Redis 7 Alpine** (`videotron-redis`, port `6379`).
- **[Infra]** Menambahkan `pnpm-workspace.yaml` untuk registrasi workspace `frontend` dan `backend`.
- **[Backend]** Inisialisasi aplikasi **NestJS** pada `backend/` yang berjalan di port `4000` (`backend/src/main.ts`).
- **[Database]** Instalasi dan penguncian versi **Prisma ORM v5** (`prisma@^5.22.0` & `@prisma/client@^5.22.0`) beserta skema prototipe awal pada `backend/prisma/schema.prisma`.
- **[Backend]** Membuat `PrismaModule` (`@Global()`) dan `PrismaService` (`backend/src/prisma/`) untuk koneksi otomatis ke PostgreSQL saat modul diinisialisasi.
- **[Backend]** Membuat modul prototipe CRUD `/users` berbasis ID `string` (UUID) pada `backend/src/users/` (`UsersModule`, `UsersController`, `UsersService`, `CreateUserDto`, `UpdateUserDto`).
- **[Frontend]** Inisialisasi aplikasi **Next.js (App Router + Tailwind CSS)** pada `frontend/` (port `3000`).
- **[Frontend]** Mengimplementasikan uji *server-side fetching* ke endpoint `http://localhost:4000/users` (`cache: 'no-store'`) pada `frontend/src/app/page.tsx` untuk menampilkan daftar pengguna/PIC terdaftar.
