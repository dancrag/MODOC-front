import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { isApiError } from '../utils/api-error';

export type TipoNotificacion = 'error' | 'success' | 'info';

export interface Notificacion {
  id: number;
  tipo: TipoNotificacion;
  titulo: string;
  mensaje?: string;
  detalles: string[];
}

export interface OpcionesNotificacion {
  mensaje?: string;
  detalles?: string[];
  duracionMs?: number;
}

/**
 * S21: notificaciones globales (toasts) basadas en Signals.
 * Cada notificación se descarta sola tras DURACION_MS o al cerrarla.
 */
@Injectable({ providedIn: 'root' })
export class NotificationService {
  static readonly DURACION_MS = 6000;

  private readonly items = signal<Notificacion[]>([]);
  readonly notificaciones = this.items.asReadonly();

  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private siguienteId = 1;

  constructor() {
    inject(DestroyRef).onDestroy(() => {
      this.timers.forEach(t => clearTimeout(t));
      this.timers.clear();
    });
  }

  error(titulo: string, opciones: OpcionesNotificacion = {}): number {
    return this.agregar('error', titulo, opciones);
  }

  /** Error de una acción HTTP: título propio del front y, debajo, message/details del backend. */
  errorHttp(titulo: string, err: unknown): number {
    return isApiError(err)
      ? this.error(titulo, { mensaje: err.message, detalles: err.details })
      : this.error(titulo);
  }

  success(titulo: string, opciones: OpcionesNotificacion = {}): number {
    return this.agregar('success', titulo, opciones);
  }

  info(titulo: string, opciones: OpcionesNotificacion = {}): number {
    return this.agregar('info', titulo, opciones);
  }

  dismiss(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
    this.items.update(lista => lista.filter(n => n.id !== id));
  }

  private agregar(tipo: TipoNotificacion, titulo: string, opciones: OpcionesNotificacion): number {
    const id = this.siguienteId++;
    const mensaje = opciones.mensaje?.trim() ? opciones.mensaje : undefined;
    this.items.update(lista => [...lista, { id, tipo, titulo, mensaje, detalles: opciones.detalles ?? [] }]);
    const duracion = opciones.duracionMs ?? NotificationService.DURACION_MS;
    this.timers.set(id, setTimeout(() => this.dismiss(id), duracion));
    return id;
  }
}
