export const siteInfo = {
  brandName: "Eden Psicología",
  fullName: "Jennifer Márquez García",
  title: "Psicóloga General Sanitaria",
  tagline: "Un espacio de escucha para tu bienestar emocional",
  email: "jenmarquezpsicologia@gmail.com",
  telefono: "+34 692 98 91 29",
  doctoralia: "https://www.doctoralia.es/jennifer-marquez-garcia/psicologo/murcia",
  colegiado: "MU05251",
  colegio: "Colegio de Psicólogos de Murcia",
  direccionPresencial: "Söma, Salud y Bienestar — Calle Dr. Alonso de Espejo, 10, 30007 Murcia",
  mapsUrl: "https://www.google.com/maps?q=37.996557178538126,-1.129221975212499",
}

// Datos que exige el aviso legal (LSSI art. 10) y la política de privacidad.
export const legal = {
  nif: "32894584F",
  titulacion: "Grado en Psicología y Máster en Psicología General Sanitaria",
  // Plazo en que se borran los mensajes de contacto que no acaban en consulta.
  retencionContacto: "12 meses",
  actualizado: "29 de noviembre de 2026",
}

const LEGAL_PATHS = ["/aviso-legal", "/privacidad"] as const
export type LegalPath = (typeof LEGAL_PATHS)[number]

/** La página legal de una ruta, con o sin barra final ("/privacidad/"), o null. */
export function legalPathOf(path: string): LegalPath | null {
  const bare = path.length > 1 ? path.replace(/\/+$/, "") : path
  return (LEGAL_PATHS as readonly string[]).includes(bare) ? (bare as LegalPath) : null
}

export const horario = [
  { dia: "Lunes", horas: "16:00 – 20:00" },
  { dia: "Martes, miércoles y jueves", horas: "10:00 – 13:00 y 16:00 – 20:00" },
  { dia: "Viernes", horas: "10:00 – 13:00" },
]

export const navLinks = [
  { label: "Enfoque", href: "#enfoque" },
  { label: "Proceso", href: "#proceso" },
  { label: "Cuotas", href: "#cuotas" },
  { label: "Opiniones", href: "#reviews" },
  { label: "FAQ", href: "#faq" },
  { label: "Pedir cita", href: "#contacto" },
]

export const bio = {
  intro:
    "¡Muy buenas! Me llamo Jennifer Márquez, soy psicóloga general sanitaria y terapeuta tanto de adultos como de adolescentes.",
  // segunda parte de la presentación — en móvil se oculta para acortar el hero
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
      "Trabajo principalmente desde la terapia de aceptación y compromiso, combinando herramientas de otras corrientes según la problemática y la persona, porque no hay dos procesos vitales iguales. Me importa que quienes acuden a consulta se sientan escuchados y seguros, y que sepan que no hay procesos terapéuticos buenos o malos; simplemente diferentes.",
  },
  {
    title: "Especialización en adolescentes",
    description:
      "Aunque trabajo sobre todo con adultos, también me he especializado en adolescentes, cuyo sufrimiento muchas veces se olvida o se invalida. Muchos jóvenes sienten que no se les escucha, y creo que sus problemas merecen la misma relevancia que los de un adulto.",
  },
]

export const procesoIntro = "Todos los procesos terapéuticos siguen una estructura basada en:"

export const proceso = [
  {
    title: "Evaluación",
    description:
      "Las primeras sesiones sirven para conocer a la persona y la naturaleza de sus problemas. Es un momento de desahogo emocional y escucha activa, en el que también se definen los objetivos del cambio.",
  },
  {
    title: "Tratamiento",
    description:
      "Es la parte central del proceso: psicóloga y cliente trabajan juntos para entender cómo funciona la persona y aprender las técnicas necesarias para afrontar o solucionar sus problemas.",
  },
  {
    title: "Seguimiento",
    description:
      "Cuando los síntomas mejoran, llega el momento de que el cliente funcione por sí mismo. Las sesiones se van espaciando para seguir practicando lo aprendido, con una guía en la que apoyarse cuando haga falta.",
  },
]

// Reseñas extraídas del perfil de Doctoralia (18 reseñas, 5.0 de media).
// OJO: se sacaron automáticamente de la página pública — conviene revisarlas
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
    price: "60€",
    duration: "55 min",
    description: "Por videollamada, con la misma calidad y confidencialidad que en consulta presencial.",
    highlighted: true,
  },
  {
    mode: "presencial" as const,
    title: "Sesión presencial",
    price: "60€",
    duration: "55 min",
    description: `En ${siteInfo.direccionPresencial}.`,
    highlighted: false,
  },
]
