import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const outPath = path.resolve(__dirname, '../src/assets/intro-bg.gif')

const W = 640
const H = 360
const FRAMES = 24
const DELAY_CS = 6 // 60ms (~16.6 fps)

// 128-color workshop palette (R, G, B)
const palette = []
function addColor(r, g, b) {
  const idx = palette.length
  palette.push([Math.max(0, Math.min(255, r | 0)), Math.max(0, Math.min(255, g | 0)), Math.max(0, Math.min(255, b | 0))])
  return idx
}

// 0..15: Deep navy background & steel shades
addColor(8, 14, 24)     // 0: deepest bg
addColor(12, 20, 33)    // 1: base bg (#0c1421)
addColor(15, 25, 42)    // 2: panel dark
addColor(20, 33, 52)    // 3: panel
addColor(25, 42, 66)    // 4: chassis dark
addColor(34, 54, 82)    // 5: chassis mid
addColor(44, 66, 98)    // 6: grid line bright
addColor(56, 82, 118)   // 7: steel dark
addColor(82, 108, 138)  // 8: steel mid
addColor(115, 142, 170) // 9: steel light
addColor(163, 182, 202) // 10: edge silver
addColor(210, 226, 240) // 11: bright silver
addColor(238, 246, 252) // 12: near white
addColor(17, 36, 48)    // 13: ambient teal 1
addColor(20, 48, 62)    // 14: ambient teal 2
addColor(24, 62, 78)    // 15: ambient teal 3

// 16..31: Cyan glow ramp
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(14 + t * 140, 38 + t * 208, 48 + t * 194)
}

// 32..47: Blue/Indigo accent ramp
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(18 + t * 90, 34 + t * 135, 70 + t * 185)
}

// 48..63: Purple/Violet RGB ramp (DDR5 / GPU accents)
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(34 + t * 165, 24 + t * 110, 68 + t * 182)
}

// 64..79: Emerald/Mint PCB & LED ramp
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(12 + t * 70, 50 + t * 180, 48 + t * 140)
}

// 80..95: Amber/Gold contact & highlight ramp
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(45 + t * 195, 36 + t * 156, 22 + t * 88)
}

// 96..111: Motherboard PCB & dark shroud shades
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(14 + t * 28, 36 + t * 62, 46 + t * 62)
}

// 112..127: Subtle blueprint & vignette blues
for (let i = 0; i < 16; i++) {
  const t = i / 15
  addColor(10 + t * 28, 22 + t * 44, 38 + t * 68)
}

// Color helper indices
const C = {
  BG0: 0,
  BG1: 1,
  PANEL_DARK: 2,
  PANEL: 3,
  CASE_DARK: 4,
  CASE_MID: 5,
  GRID: 6,
  STEEL_DARK: 7,
  STEEL: 8,
  STEEL_LIGHT: 9,
  SILVER: 10,
  BRIGHT: 11,
  WHITE: 12,
  CYAN_DIM: 18,
  CYAN_MID: 24,
  CYAN: 28,
  CYAN_BRIGHT: 31,
  BLUE_DIM: 35,
  BLUE: 43,
  BLUE_BRIGHT: 47,
  PURPLE_DIM: 52,
  PURPLE: 59,
  PURPLE_BRIGHT: 63,
  PCB_DARK: 97,
  PCB_MID: 101,
  PCB_LIGHT: 105,
  GOLD: 92,
  AMBER: 89,
  MINT: 75,
}

function createBuffer() {
  return new Uint8Array(W * H)
}

function setPx(buf, x, y, c) {
  const xi = x | 0
  const yi = y | 0
  if (xi >= 0 && xi < W && yi >= 0 && yi < H) {
    buf[yi * W + xi] = c
  }
}

