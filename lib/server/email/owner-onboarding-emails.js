// Owner account emails: event creation ("set your password" / "room added" /
// "room ready") and the password reset / access link.
// Localized from the locale the creator was browsing in.

import { buildEmail } from './email-layout'

const COPY = {
  en: {
    ready: {
      subject: "Your SnapRooms room is ready",
      headline: "Your room is ready",
      body: (name) => `Your room "${name}" is ready. Share the link below with your guests so they can upload their photos.`,
      ignore: "If you didn't request this email, you can ignore it.",
      cta: "Open your room",
      linkLabel: "Room link",
    },
    setup: {
      subject: 'Set your SnapRooms password',
      headline: 'Set your password',
      ready: (name) => `Your room "${name}" is ready. Create a password to verify your email and manage all your rooms in one place.`,
      limit: (max) => `Until your email is verified, the room holds up to ${max} photos.`,
      expiry: "This link expires in 24 hours. If you didn't create this room, you can safely ignore this email.",
      cta: 'Set password',
    },
    added: {
      subject: (name) => `Your SnapRooms room "${name}"`,
      headline: 'Room added to your dashboard',
      body: (name) => `Your room "${name}" is now in your dashboard.`,
      cta: 'Open dashboard',
    },
  },
  de: {
    ready: {
      subject: "Dein SnapRooms-Event ist bereit",
      headline: "Dein Event ist bereit",
      body: (name) => `Dein Event „${name}“ ist bereit. Teile den Link unten mit deinen Gästen, damit sie ihre Fotos hochladen können.`,
      ignore: "Wenn du diese E-Mail nicht angefordert hast, kannst du sie ignorieren.",
      cta: "Event öffnen",
      linkLabel: "Event-Link",
    },
    setup: {
      subject: 'Lege dein SnapRooms-Passwort fest',
      headline: 'Passwort festlegen',
      ready: (name) => `Dein Event „${name}“ ist bereit. Lege ein Passwort fest, um deine E-Mail zu bestätigen und alle deine Events an einem Ort zu verwalten.`,
      limit: (max) => `Bis deine E-Mail bestätigt ist, fasst das Event bis zu ${max} Fotos.`,
      expiry: 'Der Link ist 24 Stunden gültig. Wenn du dieses Event nicht erstellt hast, kannst du diese E-Mail ignorieren.',
      cta: 'Passwort festlegen',
    },
    added: {
      subject: (name) => `Dein SnapRooms-Event „${name}“`,
      headline: 'Event zum Dashboard hinzugefügt',
      body: (name) => `Dein Event „${name}“ ist jetzt in deinem Dashboard.`,
      cta: 'Dashboard öffnen',
    },
  },
  it: {
    ready: {
      subject: "Il tuo evento SnapRooms è pronto",
      headline: "Il tuo evento è pronto",
      body: (name) => `Il tuo evento "${name}" è pronto. Condividi il link qui sotto con gli invitati, così potranno caricare le loro foto.`,
      ignore: "Se non hai richiesto questa email, puoi ignorarla.",
      cta: "Apri l'evento",
      linkLabel: "Link dell'evento",
    },
    setup: {
      subject: 'Imposta la password di SnapRooms',
      headline: 'Imposta la tua password',
      ready: (name) => `Il tuo evento "${name}" è pronto. Crea una password per verificare la tua email e gestire tutti i tuoi eventi in un unico posto.`,
      limit: (max) => `Finché non verifichi l'email, l'evento accoglie fino a ${max} foto.`,
      expiry: 'Il link scade tra 24 ore. Se non hai creato tu questo evento, puoi ignorare questa email.',
      cta: 'Imposta la password',
    },
    added: {
      subject: (name) => `Il tuo evento SnapRooms "${name}"`,
      headline: 'Evento aggiunto alla dashboard',
      body: (name) => `Il tuo evento "${name}" è ora nella tua dashboard.`,
      cta: 'Apri la dashboard',
    },
  },
  fr: {
    ready: {
      subject: "Votre événement SnapRooms est prêt",
      headline: "Votre événement est prêt",
      body: (name) => `Votre événement « ${name} » est prêt. Partagez le lien ci-dessous avec vos invités pour qu'ils puissent ajouter leurs photos.`,
      ignore: "Si vous n'avez pas demandé cet e-mail, vous pouvez l'ignorer.",
      cta: "Ouvrir l'événement",
      linkLabel: "Lien de l'événement",
    },
    setup: {
      subject: 'Choisissez votre mot de passe SnapRooms',
      headline: 'Choisissez votre mot de passe',
      ready: (name) => `Votre événement « ${name} » est prêt. Créez un mot de passe pour vérifier votre e-mail et gérer tous vos événements au même endroit.`,
      limit: (max) => `Tant que votre e-mail n'est pas vérifié, l'événement accepte jusqu'à ${max} photos.`,
      expiry: "Ce lien expire dans 24 heures. Si vous n'avez pas créé cet événement, vous pouvez ignorer cet e-mail.",
      cta: 'Choisir mon mot de passe',
    },
    added: {
      subject: (name) => `Votre événement SnapRooms « ${name} »`,
      headline: 'Événement ajouté à votre tableau de bord',
      body: (name) => `Votre événement « ${name} » est maintenant dans votre tableau de bord.`,
      cta: 'Ouvrir le tableau de bord',
    },
  },
  es: {
    ready: {
      subject: "Tu evento de SnapRooms está listo",
      headline: "Tu evento está listo",
      body: (name) => `Tu evento "${name}" está listo. Comparte el enlace de abajo con tus invitados para que puedan subir sus fotos.`,
      ignore: "Si no has solicitado este email, puedes ignorarlo.",
      cta: "Abrir el evento",
      linkLabel: "Enlace del evento",
    },
    setup: {
      subject: 'Crea tu contraseña de SnapRooms',
      headline: 'Crea tu contraseña',
      ready: (name) => `Tu evento "${name}" está listo. Crea una contraseña para verificar tu email y gestionar todos tus eventos en un solo lugar.`,
      limit: (max) => `Hasta que verifiques tu email, el evento admite hasta ${max} fotos.`,
      expiry: 'Este enlace caduca en 24 horas. Si no has creado este evento, puedes ignorar este email.',
      cta: 'Crear contraseña',
    },
    added: {
      subject: (name) => `Tu evento de SnapRooms "${name}"`,
      headline: 'Evento añadido a tu panel',
      body: (name) => `Tu evento "${name}" ya está en tu panel.`,
      cta: 'Abrir el panel',
    },
  },
  'pt-BR': {
    ready: {
      subject: "Seu evento SnapRooms está pronto",
      headline: "Seu evento está pronto",
      body: (name) => `Seu evento "${name}" está pronto. Compartilhe o link abaixo com seus convidados para que eles possam enviar as fotos.`,
      ignore: "Se você não solicitou este e-mail, pode ignorá-lo.",
      cta: "Abrir evento",
      linkLabel: "Link do evento",
    },
    setup: {
      subject: 'Crie sua senha do SnapRooms',
      headline: 'Crie sua senha',
      ready: (name) => `Seu evento "${name}" está pronto. Crie uma senha para confirmar seu e-mail e gerenciar todos os seus eventos em um só lugar.`,
      limit: (max) => `Até você confirmar seu e-mail, o evento aceita até ${max} fotos.`,
      expiry: 'Este link expira em 24 horas. Se você não criou este evento, pode ignorar este e-mail.',
      cta: 'Criar senha',
    },
    added: {
      subject: (name) => `Seu evento SnapRooms "${name}"`,
      headline: 'Evento adicionado ao seu painel',
      body: (name) => `Seu evento "${name}" já está no seu painel.`,
      cta: 'Abrir painel',
    },
  },
}

