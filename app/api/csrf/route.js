import { NextResponse } from 'next/server'
import { OWNER_COOKIE_NAME, verifyOwnerSessionToken } from '@/lib/server/owner-auth'
import { ADMIN_COOKIE_NAME, verifyAdminSessionToken } from '@/lib/server/admin-auth'
import { createCsrfToken, verifySameOriginRequest } from '@/lib/server/csrf'

export async function GET(request) {
  const originCheck = verifySameOriginRequest(request)
  if (!originCheck.allowed) {
    return NextResponse.json({ error: originCheck.message, code: originCheck.code }, { status: 403 })
  }

  // ?scope=admin: the admin panel asks for an admin token explicitly, so a
  // browser that also holds an owner session does not get the owner token
  // (which admin routes reject).
  const scope = new URL(request.url).searchParams.get('scope')

  const adminToken = request.cookies.get(ADMIN_COOKIE_NAME)?.value
  const adminSession = adminToken ? await verifyAdminSessionToken(adminToken) : null
  const adminCsrf = () =>
    NextResponse.json({ csrfToken: createCsrfToken(`admin:${adminSession.id || adminSession.email || 'session'}`) })

  if (scope === 'admin') {
    if (adminSession) return adminCsrf()
    return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
  }

  const ownerToken = request.cookies.get(OWNER_COOKIE_NAME)?.value
  const ownerEmail = ownerToken ? await verifyOwnerSessionToken(ownerToken) : null
  if (ownerEmail) {
    return NextResponse.json({ csrfToken: createCsrfToken(ownerEmail) })
  }

  if (adminSession) return adminCsrf()

  return NextResponse.json({ error: 'Authentication required' }, { status: 401 })
}
