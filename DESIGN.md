---
name: "Kasa Açık! v3.0 (Faz 2C — UEFI BIOS, UstaBench, İş Emirleri & Ayarlar Tamamlandı)"
description: "Endüstriyel PC Servis Tezgâhı v3.0: Faz 1, Faz 2A, Faz 2B, Depolama/Kablo Gerçekçiliği Hotfix ve Faz 2C (UEFI BIOS Firmware, UstaBench Telemetrisi, Teknik İş Emirleri, İki Sütunlu Ayarlar & Ortak Arayüz Cilası) tamamlanmış tasarım sistemi."
colors:
  industrial-bg: "#111418"
  industrial-surface: "#171b21"
  industrial-panel: "#1d222a"
  industrial-panel-alt: "#15191f"
  industrial-panel-hi: "#252c36"
  industrial-line: "#323b47"
  industrial-line-strong: "#5c6878"
  industrial-primary: "#f59e0b"
  industrial-secondary: "#4fd1c5"
  industrial-accent-ink: "#170f02"
  industrial-accent-soft: "#2c2110"
  industrial-accent-border: "#8c621d"
  industrial-accent-hover: "#fbbf24"
  industrial-text: "#f2f4f7"
  industrial-text-secondary: "#cfd5df"
  industrial-muted: "#a4adba"
  semantic-good: "#52d896"
  semantic-good-bg: "#153024"
  semantic-warn: "#fbbf24"
  semantic-warn-bg: "#302413"
  semantic-danger: "#f87171"
  semantic-danger-bg: "#381a1e"
  workshop-bg: "#0b121e"
  workshop-panel: "#142131"
  workshop-primary: "#53ebdc"
  workshop-secondary: "#6ea8ff"
  cyber-bg: "#060914"
  cyber-panel: "#101833"
  cyber-primary: "#00f0ff"
  cyber-secondary: "#c484ff"
typography:
  display:
    fontFamily: "\"Bahnschrift\", \"DIN Alternate\", \"Segoe UI\", system-ui, -apple-system, sans-serif"
    fontSize: "clamp(38px, 4.8vw, 64px)"
    fontWeight: 700
    lineHeight: 0.98
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "\"Bahnschrift\", \"DIN Alternate\", \"Segoe UI\", system-ui, -apple-system, sans-serif"
    fontSize: "clamp(20px, 2.2vw, 32px)"
    fontWeight: 700
    lineHeight: 1.15
    letterSpacing: "-0.025em"
  title:
    fontFamily: "\"Bahnschrift\", \"DIN Alternate\", \"Segoe UI\", system-ui, -apple-system, sans-serif"
    fontSize: "16px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "-0.02em"
  body:
    fontFamily: "\"Bahnschrift\", \"DIN Alternate\", \"Segoe UI\", system-ui, -apple-system, sans-serif"
    fontSize: "14px"
    fontWeight: 400
    lineHeight: 1.45
    letterSpacing: "0em"
  label:
    fontFamily: "\"Cascadia Mono\", \"Cascadia Code\", \"SF Mono\", Consolas, ui-monospace, monospace"
    fontSize: "11px"
    fontWeight: 700
    lineHeight: 1.25
    letterSpacing: "0.06em"
rounded:
  xs: "2px"
  sm: "3px"
  md: "4px"
  pill: "999px"
spacing:
  xs: "6px"
  sm: "10px"
  md: "14px"
  lg: "20px"
  xl: "28px"
components:
  button-primary:
    backgroundColor: "{colors.industrial-primary}"
    textColor: "{colors.industrial-accent-ink}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  button-primary-hover:
    backgroundColor: "{colors.industrial-accent-hover}"
    textColor: "{colors.industrial-accent-ink}"
  button-secondary:
    backgroundColor: "{colors.industrial-panel-hi}"
    textColor: "{colors.industrial-text}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  button-subtle:
    backgroundColor: "{colors.industrial-panel-hi}"
    textColor: "{colors.industrial-text}"
    rounded: "{rounded.sm}"
    padding: "6px 10px"
    height: "31px"
  button-danger:
    backgroundColor: "{colors.semantic-danger-bg}"
    textColor: "#ffd6d6"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
    height: "40px"
  panel-default:
    backgroundColor: "{colors.industrial-panel}"
    textColor: "{colors.industrial-text}"
    rounded: "{rounded.sm}"
    padding: "14px"
  pill-default:
    backgroundColor: "{colors.industrial-accent-soft}"
    textColor: "{colors.industrial-primary}"
    rounded: "{rounded.xs}"
    padding: "5px 9px"
  input-search:
    backgroundColor: "{colors.industrial-panel}"
    textColor: "{colors.industrial-text}"
    rounded: "{rounded.sm}"
    padding: "9px 12px"
