import './globals.css'
import { Suspense } from 'react'
import { Space_Grotesk, Inter, JetBrains_Mono, Fraunces } from 'next/font/google'
import { cookies, headers } from 'next/headers'
import { Ga4Provider } from '@/components/ga4-provider'
import { GA4_ENABLED } from '@/lib/analytics/ga4-config'
import { AnalyticsProvider } from '@/components/analytics-provider'
import { CookieConsentBanner } from '@/components/cookie-consent-banner'
import { VercelWebAnalytics } from '@/components/vercel-web-analytics'
import { I18nProvider } from '@/components/i18n-provider'
import { LocaleHtmlAttributes } from '@/components/locale-html-attributes'
import { LOCALES, DEFAULT_LOCALE, LOCALE_COOKIE_NAME } from '@/lib/i18n/config'
import { currencyForHeaders } from '@/lib/server/request-currency'
import { getDictionarySubset } from '@/lib/i18n/dictionary-subset'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['500', '600', '700'],
  variable: '--font-space-grotesk',
  display: 'swap',
})

const inter = Inter({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-inter',
  display: 'swap',
})

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  weight: ['400', '500'],
  variable: '--font-jetbrains-mono',
  display: 'swap',
})

// Editorial serif for marketing headings (.editorial-page h1/h2).
const fraunces = Fraunces({
  subsets: ['latin', 'latin-ext'],
  variable: '--font-editorial',
  display: 'swap',
  axes: ['opsz'],
})

const baseUrl = process.env.NEXT_PUBLIC_BASE_URL || 'https://snaprooms.app'

export const metadata = {
  metadataBase: new URL(baseUrl),
  title: 'SnapRooms — Collect Every Guest Photo in One Event',
  description: 'Create a photo event for weddings, parties, and gatherings. Guests upload instantly by link or QR code — no app, no signup.',
  applicationName: 'SnapRooms',
  manifest: '/manifest.webmanifest',
  icons: {
    icon: [
      { url: '/favicon.ico', sizes: 'any' },
      { url: '/favicon-16x16.png', sizes: '16x16', type: 'image/png' },
      { url: '/favicon-32x32.png', sizes: '32x32', type: 'image/png' },
      { url: '/favicon.png', sizes: '48x48', type: 'image/png' },
      { url: '/favicon.svg', type: 'image/svg+xml' },
      { url: '/icon-192.png', sizes: '192x192', type: 'image/png' },
      { url: '/icon-512.png', sizes: '512x512', type: 'image/png' },
    ],
    apple: { url: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' },
  },
  appleWebApp: {
    capable: true,
    title: 'SnapRooms',
  },
}

export const viewport = {
  themeColor: '#F8F6F1',
}

// Namespaces used by client components rendered by the root layout itself
// (cookie banner). Each area adds its own via <I18nNamespaces>.
const ROOT_NAMESPACES = ['consent']

async function App({ children }) {
  const cookieLocale = (await cookies()).get(LOCALE_COOKIE_NAME)?.value
  const locale = LOCALES.includes(cookieLocale) ? cookieLocale : DEFAULT_LOCALE
  const headerList = await headers()
  const nonce = headerList.get('x-nonce')
  const currency = currencyForHeaders(headerList)

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script nonce={nonce} dangerouslySetInnerHTML={{ __html: 'window.addEventListener("error",function(e){if(e.error instanceof DOMException&&e.error.name==="DataCloneError"&&e.message&&e.message.includes("PerformanceServerTiming")){e.stopImmediatePropagation();e.preventDefault()}},true);' }} />
      </head>
      <body
        className={`${spaceGrotesk.variable} ${inter.variable} ${jetbrainsMono.variable} ${fraunces.variable} min-h-screen bg-background font-sans text-foreground antialiased`}
      >
        <I18nProvider initialLocale={locale} currency={currency} dictionary={getDictionarySubset(locale, currency, ROOT_NAMESPACES)}>
          <LocaleHtmlAttributes />
          <AnalyticsProvider>
            {children}
          </AnalyticsProvider>
          {GA4_ENABLED && <Suspense fallback={null}><Ga4Provider /></Suspense>}
          <CookieConsentBanner />
        </I18nProvider>
        <VercelWebAnalytics />
      </body>
    </html>
  )
}

export default App
