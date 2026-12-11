/** The deployment's support address. Unset, "Contact" links aren't shown: there is nobody to write to. */
export function supportContactEmail(): string | null {
  const value = process.env.NEXT_PUBLIC_CONTACT_EMAIL?.trim()
  return value && value.includes("@") ? value : null
}