---

# Design System: Kasa Açık! v3.0 (Faz 2C Uygulama Durumu)

> **Durum:** Faz 1, Faz 2A, Faz 2B, Depolama/Kablo Konnektör Gerçekçiliği Hotfix ve **Faz 2C** (UEFI BIOS, UstaBench, Müşteri Siparişleri / İş Emirleri, Ayarlar ve Ortak Arayüz Cilası) tamamlanıp tarayıcıda ve çevrimdışı tek-dosya (`Kasa-Acik.html`) derlemesinde doğrulandı. Bağımsız final kalite ve performans denetimi kullanıcı onayı beklemektedir.

## Overview

**Creative North Star: "Endüstriyel PC Servis Tezgâhı — Fiziksel Tutarlılıklı 3D Donanım ve Teşhis Simülasyonu" (Faz 2C)**

Faz 2C ile oyunun kalan tüm operasyonel ve teşhis ekranları (**UEFI BIOS**, **UstaBench**, **İş Emirleri & Teslimat**, **Ayarlar** ve ortak modallar/hata yüzeyi), Faz 2A ve Faz 2B'de kurulan mat endüstriyel donanım estetiğine ve sıfır AI-slop kurallarına tam olarak hizalandı:

- **Sıfır Eyebrow, Sıfır Emoji, Tek Tip Köşe Yarıçapı (`2px–4px`):** Tüm Faz 2C ekranlarından `.eyebrow` üst etiketleri, `999px`/`50%`/`6px`/`8px` köşe sapmaları, `.bench-result` üzerindeki `.grid-bg` süslemesi ve `🏆` / `↻` / `×` metin/emoji işaretleri kaldırıldı; yerine [Icons.tsx](file:///c:/Users/Emir/.gemini/antigravity/scratch/kasa-acik-v2/src/components/Icons.tsx) SVG ikonları, `kbd` etiketleri ve `tabular-nums` monospaced veri satırları getirildi.
- **Doğrulanabilir Simülasyon Verisi:** Ekranlarda sahte/dekoratif overclock, XMP veya voltaj kontrolleri, uydurma yüzde ya da harici grafik kütüphanesi eklenmedi; yalnızca simülasyonun (`game.ts`, `trainingEngine.ts`) gerçekte ürettiği metrikler hafif CSS/SVG bileşenleriyle sunuldu.

## Colors & Typography

- **Üç Tema Tam Token Uyumlu:** `industrial` (yeni kullanıcı varsayılanı), `workshop` ve `cyber` temaları `:root` sonrası `0` sabit hex, `0` `backdrop-filter` ve `>=7.05:1` ana kontrast oranlarıyla korunur.
- **Çevrimdışı Endüstriyel Tipografi:** `"Bahnschrift", "DIN Alternate", "Segoe UI", system-ui, sans-serif` + `"Cascadia Mono", "Cascadia Code", Consolas, ui-monospace, monospace` (`tabular-nums`). Donanım marka etiketlerinde (`.product-brand`) Türkçe büyük harf bozulmasını (`LİAN Lİ`) önlemek için doğal marka yazımı (`Lian Li`, `NZXT`, `DeepCool`) korunur.

## 3D Workbench (`src/Workbench.tsx`)

- **Üst Komut Şeridi (`.wb-topbar`):** `3D Tezgâh X/8`, kariyer iş emri hedefi ve anlık donanım koşul rozetleri, yalnızca CPU takılıp soğutucu/macun yokken görünen tekil `Macun Sür (T)` aksiyonu, `Gücü Aç / Güç Açık (P)`, POST durum etiketi ve `3D Odak (H)`.
- **Ayrılmış Kısayollar:** `R` kamera sıfırlama, `T` termal macun, `P` güç aç/kapat, `H` 3D Odak (panelleri aç/kapat), `Esc` seçim/inceleme iptali. Tüm kısayollar açık `[role="dialog"]` modallarında ve form girişlerinde güvenli şekilde devre dışı kalır.
- **Etkileşim Güvenliği & Geri Bildirim:** Takılı yuvaya tıklamak inceleme çipini (`wb-inspector-chip` — soket/DDR, TDP/PSU W, puan + açık `Sök`) açar, parçayı kazara sökmez; `Kasayı Boşalt` satır içi onaylıdır; kapalı çekmeceler `inert` + `visibility: hidden` taşır; envanterde uyumsuz parçalar kırmızı `Uyumsuz` etiketiyle, 3D sahnede uyumlu yuvalar yeşil / uyumsuz aynı kategori yuvaları kırmızı çerçeveyle işaretlenir; `A2+B2` optimal doluyken ikincil boş `A1/B1` 3D pinleri gizlenir.

## Interactive 3D Assembly Training (`src/training/TrainingView.tsx`, `TrainingManual.tsx`)

- **Kompakt Üst Şerit:** `← Menü`, `3D Montaj Eğitimi`, `Parça X/9 · Vida X/21 · Kablo X/15`, canlı `POST` durum etiketi, `Kılavuz (X/12)`, `Güç Düğmesi / UEFI BIOS`, `Ses` (`training-sound-btn`), `Ayarlar` (`training-settings-btn`), satır içi onaylı `Sıfırla`.
- **URL Hash Senkronizasyonu:** Eğitime girildiğinde URL `#training` olarak güncellenir, menüye dönüldüğünde temizlenir.
- **Bağlamsal Görev Şeridi (`training-mission-bar`):** Canlı durumdan ilk tamamlanmamış aşamayı (`1..12`) türetir; tek tık `Odakla` ve ilgili sayfada `Kılavuz` açma sunar.
- **Aşamalı Sekmeler:** `1. Parçalar` (üstte tek satır Yan Kapak + her parça kartının içinde kendi hazırlık kontrolleri), `2. Vidalar` (bekleyen takılı parçalar en üstte, soğutucu çapraz 1→2→3→4 sırası işaretli, takılı olmayanlar tek satır özette), `3. Kablolar` (kategori sayaçları + kategori filtreli hedef başlık seçici).
- **Sahne İçi POST Teşhisi & Kılavuz:** Güç düğmesi eksikleri sahne içinde yüzen `.train-diag-overlay` panelinde gösterir (`Göster` kamerayı odaklar ve ilgili sekmeyi açar). `TrainingManual` 12 sayfalık hızlı atlama çubuğuna ve kaydırmadan bağımsız sabit alt çubuğa (`Önceki`, `Sonraki`, `Yuvayı Göster`) sahiptir.

## 3D Hardware Geometry & Performance Rules (`src/models.ts`, `src/training/trainingModels.ts`)

- **Düşük Poligon + Instancing:** Tüm yeni donanım ayrıntıları (ATX PSU ızgara çubukları, IEC C14 pimleri, kasa arka egzoz/PCIe panjurları, AK620 20 kanat ve 6 ısı borusu) paylaşılan `sharedBoxGeo` / `sharedCylGeo` havuzu ve `InstancedMesh` ile üretilir; harici doku, shader veya post-processing kullanılmaz.
- **Talebe Bağlı (Demand-Driven) Render:** Hem 3D Tezgâh hem 3D Montaj Eğitimi sahne boştayken `1–2 renders/s` düzeyinde durur; yalnızca kamera geçişi/sönümleme, çalışan fan/RGB veya aktif vida/macun tutma sırasında kare ister.

## Phase 2C Operational & Telemetry Surfaces

- **UEFI BIOS (`src/training/BiosOverlay.tsx`):** `MSI B550M PRO · UEFI Firmware` kabuğu `Sistem Özeti`, `Donanım & Bellek` ve `Depolama & Hatlar` okuma sekmeleri (`ArrowLeft` / `ArrowRight` / `Home` / `End` / `Escape`) sunar; canlı `TrainingState` verilerinden parça (`9/9`), vida (`21/21`), kablo (`15/15`) sayımlarını ve `evaluatePaste` tabanlı CPU simüle sıcaklığını gösterir.
- **UstaBench (`src/components/BenchmarkView.tsx`):** Ön kontrol (`ÖN KONTROL HAZIR`), engelli durum (`TEST ENGELLENDİ`), çalışan test (`role="progressbar"`) ve resmi sonuç (`RESMİ SONUÇ KAYITLI`) ayrıştırılmıştır. Hedef karşılaştırma çubuğu, CPU vs GPU puan çubukları, görünür darboğaz açıklaması, PSU güç payı, `88 °C` termal sınır okuması, RAM kanal şeması, depolama puanı, `%` paylı bileşen kırılımı ve simülasyon feragat notu içerir.
- **İş Emirleri & Teslimat (`src/components/OrdersView.tsx`):** Müşteri teklifleri gerçek gereksinim etiketli (`.offer-req-tag`) teknik servis iş emirlerine dönüştürüldü. Aktif teslimat dosyasında anlık 3 sütunlu finans defteri (`.order-ledger`), teslimat hazırlık rozeti (`.delivery-ready-pill`), gereksinim listesi, zararına satış inline onayı, makbuz modalı ve genişletilebilir teslimat kayıtları yer alır.
- **Ayarlar & Ortak Arayüz (`SettingsModal.tsx`, `HowToPlayModal.tsx`, `ErrorBoundary.tsx`):** Ayarlar `1366×768`'de kaydırmasız sığan 2 sütunlu ve 6 gruplu (`Grafik`, `Görünüm`, `Ses`, `Oynanış & Erişilebilirlik`, `Kontroller & Kısayollar`, `Kayıt Yönetimi`) yapıya taşındı; tarayıcı varsayılan onay kutusu/kaydırıcılar `accent-color: var(--cyan)` ile temalandırıldı ve `kbd` stil bileşeni eklendi.

## Tracked Performance Observations (For Independent Final Audit)

- **Faz 2B Bulgu Kaydı:** 3D Tezgâh draw call artışı (`83 → 122`), JS Heap artışı (`20.8 MB → 30.9 MB`), tam montajlı Eğitim sahnesi `48 FPS` ölçümü ve Tezgâh `%1` düşük FPS aralığı (`31–51 FPS`) bağımsız final denetimde kontrollü olarak doğrulanmak üzere kaydedildi.
- **Depolama/Kablo Hotfix Kaydı:** Eğitim Sayfa 6 yakın çekim sahnesinde girintili 7-pin/15-pin SATA yuvaları ve kalıplı fişler sonrası çizim çağrıları (`152 → 197`), geometri sayısı (`140 → 184`) ve üçgen sayısı (`10.324 → 11.008`, `83 FPS` korunarak) bağımsız final performans denetimi için kaydedildi.

## Do's and Don'ts

### Do:
- **Do** yeni 3D donanım ayrıntılarını paylaşılan geometri havuzu (`sharedBoxGeo` / `sharedCylGeo`) ve `InstancedMesh` ile ekleyin; kasa/RAM/VRM boşluklarını koordinat hesabıyla doğrulayın.
- **Do** 3D Tezgâh ve Eğitimde `demand` frameloop ile boşta sıfır sürekli render koruyun.
- **Do** tüm kısayolların açık modal ve metin girişleriyle çakışmamasını, tüm sürükleme/basılı tutma etkileşimlerinin `blur` / `pointercancel` ile temizlenmesini sağlayın.

### Don't:
- **Don't** `Arial Black`, `Inter`, `backdrop-filter: blur(...)`, dekoratif bloom/post-processing veya başlık üstü eyebrow eklemeyin.
- **Don't** `.wb-drawer` gibi mutlak konumlu çekmecelerde `align-self: start` bırakarak üst/alt kırpma sınırını bozmayın.
- **Don't** marka adlarına Türkçe yerelde `text-transform: uppercase` uygulamayın.
