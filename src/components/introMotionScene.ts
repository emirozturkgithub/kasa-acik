// Coordinates are in the 1672 × 941 workshop photograph, before the cover crop.
const WINDOW = new Path2D(
  'M966 0H1167V101L966 136Z M1198 0H1476V122L1318 82L1198 97Z M1519 0H1672V351L1519 355Z'
)

// x, y, horizontal radius, vertical radius, tilt, turns per second, blade count
const fanFaces = [
  [915, 338, 40, 60, 0.04, 11.3, 7],
  [1014, 228, 61, 13, -0.008, -13.1, 7],
  [1121, 215, 57, 14, -0.013, -12.8, 7],
  [1235, 202, 58, 14, -0.035, -13.3, 7],
  [1382, 290, 53, 62, 0.025, 10.8, 7],
  [1384, 436, 54, 63, 0.015, 10.6, 7],
  [1385, 582, 54, 63, -0.015, 10.9, 7],
  [958, 550, 37, 43, 0.075, -15.2, 9],
  [1055, 550, 42, 45, 0.075, -14.8, 9],
  [1156, 551, 42, 45, 0.075, -15.0, 9],
] as const
const FAN_SPEED_SCALE = 0.78

const LIGHT_BANDS = [
  'M890 267L939 275L964 309L962 370L938 404L890 403L870 373L869 303Z',
  'M1343 221L1414 215L1435 246L1438 321L1413 356L1346 360L1321 327L1320 255Z',
  'M1346 371L1414 365L1438 399L1439 471L1413 501L1349 505L1323 474L1323 401Z',
  'M1347 514L1416 513L1440 546L1440 620L1416 651L1350 653L1324 622L1324 547Z',
  'M951 236Q1007 256 1074 237 M1060 222Q1118 243 1173 223 M1174 207Q1236 228 1290 210',
  'M1149 273L1149 450 M1173 269L1173 446',
].map((d) => new Path2D(d))

const CLOTH = { x: 850, y: 808, width: 178, height: 111 }
const CLOTH_EDGE = new Path2D(
  'M858 838Q858 825 871 817Q900 809 921 816Q971 824 1018 846L1011 867' +
  'Q996 872 981 864Q968 864 958 860Q948 874 927 879Q914 893 905 913' +
  'Q899 909 897 901Q886 898 882 889Q868 879 859 864Q854 851 858 838Z'
)

type PhotoPatch = {
  bounds: readonly [x: number, y: number, width: number, height: number]
  outline: string
  feather: number
}

const WALL_LIGHTS: readonly PhotoPatch[] = [
  {
    bounds: [0, 0, 657, 329],
    outline: 'M0 -40H592Q631 86 484 195Q284 351 31 278L-35 235Z',
    feather: 23,
  },
  {
    bounds: [138, 479, 393, 404],
    outline: 'M179 701Q266 542 474 523L498 567Q484 675 421 747Q301 869 191 832Z',
    feather: 19,
  },
  {
    bounds: [1509, 441, 163, 254],
    outline: 'M1547 471Q1600 456 1702 475V638Q1623 661 1543 628Z',
    feather: 13,
  },
]

const GREENERY: readonly PhotoPatch[] = [
  {
    bounds: [682, 0, 194, 267],
    outline: 'M705 -18H864L865 104Q852 128 818 151L805 230Q781 253 731 250L720 176L722 81Z',
    feather: 8,
  },
  {
    bounds: [500, 249, 193, 305],
    outline: 'M617 266Q644 257 682 301L643 351L603 381L581 429L584 525Q563 544 519 517L524 416Q531 371 565 334Z',
    feather: 7,
  },
]

function surface(width: number, height: number) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  return { canvas, context: canvas.getContext('2d')! }
}

function featheredPhoto(photo: HTMLImageElement, patch: PhotoPatch) {
  const [x, y, width, height] = patch.bounds
  const { canvas, context } = surface(width, height)
  context.translate(-x, -y)
  context.filter = `blur(${patch.feather}px)`
  context.fill(new Path2D(patch.outline))
  context.filter = 'none'
  context.globalCompositeOperation = 'source-in'
  context.drawImage(photo, 0, 0)
  return { canvas, x, y }
}

function gardenMotion(photo: HTMLImageElement) {
  const lights = WALL_LIGHTS.map((patch) => featheredPhoto(photo, patch))
  const plants = GREENERY.map((patch) => featheredPhoto(photo, patch))

  return (ctx: CanvasRenderingContext2D, time: number) => {
    // A shared breeze moves the light and foliage without locking their phases.
    const breeze = Math.sin(time * 0.92) + Math.sin(time * 1.74 + 0.8) * 0.29

    ctx.save()
    lights.forEach(({ canvas, x, y }, index) => {
      const lag = Math.sin(time * 0.74 - index * 1.8)
      const horizontal = breeze * (index === 2 ? 4 : 10) + lag * 3
      const vertical = Math.sin(time * 0.70 + index) * (index === 2 ? 3 : 6)
      ctx.globalAlpha = 0.79 + 0.13 * lag
      ctx.drawImage(canvas, x + horizontal, y + vertical)
    })
    ctx.restore()

    plants.forEach(({ canvas, x, y }, index) => {
      const lag = Math.sin(time * 1.26 - index * 1.85)
      const bend = (breeze * (index === 0 ? 0.025 : 0.015)) + lag * 0.007
      const lift = 1 + lag * 0.011
      const root = index === 0 ? 0 : 299
      ctx.save()
      ctx.transform(1, 0, bend, lift, -bend * root, (1 - lift) * root)
      ctx.drawImage(canvas, x, y)
      ctx.restore()
    })
  }
}