function fillRect(buf, x, y, w, h, c) {
  const x0 = Math.max(0, x | 0)
  const y0 = Math.max(0, y | 0)
  const x1 = Math.min(W, (x + w) | 0)
  const y1 = Math.min(H, (y + h) | 0)
  for (let py = y0; py < y1; py++) {
    buf.fill(c, py * W + x0, py * W + x1)
  }
}

function strokeRect(buf, x, y, w, h, c, t = 1) {
  fillRect(buf, x, y, w, t, c)
  fillRect(buf, x, y + h - t, w, t, c)
  fillRect(buf, x, y, t, h, c)
  fillRect(buf, x + w - t, y, t, h, c)
}

function drawLine(buf, x0, y0, x1, y1, c, thickness = 1) {
  let ix0 = Math.round(x0)
  let iy0 = Math.round(y0)
  const ix1 = Math.round(x1)
  const iy1 = Math.round(y1)
  const dx = Math.abs(ix1 - ix0)
  const dy = Math.abs(iy1 - iy0)
  const sx = ix0 < ix1 ? 1 : -1
  const sy = iy0 < iy1 ? 1 : -1
  let err = dx - dy

  while (true) {
    if (thickness <= 1) {
      setPx(buf, ix0, iy0, c)
    } else {
      fillRect(buf, ix0 - (thickness >> 1), iy0 - (thickness >> 1), thickness, thickness, c)
    }
    if (ix0 === ix1 && iy0 === iy1) break
    const e2 = 2 * err
    if (e2 > -dy) {
      err -= dy
      ix0 += sx
    }
    if (e2 < dx) {
      err += dx
      iy0 += sy
    }
  }
}

function fillCircle(buf, cx, cy, r, c) {
  const r2 = r * r
  const x0 = Math.max(0, Math.floor(cx - r))
  const x1 = Math.min(W - 1, Math.ceil(cx + r))
  const y0 = Math.max(0, Math.floor(cy - r))
  const y1 = Math.min(H - 1, Math.ceil(cy + r))
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx
      if (dx * dx + dy * dy <= r2) {
        buf[y * W + x] = c
      }
    }
  }
}

function strokeCircle(buf, cx, cy, r, thickness, c) {
  const rOut2 = r * r
  const rIn = Math.max(0, r - thickness)
  const rIn2 = rIn * rIn
  const x0 = Math.max(0, Math.floor(cx - r))
  const x1 = Math.min(W - 1, Math.ceil(cx + r))
  const y0 = Math.max(0, Math.floor(cy - r))
  const y1 = Math.min(H - 1, Math.ceil(cy + r))
  for (let y = y0; y <= y1; y++) {
    const dy = y - cy
    for (let x = x0; x <= x1; x++) {
      const dx = x - cx
      const d2 = dx * dx + dy * dy
      if (d2 <= rOut2 && d2 >= rIn2) {
        buf[y * W + x] = c
      }
    }
  }
}

function drawFan(buf, cx, cy, r, angle, ringColor, bladeColor) {
  fillCircle(buf, cx, cy, r, C.BG0)
  strokeCircle(buf, cx, cy, r, 2.5, ringColor)
  strokeCircle(buf, cx, cy, r - 3, 1, C.STEEL_DARK)

  // 7 spinning blades
  for (let i = 0; i < 7; i++) {
    const a = angle + (i * Math.PI * 2) / 7
    const cos = Math.cos(a)
    const sin = Math.sin(a)
    const x1 = cx + cos * 3
    const y1 = cy + sin * 3
    const x2 = cx + cos * (r - 4)
    const y2 = cy + sin * (r - 4)
    const x3 = cx + Math.cos(a + 0.34) * (r - 5)
    const y3 = cy + Math.sin(a + 0.34) * (r - 5)
    drawLine(buf, x1, y1, x2, y2, bladeColor, 2)
    drawLine(buf, x1, y1, x3, y3, C.STEEL_DARK, 2)
  }

  fillCircle(buf, cx, cy, Math.max(3, r * 0.25), C.STEEL_LIGHT)
  fillCircle(buf, cx, cy, Math.max(2, r * 0.14), ringColor)
}

