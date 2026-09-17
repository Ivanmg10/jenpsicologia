import { describe, expect, it } from "vitest"
import { type ContactFields, validateContact } from "./_validation"

const valid: ContactFields = {
  name: "Ana María O'Neill-Pérez",
  email: "ana.maria@correo.es",
  phone: "",
  message: "Hola, quería pedir cita para la semana que viene.",
}

function errorsFor(overrides: Partial<ContactFields>) {
  return validateContact({ ...valid, ...overrides })
}

describe("validateContact", () => {
  it("accepts a valid submission with no phone", () => {
    expect(validateContact(valid)).toEqual({})
  })

  describe("name", () => {
    it.each(["", "   "])("requires a name (%j)", (name) => {
      expect(errorsFor({ name }).name).toBe("Escribe tu nombre.")
    })

    it("rejects a single letter", () => {
      expect(errorsFor({ name: "A" }).name).toMatch(/al menos 2/)
    })

    it("rejects names that are too long", () => {
      expect(errorsFor({ name: "A".repeat(101) }).name).toMatch(/100 caracteres/)
    })

    it.each(["Ana123", "ana@test.com", "<script>", "-Ana"])("rejects %j", (name) => {
      expect(errorsFor({ name }).name).toMatch(/solo puede contener letras/)
    })

    it.each(["Íñigo", "José Luis", "D'Angelo", "Mª. Jesús"])("accepts %j", (name) => {
      expect(errorsFor({ name }).name).toBeUndefined()
    })
  })

  describe("email", () => {
    it("requires an email", () => {
      expect(errorsFor({ email: "" }).email).toBe("Escribe tu email.")
    })

    it.each(["ana", "ana@", "ana@correo", "ana@correo.", "ana @correo.es", "ana@correo.e", "@correo.es"])(
      "rejects %j",
      (email) => {
        expect(errorsFor({ email }).email).toMatch(/email válido/)
      },
    )

    it.each(["ana@correo.es", "ana+citas@sub.dominio.com", "  ana@correo.es  "])(
      "accepts %j",
      (email) => {
        expect(errorsFor({ email }).email).toBeUndefined()
      },
    )

    it("rejects emails longer than 254 characters", () => {
      expect(errorsFor({ email: `${"a".repeat(250)}@x.es` }).email).toBeDefined()
    })
  })

  describe("phone", () => {
    it("is optional", () => {
      expect(errorsFor({ phone: "   " }).phone).toBeUndefined()
    })

    it.each(["600123456", "600 123 456", "+34 600 123 456", "+34-600-12-34-56", "(+34) 600.123.456"])(
      "accepts %j",
      (phone) => {
        expect(errorsFor({ phone }).phone).toBeUndefined()
      },
    )

    it.each(["12345", "60012345a", "600 123 45", "34+600123456", "+++600123456", "6".repeat(16)])(
      "rejects %j",
      (phone) => {
        expect(errorsFor({ phone }).phone).toMatch(/teléfono válido/)
      },
    )
  })

  describe("message", () => {
    it("requires a message", () => {
      expect(errorsFor({ message: "  " }).message).toBe("Escribe tu mensaje.")
    })

    it("rejects messages shorter than 10 characters", () => {
      expect(errorsFor({ message: "Hola" }).message).toMatch(/al menos 10/)
    })

    it("rejects messages longer than 5000 characters", () => {
      expect(errorsFor({ message: "x".repeat(5001) }).message).toMatch(/5000 caracteres/)
    })
  })
})
