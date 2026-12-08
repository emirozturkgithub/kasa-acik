import React, { useRef, useState } from 'react'
import { type Game, type GameMode } from '../game'
import { THEMES, exportSaveJson, type GraphicsQuality, type Settings } from '../storage'
import { Icon } from './Icons'
import { Modal } from './Modal'

export function SettingsModal({
  open,
  onClose,
  settings,
  onUpdateSettings,
  careerGame,
  onResetMode,
  onResetTraining,
  onImportCareer,
  hasCorruptSave,
}: {
  open: boolean
  onClose: () => void
  settings: Settings
  onUpdateSettings: (next: Settings) => void
  careerGame: Game
  onResetMode: (mode: GameMode) => void
  onResetTraining: () => void
  onImportCareer: (jsonText: string) => void
  hasCorruptSave: boolean
}) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [confirmTarget, setConfirmTarget] = useState<'career' | 'sandbox' | 'training' | null>(null)
  const [importError, setImportError] = useState('')

  if (!open) return null

  const activeTheme = THEMES.find((t) => t.id === settings.theme)

  const handleDownload = () => {
    const data = exportSaveJson(careerGame)
    const blob = new Blob([data], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = `kasa-acik-kayit-${new Date().toISOString().slice(0, 10)}.json`
    a.click()
    URL.revokeObjectURL(url)
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setImportError('')
    const reader = new FileReader()
    reader.onload = () => {
      try {
        onImportCareer(String(reader.result ?? ''))
        onClose()
      } catch (err) {
        setImportError((err as Error).message)
      }
    }
    reader.readAsText(file)
    e.target.value = ''
  }

  return (
    <Modal open={open} onClose={onClose} labelledBy="settings-title" cardClassName="modal-card settings-modal">
      <div className="modal-head">
        <div className="settings-head-left">
          <h2 id="settings-title">Ayarlar</h2>
          <span className="settings-status-tag">Yerel Depolama</span>
        </div>
        <button type="button" className="close-btn" aria-label="Ayarları kapat" onClick={onClose}>
          <Icon k="close" size={16} />
        </button>
      </div>

      <div className="settings-grid">
        {/* Left Column: Graphics, Appearance, Audio */}
        <div className="settings-col">
          <section className="settings-group" aria-label="Grafik ayarları">
            <h3 className="settings-group-title">
              <Icon k="layers" size={14} /> Grafik
            </h3>

            <div className="setting-row setting-row-col">
              <div>
                <b>3D Grafik Kalitesi</b>
                <small>
                  {settings.graphicsQuality === 'low'
                    ? 'Düşük: 1× çözünürlük, kenar yumuşatma kapalı, statik giriş arka planı'
                    : settings.graphicsQuality === 'high'
                    ? 'Yüksek: 2× çözünürlük, tam ışıklandırma ve RGB efektleri'
                    : 'Orta (Önerilen): 1.5× çözünürlük, dengeli ışık ve düşük GPU tüketimi'}
                </small>
              </div>
              <div className="quality-group" role="radiogroup" aria-label="3D Grafik Kalitesi">
                {(
                  [
                    ['low', 'Düşük'],
                    ['medium', 'Orta'],
                    ['high', 'Yüksek'],
                  ] as Array<[GraphicsQuality, string]>
                ).map(([q, label]) => (
                  <button
                    key={q}
                    type="button"
                    role="radio"
                    aria-checked={settings.graphicsQuality === q}
                    data-testid={`quality-${q}`}
                    className={settings.graphicsQuality === q ? 'active' : ''}
                    onClick={() =>
                      onUpdateSettings({
                        ...settings,
                        graphicsQuality: q,
                        highDpr: q !== 'low',
                      })
                    }
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            <label className="setting-row">
              <div>
                <b>3D Fan ve RGB Animasyonları</b>
                <small>Sistem açıkken fan dönüşü ve RGB nefes efekti</small>
              </div>
              <input
                type="checkbox"
                checked={settings.fanAnimations}
                onChange={(e) => onUpdateSettings({ ...settings, fanAnimations: e.target.checked })}
              />
            </label>
          </section>

          <section className="settings-group" aria-label="Görünüm ayarları">
            <h3 className="settings-group-title">
              <Icon k="eye" size={14} /> Görünüm
            </h3>

            <div className="setting-row setting-row-col">
              <div>
                <b>Arayüz Teması</b>
                <small>{activeTheme?.desc}</small>
              </div>
              <div className="quality-group" role="radiogroup" aria-label="Arayüz Teması">
                {THEMES.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    role="radio"
                    aria-checked={settings.theme === t.id}
                    data-testid={`theme-${t.id}`}
                    className={settings.theme === t.id ? 'active' : ''}
                    onClick={() => onUpdateSettings({ ...settings, theme: t.id })}
                  >
                    <i className="theme-btn-dot" style={{ background: t.swatch }} />
                    {t.short}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="settings-group" aria-label="Ses ayarları">
            <h3 className="settings-group-title">
              <Icon k="volumeOn" size={14} /> Ses
            </h3>

            <label className="setting-row">
              <div>
                <b>Ses Efektleri</b>
                <small>Montaj, tıklama, güç ve satış sesleri</small>
              </div>
              <input
                type="checkbox"
                checked={settings.soundEnabled}
                onChange={(e) => onUpdateSettings({ ...settings, soundEnabled: e.target.checked })}
              />
            </label>

            <label className="setting-row">
              <div>
                <b>
                  Ses Düzeyi (<span className="tabular-nums">%{Math.round(settings.volume * 100)}</span>)
                </b>
                <small>WebAudio efekt yüksekliği</small>
              </div>
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={settings.volume}
                disabled={!settings.soundEnabled}
                aria-label="Ses düzeyi"
                onChange={(e) => onUpdateSettings({ ...settings, volume: Number(e.target.value) })}
              />
            </label>
          </section>
        </div>

        {/* Right Column: Gameplay, Accessibility, Controls, Save Management */}
        <div className="settings-col">
          <section className="settings-group" aria-label="Oynanış ve erişilebilirlik ayarları">
            <h3 className="settings-group-title">
              <Icon k="target" size={14} /> Oynanış &amp; Erişilebilirlik
            </h3>

            <label className="setting-row">
              <div>
                <b>Montaj İpuçları</b>
                <small>Tezgâhta eksik parça ve RAM kanal önerilerini göster</small>
              </div>
              <input
                type="checkbox"
                checked={settings.showHints}
                onChange={(e) => onUpdateSettings({ ...settings, showHints: e.target.checked })}
              />
            </label>

            <div className="setting-info-row">
              <small>Azaltılmış Hareket &amp; Klavye</small>
              <span>Sistem hareket tercihi otomatik uygulanır · Modal odak kilidi etkin</span>
            </div>
          </section>

          <section className="settings-group" aria-label="Kontroller ve klavye kısayolları">
            <h3 className="settings-group-title">
              <Icon k="desk" size={14} /> Kontroller &amp; Kısayollar
            </h3>
            <div className="settings-kbd-grid">
              <div>
                <kbd>R</kbd>
                <span>Kamerayı sıfırla</span>
              </div>
              <div>
                <kbd>T</kbd>
                <span>Termal macun sür</span>
              </div>
              <div>
                <kbd>P</kbd>
                <span>Güç aç / kapat</span>
              </div>
              <div>
                <kbd>H</kbd>
                <span>3D Odak modu</span>
              </div>
              <div>
                <kbd>Space</kbd>
                <span>Vida / macun tut</span>
              </div>
              <div>
                <kbd>Esc</kbd>
                <span>Seçimi / pencereyi kapat</span>
              </div>
            </div>
          </section>

          <section className="settings-group" aria-label="Kayıt yönetimi">
            <h3 className="settings-group-title">
              <Icon k="box" size={14} /> Kayıt Yönetimi
            </h3>

            {hasCorruptSave && (
              <p className="warning" role="alert" style={{ marginBottom: 8 }}>
                Tarayıcıdaki mevcut kayıt okunamadı. Kalıcı kaydı yeniden başlatmak için kariyeri sıfırlayabilirsin.
              </p>
            )}

            <div className="actions" style={{ marginTop: 0 }}>
              <button type="button" className="secondary" onClick={handleDownload}>
                Kariyeri Dışa Aktar (.json)
              </button>
              <button type="button" className="secondary" onClick={() => fileRef.current?.click()}>
                Kayıt İçe Aktar
              </button>
              <input ref={fileRef} type="file" accept=".json,application/json" hidden onChange={handleFileChange} />
            </div>

            {importError && (
              <p className="warning" role="alert" style={{ marginTop: 8 }}>
                {importError}
              </p>
            )}

            <div className="reset-row">
              {confirmTarget === 'career' ? (
                <div className="confirm-box" role="group" aria-label="Kariyer sıfırlama onayı">
                  <span>Kariyer ilerlemesi sıfırlansın mı?</span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      onResetMode('career')
                      setConfirmTarget(null)
                      onClose()
                    }}
                  >
                    Evet, Sıfırla
                  </button>
                  <button type="button" className="subtle" onClick={() => setConfirmTarget(null)}>
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button type="button" className="subtle" onClick={() => setConfirmTarget('career')}>
                  Kariyer Kaydını Sıfırla
                </button>
              )}

              {confirmTarget === 'sandbox' ? (
                <div className="confirm-box" role="group" aria-label="Sandbox sıfırlama onayı">
                  <span>Sandbox tezgâhı sıfırlansın mı?</span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      onResetMode('sandbox')
                      setConfirmTarget(null)
                      onClose()
                    }}
                  >
                    Evet, Sıfırla
                  </button>
                  <button type="button" className="subtle" onClick={() => setConfirmTarget(null)}>
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button type="button" className="subtle" onClick={() => setConfirmTarget('sandbox')}>
                  Sandbox Kaydını Sıfırla
                </button>
              )}

              {confirmTarget === 'training' ? (
                <div className="confirm-box" role="group" aria-label="Eğitim sıfırlama onayı">
                  <span>3D Montaj Eğitimi ilerlemesi sıfırlansın mı?</span>
                  <button
                    type="button"
                    className="danger"
                    onClick={() => {
                      onResetTraining()
                      setConfirmTarget(null)
                      onClose()
                    }}
                  >
                    Evet, Sıfırla
                  </button>
                  <button type="button" className="subtle" onClick={() => setConfirmTarget(null)}>
                    Vazgeç
                  </button>
                </div>
              ) : (
                <button type="button" className="subtle" onClick={() => setConfirmTarget('training')}>
                  3D Eğitim Kaydını Sıfırla
                </button>
              )}
            </div>
          </section>
        </div>
      </div>
    </Modal>
  )
}
