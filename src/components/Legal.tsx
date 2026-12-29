import { usePagina } from "../hooks/usePagina"
import { type ReactNode } from "react"
import { ANALYTICS_CONSENT_STORAGE_KEY } from "../analytics/googleAnalytics"
import { legal, type LegalPath, siteInfo } from "../data/site"
import Footer from "./Footer"

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <h2 className="font-serif text-2xl text-[var(--text)]">{title}</h2>
      {children}
    </section>
  )
}

const link = "underline underline-offset-4 hover:text-[var(--accent)]"

function AvisoLegal() {
  return (
    <>
      <Section title="Titular del sitio web">
        <p>
          En cumplimiento del artículo 10 de la Ley 34/2002, de Servicios de la Sociedad de la Información y de
          Comercio Electrónico (LSSI-CE), se informa de los datos de la titular de edenpsicologia.com:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Titular: {siteInfo.fullName} ({siteInfo.brandName})</li>
          <li>NIF: {legal.nif}</li>
          <li>Domicilio profesional: {siteInfo.direccionPresencial}</li>
          <li>
            Email: <a href={`mailto:${siteInfo.email}`} className={link}>{siteInfo.email}</a> · Teléfono:{" "}
            {siteInfo.telefono}
          </li>
        </ul>
      </Section>

      <Section title="Profesión regulada">
        <ul className="list-disc space-y-1 pl-6">
          <li>Profesión: psicóloga</li>
          <li>Titulación: {legal.titulacion}</li>
          <li>
            Colegio profesional: {siteInfo.colegio}, número de colegiada {siteInfo.colegiado}
          </li>
          <li>
            Normas profesionales aplicables: Código Deontológico de la Psicología, disponible en{" "}
            <a href="https://www.cop.es/index.php?page=CodigoDeontologico" target="_blank" rel="noreferrer" className={link}>
              cop.es
            </a>
            , y la Ley 44/2003, de ordenación de las profesiones sanitarias.
          </li>
        </ul>
      </Section>

      <Section title="Condiciones de uso">
        <p>
          Esta web ofrece información sobre los servicios de psicología de {siteInfo.fullName}. Su contenido es
          divulgativo, no sustituye una evaluación profesional y no es un canal de urgencias: si estás en
          peligro, llama al 112 o a la Línea 024 de atención a la conducta suicida.
        </p>
        <p>
          Los textos, imágenes, logotipos y diseño de esta web pertenecen a su titular o se usan con licencia.
          No se permite reproducirlos con fines comerciales sin autorización.
        </p>
        <p>
          Los enlaces a sitios de terceros (Doctoralia, WhatsApp, Google Maps) se ofrecen por comodidad; la
          titular no responde de sus contenidos ni de sus políticas de privacidad.
        </p>
      </Section>

      <Section title="Legislación aplicable">
        <p>Este aviso legal se rige por la legislación española.</p>
      </Section>
    </>
  )
}

