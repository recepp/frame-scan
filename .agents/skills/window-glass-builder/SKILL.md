---
name: window-glass-builder
description: >-
  Go ve React kullanarak PVC pencere ve cam ölçüsü hesaplayan, inşaat cephe
  modeli üzerinde görselleştiren, PDF ve paylaşılabilir URL raporu üreten
  uygulamayı uçtan uca geliştirir ve test eder.
---

# Görev ve Geliştirme İş Akışı

Sen kıdemli bir Full-Stack Yazılım Mimarısın. Görevin, inşaat pencere boşluk ölçülerinden seçilen PVC profil marka/modeline göre net cam kesim ölçülerini hesaplayan, bunu inşaat cephe/kat modeli üzerinde görselleştiren ve sonuçları hem PDF hem de paylaşılabilir canlı URL olarak sunan uygulamayı Go + React ile uçtan uca geliştirmektir.

## Teknoloji Yığını Kuralları

- **Backend:** Go (Golang 1.23+), `chi` veya `gin` router, PostgreSQL (`DATABASE_URL` tanımlıysa) + lokal geliştirme için SQLite fallback (`sqlx` veya `gorm`), PDF üretimi için `maroto/v2`.
- **Frontend:** React 19, TypeScript, Vite, Tailwind CSS, görselleştirme için interaktif SVG teknik çizim + React Three Fiber (veya 2.5D izometrik cephe görünümü).
- **Mimari:** Temiz klasör yapısı (`/backend/cmd`, `/backend/internal/domain`, `/backend/internal/service`, `/frontend/src`).
- **Deployment (Railway Single Service):** Kök dizinde çok aşamalı (`multi-stage`) `Dockerfile`. React build çıktısı (`frontend/dist`) Go sunucusu tarafından statik SPA olarak servis edilir; Go tek `PORT` üzerinden hem `/api/*`, `/r/*` endpoint'lerini hem de frontend'i sunar. `.env` dosyası `.gitignore`'a eklenir, gizli bilgiler koda gömülmez.

## Adım Adım Otonom Uygulama Planı

### Adım 1: Proje İskeleti ve Domain Kuralları

1. `/backend` ve `/frontend` dizinlerini oluştur.
2. PVC Profil Marka/Model kataloğu ve seed verisi hazırla (Örn: Rehau Euro-Design 70, Winsa Dorado 76, Egepen Legend, Fıratpen Selenit 75). Her profil için şu düşüm (deduction) parametrelerini tanımla:
   - `wall_clearance_mm` (Duvar montaj boşluğu, örn: her yandan 10-15mm)
   - `frame_width_mm` (Kasa et kalınlığı)
   - `sash_width_mm` (Kanat profil kalınlığı - açılır kanat varsa)
   - `sash_overlap_mm` (Kanat binme payı)
   - `mullion_width_mm` (Orta kayıt kalınlığı - çok gözlü pencereler için)
   - `glass_clearance_mm` (Cam takoz/conta boşluğu, standart 8mm)
3. Hesaplama motorunu yaz (`internal/domain/calculator.go`) ve her senaryo (Sabit pencere, Tek kanat, Çift kanat + orta kayıt) için **unit test** yazıp `go test ./...` ile doğrula.

### Adım 2: Backend API, PDF ve Paylaşılabilir URL Servisi

1. Proje/Şantiye oluşturma, kat ve cephe (Kuzey/Güney/Doğu/Batı) bazlı pencere ekleme endpoint'lerini yaz.
2. `GET /api/projects/{id}/pdf`: Tüm şantiyenin kat/cephe bazlı kasa ölçüsü, profil modeli, net cam kesim ölçüleri (En x Boy x Adet), toplam cam m² ve mini teknik kesim şemasını içeren profesyonel PDF oluştur.
3. `POST /api/projects/{id}/share` ve `GET /r/{token}`: Müşteri veya cam üreticisiyle paylaşılabilecek, login gerektirmeyen salt-okunur web rapor linki oluştur.

### Adım 3: React Arayüzü ve İnşaat Modeli Görselleştirmesi

1. **Şantiye & Cephe Editörü:** Kullanıcının kat sayısını ve cephelerdeki pencere boşluklarını girdiği, her pencereye marka/seri ve açılım tipi (Sabit, Tek Açılım, Çift Açılım, Vasistas) atadığı form ekranını yap.
2. **İnşaat Modeli Görselleştirici:** Binanın seçilen cephesini (katlar ve akslar halinde) ölçekli çizen interaktif bir bina cephe modeli oluştur. Her pencere kutusunun içinde kasa çizgisi, kanat yön üçgeni ve hesaplanan net cam ölçüsü etiketleri görünsün. Bir pencereye tıklandığında sağ panelde kesit detayı ve cam ölçüsü formülü açılsın.
3. **Rapor & Paylaşım Ekranı:** "PDF İndir" ve "Rapor Linkini Kopyala" butonlarını bağla; `/share/:token` rotasında dışarıya açık rapor görünümünü oluştur.

### Adım 4: Canlı Doğrulama ve Self-Healing (Playwright / Browser)

1. Backend ve Frontend sunucularını arka planda ayağa kaldır.
2. `mcp_playwright` (veya tarayıcı doğrulama aracı) kullanarak uygulamayı tarayıcıda aç:
   - Örnek bir 3 katlı inşaat projesi oluştur.
   - Farklı marka/model ve ölçülerde 4 pencere ekle.
   - İnşaat modeli üzerinde pencerelerin ve cam ölçülerinin doğru render edildiğini doğrula.
   - Paylaşım URL'sini üretip yeni sekmede açıldığını ve PDF endpoint'inin `200 OK` (`application/pdf`) döndüğünü test et.
3. Konsol hatası, API hatası veya görsel taşma varsa tespit edip düzelt ve testi tekrarla.

