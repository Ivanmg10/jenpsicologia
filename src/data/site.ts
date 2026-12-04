export const siteInfo = {
  brandName: "Eden Psicología",
  fullName: "Jennifer Márquez García",
  title: "Psicóloga Clínica",
  tagline: "Un espacio de escucha para tu bienestar emocional",
  email: "jenmarquezpsicologia@gmail.com",
  telefono: "+34 692 98 91 29",
  doctoralia: "https://www.doctoralia.es/jennifer-marquez-garcia/psicologo/murcia",
  colegiado: "MU05251",
  colegio: "Colegio de Psicólogos de Murcia",
  direccionPresencial: "Söma, Salud y Bienestar (Calle Dr. Alonso de Espejo, 10, 30007 Murcia)",
  mapsUrl: "https://www.google.com/maps?q=37.996557178538126,-1.129221975212499",
}

// Datos que exige el aviso legal (LSSI art. 10) y la política de privacidad.
// TODO: rellenar antes de publicar: son datos personales que solo conoce la titular.
export const legal = {
  nif: "[NIF pendiente]",
  titulacion: "[Titulación pendiente, p. ej. Grado en Psicología y Máster en Psicología General Sanitaria, expedidos en España]",
  // Plazo en que se borran los mensajes de contacto que no acaban en consulta.
  retencionContacto: "12 meses",
  actualizado: "2 de octubre de 2026",
}

const LEGAL_PATHS = ["/aviso-legal", "/privacidad"] as const
export type LegalPath = (typeof LEGAL_PATHS)[number]

export function isLegalPath(path: string): path is LegalPath {
  return (LEGAL_PATHS as readonly string[]).includes(path)
}

export const horario = [
  { dia: "Lunes", horas: "16:00 – 20:00" },
  { dia: "Martes, miércoles y jueves", horas: "10:00 – 13:00 y 16:00 – 20:00" },
  { dia: "Viernes", horas: "10:00 – 13:00" },
]

export const navLinks = [
  { label: "Inicio", href: "#inicio" },
  { label: "Enfoque", href: "#enfoque" },
  { label: "Proceso", href: "#proceso" },
  { label: "Cuotas", href: "#cuotas" },
  { label: "Reseñas", href: "#reviews" },
  { label: "Preguntas", href: "#faq" },
  { label: "Contacto", href: "#contacto" },
]

export const bio = {
  intro:
    "¡Muy buenas! Me llamo Jennifer Márquez, soy psicóloga clínica y terapeuta tanto de adultos como de adolescentes.",
  // segunda parte de la presentación: en móvil se oculta para acortar el hero
  story:
    "Llevo toda mi vida profesional trabajando para ser el apoyo que tantas personas necesitan y que yo sentí en mi juventud que no pude encontrar en el mundo de la psicología.",
  closing:
    "Si tienes alguna duda, o estás interesado/a en empezar a trabajar conmigo, ¡no dudes en ponerte en contacto! Espero poder ayudar en todo lo necesario y acompañarte en este camino que deseas empezar.",
}

export const highlights = [
  { label: "Terapia de Aceptación y Compromiso (ACT)" },
  { label: "Modalidad online y presencial" },
  { label: `Colegiada ${siteInfo.colegiado}` },
]

export const paraMi = {
  eyebrow: "¿Cómo sé que necesito iniciar un proceso terapéutico?",
  heading:
    "La psicología es un trabajo dedicado al sufrimiento humano, para todo tipo de problemáticas.",
  description: "Algunas de las especializaciones que más trabajo son:",
  tags: [
    "Ansiedad",
    "Depresión",
    "Miedos",
    "Baja autoestima",
    "Estrés",
    "Trastornos de personalidad",
    "Trastornos alimenticios",
    "Crisis de identidad",
    "Crisis vitales",
    "Duelo",
    "Hipocondría",
    "Fobias",
    "Problemas relacionales",
    "Problemas de sueño",
    "Dependencia emocional",
  ],
}

export const enfoqueIntro = "Así es cómo trabajo y en qué ramas estoy especializada:"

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
]

export const procesoIntro = "Todos los procesos terapéuticos siguen una estructura basada en:"

export const proceso = [
  {
    title: "Evaluación",
    description:
      "Las primeras sesiones se dedican a recabar la información más relevante sobre la persona y la naturaleza de los problemas que refiere. El desahogo emocional y la escucha activa son imprescindibles en este momento, al igual que esclarecer cuáles son los objetivos del cambio.",
  },
  {
    title: "Tratamiento",
    description:
      "La mayor parte de las sesiones del proceso terapéutico están dedicadas a trabajar entre psicóloga y cliente cómo gestionar de una manera óptima los problemas que se encuentran. Entender cómo funciona el cliente y enseñar las técnicas necesarias para afrontar y/o solucionar el problema son las bases de este trabajo.",
  },
  {
    title: "Seguimiento",
    description:
      "Una vez tiene lugar la mejoría de los síntomas o un aumento de eficacia en la solución de problemas, es el momento de que el cliente empiece a funcionar por sí mismo. Las sesiones de seguimiento se mantienen cada vez más separadas en el tiempo, para seguir practicando las herramientas aprendidas pero teniendo una guía en la que apoyarse cuando se necesite.",
  },
]

