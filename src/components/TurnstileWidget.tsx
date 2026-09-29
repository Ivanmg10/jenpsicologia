import { useEffect, useRef } from "react"

interface TurnstileOptions {
  sitekey: string
  callback: (token: string) => void
  "expired-callback": () => void
  "error-callback": () => void
}

interface TurnstileApi {
  render(container: HTMLElement, options: TurnstileOptions): string
  remove(widgetId: string): void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let apiPromise: Promise<TurnstileApi> | null = null

function loadTurnstileApi(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (apiPromise) return apiPromise

  const pending = new Promise<TurnstileApi>((resolve, reject) => {
    let script = document.querySelector<HTMLScriptElement>("script[data-turnstile-api]")
    const handleLoad = () => {
      if (window.turnstile) resolve(window.turnstile)
      else reject(new Error("Turnstile failed to initialize"))
    }
    const handleError = () => reject(new Error("Turnstile failed to load"))

    if (!script) {
      script = document.createElement("script")
      script.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit"
      script.async = true
      script.defer = true
      script.dataset.turnstileApi = "true"
    }

    script.addEventListener("load", handleLoad, { once: true })
    script.addEventListener("error", handleError, { once: true })
    if (!script.isConnected) document.head.append(script)
  })
  const cached = pending.catch((error: unknown) => {
    apiPromise = null
    throw error
  })
  apiPromise = cached

  return cached
}

interface TurnstileWidgetProps {
  siteKey: string
  resetKey: number
  onToken: (token: string) => void
  onError: () => void
}

export default function TurnstileWidget({ siteKey, resetKey, onToken, onError }: TurnstileWidgetProps) {
  const containerRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    let widgetId: string | undefined

    void loadTurnstileApi()
      .then((api) => {
        if (!active || !containerRef.current) return
        widgetId = api.render(containerRef.current, {
          sitekey: siteKey,
          callback: onToken,
          "expired-callback": () => onToken(""),
          "error-callback": onError,
        })
      })
      .catch(onError)

    return () => {
      active = false
      if (widgetId) window.turnstile?.remove(widgetId)
    }
  }, [onError, onToken, resetKey, siteKey])

  return <div ref={containerRef} aria-label="Verificación antispam" />
}
