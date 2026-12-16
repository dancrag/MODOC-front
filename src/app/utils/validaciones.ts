import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Fecha en formato yyyy-MM-dd calculada con el día local (no UTC). */
export function fechaLocalISO(fecha: Date = new Date()): string {
  const yyyy = fecha.getFullYear();
  const mm = String(fecha.getMonth() + 1).padStart(2, '0');
  const dd = String(fecha.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

const vacio = (v: unknown): boolean => v === '' || v == null;

/** Número positivo o cero con hasta `decimales` decimales. Vacío lo valida `required`. */
export function numeroDecimal(decimales: number): ValidatorFn {
  const patron = new RegExp(`^\\d+(\\.\\d{1,${decimales}})?$`);
  return (control: AbstractControl): ValidationErrors | null => {
    const v = control.value;
    if (vacio(v)) return null;
    return patron.test(String(v).trim()) ? null : { numeroInvalido: { decimales } };
  };
}

/** Rango numérico (> 0 y ≤ max). Solo evalúa números válidos. `errorMax` permite un mensaje específico. */
export function rangoPositivo(max: number, errorMax: 'excedeMaximo' | 'maxHoras' = 'excedeMaximo'): ValidatorFn {
  return (control: AbstractControl): ValidationErrors | null => {
    const v = control.value;
    if (vacio(v)) return null;
    const n = Number(v);
    if (!Number.isFinite(n)) return null;
    if (n <= 0) return { mayorQueCero: true };
    if (n > max) return { [errorMax]: { max } };
    return null;
  };
}

/** La fecha (yyyy-MM-dd) no puede ser posterior a hoy (fecha local). */
export const fechaNoFutura: ValidatorFn = (control: AbstractControl): ValidationErrors | null => {
  const v = control.value;
  if (vacio(v)) return null;
  return String(v) > fechaLocalISO() ? { fechaFutura: true } : null;
};

/** Validador de grupo: fechaRequerida no puede ser anterior a fechaSolicitud. */
export const fechaRequeridaNoAnterior: ValidatorFn = (grupo: AbstractControl): ValidationErrors | null => {
  const solicitud = grupo.get('fechaSolicitud')?.value;
  const requerida = grupo.get('fechaRequerida')?.value;
  if (vacio(solicitud) || vacio(requerida)) return null;
  return String(requerida) < String(solicitud) ? { fechaRequeridaAnterior: true } : null;
};

export const MENSAJE_FECHA_REQUERIDA_ANTERIOR = 'La fecha requerida no puede ser anterior a la fecha de solicitud';
export const MENSAJE_SIN_PARTIDAS = 'Agrega al menos una partida';

/** Mensaje para el primer error del conjunto (en orden de prioridad), o null. */
export function mensajeDeErrores(errores: ValidationErrors | null | undefined): string | null {
  if (!errores) return null;
  if (errores['required']) return 'Campo requerido';
  if (errores['maxlength']) return `Máximo ${errores['maxlength'].requiredLength} caracteres`;
  if (errores['numeroInvalido']) return `Ingresa un número válido (hasta ${errores['numeroInvalido'].decimales} decimales)`;
  if (errores['mayorQueCero']) return 'Debe ser mayor a 0';
  if (errores['maxHoras']) return `No puede exceder ${errores['maxHoras'].max} horas`;
  if (errores['excedeMaximo']) return 'Excede el máximo permitido';
  if (errores['fechaFutura']) return 'La fecha de solicitud no puede ser futura';
  if (errores['fechaRequeridaAnterior']) return MENSAJE_FECHA_REQUERIDA_ANTERIOR;
  return null;
}

/** Mensaje de validación del control, solo si fue tocado. */
export function mensajeError(control: AbstractControl | null | undefined): string | null {
  if (!control || !control.touched || control.valid) return null;
  return mensajeDeErrores(control.errors);
}

/** Mensaje del backend (cuerpo {message}) o el texto genérico si no existe. */
export function mensajeBackend(err: any, generico: string): string {
  const message = err?.error?.message;
  return typeof message === 'string' && message.trim() ? message : generico;
}
