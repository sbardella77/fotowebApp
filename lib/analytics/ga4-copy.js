const text = {
  en: {
    notice: 'Optional statistics use PostHog and Google Analytics. Neither browser tool loads before you accept.',
    privacy: 'On public pages, Google Analytics measures visits and referral sources only after you accept statistics. It uses cookies. We do not send private gallery URLs, account details, or photos to Google Analytics. You can withdraw at any time in Cookie Preferences.',
  },
  de: {
    notice: 'Für optionale Statistiken nutzen wir PostHog und Google Analytics. Beide Browser-Tools werden erst nach deiner Zustimmung geladen.',
    privacy: 'Google Analytics misst Besuche und Zugriffsquellen auf öffentlichen Seiten erst nach deiner Zustimmung zu Statistiken. Dafür werden Cookies verwendet. Private Galerie-URLs, Kontodaten und Fotos werden nicht an Google Analytics übermittelt. Du kannst deine Zustimmung jederzeit in den Cookie-Einstellungen widerrufen.',
  },
  it: {
    notice: 'Per le statistiche facoltative usiamo PostHog e Google Analytics. Gli strumenti nel browser si caricano solo dopo il tuo consenso.',
    privacy: 'Google Analytics misura le visite e le fonti di traffico sulle pagine pubbliche solo dopo il consenso alle statistiche. Usa cookie. Non inviamo a Google Analytics URL di gallerie private, dati dell’account o foto. Puoi revocare il consenso in qualsiasi momento dalle Preferenze cookie.',
  },
  fr: {
    notice: 'Les statistiques facultatives utilisent PostHog et Google Analytics. Ces outils ne se chargent dans le navigateur qu’après votre accord.',
    privacy: 'Google Analytics mesure les visites et leurs sources sur les pages publiques uniquement après votre accord. Il utilise des cookies. Nous ne transmettons pas à Google Analytics les URL des galeries privées, les données du compte ou les photos. Vous pouvez retirer votre accord à tout moment dans les préférences de cookies.',
  },
  es: {
    notice: 'Para las estadísticas opcionales usamos PostHog y Google Analytics. Solo se cargan en el navegador cuando das tu consentimiento.',
    privacy: 'Google Analytics mide las visitas y sus fuentes en las páginas públicas solo después de que aceptes las estadísticas. Utiliza cookies. No enviamos a Google Analytics las URL de galerías privadas, datos de cuentas ni fotos. Puedes retirar tu consentimiento en cualquier momento en las preferencias de cookies.',
  },
  'pt-BR': {
    notice: 'As estatísticas opcionais usam PostHog e Google Analytics. Essas ferramentas só são carregadas no navegador após o seu consentimento.',
    privacy: 'O Google Analytics mede as visitas e as origens do tráfego nas páginas públicas apenas após o seu consentimento. Ele usa cookies. Não enviamos ao Google Analytics URLs de galerias privadas, dados de contas ou fotos. Você pode retirar seu consentimento a qualquer momento nas preferências de cookies.',
  },
}

export function getGa4Copy(locale) {
  return text[locale] ?? text.en
}
