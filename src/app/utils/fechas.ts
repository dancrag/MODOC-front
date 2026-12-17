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