function rotorTexture(photo: HTMLImageElement, face: (typeof fanFaces)[number], dark: boolean) {
  const [x, y, rx, ry, tilt, speed, blades] = face
  const size = 144
  const radius = size / 2
  const source = surface(size, size)
  const { context } = source

  context.translate(radius, radius)
  context.scale(radius / rx, radius / ry)
  context.rotate(-tilt)
  context.drawImage(photo, -x, -y)
  context.setTransform(radius, 0, 0, radius, radius, radius)
  if (!dark) {
    // Blurred translucent blades still catch light as they pass the hubs.
    context.globalCompositeOperation = 'soft-light'
    for (let i = 0; i < blades; i++) {
      context.rotate(Math.PI * 2 / blades)
      context.fillStyle = 'rgba(204, 220, 229, .45)'
      context.beginPath()
      context.moveTo(0.39, 0.025)
      context.bezierCurveTo(0.49, -0.23, 0.76, -0.41, 0.92, -0.20)
      context.quadraticCurveTo(0.89, 0.08, 0.41, 0.14)
      context.fill()
    }
  }

  // Bake a short shutter exposure once. A single sprite draw then carries the
  // angular blur without blending a moving fan over a second, stationary one.
  const blurred = surface(size, size)
  const exposure = Math.abs(speed) * FAN_SPEED_SCALE * 2 * Math.PI / (dark ? 108 : 115)
  const samples = 14
  const sprite = blurred.context
  sprite.translate(radius, radius)
  sprite.globalCompositeOperation = 'lighter'
  sprite.globalAlpha = 1 / samples
  for (let sample = 0; sample < samples; sample++) {
    sprite.save()
    sprite.rotate(exposure * (sample / (samples - 1) - 0.5))
    sprite.drawImage(source.canvas, -radius, -radius)
    sprite.restore()
  }

  const mask = sprite.createRadialGradient(0, 0, 0, 0, 0, radius)
  mask.addColorStop(0, 'transparent')
  mask.addColorStop(dark ? 0.36 : 0.44, 'transparent')
  mask.addColorStop(dark ? 0.45 : 0.53, 'white')
  mask.addColorStop(0.88, 'white')
  mask.addColorStop(1, 'transparent')
  sprite.globalAlpha = 1
  sprite.globalCompositeOperation = 'destination-in'
  sprite.fillStyle = mask
  sprite.fillRect(-radius, -radius, size, size)
  return blurred.canvas
}

function clothLayer(photo: HTMLImageElement, wood: boolean) {
  const { x, y, width, height } = CLOTH
  const { canvas, context } = surface(width, height)
  context.translate(-x, -y)
  context.save()
  context.clip(CLOTH_EDGE)
  // Sample the adjacent apron along the same downward grain and desk edge.
  context.drawImage(photo, wood ? 180 : 0, wood ? 48 : 0)
  context.restore()
  context.globalCompositeOperation = 'destination-in'
  const seam = context.createLinearGradient(0, 814, 0, 853)
  seam.addColorStop(0, 'transparent')
  seam.addColorStop(1, 'white')
  context.fillStyle = seam
  context.fillRect(x, y, width, height)
  return canvas
}

function makeDroplets(count: number) {
  let seed = 681
  const random = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
    return seed / 4294967296
  }
  return Array.from({ length: count }, (_, index) => {
    const pane = random()
    const x = pane < 0.26 ? 970 + random() * 195 : pane < 0.61 ? 1202 + random() * 268 : 1523 + random() * 145
    const run = index < Math.floor(count * 0.25)
    return {
      x,
      top: random() * (pane < 0.61 ? 56 : 226) - 12,
      distance: run ? 62 + random() * 154 : 22 + random() * 80,
      phase: random() * 15,
      duration: run ? 3.2 + random() * 5 : 5.4 + random() * 9,
      radius: run ? 1.36 + random() * 0.91 : 0.62 + random() * 0.68,
      direction: random() < 0.5 ? -1 : 1,
      run,
    }
  })
}

type Droplet = ReturnType<typeof makeDroplets>[number]

function fallProgress(progress: number) {
  const slide = Math.max(0, (progress - 0.23) / 0.77)
  // Surface tension holds the bead briefly. It then breaks free in two surges.
  return slide * slide * 0.72 + slide * 0.28 + Math.sin(slide * Math.PI * 4) * 0.027
}

function drift(drop: Droplet, distance: number) {
  return drop.x + drop.direction * (distance * 0.014 + Math.sin(distance * 0.072) * 1.14)
}

