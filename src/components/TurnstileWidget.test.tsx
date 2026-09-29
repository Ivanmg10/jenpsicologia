import { render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"
import TurnstileWidget from "./TurnstileWidget"

describe("TurnstileWidget", () => {
  const originalTurnstile = Object.getOwnPropertyDescriptor(window, "turnstile")

  afterEach(() => {
    vi.restoreAllMocks()
    if (originalTurnstile) Object.defineProperty(window, "turnstile", originalTurnstile)
    else Reflect.deleteProperty(window, "turnstile")
  })

  it("renders the challenge and forwards its token", async () => {
    let options: Parameters<NonNullable<typeof window.turnstile>["render"]>[1] | undefined
    const renderWidget = vi.fn((_container: HTMLElement, widgetOptions: typeof options) => {
      options = widgetOptions
      return "widget-1"
    })
    const removeWidget = vi.fn()
    Object.defineProperty(window, "turnstile", {
      configurable: true,
      value: { render: renderWidget, remove: removeWidget },
    })
    const onToken = vi.fn()
    const onError = vi.fn()

    const { container, unmount } = render(
      <TurnstileWidget siteKey="public-site-key" resetKey={0} onToken={onToken} onError={onError} />,
    )

    await waitFor(() => expect(renderWidget).toHaveBeenCalled())
    expect(renderWidget).toHaveBeenCalledWith(container.firstElementChild, expect.objectContaining({ sitekey: "public-site-key" }))
    options?.callback("challenge-token")
    expect(onToken).toHaveBeenCalledWith("challenge-token")

    unmount()
    expect(removeWidget).toHaveBeenCalledWith("widget-1")
  })

  it("clears an expired token and reports challenge errors", async () => {
    let options: Parameters<NonNullable<typeof window.turnstile>["render"]>[1] | undefined
    Object.defineProperty(window, "turnstile", {
      configurable: true,
      value: {
        render: vi.fn((_container: HTMLElement, widgetOptions: typeof options) => {
          options = widgetOptions
          return "widget-2"
        }),
        remove: vi.fn(),
      },
    })
    const onToken = vi.fn()
    const onError = vi.fn()
    render(<TurnstileWidget siteKey="public-site-key" resetKey={0} onToken={onToken} onError={onError} />)

    await waitFor(() => expect(options).toBeDefined())
    options!["expired-callback"]()
    options!["error-callback"]()
    expect(onToken).toHaveBeenCalledWith("")
    expect(onError).toHaveBeenCalledOnce()
  })
})