export const ONBOARDING_EMAIL_LOCALES = Object.keys(COPY)

function copyFor(locale) {
  return COPY[locale] || COPY.en
}

export function buildSetupPasswordEmail({ locale, eventName, setupUrl, emailVerified, unverifiedPhotoLimit, appUrl }) {
  const t = copyFor(locale).setup
  return buildEmail({
    subject: t.subject,
    headline: t.headline,
    bodyLines: [t.ready(eventName), ...(emailVerified ? [] : [t.limit(unverifiedPhotoLimit)]), t.expiry],
    cta: { text: t.cta, url: setupUrl },
    locale: COPY[locale] ? locale : 'en',
    appUrl,
  })
}

export function buildRoomAddedEmail({ locale, eventName, dashboardUrl, appUrl }) {
  const t = copyFor(locale).added
  return buildEmail({
    subject: t.subject(eventName),
    headline: t.headline,
    bodyLines: [t.body(eventName)],
    cta: { text: t.cta, url: dashboardUrl },
    locale: COPY[locale] ? locale : 'en',
    appUrl,
  })
}

export function buildRoomReadyEmail({ locale, eventName, eventUrl, appUrl }) {
  const t = copyFor(locale).ready
  return buildEmail({
    subject: t.subject,
    headline: t.headline,
    bodyLines: [t.body(eventName), t.ignore],
    cta: { text: t.cta, url: eventUrl },
    linkBox: { label: t.linkLabel, url: eventUrl },
    locale: COPY[locale] ? locale : 'en',
    appUrl,
  })
}

