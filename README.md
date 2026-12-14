# Kasa Açık! v3.3.0

Kasa Açık!, Türkçe bir bilgisayar toplama ve dükkân simülasyonu. Uyumlu parçaları seç, bilgisayarı 3D ortamda kur, sistemi test et ve müşteri siparişlerini tamamla.

[Tarayıcıda oyna](https://emirozturkgithub.github.io/kasa-acik/) · [Sürüm ve indirme dosyaları](https://github.com/emirozturkgithub/kasa-acik/releases)

## Nasıl oynanır?

1. **Montaj Eğitimi** ile başla. Yan paneli aç, parçaları doğru yuvalara yerleştir, işlemciye termal macun sür ve soğutucuyu monte et.
2. Güç, ön panel, SATA ve fan kablolarını uygun soketlere bağla. Ardından güç düğmesine basıp sistemin açılışını kontrol et.
3. **Atölye** modunda bütçene ve müşterinin ihtiyacına uygun parçaları mağazadan al. Sistemi kur, UstaBench ile performansını ölç ve siparişi tamamla.

Kurulum gerektirmeyen sürüm için Releases bölümündeki `Kasa-Acik-v3.3.0.html` dosyasını indirip güncel, WebGL 2 destekli bir tarayıcıda aç.

## v3.3.0 yenilikleri

- Montaj Eğitimi'ne **3 farklı soğutucu seçeneği** eklendi: **Hyper 212 (Tek Kule)**, **DeepCool AK620 (Çift Kule)** ve **240mm AIO Sıvı Soğutucu** (4 pompa + 4 tavan radyatör vidası).
- **220V priz fişi, PSU şalteri (`0→1`) ve menteşeli arka yan kapak** eklendi; PSU montajından sonra kablo prize sürüklenip takılabiliyor.
- **Sürükle-bırak ve "Tak" butonları yenilendi:** Hem 3D sahnedeki hem sağ paneldeki **Tak** butonları kısa tıkta otomatik montaj yapıyor, basılı tutup sürükleyince doğrudan 3D sürükle-bırak başlatıyor.
- **3D hata düzeltmeleri:** Tek kule soğutucunun sürükle-bırak sırasında kaybolması ve 220V priz fişi sürüklenirken oluşan kablo ayrılması / grafik bozulması giderildi.
- **İşlemci ve ekran kartı yönlendirmeleri iyileştirildi:** İşlemci aşamasında kamera sokete odaklanıyor ve **Mandalı aç / Mandalı kapat** etiketi görünüyor; ekran kartı adımında hem **PCIe kapağı** hem **PCIe x16 mandalı** nabız animasyonuyla vurgulanıyor.
- **Talimatlar kapalıyken aşama gezintisi ve hizalama:** Talimatlar kapalı modda da `← / →` okları, aşama seçici ve 12 segmentli ilerleme çubuğu gösteriliyor; anakart #1 ve #6 vidalarının MOSFET/SATA yuvalarıyla üst üste binmesi düzeltildi.
- SSD ve HDD SATA veri kabloları ile CPU ve kasa fanı kablolarının boş uçları görünür ve sürüklenebilir.
- Ön fanların iç görünümü yenilendi. Kanatlar, motor göbekleri ve destek kolları açık metal ızgaranın arkasından görülebiliyor.
- Ön panele şeffaf kapak eklendi. Üst fan yuvaları büyütüldü ve radyatör montaj delikleriyle hizalandı.
- GitHub Pages ana sayfası oyunu doğrudan açıyor.

## Geliştirme

`source/` dizininde `npm install` ve `npm run dev` komutlarını çalıştır. Testler için `npm test`, derleme için `npm run build` kullan.

Son kablo, cam ve ızgara yamaları dağıtım HTML dosyalarındadır. TypeScript kaynakları bu yamalardan önceki sürümdür.
