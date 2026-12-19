# ZeScore API (Backend)

Backend service untuk **ZeScore** — sistem penilaian & voting expo PT3 (Zetech).  
Repo ini menangani autentikasi, manajemen data tim/user, alur kiosk (vote mahasiswa & penilaian dosen), rekap/ranking, submission pendaftaran karya, mode demo, dan kontrol buka/tutup kiosk.

> Frontend: repo `zescore-frontend` (React + Vite). Backend ini diekspos sebagai REST API di prefix `/api/v1`.

---

## Daftar Isi

- [Fitur Utama](#fitur-utama)
- [Tech Stack](#tech-stack)
- [Struktur Project](#struktur-project)
- [Prasyarat](#prasyarat)
- [Quick Start (Local Development)](#quick-start-local-development)
- [Konfigurasi Environment (.env)](#konfigurasi-environment-env)
- [Database & Prisma](#database--prisma)
- [Menjalankan Aplikasi](#menjalankan-aplikasi)
- [API Reference (Ringkas)](#api-reference-ringkas)
- [Docker (Recommended untuk Server)](#docker-recommended-untuk-server)
- [Update Server via Docker](#update-server-via-docker)
- [Update Server Tanpa Docker (PM2 / systemd)](#update-server-tanpa-docker-pm2--systemd)
- [Deployment Notes](#deployment-notes)
- [Troubleshooting](#troubleshooting)

---

## Fitur Utama

### Auth & Role
- **Admin login** (`/auth/login/admin`) — JWT bearer token.
- **Participant/team login** (`/auth/login/participant`) — login tim berdasarkan nomor stand + password (untuk mode participant).

### Kiosk (Publik / Mesin Kasir Penilaian)
- Cek status kiosk buka/tutup.
- List tim eligible (APPROVED / legacy tanpa submission; hormati mode demo).
- Validasi identitas penilai (NIM mahasiswa / NIDN dosen).
- Cek sisa kategori yang bisa dinilai/divote.
- **Mahasiswa**: 2 voucher vote global (1 POSTER + 1 PRODUCT), bisa dipakai di tim berbeda, tidak bisa vote tim sendiri.
- **Dosen**: penilaian per tim per kategori (POSTER/PRODUCT) dengan skor 0–100.
- Endpoint progress dosen (cek apakah semua tim/kategori sudah selesai).

### Admin
- Dashboard stats & chart data (`/admin/stats`, `/admin/scores/bar`).
- Rekap/ranking (`/admin/recap`) — ranking juara dosen + favorit vote (poster/product/overall) dengan tie-break.
- CRUD Tim (`/admin/teams`).
- CRUD User mahasiswa/dosen (`/admin/users`).
- **Import user CSV/Excel** (`/admin/users/import`) — validasi header, skip duplikat (case-insensitive), laporan detail.
- Kontrol buka/tutup kiosk (`/admin/kiosk-status`).
- Mode demo: status/toggle/seed/reset (`/admin/demo/*`) — data demo terisolasi dari data real.

### Submission Pendaftaran Karya (Publik + Admin)
- Public submit pendaftaran karya expo.
- Admin list, approve/reject, delete permanen submission.
- Approve bisa membuat/menghubungkan tim booth.

### Lainnya
- Swagger docs: `GET /api-docs`
- Health check: `GET /health`
- Upload static serving: `/uploads/*`

---

## Tech Stack

- **Runtime**: Node.js
- **Framework**: Express 5 + TypeScript
- **ORM**: Prisma 7 (`@prisma/client` + `@prisma/adapter-pg`)
- **Database**: PostgreSQL
- **Auth**: JWT (`jsonwebtoken`) + `bcryptjs`
- **Upload/Import**: `multer` (memory storage), `xlsx`
- **Docs**: `swagger-ui-express`
- **Dev runner**: `tsx`

---

## Struktur Project

```text
.
├── prisma/
│   ├── schema.prisma          # Skema DB (User, Team, Assessment, ProjectSubmission, AppSetting)
│   ├── migrations/            # Migrasi Prisma
│   └── seed.ts                # Seeder data awal (admin, tim, mahasiswa, dosen, sample assessment)
├── src/
│   ├── config/
│   │   ├── database.ts        # Prisma client init
│   │   └── swagger.ts         # Swagger document
│   ├── controllers/           # Business logic
│   │   ├── auth.controller.ts
│   │   ├── admin.controller.ts
│   │   ├── kiosk.controller.ts
│   │   ├── submission.controller.ts
│   │   ├── setting.controller.ts
│   │   └── demo.controller.ts
│   ├── middlewares/
│   │   ├── auth.middleware.ts  # JWT authenticate + authorizeAdmin
│   │   └── error.middleware.ts
│   ├── routes/
│   │   ├── auth.routes.ts
│   │   ├── admin.routes.ts
│   │   ├── kiosk.routes.ts
│   │   └── submission.routes.ts
│   └── index.ts               # App entrypoint
├── uploads/                   # File upload static dir
├── dist/                      # Hasil build TypeScript
├── Dockerfile
├── docker-compose.yml
├── .env.example
├── package.json
└── tsconfig*.json
```

---

## Prasyarat

- **Node.js** v20+ (disarankan v22, sesuai Dockerfile)
- **npm**
- **PostgreSQL** 14+ (lokal) / Docker
- **Git**

---

## Quick Start (Local Development)

### 1. Clone & install
```bash
git clone https://github.com/Research-and-Creativity/zescore-api.git
cd zescore-api
npm install
```

### 2. Siapkan environment
```bash
cp .env.example .env
```
Lalu edit `.env` (minimal `DATABASE_URL` dan `JWT_SECRET`).

### 3. Siapkan database
Pastikan PostgreSQL sudah jalan dan database sudah ada, lalu:
```bash
npm run db:generate
npm run db:migrate
npm run seed
```

### 4. Jalankan dev server
```bash
npm run dev
```

API jalan di: `http://localhost:3000` (default)  
Health check: `http://localhost:3000/health`  
Swagger: `http://localhost:3000/api-docs`

---

## Konfigurasi Environment (.env)

Salin dari `.env.example`.

| Variable | Wajib | Default | Keterangan |
|---|---:|---|---|
| `PORT` | tidak | `3000` | Port server |
| `NODE_ENV` | tidak | - | `development` / `production` |
| `DATABASE_URL` | ya | - | Koneksi PostgreSQL Prisma |
| `JWT_SECRET` | ya | - | Secret untuk sign JWT (**ganti di production!**) |
| `JWT_EXPIRES_IN` | tidak | `8h` | Masa berlaku token |
| `POSTGRES_USER` | docker | `zescore` | User postgres (docker-compose) |
| `POSTGRES_PASSWORD` | docker | `zescore_secret` | Password postgres (docker-compose) |
| `POSTGRES_DB` | docker | `zescore` | Nama DB (docker-compose) |
| `CLOUDFLARE_TUNNEL_TOKEN` | opsional | - | Token Cloudflare Tunnel (service `cloudflared`) |

> **Jangan commit `.env` ke git.** Gunakan secret manager / env server untuk production.

---

## Database & Prisma

Schema utama (`prisma/schema.prisma`):
- `User` — admin / student / lecturer (id = NIM/NIDN/admin id)
- `Team` — tim peserta expo (boothNumber unik)
- `ProjectSubmission` — pendaftaran karya (PENDING/APPROVED/REJECTED)
- `Assessment` — vote mahasiswa (`isVoteOnly=true`) & nilai dosen (0-100) per kategori
- `AppSetting` — setting sederhana (contoh: status buka/tutup kiosk)

Perintah penting:
```bash
npm run db:generate     # generate prisma client
npm run db:migrate      # prisma migrate dev
npm run db:studio       # buka Prisma Studio
npm run seed            # jalankan seeder
npm run db:reset        # RESET DB (drop+recreate) lalu seed ulang
```

### Seed default (development/testing)
Seeder membuat data contoh:
- Admin: `admin_zetech` / `admin123`
- 6 tim contoh (A1-C2), password `zetech2025`
- 50 mahasiswa contoh
- 5 dosen contoh
- Sample vote & nilai dosen

> **Ganti password/credential seed sebelum production.**

---

## Menjalankan Aplikasi

```bash
# Development (watch)
npm run dev

# Build TypeScript
npm run build

# Production (setelah build)
npm run start
```

Server default: `http://localhost:3000`

---
## API Reference (Ringkas)

Base URL: `http://localhost:3000/api/v1`  
Swagger UI: `http://localhost:3000/api-docs`  
Health: `http://localhost:3000/health`

### Auth
| Method | Endpoint | Auth | Deskripsi |
|---|---|---:|---|
| POST | `/auth/login/admin` | - | Login admin, return JWT |
| POST | `/auth/login/participant` | - | Login tim participant (boothNumber + password) |

### Kiosk (Publik)
| Method | Endpoint | Auth | Deskripsi |
|---|---|---:|---|
| GET | `/kiosk/status` | - | Status kiosk buka/tutup |
| GET | `/kiosk/teams` | - | Daftar tim eligible untuk dipilih di kiosk |
| POST | `/kiosk/check-identity` | - | Validasi NIM/NIDN penilai |
| POST | `/kiosk/check-remaining` | - | Sisa kategori yang bisa dipilih + votesRemaining (mahasiswa) |
| POST | `/kiosk/vote-student` | - | Submit vote mahasiswa (POSTER/PRODUCT) |
| POST | `/kiosk/score-lecturer` | - | Submit nilai dosen (0-100) per kategori |
| POST | `/kiosk/lecturer-progress` | - | Progress dosen (sudah menilai semua tim/kategori?) |

### Submission
| Method | Endpoint | Auth | Deskripsi |
|---|---|---:|---|
| POST | `/submissions` | - | Daftar karya expo (publik) |
| GET | `/submissions` | Admin | List submission |
| PATCH | `/submissions/:id/status` | Admin | Approve/Reject + optional boothNumber |
| DELETE | `/submissions/:id` | Admin | Hapus permanen submission/tim terkait |

### Admin (Bearer JWT Admin)
| Method | Endpoint | Deskripsi |
|---|---|---|
| GET | `/admin/stats` | Statistik dashboard |
| GET | `/admin/scores/bar` | Data chart bar |
| GET | `/admin/recap` | Rekap & ranking (poster/product/favorit) |
| PATCH | `/admin/kiosk-status` | Buka/tutup kiosk |
| GET/POST/PUT/DELETE | `/admin/teams` (+ `/:id`) | CRUD tim |
| GET/POST/PUT/DELETE | `/admin/users` (+ `/:id`) | CRUD user (STUDENT/LECTURER) |
| POST | `/admin/users/import` | Import CSV/Excel user (multipart: `file`, `type`) |
| GET/PATCH | `/admin/demo/status` | Status/toggle mode demo |
| POST | `/admin/demo/seed` | Generate data demo |
| POST | `/admin/demo/reset` | Hapus data demo saja |

### Format Import CSV (`/admin/users/import`)

Form-data:
- `file`: file `.csv` / `.xlsx` / `.xls`
- `type`: `mahasiswa` atau `dosen`

Header **wajib**:

**Mahasiswa**
```csv
No.,Nama,NIM
1,Budi Santoso,2111001
```

**Dosen**
```csv
DOSEN,KODE,NIK/NIP,NIDN,EMAIL
Dr. Budi Santoso,DS001,197001012000121001,123456789,budi@univ.ac.id
```

Catatan:
- ID unik: mahasiswa pakai `NIM`, dosen pakai `NIDN` (fallback `NIK/NIP`).
- Baris duplikat (ID sudah ada) akan **diskip** dan dilaporkan di response.
- Import dilakukan aman terhadap data existing (tidak overwrite).

Contoh response:
```json
{
  "imported": 10,
  "skipped": [{ "id": "2111001", "name": "Budi Santoso", "reason": "sudah terdaftar" }],
  "errors": [{ "row": 4, "message": "NIM dan Nama wajib diisi." }]
}
```

---

## Docker (Recommended untuk Server)

Repo ini sudah punya `Dockerfile` dan `docker-compose.yml`.

### Service di docker-compose
- **db**: PostgreSQL 16 (`zescore-db`), volume `postgres_data`
- **api**: build dari Dockerfile (`zescore-api`), expose ke `127.0.0.1:3000:3000`
- **cloudflared**: tunnel opsional ke Cloudflare (butuh `CLOUDFLARE_TUNNEL_TOKEN`)

### Jalankan dengan Docker Compose

1. Buat `.env` di root backend (minimal):
```env
POSTGRES_USER=zescore
POSTGRES_PASSWORD=isi_password_kuat
POSTGRES_DB=zescore
JWT_SECRET=isi_jwt_secret_panjang_random
# CLOUDFLARE_TUNNEL_TOKEN=... (opsional)
```

2. Build & jalankan:
```bash
docker compose up -d --build
```

3. Cek status:
```bash
docker compose ps
docker compose logs -f api
```

4. Cek health:
```bash
curl http://127.0.0.1:3000/health
```

> Dockerfile sudah menjalankan `npx prisma migrate deploy` otomatis saat container start (`CMD`), jadi migrasi production akan diterapkan saat deploy.

### Stop / restart
```bash
docker compose stop
docker compose start
docker compose restart api
```

### Lihat logs
```bash
docker compose logs -f api
docker compose logs -f db
```

---

## Update Server via Docker

Ini panduan update paling aman untuk deployment yang pakai `docker-compose`.

### A. Update rutin (kode berubah, schema mungkin berubah)

```bash
# 1) Masuk ke folder project di server
cd /path/to/zescore-api

# 2) Backup dulu (sangat disarankan sebelum update)
mkdir -p backups
docker exec zescore-db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" > backups/zescore_$(date +%Y%m%d_%H%M%S).sql

# 3) Ambil kode terbaru
git fetch origin --tags
git checkout v2.6.3        # atau: git pull origin main

# 4) Build ulang image & restart service
docker compose up -d --build

# 5) Pastikan migrasi & app sehat
docker compose logs -f --tail=100 api
curl http://127.0.0.1:3000/health
```

Catatan:
- `docker compose up -d --build` akan rebuild image `api` dan recreate container bila perlu.
- Container `api` menjalankan `prisma migrate deploy` saat start, jadi migrasi schema otomatis diterapkan.
- Volume `postgres_data` dan `uploads_data` **tidak hilang** saat recreate container.

### B. Update cepat (hanya restart env/config)
Jika hanya ubah `.env` (mis. JWT/port/token tunnel):
```bash
docker compose up -d
```

### C. Jika ada dependency baru (contoh: `xlsx` di v2.6.1)
Tetap pakai langkah yang sama:
```bash
git pull origin main
docker compose up -d --build
```
Karena dependency diinstall saat image build (`npm ci` di Dockerfile).

### D. Rollback

```bash
# 1) balik ke tag/commit sebelumnya
git checkout v2.6.0

# 2) rebuild
docker compose up -d --build

# 3) cek
docker compose logs -f api
```

> **Hati-hati**: rollback kode tidak otomatis me-rollback migrasi database. Jika migrasi destructive, restore dari backup SQL.

### E. Backup & Restore Database (Docker)

Backup:
```bash
docker exec zescore-db pg_dump -U zescore zescore > backup.sql
```

Restore:
```bash
cat backup.sql | docker exec -i zescore-db psql -U zescore -d zescore
```

(Sesuaikan user/db dengan `.env` kamu.)

---
## Update Server Tanpa Docker (PM2 / systemd)

### PM2
```bash
cd /path/to/zescore-api
git fetch origin --tags
git checkout v2.6.3

npm ci
npm run db:generate
npm run build

# Terapkan migrasi production
npx prisma migrate deploy

pm2 restart zescore-api
pm2 logs zescore-api --lines 100
```

### systemd
```bash
cd /path/to/zescore-api
git fetch origin --tags
git checkout v2.6.3
npm ci
npm run db:generate
npm run build
npx prisma migrate deploy

sudo systemctl restart zescore-api
sudo journalctl -u zescore-api -n 100 -f
```

> Kalau pakai Node langsung (tanpa PM2/systemd), pastikan proses di-manage oleh supervisor agar auto-restart.

---

## Deployment Notes

### CORS
Origin yang diizinkan saat ini di-hardcode di `src/index.ts` (localhost, domain zetech, vercel).  
Jika deploy ke domain baru, **tambahkan origin** tersebut di konfigurasi CORS.

### Port & Reverse Proxy
- App listen di `PORT` (default 3000).
- Di Docker Compose, API dipublish ke `127.0.0.1:3000` (aman, tidak publik langsung).
- Pasang reverse proxy (Nginx/Caddy/Cloudflare Tunnel) untuk HTTPS/public access.

### Uploads
- Folder `uploads/` diserve statis di `/uploads`.
- Di Docker, gunakan volume `uploads_data` (sudah dikonfigurasi).

### Vercel (serverless)
Ada `vercel.json` dan guard `process.env.VERCEL !== "1"` di `index.ts`.  
Jika deploy serverless, pastikan konfigurasi Prisma + connection pooling sesuai environment serverless.

### Keamanan Production
- Ganti `JWT_SECRET` dengan nilai random panjang.
- Ganti credential seed default.
- Batasi CORS ke domain produksi.
- Gunakan HTTPS.
- Jangan expose port DB ke publik.

---

## Troubleshooting

### `prisma` error / client mismatch
```bash
npm run db:generate
```

### Migrasi gagal saat start container
```bash
docker compose logs -f api
```
Cek `DATABASE_URL`, koneksi DB, dan status migration.

### CORS error dari frontend
Tambahkan origin frontend ke CORS di `src/index.ts`, rebuild/restart.

### Import CSV gagal
- Pastikan header persis sesuai template.
- Pastikan kirim multipart field `file` dan `type`.
- Cek response `errors[]` untuk detail baris.

### Kiosk kosong / tim tidak muncul
- Cek status kiosk: `GET /api/v1/kiosk/status`
- Cek mode demo: `GET /api/v1/admin/demo/status` (admin)
- Pastikan submission tim berstatus `APPROVED` (atau tim legacy tanpa submission)

---

## Scripts

```bash
npm run dev          # dev server (tsx watch)
npm run build        # compile TypeScript ke dist/
npm run start        # run dist/index.js
npm run seed         # seed database
npm run db:migrate   # prisma migrate dev
npm run db:generate  # prisma generate
npm run db:studio    # prisma studio
npm run db:reset     # reset DB + seed (DANGEROUS)
```

---

## Lisensi

Internal project Zetech / PT3 Expo.
