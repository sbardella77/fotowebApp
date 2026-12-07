import LoginPageClient from './page-client'
import { sanitizeInternalRedirect } from '@/lib/safe-redirect'

export default function LoginPage({ searchParams }) {
  // `redirect` is canonical; `next` is accepted for links already in the wild.
  const redirect = sanitizeInternalRedirect(searchParams?.redirect ?? searchParams?.next)
  return <LoginPageClient redirect={redirect} />
}
