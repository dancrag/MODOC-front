import { InjectionToken } from '@angular/core';

export type DescargarArchivoFn = (blob: Blob, nombreArchivo: string) => void;

/**
 * S27: descarga un Blob en el navegador con el nombre indicado
 * (object URL + <a download> temporal; el URL se libera después del clic).
 */
export function descargarArchivo(blob: Blob, nombreArchivo: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombreArchivo;
  a.style.display = 'none';
  document.body.appendChild(a);
  try {
    a.click();
  } finally {
    a.remove();
    // Se libera en el siguiente ciclo para no cortar la descarga en algunos navegadores.
    setTimeout(() => URL.revokeObjectURL(url), 0);
  }
}

/** Token inyectable para poder sustituir la descarga en las pruebas. */
export const DESCARGAR_ARCHIVO = new InjectionToken<DescargarArchivoFn>('DESCARGAR_ARCHIVO', {
  providedIn: 'root',
  factory: () => descargarArchivo
});

/** Extrae el nombre de archivo de una cabecera Content-Disposition; null si no lo trae. */
export function nombreArchivoDesdeContentDisposition(cabecera: string | null): string | null {
  if (!cabecera) return null;
  const extendido = /filename\*\s*=\s*([^']*)'[^']*'([^;]+)/i.exec(cabecera);
  if (extendido) {
    try {
      const nombre = decodeURIComponent(extendido[2].trim().replace(/^"|"$/g, ''));
      if (nombre) return nombre;
    } catch {
      /* se intenta con filename= */
    }
  }
  const simple = /filename\s*=\s*(?:"([^"]*)"|([^;]+))/i.exec(cabecera);
  const nombre = (simple?.[1] ?? simple?.[2] ?? '').trim();
  return nombre || null;
}
