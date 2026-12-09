// Browser-only: renders one QR card to a PNG blob at print resolution.
// Layout is proportional to the card width so A4, A5 and A6 look alike.

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, Helvetica, Arial, sans-serif'
const MONO = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace'

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = reject
    img.src = src
  })
}

function wrapLines(ctx, text, maxWidth) {
  const words = String(text || '').split(/\s+/).filter(Boolean)
  const lines = []
  let line = ''
  for (const word of words) {
    const next = line ? `${line} ${word}` : word
    if (ctx.measureText(next).width <= maxWidth || !line) line = next
    else {
      lines.push(line)
      line = word
    }
  }
  if (line) lines.push(line)
  return lines
}

/**
 * @param {Object} p
 * @param {number} p.width  px
 * @param {number} p.height px
 * @param {SVGElement} p.qrSvg rendered QR code
 * @param {{eventName, headline, instruction, url, codeLabel, code, trustLine}} p.text
 * @param {string} [p.badgeSrc]
 * @returns {Promise<Blob>}
 */
export async function renderQrCardPng({ width, height, qrSvg, text, badgeSrc = '/brand/snaprooms-qr-badge.svg' }) {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas unavailable')

  const svgBlob = new Blob([new XMLSerializer().serializeToString(qrSvg)], { type: 'image/svg+xml;charset=utf-8' })
  const qrUrl = URL.createObjectURL(svgBlob)
  let qrImg
  let badge = null
  try {
    qrImg = await loadImage(qrUrl)
    badge = await loadImage(badgeSrc).catch(() => null)
  } finally {
    URL.revokeObjectURL(qrUrl)
  }

  const W = width
  const pad = W * 0.08
  const maxText = W - pad * 2
  const blocks = []
  const textBlock = (value, size, weight, color, gapAfter, family = FONT) => {
    if (!value) return
    ctx.font = `${weight} ${size}px ${family}`
    const lines = wrapLines(ctx, value, maxText)
    blocks.push({ kind: 'text', lines, size, weight, color, family, lineHeight: size * 1.22, gapAfter })
  }

  blocks.push({ kind: 'brand', size: W * 0.06, gapAfter: W * 0.045 })
  textBlock(text.eventName, W * 0.064, 700, '#111827', W * 0.015)
  textBlock(text.headline, W * 0.044, 600, '#111827', W * 0.045)
  blocks.push({ kind: 'qr', size: W * 0.56, gapAfter: W * 0.045 })
  textBlock(text.instruction, W * 0.042, 500, '#111827', W * 0.008)
  textBlock(text.url, W * 0.026, 400, '#6b7280', W * 0.04)
  textBlock(text.codeLabel?.toUpperCase(), W * 0.024, 500, '#9ca3af', W * 0.006)
  textBlock(text.code, W * 0.05, 700, '#111827', W * 0.04, MONO)
  blocks.push({ kind: 'rule', gapAfter: W * 0.03 })
  textBlock(text.trustLine, W * 0.03, 500, '#6b7280', 0)

  const blockHeight = (b) =>
    b.kind === 'text' ? b.lines.length * b.lineHeight : b.kind === 'rule' ? 2 : b.size
  const total = blocks.reduce((sum, b) => sum + blockHeight(b) + b.gapAfter, 0)
  // Shrink everything if a long event name would overflow the card.
  const available = height - pad * 2
  const scale = total > available ? available / total : 1

  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, width, height)
  ctx.save()
  ctx.translate(W / 2, (height - total * scale) / 2)
  ctx.scale(scale, scale)
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'

  let y = 0
  for (const b of blocks) {
    if (b.kind === 'brand') {
      ctx.font = `700 ${b.size * 0.62}px ${FONT}`
      const label = 'SnapRooms'
      const labelW = ctx.measureText(label).width
      const gap = b.size * 0.25
      const rowW = (badge ? b.size + gap : 0) + labelW
      let x = -rowW / 2
      if (badge) {
        ctx.drawImage(badge, x, y, b.size, b.size)
        x += b.size + gap
      }
      ctx.fillStyle = '#111827'
      ctx.textAlign = 'left'
      ctx.fillText(label, x, y + b.size * 0.18)
      ctx.textAlign = 'center'
    } else if (b.kind === 'qr') {
      const frame = b.size * 0.05
      ctx.strokeStyle = '#e5e7eb'
      ctx.lineWidth = Math.max(2, W * 0.004)
      const r = b.size * 0.06
      const x0 = -b.size / 2 - frame
      const s = b.size + frame * 2
      ctx.beginPath()
      if (ctx.roundRect) ctx.roundRect(x0, y - frame, s, s, r)
      else ctx.rect(x0, y - frame, s, s)
      ctx.stroke()
      ctx.drawImage(qrImg, -b.size / 2, y, b.size, b.size)
    } else if (b.kind === 'rule') {
      ctx.fillStyle = '#e5e7eb'
      ctx.fillRect(-maxText * 0.35, y, maxText * 0.7, 2)
    } else {
      ctx.font = `${b.weight} ${b.size}px ${b.family}`
      ctx.fillStyle = b.color
      b.lines.forEach((line, i) => ctx.fillText(line, 0, y + i * b.lineHeight))
    }
    y += blockHeight(b) + b.gapAfter
  }
  ctx.restore()

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('toBlob failed'))), 'image/png')
  })
}
