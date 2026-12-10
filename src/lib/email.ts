/**
 * The one place the app sends email. Server-only: it reads secrets from the
 * environment.
 *
 * No email provider is wired up yet, so every call answers `not_configured`
 * and nothing leaves the server. Callers record that and say so on screen
 * ("Saved, not emailed") instead of pretending a message went out. To start
 * sending, return a provider from `configuredProvider` (and set its key in
 * EMAIL_PROVIDER_API_KEY); nothing else needs to change.
 */

export type EmailMessage = {
  /** Each address gets its own copy; nobody sees the others. */
  to: string[]
  subject: string
  /** Plain text. */
  text: string
}

export type SendEmailResult =
  | { ok: true; sent: number }
  | { ok: false; reason: "not_configured" }
  /** `message` is ours, safe to store and show; the provider's own error is only logged. */
  | { ok: false; reason: "failed"; message: string }

type Provider = (message: EmailMessage, apiKey: string) => Promise<SendEmailResult>

function configuredProvider(): Provider | null {
  // A provider plugs in here, e.g. a function that posts to its HTTP API.
  return null
}

/** Whether sendEmail can send anything, so a screen can say so before anyone tries. */
export function isEmailConfigured(): boolean {
  return Boolean(process.env.EMAIL_PROVIDER_API_KEY) && configuredProvider() !== null
}

export async function sendEmail(message: EmailMessage): Promise<SendEmailResult> {
  const apiKey = process.env.EMAIL_PROVIDER_API_KEY
  const provider = configuredProvider()
  if (!apiKey || !provider) return { ok: false, reason: "not_configured" }
  if (message.to.length === 0) return { ok: true, sent: 0 }

  try {
    return await provider(message, apiKey)
  } catch (error) {
    console.error("[lib/email]", error)
    return { ok: false, reason: "failed", message: "The email provider didn't accept the message." }
  }
}