// Password reset / "send me my access link" — same email for both routes.
// purpose: 'password_reset' (30 min link) or 'setup_password' (24 h link).
const ACCESS = {
  "en": {
    "reset": [
      "Reset your SnapRooms password",
      "Reset your password",
      "30 minutes"
    ],
    "setup": [
      "Set your SnapRooms password",
      "Set your password",
      "24 hours"
    ],
    "body": (e)=>`Tap the button below. This link is valid for ${e}.`,
    "ignore": "If you didn't request this, you can safely ignore this email."
  },
  "de": {
    "reset": [
      "Setze dein SnapRooms-Passwort zurück",
      "Passwort zurücksetzen",
      "30 Minuten"
    ],
    "setup": [
      "Lege dein SnapRooms-Passwort fest",
      "Passwort festlegen",
      "24 Stunden"
    ],
    "body": (e)=>`Tippe auf den Button unten. Der Link ist ${e} gültig.`,
    "ignore": "Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren."
  },
  "it": {
    "reset": [
      "Reimposta la password di SnapRooms",
      "Reimposta la password",
      "30 minuti"
    ],
    "setup": [
      "Imposta la password di SnapRooms",
      "Imposta la password",
      "24 ore"
    ],
    "body": (e)=>`Tocca il pulsante qui sotto. Il link è valido per ${e}.`,
    "ignore": "Se non hai fatto tu questa richiesta, puoi ignorare questa email."
  },
  "fr": {
    "reset": [
      "Réinitialisez votre mot de passe SnapRooms",
      "Réinitialiser mon mot de passe",
      "30 minutes"
    ],
    "setup": [
      "Choisissez votre mot de passe SnapRooms",
      "Choisir mon mot de passe",
      "24 heures"
    ],
    "body": (e)=>`Appuyez sur le bouton ci-dessous. Ce lien est valable ${e}.`,
    "ignore": "Si vous n'êtes pas à l'origine de cette demande, vous pouvez ignorer cet e-mail."
  },
  "es": {
    "reset": [
      "Restablece tu contraseña de SnapRooms",
      "Restablecer contraseña",
      "30 minutos"
    ],
    "setup": [
      "Crea tu contraseña de SnapRooms",
      "Crear contraseña",
      "24 horas"
    ],
    "body": (e)=>`Pulsa el botón de abajo. Este enlace es válido durante ${e}.`,
    "ignore": "Si no lo has solicitado, puedes ignorar este email."
  },
  "pt-BR": {
    "reset": [
      "Redefina sua senha do SnapRooms",
      "Redefinir senha",
      "30 minutos"
    ],
    "setup": [
      "Crie sua senha do SnapRooms",
      "Criar senha",
      "24 horas"
    ],
    "body": (e)=>`Toque no botão abaixo. Este link é válido por ${e}.`,
    "ignore": "Se você não fez esta solicitação, pode ignorar este e-mail."
  }
}

export function buildAccessLinkEmail({ locale, purpose, actionUrl, appUrl }) {
  const known = Boolean(ACCESS[locale])
  const t = ACCESS[known ? locale : 'en']
  const [subject, cta, expiry] = purpose === 'password_reset' ? t.reset : t.setup
  return buildEmail({
    subject,
    headline: subject,
    bodyLines: [t.body(expiry), t.ignore],
    cta: { text: cta, url: actionUrl },
    locale: known ? locale : 'en',
    appUrl,
  })
}
