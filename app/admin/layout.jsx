import { I18nNamespaces } from '@/components/i18n-namespaces'
export const metadata = {
  robots: {
    index: false,
    follow: false,
  },
}

export default function AdminLayout({ children }) {
  return <I18nNamespaces names={['room']}>{children}</I18nNamespaces>
}
