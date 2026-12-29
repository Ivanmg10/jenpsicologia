import type { Nodo } from '../../../../src/blog/modelo';

export const tipos = {
  paragraph: ['Texto', 'Un párrafo normal', 'T', 'Escribe aquí…'],
  heading: ['Título de apartado', 'Separa las partes de la entrada', 'Aa', 'Título de apartado'],
  subtitulo: ['Subtítulo', 'Dentro de un apartado', 'a', 'Subtítulo'],
  bulletList: ['Lista con puntos', 'Ideas sueltas', '•', 'Primer punto'],
  orderedList: ['Lista numerada', 'Pasos en orden', '1.', 'Primer paso'],
  blockquote: ['Cita', 'Una frase que destaca', '”', 'Una frase que quieras destacar'],
  recuadro: ['Recuadro', 'Un aviso o una idea clave', '▭', 'Algo importante que quieras recordar'],
  foto: ['Foto', 'Desde tu móvil u ordenador', '▣'],
  horizontalRule: ['Separador', 'Una línea entre partes', '—'],
  cita: ['Botón de cita', 'Lleva a pedir cita contigo', '↗'],
};
export type Tipo = keyof typeof tipos;
export const esTexto = (tipo: Tipo) => !!tipos[tipo][3];

export function bloque(tipo: Tipo, content: Nodo[] = []): Nodo {
  const parrafo: Nodo = { type: 'paragraph', content };
  switch (tipo) {
    case 'heading':
    case 'subtitulo':
      return { type: 'heading', attrs: { level: tipo === 'heading' ? 2 : 3 }, content };
    case 'bulletList':
    case 'orderedList': {
      const lineas: Nodo[][] = [[]];
      for (const n of content) {
        if (n.type === 'hardBreak') lineas.push([]);
        else lineas.at(-1)!.push(n);
      }
      return { type: tipo, content: lineas.map((linea) => ({ type: 'listItem', content: [bloque('paragraph', linea)] })) };
    }
    case 'blockquote':
    case 'recuadro':
      return { type: tipo, content: [parrafo] };
    case 'foto':
    case 'horizontalRule':
      return { type: tipo };
    case 'cita':
      return { type: tipo, attrs: { texto: 'Pedir cita' } };
    default:
      return parrafo;
  }
}

const p = bloque('paragraph');
const h = (text: string) => bloque('heading', [{ type: 'text', text }]);
const cita = bloque('cita');
const recuadro = bloque('recuadro');

export const plantillas = [
  {
    nombre: 'Responder a una duda', detalle: 'Una pregunta que te hacen a menudo en consulta.',
    titulo: 'Por ejemplo: ¿Cuánto dura una terapia?',
    bloques: [p, bloque('heading'), p, recuadro, cita],
    pistas: ['Responde en dos frases, como se lo dirías a alguien en consulta', '¿De qué depende?', 'Explícalo con más calma', 'La idea que quieres que recuerden'],
  },
  {
    nombre: 'Explicar un tema', detalle: 'Qué es, cómo se nota y qué se puede hacer.',
    titulo: 'Por ejemplo: Qué es la ansiedad',
    bloques: [p, h('Qué es'), p, h('Cómo se nota'), bloque('bulletList'), h('Qué se puede hacer'), p, cita],
    pistas: ['De qué va esta entrada y para quién es', '', 'Explícalo con palabras sencillas', '', 'Primera señal'],
  },
  {
    nombre: 'Dar unos consejos', detalle: 'Una lista corta de cosas prácticas.',
    titulo: 'Por ejemplo: Cinco ideas para dormir mejor',
    bloques: [p, bloque('orderedList'), recuadro, cita],
    pistas: ['A quién le puede servir', 'Primer consejo', 'Cuándo conviene pedir ayuda'],
  },
  {
    nombre: 'Página en blanco', detalle: 'Empiezas tú desde cero.', titulo: 'Título de la entrada',
    bloques: [p], pistas: [],
  },
];
