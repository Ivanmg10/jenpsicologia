export const GOOGLE_ANALYTICS_ID = "G-T25E9X1DR5"
export const ANALYTICS_CONSENT_STORAGE_KEY = "eden-google-analytics-consent"
export const OPEN_ANALYTICS_PREFERENCES_EVENT = "eden:open-analytics-preferences"

type GoogleConsent = "granted" | "denied"
type GtagCommand = IArguments

declare global {
  interface Window {
    dataLayer?: GtagCommand[]
    gtag?: (...args: unknown[]) => void
  }
}

const DENIED_CONSENT = {
  ad_storage: "denied" as GoogleConsent,
  ad_user_data: "denied" as GoogleConsent,
  ad_personalization: "denied" as GoogleConsent,
  analytics_storage: "denied" as GoogleConsent,
}

function clearGoogleAnalyticsCookies() {
  const cookieNames = document.cookie
    .split(";")
    .map((cookie) => cookie.split("=")[0]?.trim())
    .filter((name): name is string => typeof name === "string" && (name === "_ga" || name.startsWith("_ga_")))
  const domain = window.location.hostname

  for (const name of cookieNames) {
    document.cookie = `${name}=; Max-Age=0; path=/; SameSite=Lax`
    if (domain.includes(".")) {
      document.cookie = `${name}=; Max-Age=0; path=/; domain=${domain}; SameSite=Lax`
      document.cookie = `${name}=; Max-Age=0; path=/; domain=.${domain}; SameSite=Lax`
    }
  }
}

export function enableGoogleAnalytics() {
  window.dataLayer = window.dataLayer ?? []

  if (!window.gtag) {
    window.gtag = function gtag() {
      window.dataLayer?.push(arguments)
    }

    // Google requires consent defaults before config/event commands.
    // Source: https://developers.google.com/tag-platform/security/guides/consent
    window.gtag("consent", "default", DENIED_CONSENT)
    window.gtag("js", new Date())
  }

  window.gtag("consent", "update", { ...DENIED_CONSENT, analytics_storage: "granted" })

  const scriptSelector = `script[data-google-analytics="${GOOGLE_ANALYTICS_ID}"]`
  if (document.head.querySelector(scriptSelector)) return

  window.gtag("config", GOOGLE_ANALYTICS_ID)
  const script = document.createElement("script")
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${GOOGLE_ANALYTICS_ID}`
  script.dataset.googleAnalytics = GOOGLE_ANALYTICS_ID
  document.head.append(script)
}

export function disableGoogleAnalytics() {
  window.gtag?.("consent", "update", DENIED_CONSENT)
  clearGoogleAnalyticsCookies()
}
