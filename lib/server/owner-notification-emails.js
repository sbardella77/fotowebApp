/**
 * SnapRooms — owner-facing operational emails (photo digest, photo
 * threshold reached, event-expiring reminders).
 *
 * Same pattern as lib/server/billing-emails.js: safe to call from
 * best-effort side-effects — failures are caught and logged, Resend
 * misconfiguration is handled gracefully, and the functions never throw.
 */

import { Resend } from 'resend'
import { buildEmail, EMAIL_DEFAULT_LOCALE } from './email/email-layout'

const REPLY_TO = 'hello@snaprooms.app'

function getResendClient() {
  if (!process.env.RESEND_API_KEY) return null
  if (!globalThis.__snaproomsResendClient) {
    globalThis.__snaproomsResendClient = new Resend(process.env.RESEND_API_KEY)
  }
  return globalThis.__snaproomsResendClient
}

function getFromEmail() {
  return process.env.RESEND_FROM_EMAIL || null
}

function resolveLocale(owner = {}) {
  // Same limitation as billing-emails.js: no persisted owner.locale field
  // exists yet, so this always falls back to the default locale today.
  return owner.locale || EMAIL_DEFAULT_LOCALE
}

async function sendEmailSafely({ to, email, logContext }) {
  const resend = getResendClient()
  const fromEmail = getFromEmail()

  if (!resend || !fromEmail) {
    console.warn('[owner-notification-emails] Resend not configured, skipping email:', logContext)
    return { sent: false, reason: 'resend_not_configured' }
  }

  if (!to) {
    console.warn('[owner-notification-emails] No recipient, skipping email:', logContext)
    return { sent: false, reason: 'no_recipient' }
  }

  try {
    const result = await resend.emails.send({
      from: fromEmail,
      to,
      reply_to: REPLY_TO,
      subject: email.subject,
      text: email.text,
      html: email.html,
    })
    console.log('[owner-notification-emails] Email sent:', { ...logContext, id: result?.data?.id })
    return { sent: true, id: result?.data?.id }
  } catch (error) {
    console.error('[owner-notification-emails] Failed to send email:', { ...logContext, error: error.message })
    return { sent: false, reason: 'send_error', error: error.message }
  }
}

// ─────────────────────────────────────────────────────────────────────────────
// Photo digest (hourly, batched — see lib/server/photo-digest.js for the
// increment side of this)
// ─────────────────────────────────────────────────────────────────────────────

const PHOTO_DIGEST = {
  de: {
    subject: (count) => `${count} neue Foto${count === 1 ? '' : 's'} in deinem Event`,
    headline: (count) => `${count} neue Foto${count === 1 ? '' : 's'} warten auf dich`,
    body: (eventName, eventUrl) => [
      `In "${eventName}" sind neue Gästefotos eingegangen.`,
      `Raum ansehen:\n${eventUrl}`,
    ],
    cta: 'Fotos ansehen',
  },
  en: {
    subject: (count) => `${count} new photo${count === 1 ? '' : 's'} in your event`,
    headline: (count) => `${count} new photo${count === 1 ? '' : 's'} waiting for you`,
    body: (eventName, eventUrl) => [
      `New guest photos have arrived in "${eventName}".`,
      `View room:\n${eventUrl}`,
    ],
    cta: 'View photos',
  },
  it: {
    subject: (count) => `${count} nuova${count === 1 ? '' : 'e'} foto${count === 1 ? '' : ''} nel tuo evento`,
    headline: (count) => `${count} nuova${count === 1 ? '' : 'e'} foto${count === 1 ? '' : ''} ti aspetta${count === 1 ? '' : 'no'}`,
    body: (eventName, eventUrl) => [
      `Sono arrivate nuove foto degli invitati in "${eventName}".`,
      `Vai alla stanza:\n${eventUrl}`,
    ],
    cta: 'Vedi le foto',
  },
}