function drawDroplet(ctx: CanvasRenderingContext2D, photo: HTMLImageElement, drop: Droplet, time: number) {
  const progress = ((time + drop.phase) % drop.duration) / drop.duration
  const distance = fallProgress(progress) * drop.distance
  const y = drop.top + distance
  const x = drift(drop, distance)
  const fade = Math.min(1, progress * 11, (1 - progress) * 14)
  const radius = drop.radius * (0.64 + Math.min(progress / 0.27, 1) * 0.36)
  const height = radius * (progress < 0.23 ? 1.04 : 1.55 + progress * 0.85)

  if (distance > 3) {
    const trailAge = (drop.run ? 1.4 : 0.94) / drop.duration
    const trailStart = fallProgress(Math.max(0, progress - trailAge)) * drop.distance
    ctx.lineCap = 'round'
    for (let i = 0; i < 5; i++) {
      const from = trailStart + (distance - trailStart) * (i / 5)
      const to = trailStart + (distance - trailStart) * ((i + 1) / 5)
      const mid = (from + to) / 2
      ctx.beginPath()
      ctx.moveTo(drift(drop, from), drop.top + from)
      ctx.quadraticCurveTo(drift(drop, mid), drop.top + mid, drift(drop, to), drop.top + to)
      ctx.strokeStyle = '#202b30'
      ctx.lineWidth = radius * (0.48 + i * 0.13)
      ctx.globalAlpha = fade * (0.08 + i * 0.055)
      ctx.stroke()
      ctx.strokeStyle = '#e2e8e5'
      ctx.lineWidth *= 0.43
      ctx.globalAlpha *= 0.55
      ctx.translate(0.48, 0)
      ctx.stroke()
      ctx.translate(-0.48, 0)
    }
  }

  ctx.save()
  ctx.translate(x, y)
  ctx.globalAlpha = 0.73 * fade
  ctx.fillStyle = '#253339'
  ctx.beginPath()
  ctx.ellipse(0, 0, radius, height, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.clip()
  if (drop.run && y > 6) {
    // The bead acts as a small lens. Sample the scene around it upside down.
    ctx.save()
    ctx.scale(-1, -1)
    ctx.globalAlpha = fade * 0.68
    ctx.drawImage(photo, x - 4, y - 6, 8, 12, -radius, -height, radius * 2, height * 2)
    ctx.restore()
  }
  ctx.globalAlpha = fade * (drop.run ? 0.63 : 0.44)
  ctx.fillStyle = '#edf3ee'
  ctx.beginPath()
  ctx.ellipse(radius * 0.31, -height * 0.40, radius * 0.26, height * 0.25, 0.23, 0, Math.PI * 2)
  ctx.fill()
  ctx.globalAlpha = fade * 0.28
  ctx.fillStyle = '#a9c2c7'
  ctx.beginPath()
  ctx.ellipse(-radius * 0.19, height * 0.65, radius * 0.46, height * 0.18, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

export function createWorkshopMotion(photo: HTMLImageElement, high: boolean) {
  const rotors = fanFaces.map((face, index) => rotorTexture(photo, face, index >= 7))
  const droplets = makeDroplets(high ? 78 : 60)
  const cloth = clothLayer(photo, false)
  const desk = clothLayer(photo, true)
  const moveLeavesAndLight = gardenMotion(photo)

  return (ctx: CanvasRenderingContext2D, time: number) => {
    moveLeavesAndLight(ctx, time)

    ctx.save()
    ctx.clip(WINDOW)
    for (const drop of droplets) drawDroplet(ctx, photo, drop, time)
    ctx.restore()

    fanFaces.forEach(([x, y, rx, ry, tilt, speed], index) => {
      ctx.save()
      ctx.translate(x, y)
      ctx.rotate(tilt)
      ctx.scale(rx, ry)
      ctx.rotate(time * speed * FAN_SPEED_SCALE * Math.PI * 2)
      ctx.drawImage(rotors[index], -1, -1, 2, 2)
      ctx.restore()
    })

    ctx.save()
    ctx.globalCompositeOperation = 'screen'
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    for (const [i, band] of LIGHT_BANDS.entries()) {
      const hue = 217 + 54 * Math.sin(time * 0.48 + i * 0.65)
      ctx.strokeStyle = `hsl(${hue} 83% 61%)`
      ctx.globalAlpha = 0.09
      ctx.lineWidth = i > 3 ? 12 : 9
      ctx.stroke(band)
      ctx.globalAlpha = 0.32
      ctx.lineWidth = i > 3 ? 4 : 3
      ctx.stroke(band)
    }
    ctx.restore()

    const sway = Math.sin(time * 1.85) * 0.070 + Math.sin(time * 3.15) * 0.014
    const stretch = 1 + Math.sin(time * 1.85 + 0.7) * 0.031
    const fold = 822
    ctx.drawImage(desk, CLOTH.x, CLOTH.y)
    ctx.save()
    ctx.transform(1, 0, sway, stretch, -sway * fold, (1 - stretch) * fold)
    ctx.drawImage(cloth, CLOTH.x, CLOTH.y)
    ctx.restore()
  }
}
