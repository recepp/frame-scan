# FrameScan — PVC Pencere & Net Cam Kesim Ölçüsü Hesaplama

İnşaat pencere boşluk ölçülerinden seçilen PVC profil marka/modeline göre net cam kesim ölçülerini hesaplayan, ölçekli inşaat cephe/kat modeli üzerinde görselleştiren, `maroto/v2` ile PDF kesim raporu ve login gerektirmeyen paylaşılabilir canlı rapor linki üreten tam yığın (Go + React) web uygulaması.

## Mimari

- **Backend (`/backend`)**: Go, `chi` router, GORM (`DATABASE_URL` ile PostgreSQL; lokalde otomatik pure-Go SQLite fallback), `maroto/v2` PDF raporu ve teknik kesim şeması.
- **Frontend (`/frontend`)**: React 19, TypeScript, Vite, Tailwind CSS, interaktif SVG inşaat cephe modeli ve kesit detay paneli.
- **Railway Single Service (`Dockerfile`)**: React build çıktısı Go sunucusu tarafından tek `$PORT` üzerinden servis edilir.

## Lokal Geliştirme

```bash
# 1. Backend
cd backend
go test ./...
go run ./cmd/server

# 2. Frontend (ayrı terminalde)
cd frontend
npm install
npm run dev
```

Frontend `http://localhost:5173`, Backend `http://localhost:8080` üzerinden çalışır. Lokalde demo admin hesabı: `admin@framescan.local` / `framescan123`.

Giriş ve kayıt uçları IP başına dakikada 10 istekle sınırlıdır.

## Railway Deployment (Tek Servis)

1. Repoyu Railway'e bağlayın (kök dizindeki `Dockerfile` ve `railway.json` otomatik algılanır).
2. Railway **Variables** bölümüne şunları ekleyin:
   - `JWT_SECRET` (**zorunlu**): en az 32 karakterlik rastgele değer, örn. `openssl rand -hex 32`. Tanımlı değilse sunucu başlamaz.
   - `ADMIN_PASSWORD` (en az 10 karakter) ve isteğe bağlı `ADMIN_EMAIL`: üretimde admin girişi için. Üretimde `admin@framescan.local / framescan123` demo hesabı oluşturulmaz; eski veritabanında bu şifre hâlâ duruyorsa `ADMIN_PASSWORD` ile değiştirilir, o da yoksa kilitlenir.
   - İsteğe bağlı PostgreSQL `DATABASE_URL`.
3. Tek URL üzerinden hem arayüz hem `/api/*`, `/r/{token}` ve `/share/{token}` rotaları çalışır.