function drawBackground(buf, phase) {
  // Radial workshop ambient background (smoothly fades darker toward left for text contrast)
  const gx = W * 0.72
  const gy = H * 0.46
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const dx = (x - gx) / 260
      const dy = (y - gy) / 190
      const d = Math.sqrt(dx * dx + dy * dy)
      const leftDamp = Math.min(1, Math.max(0, (x - 100) / 170))
      const glow = (1 - Math.min(1, d / 1.15)) * leftDamp
      let c = C.BG0
      if (glow > 0.56) c = 15
      else if (glow > 0.38) c = 14
      else if (glow > 0.21) c = 13
      else if (glow > 0.08 || x >= 110) c = C.BG1
      buf[y * W + x] = c
    }
  }

  // Subtle blueprint grid (right & bottom focus)
  const gridSpacing = 24
  for (let x = 0; x < W; x += gridSpacing) {
    const c = x > 240 ? 114 : 112
    for (let y = 0; y < H; y += 2) {
      if (buf[y * W + x] <= 2 || x > 240) {
        buf[y * W + x] = c
      }
    }
  }
  for (let y = 0; y < H; y += gridSpacing) {
    for (let x = 0; x < W; x += 2) {
      const c = x > 240 ? 114 : 112
      buf[y * W + x] = c
    }
  }

  // Workbench desk horizon line & perspective lines
  const deskY = 304
  fillRect(buf, 0, deskY, W, H - deskY, C.BG0)
  drawLine(buf, 0, deskY, W, deskY, C.CYAN_DIM, 2)
  for (let i = -6; i <= 8; i++) {
    const topX = 420 + i * 32
    const botX = 420 + i * 74
    drawLine(buf, topX, deskY + 2, botX, H - 1, 114, 1)
  }

  // Live UstaBench waveform across lower workbench
  const waveY = 330
  let prevX = 0
  let prevY = waveY
  for (let x = 0; x < W; x += 4) {
    const t = (x / W) * Math.PI * 6 + phase * Math.PI * 2
    const beat = Math.exp(-Math.pow(((x / W + phase) % 1) - 0.55, 2) * 80) * 14
    const y = waveY + Math.sin(t) * 4 + Math.cos(t * 2.1) * 2 - beat
    if (x > 0) {
      drawLine(buf, prevX, prevY, x, y, x > 240 ? C.CYAN_MID : C.CYAN_DIM, 2)
    }
    prevX = x
    prevY = y
  }
}

function drawParticles(buf, frameIdx) {
  for (let i = 0; i < 24; i++) {
    const seedX = (i * 97 + 190) % (W - 220)
    const x = 210 + seedX + Math.sin((frameIdx / FRAMES) * Math.PI * 2 + i) * 5
    const y = (H - 30 - ((i * 43 + frameIdx * 11) % (H - 40))) | 0
    const col = i % 3 === 0 ? C.CYAN : i % 3 === 1 ? C.BLUE : C.PURPLE
    fillRect(buf, x, y, 2, 2, col)
  }
}

