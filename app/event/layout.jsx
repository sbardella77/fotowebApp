import { I18nNamespaces } from '@/components/i18n-namespaces'
export const metadata = {
  robots: {
    index: false,
    follow: false,
  },
}

export default function EventLayout({ children }) {
  return <I18nNamespaces names={['common', 'install', 'room']}>{children}</I18nNamespaces>
}
