import { I18nNamespaces } from '@/components/i18n-namespaces'
import { DashboardIdleLogout } from '@/app/dashboard/components/idle-logout'

export const metadata = {
  robots: {
    index: false,
    follow: false,
  },
}

export default function DashboardLayout({ children }) {
  return (
    <I18nNamespaces names={['auth', 'common', 'dashboard', 'privateDelivery', 'room']}>
      <div className="min-h-screen bg-background">
        <DashboardIdleLogout />
        {children}
      </div>
    </I18nNamespaces>
  )
}