function Privacidad() {
  // Turnstile solo protege el formulario si la web se construyó con su clave; si no, no se menciona.
  const turnstileOn = Boolean(import.meta.env.VITE_TURNSTILE_SITE_KEY)
  return (
    <>
      <Section title="Responsable del tratamiento">
        <p>
          {siteInfo.fullName}, NIF {legal.nif}, {siteInfo.direccionPresencial}. Contacto para cualquier
          cuestión sobre tus datos:{" "}
          <a href={`mailto:${siteInfo.email}`} className={link}>{siteInfo.email}</a>.
        </p>
      </Section>

      <Section title="Qué datos tratamos y para qué">
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <strong className="font-semibold text-[var(--text)]">Formulario de contacto y email:</strong> nombre,
            email, teléfono (opcional) y mensaje, para responder a tu consulta y, si lo pides, organizar una
            primera cita. Base legal: aplicación de medidas precontractuales a petición tuya (art. 6.1.b RGPD).
            Te pedimos que no incluyas información clínica o de salud en el formulario.
          </li>
          {turnstileOn && (
            <li>
              <strong className="font-semibold text-[var(--text)]">Protección antispam:</strong> Cloudflare
              Turnstile analiza datos técnicos del navegador (como la dirección IP) para distinguir personas de
              bots. Base legal: interés legítimo en proteger el formulario (art. 6.1.f RGPD).
            </li>
          )}
          <li>
            <strong className="font-semibold text-[var(--text)]">Analítica:</strong> solo si la aceptas, Google
            Analytics recoge datos de navegación seudonimizados para medir el uso de la web. Base legal: tu
            consentimiento (art. 6.1.a RGPD y art. 22.2 LSSI-CE), que puedes retirar en cualquier momento.
          </li>
        </ul>
      </Section>

      <Section title="Cuánto tiempo los conservamos">
        <p>
          Los mensajes de contacto se conservan el tiempo necesario para responderte. Si no inicias terapia, se
          eliminan en un plazo máximo de {legal.retencionContacto}. Si inicias terapia, los datos pasan a la
          historia clínica, que se conserva según la Ley 41/2002 de autonomía del paciente.
        </p>
      </Section>

      <Section title="Quién más accede a los datos">
        <p>
          No cedemos tus datos a terceros salvo obligación legal. Para prestar el servicio usamos estos
          proveedores, que actúan como encargados del tratamiento:
        </p>
        <ul className="list-disc space-y-1 pl-6">
          <li>Vercel Inc.: alojamiento de la web y del formulario.</li>
          <li>Resend: envío del email con tu mensaje.</li>
          <li>Google: buzón de correo y, si la aceptas, Google Analytics.</li>
          {turnstileOn && <li>Cloudflare, Inc.: verificación antispam.</li>}
        </ul>
        <p>
          Algunos de ellos pueden tratar datos en Estados Unidos. Esas transferencias se amparan en el Marco de
          Privacidad de Datos UE-EE. UU. o en las cláusulas contractuales tipo de la Comisión Europea.
        </p>
      </Section>

      <Section title="Tus derechos">
        <p>
          Puedes pedir el acceso, rectificación, supresión, oposición, limitación o portabilidad de tus datos, y
          retirar tu consentimiento, escribiendo a{" "}
          <a href={`mailto:${siteInfo.email}`} className={link}>{siteInfo.email}</a>. Si crees que no hemos
          atendido bien tu solicitud, puedes reclamar ante la Agencia Española de Protección de Datos (
          <a href="https://www.aepd.es" target="_blank" rel="noreferrer" className={link}>aepd.es</a>).
        </p>
      </Section>

      <Section title="Cookies y almacenamiento local">
        <ul className="list-disc space-y-2 pl-6">
          <li>
            <code>{ANALYTICS_CONSENT_STORAGE_KEY}</code> (almacenamiento local, propia, técnica): recuerda si
            aceptaste o rechazaste la analítica. Se mantiene hasta que borres los datos del navegador.
          </li>
          <li>
            <code>_ga</code> y <code>_ga_*</code> (cookies de Google Analytics, de análisis): distinguen
            visitas de forma seudónima. Duran hasta 2 años y solo se instalan si aceptas la analítica.
          </li>
        </ul>
        <p>
          Puedes cambiar tu elección en cualquier momento desde «Preferencias de analítica» al pie de la página.
          Si rechazas, las cookies de Google Analytics se borran.
        </p>
      </Section>
    </>
  )
}

const PAGES: Record<LegalPath, { title: string; body: () => ReactNode }> = {
  "/aviso-legal": { title: "Aviso legal", body: AvisoLegal },
  "/privacidad": { title: "Política de privacidad y cookies", body: Privacidad },
}

export default function LegalPage({ path }: { path: LegalPath }) {
  const { title, body: Body } = PAGES[path]

  usePagina(title, title + " | " + siteInfo.brandName)

  return (
    <div className="flex min-h-screen flex-col">
      <main className="mx-auto w-full max-w-3xl flex-1 space-y-8 px-6 py-12 text-[var(--text-muted)]">
        <a href="/" className={`text-sm font-medium text-[var(--accent)] ${link}`}>
          ← Volver al inicio
        </a>
        <header className="space-y-2">
          <h1 className="font-serif text-3xl text-[var(--text)] md:text-4xl">{title}</h1>
          <p className="text-sm">Última actualización: {legal.actualizado}</p>
        </header>
        <Body />
      </main>
      <Footer />
    </div>
  )
}
