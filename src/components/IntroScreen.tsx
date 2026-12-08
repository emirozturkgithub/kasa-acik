import { useEffect, useState } from 'react'
import introBgGif from '../assets/intro-bg.gif'
import { fmt, money, slots } from '../catalog'
import { activeOrder, getShopLevel, type Game } from '../game'
import { THEMES, type GraphicsQuality, type ThemeId } from '../storage'
import { Icon } from './Icons'

function getPrefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  )
}

export function IntroScreen({
  careerGame,
  theme,
  graphicsQuality,
  onChangeTheme,
  onPlayCareer,
  onHowToPlay,
  onPlaySandbox,
  onTutorialMode,
  onSettings,
}: {
  careerGame: Game
  theme: ThemeId
  graphicsQuality: GraphicsQuality
  onChangeTheme: (t: ThemeId) => void
  onPlayCareer: () => void
  onHowToPlay: () => void
  onPlaySandbox: () => void
  onTutorialMode: () => void
  onSettings: () => void
}) {
  const [reducedMotion, setReducedMotion] = useState(getPrefersReducedMotion)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)')
    const onChange = (e: MediaQueryListEvent) => setReducedMotion(e.matches)
    setReducedMotion(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])

  const staticBackground = graphicsQuality === 'low' || reducedMotion
  const hasProgress =
    careerGame.sales.length > 0 ||
    Object.keys(careerGame.build).length > 0 ||
    Object.keys(careerGame.inventory).length > 0 ||
    careerGame.balance !== 25000
  const level = getShopLevel(careerGame.reputation)
  const order = activeOrder(careerGame)
  const mountedCount = slots.filter((s) => Boolean(careerGame.build[s])).length
  const invTotal = Object.values(careerGame.inventory).reduce((a, b) => a + b, 0)

  return (
    <div className="intro-screen">
      {staticBackground ? (
        <div className="intro-static-bg" data-testid="intro-static-bg" aria-hidden="true" />
      ) : (
        <img
          className="intro-gif"
          data-testid="intro-animated-bg"
          src={introBgGif}
          alt=""
          aria-hidden="true"
          decoding="async"
        />
      )}
      <div className="intro-overlay" aria-hidden="true" />

      <main className="intro-inner">
        <div className="intro-left">
          <div className="intro-brand">
            <span className="brand-chip">
              <Icon k="chip" size={22} />
            </span>
            <span className="live">
              <i /> ATÖLYE HAZIR · V3.0
            </span>
          </div>

          <h1 className="intro-title">
            KASA <span>AÇIK!</span>
          </h1>
          <p className="intro-sub">
            Bilgisayar Toplama, 3D Montaj Eğitimi ve Teknik Servis Simülasyonu
          </p>

          <nav className="intro-menu" aria-label="Oyun modları">
            <button type="button" className="menu-btn primary-menu" onClick={onPlayCareer}>
              <span className="menu-icon">
                <Icon k="play" size={19} />
              </span>
              <span className="menu-text">
                <b>{hasProgress ? 'Kariyere Devam Et' : 'Kariyer Başlat'}</b>
                <small>
                  {hasProgress
                    ? `Sv.${level.level} ${level.name} · Bakiye ${money(careerGame.balance)}`
                    : 'Müşteri siparişleri, bütçe yönetimi ve atölye gelişimi'}
                </small>
              </span>
              <Icon k="arrow" size={18} />
            </button>

            <button type="button" className="menu-btn tutorial-menu" onClick={onTutorialMode}>
              <span className="menu-icon">
                <Icon k="grad" size={19} />
              </span>
              <span className="menu-text">
                <span className="menu-title-row">
                  <b>3D Montaj Eğitimi</b>
                  {!hasProgress && <span className="menu-tag">ÖNERİLEN</span>}
                </span>
                <small>Vidalama, termal macun, ön panel JFP1 kablolama ve UEFI BIOS</small>
              </span>
              <Icon k="arrow" size={16} />
            </button>

            <button type="button" className="menu-btn sandbox-menu" onClick={onPlaySandbox}>
              <span className="menu-icon">
                <Icon k="infinity" size={19} />
              </span>
              <span className="menu-text">
                <b>Sandbox (Sınırsız Mod)</b>
                <small>Tüm 27 donanım ücretsiz · serbest çift kanal ve soğutma testi</small>
              </span>
              <Icon k="arrow" size={16} />
            </button>
          </nav>

          <div className="intro-utilities" role="group" aria-label="Yardım ve ayarlar">
            <button type="button" className="intro-util-btn" onClick={onHowToPlay}>
              <Icon k="book" size={16} />
              <span>Nasıl Oynanır?</span>
            </button>
            <button type="button" className="intro-util-btn" onClick={onSettings}>
              <Icon k="settings" size={16} />
              <span>Ayarlar</span>
            </button>
          </div>
        </div>

        <aside className="intro-right" aria-label="Atölye durumu ve tema">
          <div className="intro-status-card">
            <div className="intro-card-head">
              <span className="spec-label">ATÖLYE DOSYASI</span>
              <span className="pill">
                Sv.{level.level} · {level.name}
              </span>
            </div>

            <div className="intro-stats">
              <div>
                <small>Bakiye</small>
                <b>{money(careerGame.balance)}</b>
              </div>
              <div>
                <small>Teslimat</small>
                <b>{careerGame.sales.length} sistem</b>
              </div>
              <div>
                <small>İtibar</small>
                <b>{careerGame.reputation} puan</b>
              </div>
            </div>

            {hasProgress ? (
              <div className="intro-dossier-block">
                <div className="row">
                  <span className="spec-label">AKTİF İŞ EMRİ</span>
                  <span className="serial">#{String(order.id).padStart(4, '0')}</span>
                </div>
                <strong>
                  {order.customer} · {order.purpose}
                </strong>
                <div className="intro-dossier-meta">
                  <span>Bütçe: {money(order.budget)}</span>
                  <span>Hedef: {fmt(order.minimum)} puan</span>
                  <span>
                    Tezgâh: {mountedCount} takılı · {invTotal} stok
                  </span>
                </div>
              </div>
            ) : (
              <div className="intro-dossier-block">
                <span className="spec-label">BAŞLANGIÇ BRİFİNGİ</span>
                <ol className="intro-brief-list">
                  <li>
                    İlk kez topluyorsan <b>3D Montaj Eğitimi</b> ile vida, macun ve kablolamayı tamamla.
                  </li>
                  <li>
                    <b>Kariyer</b> modunda #{String(order.id).padStart(4, '0')} siparişini ({money(order.budget)} bütçe)
                    çift kanal RAM ile teslim et.
                  </li>
                </ol>
              </div>
            )}
          </div>

          <div className="intro-theme-card">
            <div className="intro-card-head">
              <span className="spec-label">GÖRÜNÜM TEMASI</span>
              <small>{THEMES.find((t) => t.id === theme)?.name}</small>
            </div>
            <div className="intro-theme-pills" role="radiogroup" aria-label="Arayüz teması">
              {THEMES.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  role="radio"
                  aria-checked={theme === t.id}
                  data-testid={`intro-theme-${t.id}`}
                  className={'intro-theme-btn ' + (theme === t.id ? 'active' : '')}
                  onClick={() => onChangeTheme(t.id)}
                >
                  <span className="theme-swatches">
                    <i style={{ background: t.swatch }} />
                    <i style={{ background: t.swatch2 }} />
                  </span>
                  <b>{t.short}</b>
                </button>
              ))}
            </div>
          </div>
        </aside>
      </main>
    </div>
  )
}
