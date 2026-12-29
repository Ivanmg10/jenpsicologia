function reset() {
  if (!confirm('¿Volver a empezar? Se borra todo lo que hayas cambiado en la prueba.')) return;
  const request = indexedDB.deleteDatabase('eden-prueba');
  request.onsuccess = () => {
    for (const key of Object.keys(localStorage)) {
      if (key === 'eden.local.prueba' || key.startsWith('eden.prueba.')) localStorage.removeItem(key);
    }
    const canal = new BroadcastChannel('eden-prueba-blog');
    canal.postMessage('cambio');
    canal.close();
    location.assign(import.meta.env.BASE_URL + 'hoy');
  };
}

export default function Prueba() {
  const link = 'inline-flex min-h-11 items-center px-1 font-semibold text-page underline underline-offset-2 focus-visible:outline-page';
  return (
    <div className="flex flex-wrap items-center justify-center gap-x-4 bg-ink px-4 text-center text-[13px] text-page">
      <span className="max-sm:pt-2">Prueba: pacientes inventados, nada sale de este navegador</span>
      <a href="/" target="_blank" rel="noopener" className={link}>Ver la web</a>
      <button type="button" className={link} onClick={reset}>Volver a empezar</button>
    </div>
  );
}