export async function sendPhotoDigestEmail({ owner = {}, event = {}, newPhotoCount, appUrl }) {
  const locale = resolveLocale(owner)
  const t = PHOTO_DIGEST[locale] || PHOTO_DIGEST[EMAIL_DEFAULT_LOCALE]
  const eventUrl = event.slug ? `${appUrl}/event/${event.slug}` : `${appUrl}/dashboard`

  const email = buildEmail({
    subject: t.subject(newPhotoCount),
    headline: t.headline(newPhotoCount),
    bodyLines: t.body(event.name || event.slug || 'SnapRooms', eventUrl),
    cta: { text: t.cta, url: eventUrl },
    locale,
    appUrl,
  })

  return sendEmailSafely({
    to: owner.email,
    email,
    logContext: { type: 'photo_digest', ownerId: owner.id, eventId: event.id, newPhotoCount },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Photo threshold reached (Free plan photo limit hit)
// ─────────────────────────────────────────────────────────────────────────────

const PHOTO_THRESHOLD_REACHED = {
  de: {
    subject: 'Dein Foto-Limit ist erreicht',
    headline: 'Foto-Limit erreicht',
    body: (eventName, max) => [
      `"${eventName}" hat das Free-Limit von ${max} Fotos erreicht.`,
      'Weitere Gäste können gerade keine neuen Fotos mehr hochladen. Mit einem Upgrade entfernst du das Limit für dieses Event.',
    ],
    cta: 'Jetzt upgraden',
  },
  en: {
    subject: 'Your photo limit has been reached',
    headline: 'Photo limit reached',
    body: (eventName, max) => [
      `"${eventName}" has reached the Free plan's limit of ${max} photos.`,
      'Guests can no longer upload new photos right now. Upgrade to remove the limit for this event.',
    ],
    cta: 'Upgrade now',
  },
  it: {
    subject: 'Hai raggiunto il limite di foto',
    headline: 'Limite foto raggiunto',
    body: (eventName, max) => [
      `"${eventName}" ha raggiunto il limite di ${max} foto del piano Free.`,
      "Gli invitati non possono più caricare nuove foto. Fai l'upgrade per rimuovere il limite su questo evento.",
    ],
    cta: 'Fai l\'upgrade',
  },
}

export async function sendPhotoThresholdReachedEmail({ owner = {}, event = {}, max, appUrl }) {
  const locale = resolveLocale(owner)
  const t = PHOTO_THRESHOLD_REACHED[locale] || PHOTO_THRESHOLD_REACHED[EMAIL_DEFAULT_LOCALE]
  const dashboardUrl = `${appUrl}/dashboard`

  const email = buildEmail({
    subject: t.subject,
    headline: t.headline,
    bodyLines: t.body(event.name || event.slug || 'SnapRooms', max),
    cta: { text: t.cta, url: dashboardUrl },
    locale,
    appUrl,
  })

  return sendEmailSafely({
    to: owner.email,
    email,
    logContext: { type: 'photo_threshold_reached', ownerId: owner.id, eventId: event.id },
  })
}

// ─────────────────────────────────────────────────────────────────────────────
// Event expiring reminder (T-30 / T-7 / T-0)
// ─────────────────────────────────────────────────────────────────────────────

const EVENT_EXPIRING = {
  de: {
    subject: (days) => (days <= 0 ? 'Dein Event läuft heute ab' : `Dein Event läuft in ${days} Tagen ab`),
    headline: (days) => (days <= 0 ? 'Event läuft heute ab' : `Event läuft in ${days} Tagen ab`),
    body: (eventName, days) => [
      days <= 0
        ? `"${eventName}" erreicht heute das Ende der Speicherfrist.`
        : `"${eventName}" erreicht in ${days} Tagen das Ende der Speicherfrist.`,
      days <= 0
        ? 'In 15 Tagen werden das Event und alle Fotos und Videos endgültig gelöscht. Lade die Galerie jetzt herunter oder verlängere die Speicherung.'
        : '15 Tage nach Ablauf werden das Event und alle Fotos und Videos endgültig gelöscht. Lade die Galerie rechtzeitig herunter oder verlängere die Speicherung.',
    ],
    cta: 'Zum Event',
  },
  en: {
    subject: (days) => (days <= 0 ? 'Your event expires today' : `Your event expires in ${days} days`),
    headline: (days) => (days <= 0 ? 'Event expires today' : `Event expires in ${days} days`),
    body: (eventName, days) => [
      days <= 0
        ? `"${eventName}" reaches the end of its storage period today.`
        : `"${eventName}" reaches the end of its storage period in ${days} days.`,
      days <= 0
        ? 'In 15 days the event and all its photos and videos will be permanently deleted. Download the gallery now or extend storage.'
        : '15 days after expiry, the event and all its photos and videos are permanently deleted. Download the gallery in time or extend storage.',
    ],
    cta: 'Go to event',
  },
  it: {
    subject: (days) => (days <= 0 ? 'Il tuo evento scade oggi' : `Il tuo evento scade in ${days} giorni`),
    headline: (days) => (days <= 0 ? 'Evento in scadenza oggi' : `Evento in scadenza in ${days} giorni`),
    body: (eventName, days) => [
      days <= 0
        ? `"${eventName}" raggiunge oggi la fine del periodo di conservazione.`
        : `"${eventName}" raggiunge la fine del periodo di conservazione in ${days} giorni.`,
      days <= 0
        ? 'Tra 15 giorni l’evento e tutte le sue foto e i video verranno cancellati definitivamente. Scarica subito la galleria o estendi la conservazione.'
        : '15 giorni dopo la scadenza l’evento e tutte le sue foto e i video vengono cancellati definitivamente. Scarica la galleria per tempo o estendi la conservazione.',
    ],
    cta: "Vai all'evento",
  },
}

export async function sendEventExpiringReminderEmail({ owner = {}, event = {}, daysRemaining, appUrl }) {
  const locale = resolveLocale(owner)
  const t = EVENT_EXPIRING[locale] || EVENT_EXPIRING[EMAIL_DEFAULT_LOCALE]
  const eventUrl = event.slug ? `${appUrl}/event/${event.slug}` : `${appUrl}/dashboard`

  const email = buildEmail({
    subject: t.subject(daysRemaining),
    headline: t.headline(daysRemaining),
    bodyLines: t.body(event.name || event.slug || 'SnapRooms', daysRemaining),
    cta: { text: t.cta, url: eventUrl },
    locale,
    appUrl,
  })

  return sendEmailSafely({
    to: owner.email,
    email,
    logContext: { type: 'event_expiring_reminder', ownerId: owner.id, eventId: event.id, daysRemaining },
  })
}

// One-off notice sent when automatic deletion of expired events was switched
// on (EXPIRED_EVENT_DELETION_ENABLED_AT): owners of events that had ALREADY
// expired never received a reminder that mentioned permanent deletion.
const EVENT_DELETION_NOTICE = {
  de: {
    subject: (n) => (n === 1 ? 'Wichtig: Dein abgelaufenes Event wird gelöscht' : `Wichtig: ${n} abgelaufene Events werden gelöscht`),
    headline: 'Abgelaufene Events werden gelöscht',
    intro: (n) => (n === 1
      ? 'Die Speicherfrist des folgenden Events ist abgelaufen. Ab sofort werden abgelaufene Events 15 Tage nach Ablauf endgültig gelöscht – zusammen mit allen Fotos und Videos.'
      : `Die Speicherfrist der folgenden ${n} Events ist abgelaufen. Ab sofort werden abgelaufene Events 15 Tage nach Ablauf endgültig gelöscht – zusammen mit allen Fotos und Videos.`),
    item: (name, date) => `„${name}“ – wird am ${date} gelöscht`,
    action: 'Wenn du die Fotos behalten möchtest, lade die Galerie vorher herunter oder verlängere die Speicherung mit einem Upgrade. Danach ist keine Wiederherstellung möglich.',
    cta: 'Zum Dashboard',
  },
  en: {
    subject: (n) => (n === 1 ? 'Important: your expired event will be deleted' : `Important: ${n} expired events will be deleted`),
    headline: 'Expired events will be deleted',
    intro: (n) => (n === 1
      ? 'The storage period of the event below has ended. From now on, expired events are permanently deleted 15 days after expiry, together with all their photos and videos.'
      : `The storage period of the ${n} events below has ended. From now on, expired events are permanently deleted 15 days after expiry, together with all their photos and videos.`),
    item: (name, date) => `"${name}" – will be deleted on ${date}`,
    action: 'If you want to keep the photos, download the gallery before then or extend storage with an upgrade. After that, they cannot be recovered.',
    cta: 'Go to dashboard',
  },
  it: {
    subject: (n) => (n === 1 ? 'Importante: il tuo evento scaduto verrà cancellato' : `Importante: ${n} eventi scaduti verranno cancellati`),
    headline: 'Gli eventi scaduti verranno cancellati',
    intro: (n) => (n === 1
      ? 'Il periodo di conservazione di questo evento è terminato. D’ora in poi gli eventi scaduti vengono cancellati definitivamente 15 giorni dopo la scadenza, insieme a tutte le foto e i video.'
      : `Il periodo di conservazione di questi ${n} eventi è terminato. D’ora in poi gli eventi scaduti vengono cancellati definitivamente 15 giorni dopo la scadenza, insieme a tutte le foto e i video.`),
    item: (name, date) => `«${name}» – verrà cancellato il ${date}`,
    action: 'Se vuoi conservare le foto, scarica la galleria prima di quella data oppure estendi la conservazione con un upgrade. Dopo non sarà più possibile recuperarle.',
    cta: 'Vai alla dashboard',
  },
}

const DATE_LOCALES = { de: 'de-DE', en: 'en-GB', it: 'it-IT' }

/**
 * @param {object} params
 * @param {object} params.owner        { id, email }
 * @param {Array<{ name: string, deletionDate: Date }>} params.events
 * @param {string} params.appUrl
 * @param {string} [params.locale]     de | en | it (owners have no stored locale)
 */
export async function sendEventDeletionNoticeEmail({ owner = {}, events = [], appUrl, locale }) {
  const l = EVENT_DELETION_NOTICE[locale] ? locale : resolveLocale(owner)
  const t = EVENT_DELETION_NOTICE[l] || EVENT_DELETION_NOTICE[EMAIL_DEFAULT_LOCALE]
  const fmt = (d) => new Date(d).toLocaleDateString(DATE_LOCALES[l] || 'de-DE', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' })

  const email = buildEmail({
    subject: t.subject(events.length),
    headline: t.headline,
    bodyLines: [
      t.intro(events.length),
      ...events.map((e) => t.item(e.name || 'SnapRooms', fmt(e.deletionDate))),
      t.action,
    ],
    cta: { text: t.cta, url: `${appUrl}/dashboard` },
    locale: l,
    appUrl,
  })

  return sendEmailSafely({
    to: owner.email,
    email,
    logContext: { type: 'event_deletion_notice', ownerId: owner.id, eventCount: events.length },
  })
}