function drawOpenChassis(buf, frameIdx, phase) {
  // Case positioned cleanly on right half (x: 345..585, y: 52..298)
  const cx = 344
  const cy = 50
  const cw = 236
  const ch = 248

  // Soft outer halo behind chassis
  strokeCircle(buf, cx + cw / 2, cy + ch / 2, 148, 1, 117)
  strokeCircle(buf, cx + cw / 2, cy + ch / 2, 165, 1, 114)

  // Case shadow on desk
  fillRect(buf, cx - 10, cy + ch, cw + 24, 9, C.BG0)

  // Case feet
  fillRect(buf, cx + 18, cy + ch - 2, 26, 8, C.STEEL_DARK)
  fillRect(buf, cx + cw - 44, cy + ch - 2, 26, 8, C.STEEL_DARK)

  // Main chassis body
  fillRect(buf, cx, cy, cw, ch, C.CASE_DARK)
  fillRect(buf, cx + 6, cy + 8, cw - 42, ch - 62, C.PANEL_DARK)
  strokeRect(buf, cx, cy, cw, ch, C.STEEL, 2)
  strokeRect(buf, cx + 6, cy + 8, cw - 42, ch - 62, C.CASE_MID, 1)

  // Top mesh vents
  for (let i = 0; i < 10; i++) {
    fillRect(buf, cx + 28 + i * 13, cy + 2, 8, 3, C.CYAN_DIM)
  }

  // Front mesh panel + 3 spinning cyan RGB fans
  const fanX = cx + cw - 19
  fillRect(buf, cx + cw - 34, cy + 6, 32, ch - 12, C.CASE_MID)
  strokeRect(buf, cx + cw - 34, cy + 6, 32, ch - 12, C.STEEL_DARK, 1)

  const spin = phase * Math.PI * 2
  for (let f = 0; f < 3; f++) {
    const fy = cy + 44 + f * 64
    // Oval front-angled fan look + spinning blades
    fillRect(buf, fanX - 10, fy - 24, 20, 48, C.BG0)
    strokeRect(buf, fanX - 11, fy - 25, 22, 50, C.CYAN, 2)
    for (let b = 0; b < 5; b++) {
      const bPos = Math.sin(spin + b * 1.25 + f * 0.4) * 18
      drawLine(buf, fanX - 7, fy + bPos, fanX + 7, fy + bPos * 0.7, C.CYAN_MID, 2)
    }
    fillRect(buf, fanX - 3, fy - 4, 6, 8, C.CYAN_BRIGHT)
  }

  // PSU Shroud at bottom
  const psuY = cy + ch - 52
  fillRect(buf, cx + 6, psuY, cw - 42, 46, C.CASE_MID)
  strokeRect(buf, cx + 6, psuY, cw - 42, 46, C.STEEL, 1)
  // Neon accent bar on PSU shroud
  fillRect(buf, cx + 16, psuY + 5, 80, 3, C.CYAN)
  // PSU window & fan badge
  fillRect(buf, cx + 14, psuY + 14, 72, 24, C.BG0)
  strokeRect(buf, cx + 14, psuY + 14, 72, 24, C.STEEL_DARK, 1)
  fillRect(buf, cx + 22, psuY + 21, 36, 4, C.STEEL_LIGHT)
  fillRect(buf, cx + 22, psuY + 28, 22, 3, C.CYAN_MID)

  // Motherboard (inside open cavity)
  const mbX = cx + 16
  const mbY = cy + 16
  const mbW = 148
  const mbH = 166
  fillRect(buf, mbX, mbY, mbW, mbH, C.PCB_DARK)
  strokeRect(buf, mbX, mbY, mbW, mbH, C.PCB_LIGHT, 1)

  // Motherboard I/O armor & VRM heatsink
  fillRect(buf, mbX + 4, mbY + 8, 18, 54, C.STEEL_DARK)
  strokeRect(buf, mbX + 4, mbY + 8, 18, 54, C.SILVER, 1)
  fillRect(buf, mbX + 26, mbY + 5, 48, 14, C.STEEL_DARK)
  strokeRect(buf, mbX + 26, mbY + 5, 48, 14, C.CYAN_DIM, 1)

  // Animated PCB traces from CPU to RAM & GPU
  const pulsePos = (frameIdx / FRAMES)
  const traceY = mbY + 54
  drawLine(buf, mbX + 68, traceY, mbX + 100, traceY, C.PCB_LIGHT, 1)
  drawLine(buf, mbX + 68, traceY + 4, mbX + 100, traceY + 4, C.PCB_LIGHT, 1)
  const px1 = mbX + 68 + Math.floor(pulsePos * 30)
  fillRect(buf, px1, traceY - 1, 5, 2, C.CYAN_BRIGHT)
  const px2 = mbX + 98 - Math.floor(pulsePos * 30)
  fillRect(buf, px2, traceY + 3, 5, 2, C.PURPLE_BRIGHT)

  // Vertical trace to GPU
  drawLine(buf, mbX + 48, mbY + 76, mbX + 48, mbY + 114, C.PCB_LIGHT, 1)
  const py1 = mbY + 76 + Math.floor(pulsePos * 36)
  fillRect(buf, mbX + 47, py1, 3, 5, C.CYAN_BRIGHT)

  // 4 DIMM RAM SLOTS (A1, A2*, B1, B2*) -> A2 and B2 populated in glowing Dual Channel!
  const ramBaseX = mbX + 102
  const ramBaseY = mbY + 20
  for (let s = 0; s < 4; s++) {
    const sx = ramBaseX + s * 9
    const populated = s === 1 || s === 3 // A2 and B2 Dual Channel!
    fillRect(buf, sx, ramBaseY, 6, 70, populated ? C.BG0 : C.CASE_MID)
    strokeRect(buf, sx, ramBaseY, 6, 70, s === 1 || s === 3 ? C.CYAN_DIM : C.STEEL_DARK, 1)
    if (populated) {
      // Animated Dual-Channel RGB wave along the RAM stick
      const waveY = ramBaseY + 4 + Math.floor(((phase + (s === 3 ? 0.25 : 0)) % 1) * 52)
      fillRect(buf, sx + 1, ramBaseY + 2, 4, 66, C.CYAN_MID)
      fillRect(buf, sx + 1, waveY, 4, 12, C.CYAN_BRIGHT)
      fillRect(buf, sx + 1, Math.min(ramBaseY + 60, waveY + 14), 4, 7, C.PURPLE_BRIGHT)
    }
  }

  // CPU Socket + Air/AIO Cooler block with spinning fan
  const cpuX = mbX + 52
  const cpuY = mbY + 52
  fillRect(buf, cpuX - 24, cpuY - 24, 48, 48, C.STEEL_DARK)
  strokeRect(buf, cpuX - 24, cpuY - 24, 48, 48, C.SILVER, 1)
  drawFan(buf, cpuX, cpuY, 19, spin * 2, C.CYAN, C.STEEL_LIGHT)

  // M.2 NVMe SSD mounted directly on motherboard (between CPU and GPU)
  const ssdX = mbX + 34
  const ssdY = mbY + 86
  fillRect(buf, ssdX, ssdY, 54, 13, C.CASE_DARK)
  strokeRect(buf, ssdX, ssdY, 54, 13, C.SILVER, 1)
  fillRect(buf, ssdX + 4, ssdY + 3, 28, 7, C.STEEL_DARK)
  // Blinking NVMe activity LED
  const blink = (frameIdx % 6) < 2
  fillRect(buf, ssdX + 46, ssdY + 4, 4, 4, blink ? C.MINT : C.CYAN_DIM)

  // Triple-fan GPU in PCIe slot
  const gpuX = mbX + 10
  const gpuY = mbY + 112
  const gpuW = 132
  const gpuH = 34
  fillRect(buf, gpuX, gpuY, gpuW, gpuH, C.CASE_MID)
  strokeRect(buf, gpuX, gpuY, gpuW, gpuH, C.SILVER, 1)
  // Top RGB edge bar on GPU
  const gpuGlow = frameIdx % 12 < 6 ? C.CYAN : C.CYAN_BRIGHT
  fillRect(buf, gpuX + 8, gpuY + 2, gpuW - 22, 3, gpuGlow)
  // GPU 3 spinning fans
  for (let gf = 0; gf < 3; gf++) {
    drawFan(buf, gpuX + 26 + gf * 39, gpuY + 19, 11, -spin * 2 + gf, C.CYAN_MID, C.STEEL_LIGHT)
  }

  // Right-side cable management bar & glowing status LEDs
  fillRect(buf, mbX + mbW + 8, cy + 20, 12, 152, C.CYAN_DIM)
  for (let l = 0; l < 4; l++) {
    const active = ((frameIdx >> 1) + l) % 4 === 0
    fillRect(buf, mbX + mbW + 11, cy + 32 + l * 18, 6, 6, active ? C.CYAN_BRIGHT : C.CYAN_MID)
  }

  // Case front edge glass accent line
  drawLine(buf, cx + cw - 36, cy + 6, cx + cw - 36, cy + ch - 6, C.CYAN_MID, 1)
}

