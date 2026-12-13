import { useState, type KeyboardEvent } from 'react'
import { Icon } from '../components/Icons'
import { Modal } from '../components/Modal'
import { CABLES, SCREWS, TRAINING_PARTS, getHeaderDef } from './trainingData'
import { evaluatePaste, getScrewsForPart, type TrainingState } from './trainingEngine'

type BiosTab = 'overview' | 'hardware' | 'storage'

const BIOS_TABS: Array<{ id: BiosTab; label: string }> = [
  { id: 'overview', label: 'Sistem Özeti' },
  { id: 'hardware', label: 'Donanım & Bellek' },
  { id: 'storage', label: 'Depolama & Hatlar' },
]

export function BiosOverlay({
  open,
  state,
  onClose,
  onReset,
  onBackMenu,
}: {
  open: boolean
  state?: TrainingState
  onClose: () => void
  onReset: () => void
  onBackMenu: () => void
}) {
  const [tab, setTab] = useState<BiosTab>('overview')

  const totalParts = TRAINING_PARTS.length
  const installedParts = state
    ? TRAINING_PARTS.filter((p) => state.partsInstalled[p.id]).length
    : totalParts
  const totalScrews = SCREWS.length
  const tightenedScrews = state
    ? SCREWS.filter((s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1).length
    : totalScrews
  const totalCables = CABLES.length
  const connectedCables = state
    ? CABLES.filter((c) => state.cables[c.id].connected).length
    : totalCables

  const paste = state ? evaluatePaste(state) : null
  const pastePct = paste ? paste.amountPct : 65
  const cpuTempC = paste
    ? paste.readyForCooler
      ? paste.distanceFromCenter <= 0.14
        ? 37
        : 38
      : 46
    : 37
  const pasteIdeal = paste ? paste.readyForCooler : true

  const screwRatioLabel = (partId: (typeof TRAINING_PARTS)[number]['id']) => {
    const partScrews = getScrewsForPart(partId)
    if (partScrews.length === 0) return null
    const done = state
      ? partScrews.filter((s) => state.screws[s.id].placed && state.screws[s.id].progress >= 1).length
      : partScrews.length
    return `${done}/${partScrews.length} Vida`
  }

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
    let nextIndex = -1
    if (e.key === 'ArrowRight') nextIndex = (index + 1) % BIOS_TABS.length
    else if (e.key === 'ArrowLeft') nextIndex = (index - 1 + BIOS_TABS.length) % BIOS_TABS.length
    else if (e.key === 'Home') nextIndex = 0
    else if (e.key === 'End') nextIndex = BIOS_TABS.length - 1
    if (nextIndex === -1) return
    e.preventDefault()
    const nextTab = BIOS_TABS[nextIndex]
    setTab(nextTab.id)
    document.getElementById(`bios-tab-${nextTab.id}`)?.focus()
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      labelledBy="bios-title"
      cardClassName="bios-screen"
      cardTestId="bios-screen"
    >
      <div className="bios-top">
        <div className="bios-title-wrap">
          <span className="live powered">
            <i /> POST BAŞARILI · UEFI
          </span>
          <h2 id="bios-title">MSI B550M PRO · UEFI Firmware</h2>
          <span className="bios-meta">AM4 · DDR4 Çift Kanal · Simüle Donanım Denetimi</span>
        </div>

        <div className="bios-head-right">
          <div className="bios-badges" aria-label="POST doğrulama sayaçları">
            <span className="bios-badge ok">{installedParts}/{totalParts} Donanım</span>
            <span className="bios-badge ok">{tightenedScrews}/{totalScrews} Vida</span>
            <span className="bios-badge ok">{connectedCables}/{totalCables} Kablo</span>
          </div>
          <button type="button" className="close-btn" aria-label="BIOS ekranını kapat" onClick={onClose}>
            <Icon k="close" size={16} />
          </button>
        </div>
      </div>

      <div className="bios-tabs" role="tablist" aria-label="UEFI BIOS bölümleri">
        {BIOS_TABS.map((item, idx) => {
          const active = tab === item.id
          return (
            <button
              key={item.id}
              id={`bios-tab-${item.id}`}
              type="button"
              role="tab"
              aria-selected={active}
              aria-controls={`bios-panel-${item.id}`}
              tabIndex={active ? 0 : -1}
              className={active ? 'active' : ''}
              onClick={() => setTab(item.id)}
              onKeyDown={(e) => handleTabKeyDown(e, idx)}
            >
              {item.label}
            </button>
          )
        })}
      </div>

      {tab === 'overview' && (
        <div id="bios-panel-overview" role="tabpanel" aria-labelledby="bios-tab-overview" className="bios-tabpanel">
          <div className="bios-grid">
            <div className="bios-box">
              <h3>Platform &amp; İşlemci</h3>
              <div className="stat">
                <small>Anakart</small>
                <b>MSI B550M PRO ({screwRatioLabel('board')})</b>
              </div>
              <div className="stat">
                <small>İşlemci</small>
                <b>AMD Ryzen 5 5600 @ 3.50 GHz</b>
              </div>
              <div className="stat">
                <small>Bellek Yapısı</small>
                <b>16.384 MB DDR4-3200 (A2+B2)</b>
              </div>
              <div className="stat">
                <small>Ekran Kartı</small>
                <b>AMD Radeon RX 6600 8 GB</b>
              </div>
              <div className="stat">
                <small>Güç Kaynağı</small>
                <b>FSP Hydro K 600W ({state ? (state.psuFanDown ? 'Fan Aşağı' : 'Ters') : 'Fan Aşağı'})</b>
              </div>
            </div>

            <div className="bios-box">
              <h3>Depolama, Termal &amp; Fanlar</h3>
              <div className="stat">
                <small>SATA1 (SSD)</small>
                <b>Samsung 870 EVO 500 GB</b>
              </div>
              <div className="stat">
                <small>SATA2 (HDD)</small>
                <b>Seagate 1 TB 7200 RPM</b>
              </div>
              <div className="stat">
                <small>CPU Sıcaklığı (Sim.)</small>
                <b className={pasteIdeal ? 'text-good' : 'text-warn'}>
                  {cpuTempC} °C (Macun %{pastePct})
                </b>
              </div>
              <div className="stat">
                <small>CPU_FAN1 / SYS_FAN1</small>
                <b className="text-good">1240 RPM / 980 RPM</b>
              </div>
              <div className="stat">
                <small>Yan Kapak / JFP1</small>
                <b>{state && state.sidePanelOpen ? 'Kapak Açık' : 'Kapak Kapalı'} · JFP1 Doğru</b>
              </div>
            </div>
          </div>

          <div className="bios-banner">
            <Icon k="check" size={16} />
            <div>
              <strong>POST Tamamlandı — Kurulum Donanımı Doğrulandı</strong>
              <span>
                {installedParts} parça, {tightenedScrews} vida ve ön panel JFP1 polariteleri dahil {connectedCables} kablo doğrulandı. İşletim sistemi henüz kurulu değil; sonraki gerçek adım kurulum USB’si ile önyükleme yapmaktır.
              </span>
            </div>
          </div>
        </div>
      )}

      {tab === 'hardware' && (
        <div id="bios-panel-hardware" role="tabpanel" aria-labelledby="bios-tab-hardware" className="bios-tabpanel">
          <div className="bios-box">
            <div className="row">
              <h3>DIMM Bellek Yuvaları</h3>
              <span className="bios-badge ok">Çift Kanal (A2 + B2)</span>
            </div>
            <div className="dimm-mini-row" style={{ marginBottom: 4 }}>
              <div className="dimm-mini">
                <b>DIMM A1</b>
                <small>Boş</small>
              </div>
              <div className="dimm-mini filled prim">
                <b>DIMM A2 ★</b>
                <small>8 GB DDR4</small>
              </div>
              <div className="dimm-mini">
                <b>DIMM B1</b>
                <small>Boş</small>
              </div>
              <div className="dimm-mini filled prim">
                <b>DIMM B2 ★</b>
                <small>8 GB DDR4</small>
              </div>
            </div>
          </div>

          <div className="bios-box">
            <h3>Algılanan Donanım ve Mekanik Sabitleme</h3>
            <div className="bios-matrix">
              {TRAINING_PARTS.map((p) => {
                const ok = state ? state.partsInstalled[p.id] : true
                const screws = screwRatioLabel(p.id)
                return (
                  <div key={p.id} className="bios-item-row">
                    <div>
                      <b>{p.name}</b>
                      <small>{p.spec}</small>
                    </div>
                    <span className={ok ? 'bios-badge ok' : 'bios-badge warn'}>
                      {ok ? (screws ? `Algılandı · ${screws}` : 'Algılandı') : 'Yok'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      {tab === 'storage' && (
        <div id="bios-panel-storage" role="tabpanel" aria-labelledby="bios-tab-storage" className="bios-tabpanel">
          <div className="bios-box">
            <h3>SATA Depolama Portları</h3>
            <div className="bios-grid" style={{ marginTop: 8 }}>
              <div className="bios-item-row">
                <div>
                  <b>SATA1 · Samsung 870 EVO 500 GB</b>
                  <small>7-Pin Veri + 15-Pin Güç</small>
                </div>
                <span className="bios-badge ok">Çevrimiçi</span>
              </div>
              <div className="bios-item-row">
                <div>
                  <b>SATA2 · Seagate 1 TB 7200 RPM</b>
                  <small>7-Pin Veri + 15-Pin Güç</small>
                </div>
                <span className="bios-badge ok">Çevrimiçi</span>
              </div>
            </div>
          </div>

          <div className="bios-box">
            <h3>Anakart &amp; Güç Hatları ({connectedCables}/{totalCables})</h3>
            <div className="bios-matrix">
              {CABLES.map((c) => {
                const connected = state ? state.cables[c.id].connected : true
                const hdr = getHeaderDef(c.targetHeaderId)
                return (
                  <div key={c.id} className="bios-item-row">
                    <div>
                      <b>{c.shortLabel}</b>
                      <small>{hdr.label}</small>
                    </div>
                    <span className={connected ? 'bios-badge ok' : 'bios-badge warn'}>
                      {connected ? 'Bağlı' : 'Eksik'}
                    </span>
                  </div>
                )
              })}
            </div>
          </div>
        </div>
      )}

      <div className="bios-foot">
        <span className="bios-key-hint">
          <kbd>←</kbd> <kbd>→</kbd> Sekme · <kbd>Esc</kbd> Kapat
        </span>
        <div className="actions">
          <button type="button" className="primary" onClick={onClose}>
            3D Sahneyi İncele
          </button>
          <button type="button" className="secondary" onClick={onReset}>
            Eğitimi Sıfırla &amp; Tekrar Yap
          </button>
          <button type="button" className="subtle" onClick={onBackMenu}>
            Giriş Ekranına Dön
          </button>
        </div>
      </div>
    </Modal>
  )
}
