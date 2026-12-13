import { Icon } from './Icons'
import { Modal } from './Modal'

export function HowToPlayModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal open={open} onClose={onClose} labelledBy="howto-title" cardClassName="modal-card wide">
      <div className="modal-head">
        <div className="settings-head-left">
          <Icon k="book" size={18} />
          <h2 id="howto-title">Nasıl Oynanır?</h2>
        </div>
        <button type="button" className="close-btn" aria-label="Rehberi kapat" onClick={onClose}>
          <Icon k="close" size={16} />
        </button>
      </div>

      <div className="guide-grid">
        <div className="guide-block">
          <h3>1. Doğru Montaj Sırası</h3>
          <ol>
            <li>Önce <b>Kasa</b> parçasını tezgâha yerleştir.</li>
            <li>Ardından <b>Anakart</b> ve <b>Güç Kaynağı (PSU)</b> montajını yap (PSU anakarttan önce de takılabilir).</li>
            <li>Anakart takılınca <b>İşlemci (CPU)</b>, <b>RAM</b> modülleri, <b>M.2 SSD</b> ve <b>Ekran Kartı</b> yuvaları açılır.</li>
            <li>Soğutucudan önce işlemciye mutlaka <b>Termal Macun</b> sür.</li>
          </ol>
        </div>

        <div className="guide-block">
          <h3>2. Çift Kanal (Dual Channel) RAM Kuralı</h3>
          <p>
            Anakart üzerinde <b>A1, A2★, B1, B2★</b> olmak üzere 4 bellek kanalı yuvası vardır.
            Bellekler <b>tek modül</b> olarak satılır ve her kanala elle takılır.
          </p>
          <div className="dimm-diagram" aria-label="DIMM yerleşim şeması">
            <div className="dimm-slot">A1<small>Boş</small></div>
            <div className="dimm-slot best">A2 ★<small>Modül 1</small></div>
            <div className="dimm-slot">B1<small>Boş</small></div>
            <div className="dimm-slot best">B2 ★<small>Modül 2</small></div>
          </div>
          <small>
            İki modülü de aynı kanala (örn. A1+A2) takarsan <b>Tek Kanal</b> çalışır! Karşılıklı <b>A2 + B2</b> yuvalarına takarak <b>+%25 RAM</b> ve <b>+%6 CPU</b> performansı alırsın.
          </small>
        </div>

        <div className="guide-block">
          <h3>3. Termal Macun &amp; Güç (Watt)</h3>
          <ul>
            <li>Macun sürmeden soğutucu takarsan işlemci <b>+22 °C</b> ısınır ve <b>%12</b> termal kısılmaya uğrar.</li>
            <li>Sistem toplam güç tüketimi (TDP), PSU kapasitesini aşarsa UstaBench testi başlamaz.</li>
          </ul>
        </div>

        <div className="guide-block">
          <h3>4. Kâr, İade ve Kısayollar</h3>
          <ul>
            <li>Mağazada sipariş hedefini, parça puanını ve anakart/CPU uyumluluğunu kontrol et.</li>
            <li>Satış ekranında maliyet ve <b>net kâr/zarar</b> tutarına dikkat et; kullanılmayan parçaları mağazaya iade edebilirsin.</li>
            <li>
              3D Tezgâh Kısayolları: <kbd>R</kbd> Kamera · <kbd>T</kbd> Macun · <kbd>P</kbd> Güç · <kbd>H</kbd> Odak · <kbd>Esc</kbd> Seçimi Kaldır
            </li>
          </ul>
        </div>
      </div>

      <div className="modal-foot">
        <button type="button" className="primary" onClick={onClose}>
          Anladım, Başlayalım <Icon k="arrow" size={16} />
        </button>
      </div>
    </Modal>
  )
}
