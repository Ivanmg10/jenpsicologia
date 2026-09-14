export const siteInfo = {
  brandName: "Edén Psicología",
  fullName: "Jennifer Márquez García",
  title: "Psicóloga Clínica",
  tagline: "Un espacio de escucha para tu bienestar emocional",
  email: "jenmarquezpsicologia@gmail.com",
  doctoralia: "https://www.doctoralia.es/jennifer-marquez-garcia/psicologo/murcia",
  colegiado: "MU05251",
  colegio: "Colegio de Psicólogos de Murcia",
  direccionPresencial: "Söma, Salud y Bienestar — Calle Dr. Alonso de Espejo, 10, 30007 Murcia",
}

export const navLinks = [
  { label: "Inicio", href: "#inicio" },
  { label: "Enfoque", href: "#enfoque" },
  { label: "Cuotas", href: "#cuotas" },
  { label: "Reviews", href: "#reviews" },
  { label: "Contacto", href: "#contacto" },
]

export const bio = {
  intro:
    "¡Muy buenas! Me llamo Jennifer Márquez, y soy psicóloga clínica y terapeuta tanto de adultos como de adolescentes. Llevo toda mi vida profesional trabajando para ser el apoyo que tantas personas necesitan y que yo sentí en mi juventud que no pude encontrar en el mundo de la psicología.",
  closing:
    "Si tienes alguna duda, o estás interesado/a en empezar a trabajar conmigo, ¡no dudes en ponerte en contacto conmigo! Espero poder ayudar en todo lo necesario y acompañarte en este camino que deseas empezar.",
}

export const highlights = [
  { icon: "🧠", label: "Terapia de Aceptación y Compromiso (ACT)" },
  { icon: "💻", label: "Modalidad online y presencial" },
  { icon: "✅", label: `Colegiada ${siteInfo.colegiado}` },
]

export const enfoque = [
  {
    title: "Terapia de Aceptación y Compromiso",
    description:
      "Combino herramientas de distintas corrientes de la psicología, adaptándolas a cada persona: nunca hay procesos terapéuticos buenos o malos, simplemente diferentes.",
  },
  {
    title: "Especialización en adolescentes",
    description:
      "Trabajo tanto con población adulta como adolescente, dando a los problemas de los más jóvenes la misma relevancia que a los de un adulto.",
  },
  {
    title: "Colegiada profesional",
    description: `Nº de colegiada ${siteInfo.colegiado} — ${siteInfo.colegio}.`,
  },
]

export const cuotas = [
  {
    title: "Sesión online",
    price: "60€",
    duration: "55 min",
    description: "Por videollamada, con la misma calidad y confidencialidad que en consulta presencial.",
    features: ["Videollamada privada", "Misma duración que la presencial", "Ideal si no sos de Murcia"],
    highlighted: false,
  },
  {
    title: "Sesión presencial",
    price: "60€",
    duration: "55 min",
    description: `En ${siteInfo.direccionPresencial}.`,
    features: ["Consultorio en Söma, Salud y Bienestar", "Murcia capital", "Espacio privado y cómodo"],
    highlighted: true,
  },
]
