# Shape Brief: Kasa Açık! V3 — Endüstriyel Oyun Arayüzü Dönüşüm Planı

> **Durum:** Onay bekliyor (`shape` aşaması tamamlandı; kaynak kodlarda hiçbir değişiklik yapılmadı).
> **Kapsam:** Tüm Kasa Açık! V3 ekranları ve bileşenleri (`IntroScreen`, `Header/Nav`, `Atölye`, `Mağaza`, `Envanter & 3D Tezgâh`, `3D Montaj Eğitimi & Kılavuz`, `Müşteri Siparişleri`, `UstaBench`, `UEFI BIOS`, `Ayarlar & Rehber Modalları`).

## 1. Görev, Kitle ve Ziyaretçi Modu
- **Birincil Kitle:** Türkçe bilgisayar donanımı ve montajı öğrenen yeni başlayanlar ve öğrenciler (özellikle 1280×720–1440×900 ekranlı, dahili GPU'lu mütevazı dizüstü bilgisayarlar; çevrimdışı tek dosya `Kasa-Acik.html` kullanımı).
- **Yüzey Modları:**
  - `IntroScreen`: **Experience / Entry** (oyun atmosferine hızlı ve net giriş, gereksiz pazarlama metinleri yok).
  - `Atölye`, `Mağaza`, `3D Tezgâh`, `UstaBench`, `Siparişler`, `3D Montaj Eğitimi`, `BIOS`, `Ayarlar`: **Operate** (görev odaklı, taraması hızlı, tutarlı ve düşük bilişsel yüklü teknik tezgâh).
  - `Kılavuz` & `Nasıl Oynanır?`: **Read** (yüksek okunabilirlikli teknik şema ve adım rehberi).

## 2. Hedef Çıktı ve Ürün Gerçeği
- **Birincil Görev:** Öğrencinin hata yapmadan uyumlu parçaları seçmesi, kasayı bütçe ve donanım kurallarına uygun monte etmesi, `UstaBench` ile doğrulaması, teslim etmesi veya `3D Montaj Eğitimi`nde vidalama/macun/kablolamayı tamamlayıp UEFI BIOS'a ulaşması.
- **Korunacak Ürün Gerçekleri:** A1/A2★/B1/B2★ Çift Kanal RAM fiziği, Güç/POST/UEFI BIOS ayrımı, termal macun `+22 °C` / `%12` kısılma, TDP/PSU ve darboğaz telemetrisi, 27 parça kataloğu, Türkçe dil, v1/v2 `localStorage` kayıt uyumu, V3 talebe bağlı 3D render/instancing/lazy-loading ve sıfır harici CDN'li tek dosya `Kasa-Acik.html`.

## 3. Seçilen Görsel ve Etkileşim Yönü (Endüstriyel Oyun Arayüzü)
- **Görsel Kimlik — "Hassas Donanım Test Tezgâhı (Precision Benchtop Hardware UI)":**
  - Yuvarlatılmış SaaS kartları (`10px–20px–999px` haplar), renkli parlamalar (`box-shadow` glow), cam bulanıklığı (`backdrop-filter`) ve pazarlama hero afişleri terk edilir.
  - Yerine **mat anotlanmış çelik/grafit** yüzey katmanları (`--bg`, `--surface`, `--panel`, `--panel-hi`), **keskin 2px–4px teknik köşe yarıçapları**, 1px yüksek kontrastlı yapısal çerçeveler, köşe çentikli/çizgili endüstriyel başlık şeritleri ve kontrollü sinyal vurguları (varsayılan Endüstriyel Amber/Bakır veya revize edilmiş Atölye Camgöbeği — 3 tema da `%100` token tabanlı, sıfır sabit hex sızıntısı) geçer.
- **Tipografi Sistemi (Sıfır Harici Font, Yerel/Sistem Yığını):**
  - Display `"Arial Black"` (`-0.07em`) kaldırılır; yerine net geometrik/teknik ağırlıklı sistem sans (`"Segoe UI", Inter, system-ui, sans-serif`, ağırlıklar standart `400 / 600 / 700 / 800`) + tüm sayılar, fiyatlar, Watt/°C/RPM/puan ve yuva kodları için `font-variant-numeric: tabular-nums` zorunlu monospace (`"Cascadia Code", Consolas, monospace`).
  - Minimum okunabilir yazı tabanı `12px` (yalnızca kompakt 3D pin/etiketlerde `11px`); `9px–10.5px` tamamen kaldırılır.
- **Sıfır Ağır Efekt Politikası (CPU/GPU/RAM/VRAM Önceliği):**
  - Tüm 8 `backdrop-filter: blur(...)` kuralı kaldırılır → yüksek kontrastlı opak/yarı-opak düz mat yüzeyler (`rgba(..., 0.94)`). WebGL üstünde sıfır framebuffer readback maliyeti.
  - 29 `box-shadow` yerine yalnızca modal/toast katmanında 2 hafif düz gölge; tüm `--glow` ve `filter: drop-shadow` kaldırılır.
  - `src/assets/intro-bg.gif` (427 KB sürekli CPU GIF çözümü, tek dosyada ~570 KB) kaldırılır → sıfır CPU maliyeti olan hafif statik vektör/CSS teknik ızgara + statik donanım silueti.
  - Tüm UI emojileri kaldırılıp `src/components/Icons.tsx` SVG setine taşınır.

## 4. Kapsam ve Sınırlar
- **Kapsam İçi:** CSS token mimarisi, tema birleştirme, erişilebilirlik (klavye vidalama/macun, `inert` çekmeceler, modal focus-trap, `prefers-reduced-motion`, ARIA rolleri), `1280px` ve `390px` taşma/kırpma düzeltmeleri, tüm 10 ekranın bilgi mimarisi ve yerleşim iyileştirmeleri, `Illustration.tsx` soğutucu taşması ve senkron render darboğazı çözümü.
- **Dokunulmayacaklar:** `src/game.ts`, `src/catalog.ts`, `src/storage.ts`, `src/training/trainingEngine.ts`, `src/training/trainingData.ts` oyun kuralları, matematiksel formüller, kayıt şeması ve test regresyon kontratları.
- **Anti-Hedefler:** SaaS panoları, dekoratif neon parlamalar, gereksiz animasyonlu arka planlar, harici Google Fonts/CDN ekleme, oyun mekaniklerini basitleştirme.

## 5. Durumlar ve Sınır Değerler
- İlk açılış (`hasProgress === false`) vs devam eden kariyer (`hasProgress === true`), Sandbox vs Kariyer, boş envanter/boş arama sonucu (`Filtreleri Temizle`), zarar eden satış (`profit < 0` onay diyaloğu), yetersiz PSU/eksik parça (`disabled` + net gerekçe), bozuk kayıt uyarısı (`Kariyer` + `Sandbox`), `low/medium/high` grafik profilleri, `prefers-reduced-motion: reduce`, `1280×720` dizüstü, `1440×900` masaüstü ve `390×844` dar ekran.

## 6. Ekran Bazlı Yerleşim ve Etkileşim Özeti
1. **Ana Menü (`IntroScreen`)**: İki dengeli sütun; `intro-bg.gif` yerine hafif teknik arka plan; ilk açılışta `3D Montaj Eğitimi` + `Kariyer Başlat` net hiyerarşisi; `Nasıl Oynanır?` ve `Ayarlar` alt yardımcı şeritte; pazarlama madde listesi yerine gerçek kayıt/sipariş özeti; tema kartı `Ayarlar`'a taşınır.
2. **Üst Çubuk & Navigasyon (`Header`)**: `56px–60px` kompakt endüstriyel üst şerit; 3'lü `.theme-switcher` kaldırılır (`1280px` taşması tamamen biter); küresel `? Rehber` düğmesi eklenir; bildirim `.toast` sağ-alta taşınır (`nav` tıkanması biter).
3. **Atölye (`#home`)**: 350px pazarlama hero kaldırılır; yerine 110px kompakt "Atölye Durum Şeridi" + üstte doğrudan `Aktif Sipariş` (tüm donanım gereksinim çipleriyle) ve 3 iş istasyonu kartı — `1280×720`'de tamamı tek ekrana sığar.
4. **Mağaza (`#shop`)**: Üst bağlam çubuğuna canlı `Kurulum Maliyeti / Müşteri Bütçesi / Kalan Kâr` göstergesi; `Sadece Uyumlu` filtresi envanterdeki parçaları da dikkate alır; `Tümü` görünümünde kategori ayraçları; `.product-art { overflow: hidden }` + `InstancedMesh` bounding-box düzeltmesi ve boşta/boş-zamanlı kademeli SVG thumbnail üretimi; boş sonuçta `Filtreleri Temizle`.
5. **3D Tezgâh & Envanter (`Workbench`)**: Kenetlenebilir (docked) mat endüstriyel yan paneller (veya `<=1366px`'de ince 236px/256px çekmeceler, sıfır blur); `Kasayı Boşalt` 2 aşamalı onay; dolu yuvaya tıklama = incele (`Sök` ayrı kalır); tekil bağlamsal `Termal Macun Sür` aksiyonu; `T` (Macun) ve `P` (Güç) kısayol ayrımı; `inert` ile kapalı çekmece odak koruması.
6. **3D Montaj Eğitimi (`TrainingView`, `TrainingManual`)**: Üst çubuğa `Ayarlar` (grafik kalitesi) ve `Ses` eklenir; `1. Parçalar` aşamalı açılım (her hazırlık butonu yalnızca kendi parçasının bağlamında görünür — 20 eşzamanlı kontrolden 3–4'e düşer); `3. Kablolar` hedef başlıkları kategoriye göre filtrelenir; vidalama/macun basılı tutma düğmeleri `Space`/`Enter` klavye desteği alır; POST teşhis paneli 3D sahne üzerinde anında görünen kompakt çekmece/katman olur; `TrainingManual` 12 sayfa hızlı atlama çubuğu ve okunabilir `>=11px` tema-uyumlu SVG diyagramları alır.
7. **Müşteri Siparişleri (`OrdersView`)**: 3 teklif kartında `aria-pressed`; eksik gereksinimde `Müşteriye sat` devre dışı; `profit < 0` durumunda açık zarar onay adımı; `Teklifleri Yenile` aktif montaj/envanter varken onay ister.
8. **UstaBench (`BenchmarkView`)**: Hazır değilse `Testi çalıştır` devre dışı + birincil CTA `3D Tezgâha Dön`; test öncesi ön kontrol ile resmi test sonucu net ayrılır; CPU/GPU darboğaz açıklaması `title` yerine görünür alt satırda verilir.
9. **UEFI BIOS (`BiosOverlay`)**: Gerçekçi endüstriyel UEFI firmware düzeni (monospaced sistem başlığı, iki sütunlu donanım/termal tablosu, `evaluatePaste` ile dinamik sıcaklık/durum okuması, üst-sağ `×` ve arka plan tıklama kapatma).
10. **Ayarlar & Rehber Modalları (`SettingsModal`, `HowToPlayModal`)**: Ortak erişilebilir `<Modal>` (focus trap + odak geri yükleme + `Escape`); `Ayarlar` 2 sütunlu kompakt yerleşimle `1440×900`'de kaydırmasız sığar; `HowToPlayModal` güncel kısayollar (`T`, `P`, `R`, `H`, `Esc`) ve temiz öğretici dil kullanır.

## 7. Kesinleşen Kararlar ve Fazlama Planı

1. **Tema Stratejisi (Kesinleşti):** 3 tema (`Endüstriyel`, `Atölye`, `Siber-Lab`) %100 semantik CSS token temizliğiyle korunur; yeni kayıtlarda **varsayılan tema `Endüstriyel Servis` (`industrial`)** olur ve 3 temanın tamamı mat, keskin köşeli endüstriyel oyun diline hizalanır (mevcut `localStorage` kullanıcı tema seçimleri korunur).
2. **`intro-bg.gif` Kararı (Kesinleşti):** `src/assets/intro-bg.gif` korunur; ancak `@media (prefers-reduced-motion: reduce)` aktifken veya `Düşük` grafik profilinde (`data-gfx="low"`) hareketli GIF yerine sıfır CPU maliyetli statik kare/teknik arka plana düşürülür.
3. **Uygulama Fazlaması (Kesinleşti — 2 Faz):**
   - **Faz 1 (Teknik Temel, Erişilebilirlik, Taşma, Performans & Token Temizliği — P0/P1):**
     - `3D Montaj Eğitimi` vidalama/macun basılı tutma düğmelerine `Space`/`Enter` klavye desteği (`F1`).
     - `Kasayı Boşalt` 2 aşamalı onay (`F21`), dolu yuvaya tıklayınca sökme yerine inceleme (`F22`), bloklu `Testi çalıştır`/`Müşteriye sat` devre dışı + zararına satış & teklif yenileme onayı (`F27`, `F30`).
     - Ortak erişilebilir `<Modal>` (focus trap, odak geri yükleme, `Escape`) + `BiosOverlay` kapatma tutarlılığı (`F3`, `F37`).
     - Kapalı `Workbench` çekmecelerinde `inert` + `visibility: hidden` ve `<=1040px` çekmece düzeltmesi (`F2`); kamera arkasındaki 3D etiketlerin gizlenmesi (`F35`).
     - `prefers-reduced-motion: reduce` kuralları + `intro-bg.gif` statik düşüşü (`F4`).
     - Üst çubuktan 3'lü tema seçicinin kaldırılması (`1280×720` taşması biter, `F12`), küresel `? Rehber` düğmesi (`F13`), `.toast`'ın sağ-alta taşınması (`F7`) ve `390×844` Eğitim taşma düzeltmeleri.
     - `Illustration.tsx` `InstancedMesh` bounding-box + `.product-art { overflow: hidden }` soğutucu taşması ve aşamalı üretim düzeltmesi.
     - Tüm `backdrop-filter: blur(...)` ve ağır `--glow`/gölgelerin kaldırılması, 134 sabit hex + 25 `rgba()` + `TrainingManual` SVG'lerinin %100 CSS tokenlarına geçirilmesi (`F5`), varsayılan temanın `industrial` yapılması ve 6 ölü CSS sınıfının temizlenmesi.
     - Eksik ARIA/semantik düzeltmeler (`TrainingView` `<h1>`, `role="tablist"`, `aria-pressed`, `footer b` kontrastı).
   - **Faz 2 (Endüstriyel Oyun Görsel Dönüşümü & Ekran Bazlı UX — Faz 1 Onayı Sonrası):**
     - Mat anotlanmış endüstriyel oyun geometrisi (`2px–4px` köşeler, `tabular-nums`, `"Arial Black"` kaldırılması, `>=12px` yazı tabanı) ve tüm ham emojilerin `Icons.tsx` vektörleriyle değiştirilmesi (`F6`).
     - `IntroScreen` hiyerarşisi (ilk açılışta `3D Montaj Eğitimi` + `Kariyer`), `Atölye` 350px hero yerine kompakt durum şeridi + gereksinim çipli `Ticket` (`F14`, `F15`).
     - `Mağaza` canlı maliyet/kâr çubuğu, envanter dahil uyumluluk filtresi, kategori gruplama, `Filtreleri Temizle` ve terim ipuçları (`F16`–`F20`).
     - `3D Tezgâh` tekil macun CTA, `T`/`P` kısayol ayrımı, adım çubuğunda sipariş kısıtları ve daraltılmış mat yan paneller (`F23`–`F26`).
     - `3D Montaj Eğitimi` aşamalı açılım (20 → 3–4 bağlamsal kontrol), kategoriye göre filtrelenen kablo hedefleri, üst çubukta `Ayarlar`/`Ses`, sahne içi POST teşhis paneli, 12 sayfa atlamalı okunabilir `TrainingManual` (`F32`–`F36`).
     - `UstaBench` ön kontrol / resmi test ayrımı + görünür darboğaz açıklaması (`F28`, `F29`); `UEFI BIOS` firmware arayüzü ve dinamik macun sıcaklığı (`F37`); `Ayarlar` kaydırmasız 2 sütunlu kompakt düzen + güncel `HowToPlayModal` + Türkçeleştirilmiş `ErrorBoundary`.

