// QR card kit: the printable / downloadable formats of an event's QR card.
// Sizes in millimetres; PNG exports are rendered at PNG_DPI.

export const PNG_DPI = 300
const MM_PER_INCH = 25.4

export const CARD_FORMATS = {
  a4: { widthMm: 210, heightMm: 297, page: 'A4 portrait', labelKey: 'qrKitFormatA4', perSheet: 1 },
  a5: { widthMm: 148, heightMm: 210, page: 'A5 portrait', labelKey: 'qrKitFormatA5', perSheet: 1 },
  a6: { widthMm: 105, heightMm: 148, page: 'A6 portrait', labelKey: 'qrKitFormatA6', perSheet: 1 },
  // Four A6 table cards on one A4 sheet, for printing at home and cutting.
  a6x4: { widthMm: 105, heightMm: 148.5, page: 'A4 portrait', labelKey: 'qrKitFormatA6x4', perSheet: 4 },
}

export const DEFAULT_CARD_FORMAT = 'a6'

export function resolveCardFormat(key) {
  return CARD_FORMATS[key] ? key : DEFAULT_CARD_FORMAT
}

export function mmToPx(mm, dpi = PNG_DPI) {
  return Math.round((mm / MM_PER_INCH) * dpi)
}

/** Pixel size of ONE card of the given format (a6x4 exports a single A6). */
export function cardPixelSize(formatKey, dpi = PNG_DPI) {
  const f = CARD_FORMATS[resolveCardFormat(formatKey)]
  return { width: mmToPx(f.widthMm, dpi), height: mmToPx(f.heightMm, dpi) }
}

export function qrCardFilename(eventName, formatKey) {
  const base = String(eventName || 'snaprooms-event')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 50) || 'snaprooms-event'
  const size = resolveCardFormat(formatKey) === 'a6x4' ? 'a6' : resolveCardFormat(formatKey)
  return `${base}-qr-card-${size}.png`
}

/** Room copy for the card: event-type headline/instruction, photo/video aware. */
export function resolveCardCopy(t, eventType) {
  const type = eventType ? eventType.charAt(0).toUpperCase() + eventType.slice(1) : 'Generic'
  return {
    headline: t[`qrHeadline${type}`] || t.qrHeadlineGeneric || '',
    instruction: t[`qrInstruction${type}`] || t.qrInstructionGeneric || '',
    trustLine: t.qrTrustLine || '',
    codeLabel: t.roomCode || '',
  }
}
