export function normalizeGa4MeasurementId(value) {
  return typeof value === 'string' && /^G-[A-Z0-9]{6,20}$/.test(value) ? value : ''
}

// A measurement ID is public, not a credential. No default ID: all deployments
// stay off until their own build is explicitly configured.
export const GA4_MEASUREMENT_ID = normalizeGa4MeasurementId(process.env.NEXT_PUBLIC_GA4_MEASUREMENT_ID)
export const GA4_ENABLED = Boolean(GA4_MEASUREMENT_ID)
