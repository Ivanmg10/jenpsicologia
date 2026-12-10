// wa.me espera el número en formato internacional, solo dígitos y sin "+".
export function whatsAppUrl(phone: string) {
  return `https://wa.me/${phone.replace(/\D/g, "")}`
}
