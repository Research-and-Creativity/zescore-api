# Panduan Update Backend ZeScore di Server

## Versi Baru: v2.6.1
- **Perubahan utama**: Endpoint import CSV/Excel user (mahasiswa & dosen)
- **Endpoint baru**: `POST /api/v1/admin/users/import`
- **Dependency baru**: `xlsx` (sudah di package.json)

---

## 1. Pull Kode Terbaru

```bash
cd /path/to/zescore-api
git fetch origin
git checkout main
git pull origin main
# atau checkout tag spesifik:
git checkout v2.6.1
```

---

## 2. Install Dependencies

```bash
npm ci
# atau jika ingin update lockfile:
npm install
```

> **Catatan**: Dependency `xlsx` dan `multer` sudah ada di package.json. `multer` sudah terinstall sebagai dependency sebelumnya.

---

## 3. Build TypeScript

```bash
npm run build
```

Output akan di folder `dist/`. Pastikan tidak ada error TypeScript.

---

## 4. Restart Aplikasi

### Jika pakai PM2:
```bash
pm2 restart zescore-api
# atau kalau nama beda:
pm2 restart all
pm2 logs zescore-api  # cek log
```

### Jika pakai systemd:
```bash
sudo systemctl restart zescore-api
sudo journalctl -u zescore-api -f  # cek log
```

### Jika pakai Docker:
```bash
docker compose down
docker compose build --no-cache
docker compose up -d
docker compose logs -f api
```

### Jika pakai Vercel (serverless):
- Push ke main branch akan auto-deploy
- Atau manual: `vercel --prod`

---

## 5. Verifikasi Endpoint Baru

Test import user (butuh token admin):

```bash
# 1. Login dulu dapat token
curl -X POST https://api.domain.com/api/v1/auth/login/admin \
  -H "Content-Type: application/json" \
  -d '{"id":"admin_id","password":"password"}'

# 2. Test import mahasiswa (pakai token dari step 1)
curl -X POST https://api.domain.com/api/v1/admin/users/import \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "type=mahasiswa" \
  -F "file=@template-import-mahasiswa.csv"

# 3. Test import dosen
curl -X POST https://api.domain.com/api/v1/admin/users/import \
  -H "Authorization: Bearer YOUR_TOKEN" \
  -F "type=dosen" \
  -F "file=@template-import-dosen.csv"
```

**Response sukses contoh:**
```json
{
  "imported": 5,
  "skipped": [
    {"id":"2111001","name":"Budi Santoso","reason":"sudah terdaftar"}
  ],
  "errors": []
}
```

---

## 6. Template CSV untuk Testing

### Mahasiswa (template-import-mahasiswa.csv)
```csv
No.,Nama,NIM
1,Budi Santoso,2111001
2,Siti Aminah,2111002
3,Ahmad Rahman,2111003
```

### Dosen (template-import-dosen.csv)
```csv
DOSEN,KODE,NIK/NIP,NIDN,EMAIL
Dr. Budi Santoso,DS001,197001012000121001,123456789,budi@univ.ac.id
Prof. Siti Aminah,DS002,197502022001232002,987654321,siti@univ.ac.id
```

---

## 7. Rollback (Jika Ada Masalah)

```bash
# Kembali ke tag sebelumnya
git checkout v2.6.0
npm ci
npm run build
pm2 restart zescore-api
```

---

## 8. Checklist Post-Deploy

- [ ] `npm run build` berhasil tanpa error
- [ ] Aplikasi restart normal (cek log)
- [ ] Endpoint `/health` return 200
- [ ] Login admin masih bekerja
- [ ] Import mahasiswa CSV sukses
- [ ] Import dosen CSV sukses
- [ ] Duplikat benar-benar diskip (tidak error 500)
- [ ] Data di database konsisten (cek `prisma studio` jika perlu)

---

## Catatan Tambahan

- File upload pakai `multer.memoryStorage()` → file dibaca di memory, tidak perlu folder upload
- Max file size default multer: unlimited (bisa dibatasi di `multer({ limits: { fileSize: 5*1024*1024 } })` jika perlu)
- Validasi header **strict** — CSV harus punya header persis sesuai template
- Encoding CSV: UTF-8 (support BOM)