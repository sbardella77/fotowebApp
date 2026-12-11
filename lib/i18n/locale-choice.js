import { LOCALES, LOCALE_CHOICE_COOKIE_NAME } from './config'

/**
 * Remember a language the visitor picked in the switcher, so the bare
 * root opens in it next time instead of the country's language.
 */
export function rememberLocaleChoice(locale) {
  if (!LOCALES.includes(locale) || typeof document === 'undefined') return
  try {
    const secure = window.location.protocol === 'https:' ? '; Secure' : ''
    document.cookie = `${LOCALE_CHOICE_COOKIE_NAME}=${locale}; path=/; max-age=${60 * 60 * 24 * 365}; SameSite=Lax${secure}`
  } catch {
    // ignore cookie errors
  }
}
