// One cached token per scope. A browser can hold an owner session and an
// admin session for the same site at once; /api/csrf would otherwise return
// the owner token, which admin routes reject. Admin requests therefore ask
// for an admin-scoped token explicitly.
const cachedCsrfTokens = new Map()
const csrfFetchPromises = new Map()

export const csrfScopeForUrl = (url) => {
  let pathname = typeof url === 'string' ? url : ''
  try {
    if (pathname && !pathname.startsWith('/')) pathname = new URL(pathname).pathname
  } catch {
    pathname = ''
  }
  return pathname.startsWith('/api/admin/') ? 'admin' : 'default'
}

export async function getCsrfToken({ force = false, scope = 'default' } = {}) {
  if (cachedCsrfTokens.has(scope) && !force) return cachedCsrfTokens.get(scope)

  if (csrfFetchPromises.has(scope) && !force) return csrfFetchPromises.get(scope)

  const endpoint = scope === 'admin' ? '/api/csrf?scope=admin' : '/api/csrf'
  const promise = fetch(endpoint, {
    method: 'GET',
    credentials: 'same-origin',
  })
    .then(async (res) => {
      if (res.status === 401) {
        cachedCsrfTokens.delete(scope)
        throw new Error(scope === 'admin' ? 'Admin authentication required' : 'Owner authentication required')
      }
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        throw new Error(data.error || 'Unable to fetch CSRF token')
      }
      cachedCsrfTokens.set(scope, data.csrfToken)
      return data.csrfToken
    })
    .finally(() => {
      csrfFetchPromises.delete(scope)
    })

  csrfFetchPromises.set(scope, promise)
  return promise
}

export function clearCsrfToken(scope) {
  if (scope) cachedCsrfTokens.delete(scope)
  else cachedCsrfTokens.clear()
}

function isMutableMethod(method) {
  const m = (method || 'GET').toUpperCase()
  return m === 'POST' || m === 'PUT' || m === 'PATCH' || m === 'DELETE'
}

function isSameOrigin(url) {
  if (typeof url !== 'string') return true
  if (url.startsWith('/')) return true
  try {
    const parsed = new URL(url)
    // Dev convenience: any localhost port is treated as same-origin
    if (parsed.hostname === 'localhost') return true
    return parsed.origin === window.location.origin
  } catch {
    return false
  }
}

/**
 * Drop-in fetch replacement that adds CSRF tokens to same-origin mutative
 * requests and retries once on CSRF failure.
 */
export async function csrfFetch(url, options = {}) {
  const mutable = isMutableMethod(options.method)
  const headers = { ...(options.headers || {}) }

  if (mutable && isSameOrigin(url)) {
    try {
      const token = await getCsrfToken({ scope: csrfScopeForUrl(url) })
      headers['X-CSRF-Token'] = token
    } catch (error) {
      // Logged in every environment (not just development): a request that
      // proceeds without a token is guaranteed to be rejected downstream
      // with a generic "Security check failed" message, so this is the only
      // place that records *why* the token fetch itself failed.
      // eslint-disable-next-line no-console
      console.warn('[csrfFetch] Failed to fetch CSRF token, request will be sent without one:', error.message)
    }
  }

  const response = await fetch(url, { ...options, headers })

  if (response.status === 403 && !options._csrfRetry) {
    const data = await response.clone().json().catch(() => ({}))
    if (data.code === 'csrf_invalid' || data.code === 'csrf_missing') {
      clearCsrfToken(csrfScopeForUrl(url))
      return csrfFetch(url, { ...options, _csrfRetry: true })
    }
  }

  return response
}
