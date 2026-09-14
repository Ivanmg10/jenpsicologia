import { siteInfo } from "../data/site"

export default function About() {
  return (
    <section id="sobre-mi" className="bg-brand-100/60 py-20">
      <div className="mx-auto grid max-w-6xl items-center gap-12 px-6 md:grid-cols-2">
        <div className="order-2 md:order-1 aspect-square w-full rounded-3xl bg-brand-200 flex items-center justify-center text-brand-500">
          Foto profesional
        </div>

        <div className="order-1 md:order-2">
          <p className="text-sage-600 font-medium mb-3">Sobre mí</p>
          <h2 className="font-serif text-3xl md:text-4xl text-brand-900 mb-6">
            {siteInfo.name}
          </h2>
          <p className="text-brand-700 mb-4">
            Soy psicóloga con formación en [enfoque / especialidad] y más de [N] años de
            experiencia acompañando a personas en sus procesos de crecimiento personal.
          </p>
          <p className="text-brand-700 mb-4">
            Mi enfoque terapéutico se basa en [describir enfoque], creando un espacio seguro,
            cálido y sin juicios para trabajar juntos/as.
          </p>
          <ul className="mt-6 space-y-2 text-brand-800">
            <li>• Matrícula profesional N.º XXXXX</li>
            <li>• Formación en [especialización]</li>
            <li>• Atención presencial y online</li>
          </ul>
        </div>
      </div>
    </section>
  )
}
