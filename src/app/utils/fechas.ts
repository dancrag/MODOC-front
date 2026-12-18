/**
 * Fecha en formato YYYY-MM-DD según la zona horaria local del navegador.
 *
 * No usar `toISOString()` para "hoy": convierte a UTC y, por ejemplo, a las
 * 18:35 del día 16 en America/Mexico_City (UTC-6) devuelve el día 17.
 */
export function fechaLocalISO(fecha: Date = new Date()): string {
  const anio = fecha.getFullYear();
  const mes = String(fecha.getMonth() + 1).padStart(2, '0');
  const dia = String(fecha.getDate()).padStart(2, '0');
  return `${anio}-${mes}-${dia}`;
}

/**
 * Valor para un `<input type="date">` a partir de una fecha del backend.
 * Las fechas en string ya vienen como YYYY-MM-DD: se usan sin conversión de zona.
 * Un `Date` usa el día local y una fecha ausente, hoy en zona local.
 */
export function toDateInput(fecha: Date | string | undefined | null): string {
  if (!fecha) return fechaLocalISO();
  if (typeof fecha === 'string') return fecha.split('T')[0];
  return fechaLocalISO(fecha);
}
