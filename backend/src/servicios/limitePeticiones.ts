/** Ventana deslizante en memoria. Sirve para un proceso de Render, sin Redis. */
export function crearLimite(opciones: { ventanaMs: number; max: number }) {
  const marcas = new Map<string, number[]>();

  return function permitir(clave: string, ahora = Date.now()): boolean {
    const vigentes = (marcas.get(clave) ?? []).filter(
      (marca) => ahora - marca < opciones.ventanaMs,
    );
    if (vigentes.length >= opciones.max) {
      marcas.set(clave, vigentes);
      return false;
    }
    vigentes.push(ahora);
    marcas.set(clave, vigentes);
    return true;
  };
}