// GIF89a LZW Encoder with exact decoder synchronization check
function encodeLzw(pixels, minCodeSize = 7) {
  const clearCode = 1 << minCodeSize // 128
  const endCode = clearCode + 1      // 129
  const output = []

  let bitBuf = 0
  let bitCount = 0
  function emit(code, size) {
    bitBuf |= code << bitCount
    bitCount += size
    while (bitCount >= 8) {
      output.push(bitBuf & 0xff)
      bitBuf >>= 8
      bitCount -= 8
    }
  }

  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let dict = new Map()

  function resetDict() {
    dict = new Map()
    codeSize = minCodeSize + 1
    nextCode = endCode + 1
  }

  emit(clearCode, codeSize)
  let prefix = pixels[0]

  for (let i = 1; i < pixels.length; i++) {
    const k = pixels[i]
    const key = (prefix << 8) | k
    const found = dict.get(key)
    if (found !== undefined) {
      prefix = found
    } else {
      emit(prefix, codeSize)
      if (nextCode < 4095) {
        dict.set(key, nextCode)
        nextCode++
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++
        }
      } else {
        emit(clearCode, codeSize)
        resetDict()
      }
      prefix = k
    }
  }

  emit(prefix, codeSize)
  if (nextCode >= (1 << codeSize) && codeSize < 12) {
    codeSize++
  }
  emit(endCode, codeSize)
  if (bitCount > 0) {
    output.push(bitBuf & 0xff)
  }

  // Pack into GIF sub-blocks (max 255 bytes each)
  const blocks = [minCodeSize]
  for (let i = 0; i < output.length; i += 255) {
    const slice = output.slice(i, i + 255)
    blocks.push(slice.length, ...slice)
  }
  blocks.push(0) // Block terminator
  return Buffer.from(blocks)
}