// Reseñas extraídas del perfil de Doctoralia (18 reseñas, 5.0 de media).
// OJO: se sacaron automáticamente de la página pública; conviene revisarlas
// contra https://www.doctoralia.es/jennifer-marquez-garcia/psicologo/murcia
// antes de publicar, por si algún nombre o texto no quedó exacto.
export const doctoraliaStats = { count: 18, average: 5 }

export const reviews = [
  {
    author: "R.S.M",
    date: "8 de julio de 2026",
    quote:
      "Para mí es una de las mejores psicólogas que te puedes encontrar, es amable y te aprieta cuando toca, a mí me parece estupendísima.",
  },
  {
    author: "Thais",
    date: "25 de abril de 2026",
    quote:
      "Todo perfecto, puntual, te deja hablar sin interrumpir y toma notas para no olvidar las cosas importantes.",
  },
  {
    author: "Evg",
    date: "20 de noviembre de 2025",
    quote:
      "Me ha acompañado y ayudado a ver de otra manera las cosas en un momento de mucho estrés y ansiedad. ¡Gracias!",
  },
  {
    author: "Juan A.",
    date: "6 de octubre de 2025",
    quote: "Jenny es una persona cercana y agradable, por lo que se hace muy sencilla la comunicación.",
  },
  {
    author: "A.M.",
    date: "29 de septiembre de 2025",
    quote: "Muy buena comunicación con Jenny, me entiendes perfectamente.",
  },
  {
    author: "Isabel María Pedregosa Gallego",
    date: "18 de septiembre de 2025",
    quote:
      "Me encanta, es súper cercana, eso ayuda mucho a que te sientas cómodo y hables como si fuera una amiga.",
  },
  {
    author: "María J.",
    date: "2 de junio de 2025",
    quote:
      "Jennifer es una gran profesional. Se implica mucho y te acompaña en el proceso de forma que se te hace muy cómodo. ¡Os la recomiendo!",
  },
  {
    author: "Miriam",
    date: "10 de abril de 2025",
    quote:
      "Creo que no puedo describir en pocas palabras toda mi trayectoria con Jennifer, me ha sabido guiar en cada momento y su dedicación para seguir mi mejora. Ya la he recomendado más de una vez a otros amigos, ¡y genial!",
  },
  {
    author: "J.P",
    date: "8 de enero de 2025",
    quote: "Todo genial, me está viniendo muy bien las sesiones con Jennifer.",
  },
]

export const faq: { question: string; answer: string; schedule?: boolean; bold?: string }[] = [
  {
    question: "¿Existe la modalidad de terapia presencial?",
    answer:
      "Actualmente sí, con agenda reducida. Las sesiones presenciales se realizan en Söma, Salud y Bienestar, en Murcia centro. Las sesiones se realizan principalmente en modalidad online.",
  },
  {
    question: "¿Cuál es el horario de trabajo habitual?",
    answer: "Estas son mis franjas de atención habituales:",
    schedule: true,
  },
  {
    question: "¿Qué métodos de pago se aceptan?",
    answer:
      "Mediante transferencia bancaria, al número que se facilita al agendar la primera sesión. Las sesiones se abonan antes de realizarlas o en un plazo de 24h después; de no abonarse, no se podrá continuar con el proceso terapéutico.",
    bold: "transferencia bancaria",
  },
  {
    question: "¿Qué plataforma se utiliza para las sesiones online?",
    answer:
      "Las sesiones online se realizan mediante Google Meet. Se envía el enlace correspondiente con antelación, y se puede usar desde la app del móvil, la tablet o el ordenador.",
    bold: "Google Meet",
  },
  {
    question: "¿Cuál es la política de cancelaciones o retrasos?",
    answer:
      "Las cancelaciones o cambios de hora deben avisarse con 48h de antelación, o deberán abonarse en su totalidad igualmente. Las excepciones son problemas de salud o situaciones laborales justificadas.",
    bold: "48h de antelación",
  },
  {
    question: "¿Cuántas sesiones se necesitan para obtener resultados?",
    answer:
      "Depende de muchas variables: el tipo de problema, la frecuencia de las sesiones, la voluntad de cambio y el seguimiento de las tareas, entre otras. Se busca el mínimo número de sesiones posible, por lo que ya desde la segunda sesión se empiezan a plantear cambios.",
  },
]

export const cuotasIntro =
  "Trabajo principalmente en modalidad online, aunque se tiene disponibilidad presencial de manera reducida."

export const cuotas = [
  {
    mode: "online" as const,
    title: "Sesión online",
    price: "60 €",
    duration: "55 min",
    description: "Por videollamada, con la misma calidad y confidencialidad que en consulta presencial.",
    highlighted: true,
  },
  {
    mode: "presencial" as const,
    title: "Sesión presencial",
    price: "60 €",
    duration: "55 min",
    description: `En ${siteInfo.direccionPresencial}.`,
    highlighted: false,
  },
]
