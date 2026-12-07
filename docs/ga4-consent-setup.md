# Optional GA4 for SnapRooms marketing pages

This integration is **off by default**. The pull request does not change any Vercel environment variable or enable collection. The existing SnapRooms GA4 property is **563581910**; this is a property ID, not a measurement ID.

## Before activating

1. Confirm or create only with separate approval the web data stream whose website is `https://snaprooms.app` in the existing GA4 property. Copy its public **Measurement ID** (the value beginning `G-`) from Google Analytics Admin → Data streams. Do not copy a secret or substitute the numeric property ID.
2. Disable Enhanced Measurement in the web stream. This implementation supplies its own page views with sanitized fields; automatic history, form, outbound-click and site-search events are out of scope. Leave Google signals and ads linking/personalization off. No GA4 code changes PostHog.
3. Review the localized disclosures with the privacy owner, including provider, transfer, retention and cookie settings before public activation. Do not turn on the live environment variable as a substitute for that review. The SDK sets first-party `_ga` and `_ga_<ID>` cookies after consent. The configured cookie lifetime is specified in code; GA4 event retention is managed separately in Google Analytics.
4. Use a separate test stream for a protected Vercel Preview (not the live reporting stream). Set `NEXT_PUBLIC_GA4_MEASUREMENT_ID` in Preview only and rebuild. Verify the cases below and confirm results in Realtime/DebugView. Configure the production ID only after verification and explicit approval. Remove the environment variable and rebuild to deactivate.

## Consent and data boundaries

- Basic consent mode: no Google tag is inserted before the visitor consents, after rejection, or on first load of a non-public route. Enabling GA4 changes the consent policy version; previous analytics consent does not carry over.
- GA4 sees only the allowlisted localized public marketing pages. The tag is disabled on other paths, including private galleries, uploads and account pages. Explicit page-view payloads omit URL queries/fragments and external referral paths/queries. The origin of the referrer is retained for traffic attribution.
- Withdrawal sets the official opt-out flag immediately, deletes this site's GA cookies and synchronizes the choice across supported tabs. No denial ping is sent. No advertising or user identification events are configured.
- The GTAG script intentionally starts only after consent. Keep the existing no-referrer behavior for protected links and do not add end-user data to marketing URLs.
- Check no Google tag or GA collection request on first visit, reject, malformed/older consent, private route, and after withdrawal. Check one explicit page view when accepting and one per eligible page navigation. After withdrawal, verify analytics does not resume following refresh. Validate no private page URLs or email parameters in the test stream. Google AI Mode/Overviews are not attributable as distinct external referrers in GA4.

References: [Google basic consent mode](https://developers.google.com/tag-platform/security/concepts/consent-mode), [GA4 manual page views](https://developers.google.com/analytics/devguides/collection/ga4/views), and [GA4 config parameters](https://developers.google.com/analytics/devguides/collection/ga4/reference/config).
