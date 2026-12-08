# Kasa Açık! v3.0

Türkçe bilgisayar toplama, 3D montaj eğitimi ve dükkân simülasyonu. Hemen oynamak için `Kasa-Acik.html` dosyasını güncel bir tarayıcıda açabilir veya yerel geliştirme sunucusunu çalıştırabilirsin (3D tezgâh WebGL 2 kullanır).

## v3.0 Optimizasyon ve Kalite İyileştirmeleri

- **İsteğe Bağlı (Demand-Driven) 3D Render Motoru**: Hem 3D Tezgâh hem de 3D Montaj Eğitimi sahneleri boşta/kapalıyken ve arka plan sekmesinde 0 kare/sn harcar; yalnızca kamera hareketi, montaj animasyonu veya açık sistem fan/RGB efektleri sırasında çizim yapar.
- **GPU Draw-Call ve Bellek Optimizasyonu**: Paylaşımlı geometri havuzu, `InstancedMesh` fan/ızgara/kanat birleştirmesi, yuva bazlı artımlı (incremental) 3D güncelleme ve paylaşımlı vida/başlık/şırınga kaynaklarıyla draw-call sayısı %36–%62, benzersiz geometri sayısı %55–%71 azaltıldı.
- **Tembel Yükleme (Lazy Loading) & Hafif Başlangıç Paketi**: 3D Montaj Eğitimi, 3D Tezgâh ve Mağaza modülleri isteğe bağlı yüklenir; başlangıç JavaScript paketi %86+ küçültüldü.
- **Uyarlanabilir Grafik Kalitesi (Düşük / Orta / Yüksek)**: Ayarlar penceresinde düşük donanımlı bilgisayarlar için DPR, kenar yumuşatma (AA), ışıklandırma ve RGB efektlerini dengeleyen 3 hazır profil.
- **Güç / POST / UEFI BIOS Ayrımı & Darboğaz Analizi**: Elektrik gücü ile POST aşaması net biçimde ayrıldı; UstaBench ekranına deterministik CPU/GPU darboğaz telemetrisi ve simülasyon açıklaması eklendi.
- **Veri Bütünlüğü ve Kayıt Sertleştirmesi**: Ekonomi işlemlerinde `NaN`/`Infinity`/geçersiz adet koruması, domain seviyesinde satış/benchmark doğrulaması, eğitim modunda yan kapak fizik kuralları ve geriye dönük uyumlu kayıt iyileştirmesi (v1 ve v2 kayıtları korunur).

## Yerel Geliştirme ve Komutlar

Node.js 20+ ile proje klasöründe:

```sh
npm.cmd run dev          # http://127.0.0.1:5177/ (Performans göstergesi: ?perf=1)
npm.cmd test             # Oyun, kayıt ve eğitim regresyon testleri
npm.cmd run build        # TypeScript + Vite üretim derlemesi
npm.cmd run build:single # Tek dosya Kasa-Acik.html üretimi
```
