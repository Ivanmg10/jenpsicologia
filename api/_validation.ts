// Reglas de validación del formulario de contacto, compartidas entre el
// componente <Contact> (para avisar al usuario antes de enviar) y la función
// serverless api/contact.ts (que no puede fiarse de lo que mande el navegador).
// El "_" inicial hace que Vercel no lo publique como un endpoint.

export interface ContactFields {
  name: string
  email: string
  phone: string
  message: string
}

export type ContactErrors = Partial<Record<keyof ContactFields, string>>

export const LIMITS = {
  nameMin: 2,
  nameMax: 100,
  emailMax: 254, // límite práctico estándar para direcciones de email
  phoneMax: 20,
  messageMin: 10,
  messageMax: 5000,
} as const

// Letras (con tildes, ñ, etc.), espacios, apóstrofos, guiones y puntos.
const NAME_PATTERN = /^[\p{L}\p{M}][\p{L}\p{M}' .-]*$/u

// Validación de forma (no exhaustiva RFC 5322 a propósito): alcanza para
// rechazar basura obvia sin bloquear direcciones reales. Exige un dominio con
// al menos un punto y un TLD de 2+ letras.
const EMAIL_PATTERN = /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)*\.[a-z]{2,}$/i

// Se permiten espacios, guiones, puntos y paréntesis como separadores; una vez
// quitados, debe quedar un "+" opcional seguido de 9 a 15 dígitos (9 = móvil
// español sin prefijo, 15 = máximo E.164).
const PHONE_SEPARATORS = /[\s().-]/g
const PHONE_PATTERN = /^\+?\d{9,15}$/

export function validateContact(fields: ContactFields): ContactErrors {
  const errors: ContactErrors = {}
  const name = fields.name.trim()
  const email = fields.email.trim()
  const phone = fields.phone.trim()
  const message = fields.message.trim()

  if (!name) {
    errors.name = "Escribe tu nombre."
  } else if (name.length < LIMITS.nameMin) {
    errors.name = `El nombre debe tener al menos ${LIMITS.nameMin} letras.`
  } else if (name.length > LIMITS.nameMax) {
    errors.name = `El nombre no puede superar los ${LIMITS.nameMax} caracteres.`
  } else if (!NAME_PATTERN.test(name)) {
    errors.name = "El nombre solo puede contener letras, espacios, guiones y apóstrofos."
  }

  if (!email) {
    errors.email = "Escribe tu email."
  } else if (email.length > LIMITS.emailMax || !EMAIL_PATTERN.test(email)) {
    errors.email = "Escribe un email válido, por ejemplo nombre@correo.com."
  }

  if (phone) {
    if (phone.length > LIMITS.phoneMax || !PHONE_PATTERN.test(phone.replace(PHONE_SEPARATORS, ""))) {
      errors.phone = "Escribe un teléfono válido, por ejemplo 600 123 456 o +34 600 123 456."
    }
  }

  if (!message) {
    errors.message = "Escribe tu mensaje."
  } else if (message.length < LIMITS.messageMin) {
    errors.message = `El mensaje debe tener al menos ${LIMITS.messageMin} caracteres.`
  } else if (message.length > LIMITS.messageMax) {
    errors.message = `El mensaje no puede superar los ${LIMITS.messageMax} caracteres.`
  }

  return errors
}
