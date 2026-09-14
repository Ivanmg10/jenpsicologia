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
  { label: "Terapia de Aceptación y Compromiso (ACT)" },
  { label: "Modalidad online y presencial" },
  { label: `Colegiada ${siteInfo.colegiado}` },
]

export const enfoqueIntro =
  "Así es como trabajo, contado con mis propias palabras:"

export const enfoque = [
  {
    title: "Terapia de Aceptación y Compromiso",
    description:
      "Sigo principalmente un enfoque desde la terapia de aceptación y compromiso, utilizando herramientas de todas las diferentes esferas de la psicología que más se adapten a la problemática y al propio cliente, ya que dos personas nunca serán iguales y sus procesos vitales tampoco. Es importante para mí que las personas que acudan a consulta se sientan escuchadas y seguras, que reconozcan que nunca hay procesos terapéuticos buenos o malos; simplemente diferentes.",
  },
  {
    title: "Especialización en adolescentes",
    description:
      "Aunque trabajo de forma habitual con población adulta, también me he especializado tanto en mis estudios como en mi práctica clínica en los adolescentes, cuyo sufrimiento parece muchas veces olvidado o invalidado. Muchos jóvenes hoy en día sienten que no se les escucha y creo que es importante trabajar sus problemas con la misma relevancia con la que se trabaja los problemas en los que ya somos adultos.",
  },
  {
    title: "Colegiada profesional",
    description: `Nº de colegiada ${siteInfo.colegiado} — ${siteInfo.colegio}. Podés verificar mi colegiación oficial y consultar mi perfil profesional completo en Doctoralia.`,
  },
]

export const cuotasIntro =
  "Elegí la modalidad que mejor se adapte a vos: la calidad y dedicación de la sesión son las mismas en los dos casos."

export const cuotas = [
  {
    mode: "online" as const,
    title: "Sesión online",
    price: "60€",
    duration: "55 min",
    description: "Por videollamada, con la misma calidad y confidencialidad que en consulta presencial.",
    features: ["Videollamada privada", "Misma duración que la presencial", "Ideal si no sos de Murcia"],
    highlighted: false,
  },
  {
    mode: "presencial" as const,
    title: "Sesión presencial",
    price: "60€",
    duration: "55 min",
    description: `En ${siteInfo.direccionPresencial}.`,
    features: ["Consultorio en Söma, Salud y Bienestar", "Murcia capital", "Espacio privado y cómodo"],
    highlighted: true,
  },
]
