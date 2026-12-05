/** Where to land after signing in: the panel page she was sent from (?volver=), or Hoy. Panel paths only. */
export function returnPath(volver: string | null): string {
  return volver && /^\/(?![/\\])/.test(volver) && !/^\/acceso(?:[/?#]|$)/.test(volver) ? volver : '/hoy';
}