// Verify encoded LZW stream round-trips identically to original pixels
function verifyLzw(lzwBuffer, expectedPixels) {
  const minCodeSize = lzwBuffer[0]
  const clearCode = 1 << minCodeSize
  const endCode = clearCode + 1

  const bytes = []
  let pos = 1
  while (pos < lzwBuffer.length) {
    const len = lzwBuffer[pos++]
    if (len === 0) break
    for (let i = 0; i < len; i++) bytes.push(lzwBuffer[pos++])
  }

  let bitPos = 0
  function readCode(size) {
    let val = 0
    for (let b = 0; b < size; b++) {
      const byteIdx = (bitPos + b) >> 3
      const bitIdx = (bitPos + b) & 7
      if (byteIdx < bytes.length && ((bytes[byteIdx] >> bitIdx) & 1)) {
        val |= 1 << b
      }
    }
    bitPos += size
    return val
  }

  let codeSize = minCodeSize + 1
  let nextCode = endCode + 1
  let table = Array.from({ length: clearCode }, (_, i) => [i])
  table[clearCode] = []
  table[endCode] = []

  const decoded = []
  let oldCode = -1

  while (true) {
    const code = readCode(codeSize)
    if (code === endCode) break
    if (code === clearCode) {
      codeSize = minCodeSize + 1
      nextCode = endCode + 1
      table = Array.from({ length: clearCode }, (_, i) => [i])
      table[clearCode] = []
      table[endCode] = []
      oldCode = -1
      continue
    }

    let entry
    if (code < table.length && table[code]) {
      entry = table[code]
    } else if (code === nextCode && oldCode >= 0) {
      entry = [...table[oldCode], table[oldCode][0]]
    } else {
      throw new Error(`Invalid LZW code ${code} at decoded offset ${decoded.length}`)
    }

    for (const p of entry) decoded.push(p)

    if (oldCode >= 0 && nextCode < 4096) {
      table[nextCode] = [...table[oldCode], entry[0]]
      nextCode++
      if (nextCode === (1 << codeSize) && codeSize < 12) {
        codeSize++
      }
    }
    oldCode = code
  }

  if (decoded.length !== expectedPixels.length) {
    throw new Error(`Decoded length ${decoded.length} !== expected ${expectedPixels.length}`)
  }
  for (let i = 0; i < decoded.length; i++) {
    if (decoded[i] !== expectedPixels[i]) {
      throw new Error(`Pixel mismatch at ${i}: got ${decoded[i]}, expected ${expectedPixels[i]}`)
    }
  }
}

