# Kasa Açık! v3.3.0

Kasa Açık!, Türkçe bir bilgisayar toplama ve dükkân simülasyonu. Uyumlu parçaları seç, bilgisayarı 3D ortamda kur, sistemi test et ve müşteri siparişlerini tamamla.

[Tarayıcıda oyna](https://www.google.com/search?q=https%3A%2F%2Femirozturkgithub.github.io%2Fkasa-acik%2F) · [Sürüm ve indirme dosyaları](https://github.com/emirozturkgithub/kasa-acik/releases)

## Nasıl oynanır?

1. **Montaj Eğitimi** ile başla. Yan paneli aç, parçaları doğru yuvalara yerleştir, işlemciye termal macun sür ve soğutucuyu monte et.
2. Güç, ön panel, SATA ve fan kablolarını uygun soketlere bağla. Ardından güç düğmesine basıp sistemin açılışını kontrol et.
3. **Atölye** modunda bütçene ve müşterinin ihtiyacına uygun parçaları mağazadan al. Sistemi kur, UstaBench ile performansını ölç ve siparişi tamamla.

Kurulum gerektirmeyen sürüm için Releases bölümündeki `Kasa-Acik-v3.3.0.html` dosyasını indirip güncel, WebGL 2 destekli bir tarayıcıda aç.

## v3.3.0 yenilikleri

- SSD ve HDD SATA veri kabloları ile CPU ve kasa fanı kablolarının boş uçları görünür ve sürüklenebilir.
- Ön fanların iç görünümü yenilendi. Kanatlar, motor göbekleri ve destek kolları açık metal ızgaranın arkasından görülebiliyor.
- Ön panele şeffaf kapak eklendi. Üst fan yuvaları büyütüldü ve radyatör montaj delikleriyle hizalandı.
- GitHub Pages ana sayfası oyunu doğrudan açıyor.
- Parça fiyatları ve müşteri sipariş bütçeleri güncel 2026 Türkiye donanım piyasasına (60.000 ₺ başlangıç bakiyesi) uyarlandı ve katalog son sayfa sıfırlama butonu düzeltildi.

## Geliştirme

`source/` dizininde `npm install` ve `npm run dev` komutlarını çalıştır. Testler için `npm test`, derleme için `npm run build` kullan.

Son kablo, cam ve ızgara yamaları dağıtım HTML dosyalarındadır. TypeScript kaynakları bu yamalardan önceki sürümdür.
