export type SoundType =
  | 'mount'
  | 'remove'
  | 'paste'
  | 'pasteStep'
  | 'screwTick'
  | 'screwSeat'
  | 'screwSlip'
  | 'screwStrip'
  | 'buy'
  | 'sell'
  | 'power'
  | 'bench'
  | 'error'
  | 'click'

export interface SoundOptions {
  soundEnabled: boolean
  volume: number
}

let ctx: AudioContext | null = null

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null
  const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  if (!AC) return null
  if (!ctx) {
    try {
      ctx = new AC()
    } catch {
      return null
    }
  }
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {})
  }
  return ctx
}

function tone(
  ac: AudioContext,
  freq: number,
  endFreq: number,
  duration: number,
  type: OscillatorType,
  gainVal: number,
  delay = 0
) {
  const now = ac.currentTime + delay
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, now)
  if (endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration)
  }
  gain.gain.setValueAtTime(0.0001, now)
  gain.gain.linearRampToValueAtTime(gainVal, now + 0.012)
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration)
  osc.connect(gain)
  gain.connect(ac.destination)
  osc.start(now)
  osc.stop(now + duration + 0.02)
}

export function playSound(kind: SoundType, opts: SoundOptions) {
  if (!opts.soundEnabled || opts.volume <= 0) return
  const ac = getCtx()
  if (!ac) return
  const v = Math.max(0.02, Math.min(1, opts.volume)) * 0.22

  switch (kind) {
    case 'click':
      tone(ac, 540, 420, 0.045, 'triangle', v * 0.45)
      break
    case 'mount':
      tone(ac, 210, 440, 0.08, 'triangle', v * 0.85)
      tone(ac, 660, 880, 0.07, 'sine', v * 0.65, 0.055)
      break
    case 'remove':
      tone(ac, 460, 190, 0.1, 'triangle', v * 0.75)
      break
    case 'paste':
      tone(ac, 320, 560, 0.12, 'sine', v * 0.6)
      break
    case 'pasteStep':
      tone(ac, 260, 310, 0.055, 'sine', v * 0.25)
      break
    case 'screwTick':
      tone(ac, 780, 620, 0.032, 'triangle', v * 0.32)
      break
    case 'screwSeat':
      tone(ac, 340, 160, 0.072, 'triangle', v * 0.72)
      tone(ac, 1480, 990, 0.042, 'sine', v * 0.55)
      break
    case 'screwSlip':
      tone(ac, 460, 205, 0.062, 'sawtooth', v * 0.22)
      break
    case 'screwStrip':
      tone(ac, 195, 70, 0.16, 'sawtooth', v * 0.66)
      break
    case 'buy':
      tone(ac, 520, 780, 0.08, 'sine', v * 0.7)
      break
    case 'power':
      tone(ac, 140, 520, 0.22, 'sawtooth', v * 0.45)
      tone(ac, 440, 660, 0.16, 'sine', v * 0.5, 0.12)
      break
    case 'bench':
      tone(ac, 440, 554, 0.1, 'sine', v * 0.7)
      tone(ac, 554, 659, 0.11, 'sine', v * 0.7, 0.09)
      tone(ac, 659, 880, 0.18, 'sine', v * 0.85, 0.18)
      break
    case 'sell':
      tone(ac, 523, 659, 0.1, 'triangle', v * 0.8)
      tone(ac, 659, 784, 0.1, 'triangle', v * 0.8, 0.08)
      tone(ac, 784, 1046, 0.22, 'sine', v * 0.9, 0.16)
      break
    case 'error':
      tone(ac, 210, 150, 0.14, 'sawtooth', v * 0.65)
      tone(ac, 175, 130, 0.14, 'sawtooth', v * 0.55, 0.1)
      break
  }
}
