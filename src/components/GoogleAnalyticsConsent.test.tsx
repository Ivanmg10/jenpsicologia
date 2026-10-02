import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it } from "vitest"
import Footer from "./Footer"
import GoogleAnalyticsConsent from "./GoogleAnalyticsConsent"

const SCRIPT_SELECTOR = 'script[data-google-analytics="G-T25E9X1DR5"]'
const CONSENT_KEY = "eden-google-analytics-consent"

describe("GoogleAnalyticsConsent", () => {
  beforeEach(() => {
    window.localStorage.clear()
    document.head.querySelector(SCRIPT_SELECTOR)?.remove()
    window.dataLayer = undefined
    window.gtag = undefined
  })

  afterEach(() => {
    window.localStorage.clear()
    document.head.querySelector(SCRIPT_SELECTOR)?.remove()
    window.dataLayer = undefined
    window.gtag = undefined
  })

  it("does not load Google Analytics before the visitor consents", () => {
    render(<GoogleAnalyticsConsent />)

    expect(screen.getByRole("region", { name: "Preferencias de analítica" })).toBeInTheDocument()
    expect(document.head.querySelector(SCRIPT_SELECTOR)).toBeNull()
    expect(window.dataLayer).toBeUndefined()
  })

  it("loads the Google tag only after explicit acceptance", async () => {
    const user = userEvent.setup()
    render(<GoogleAnalyticsConsent />)

    await user.click(screen.getByRole("button", { name: "Aceptar analítica" }))

    await waitFor(() => expect(document.head.querySelector(SCRIPT_SELECTOR)).not.toBeNull())
    expect((document.head.querySelector(SCRIPT_SELECTOR) as HTMLScriptElement).src).toBe(
      "https://www.googletagmanager.com/gtag/js?id=G-T25E9X1DR5",
    )
    expect(window.localStorage.getItem(CONSENT_KEY)).toBe("accepted")
  })

  it("stores rejection without loading Google Analytics", async () => {
    const user = userEvent.setup()
    render(<GoogleAnalyticsConsent />)

    await user.click(screen.getByRole("button", { name: "Rechazar analítica" }))

    expect(window.localStorage.getItem(CONSENT_KEY)).toBe("rejected")
    expect(document.head.querySelector(SCRIPT_SELECTOR)).toBeNull()
  })

  it("publishes its height while open so the floating WhatsApp button sits above it", async () => {
    const user = userEvent.setup()
    render(<GoogleAnalyticsConsent />)
    expect(document.documentElement.style.getPropertyValue("--consent-offset")).toBe("16px")

    await user.click(screen.getByRole("button", { name: "Rechazar analítica" }))

    expect(document.documentElement.style.getPropertyValue("--consent-offset")).toBe("")
  })

  it("lets the visitor reopen analytics preferences from the footer", async () => {
    const user = userEvent.setup()
    render(
      <>
        <Footer />
        <GoogleAnalyticsConsent />
      </>,
    )
    await user.click(screen.getByRole("button", { name: "Rechazar analítica" }))
    expect(screen.queryByRole("region", { name: "Preferencias de analítica" })).not.toBeInTheDocument()

    await user.click(screen.getByRole("button", { name: "Preferencias de analítica" }))
    expect(screen.getByRole("region", { name: "Preferencias de analítica" })).toBeInTheDocument()
  })
})