function buildGif() {
  const chunks = []

  // Header
  chunks.push(Buffer.from('GIF89a', 'ascii'))

  // Logical Screen Descriptor: 640x360, GCT flag=1, ColorRes=7, Sort=0, GCT size=6 (128 colors)
  const lsd = Buffer.alloc(7)
  lsd.writeUInt16LE(W, 0)
  lsd.writeUInt16LE(H, 2)
  lsd[4] = 0b11110110
  lsd[5] = 0 // Background color index
  lsd[6] = 0 // Pixel aspect ratio
  chunks.push(lsd)

  // Global Color Table (128 * 3 bytes)
  const gct = Buffer.alloc(128 * 3)
  for (let i = 0; i < 128; i++) {
    const [r, g, b] = palette[i] ?? [0, 0, 0]
    gct[i * 3] = r
    gct[i * 3 + 1] = g
    gct[i * 3 + 2] = b
  }
  chunks.push(gct)

  // NETSCAPE2.0 looping application extension (infinite loop = 0)
  chunks.push(Buffer.from([
    0x21, 0xff, 0x0b,
    0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
    0x03, 0x01, 0x00, 0x00, 0x00,
  ]))

  for (let f = 0; f < FRAMES; f++) {
    const phase = f / FRAMES
    const buf = createBuffer()
    drawBackground(buf, phase)
    drawParticles(buf, f)
    drawOpenChassis(buf, f, phase)

    // Graphic Control Extension
    const gce = Buffer.alloc(8)
    gce[0] = 0x21
    gce[1] = 0xf9
    gce[2] = 0x04
    gce[3] = 0x04 // Disposal method 1 (do not dispose)
    gce.writeUInt16LE(DELAY_CS, 4)
    gce[6] = 0x00
    gce[7] = 0x00
    chunks.push(gce)

    // Image Descriptor
    const imgDesc = Buffer.alloc(10)
    imgDesc[0] = 0x2c
    imgDesc.writeUInt16LE(0, 1)
    imgDesc.writeUInt16LE(0, 3)
    imgDesc.writeUInt16LE(W, 5)
    imgDesc.writeUInt16LE(H, 7)
    imgDesc[9] = 0x00
    chunks.push(imgDesc)

    const lzw = encodeLzw(buf, 7)
    verifyLzw(lzw, buf)
    chunks.push(lzw)
  }

  // GIF Trailer
  chunks.push(Buffer.from([0x3b]))
  return Buffer.concat(chunks)
}

fs.mkdirSync(path.dirname(outPath), { recursive: true })
const gifBytes = buildGif()
fs.writeFileSync(outPath, gifBytes)
console.log(`Generated ${outPath} (${(gifBytes.length / 1024).toFixed(1)} KB, ${FRAMES} frames, LZW verified)`)
