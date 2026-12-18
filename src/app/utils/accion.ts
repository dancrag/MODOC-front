import { DestroyRef, WritableSignal, inject } from '@angular/core';
import { Observable } from 'rxjs';
import { NotificationService } from '../services/notification.service';

/** Retraso de la recarga tras una acción exitosa (deja ver la alerta de éxito). */
export const RETRASO_RECARGA_MS = 1000;

export interface OpcionesCrearAccion {
  /** Deshabilita los botones mientras la acción está en curso. */
  loading: WritableSignal<boolean>;
  /** Alerta de éxito de la página. */
  success: WritableSignal<string>;
  /** Recarga del listado tras el éxito. */
  recargar: () => void;
}

export interface ConfigAccion<T> {
  /** Mensaje de la alerta de éxito a partir de la respuesta. */
  exito: (respuesta: T) => string;
  /** Título del toast de error (debajo, message/details del backend). */
  error: string;
  /** Pasos extra tras el éxito, antes de quitar el loading (p. ej. cerrar un modal). */
  alExito?: (respuesta: T) => void;
  /** Recarga en el acto en vez de a los RETRASO_RECARGA_MS. */
  recargaInmediata?: boolean;
}

export type EjecutarAccion = <T>(peticion: Observable<T>, config: ConfigAccion<T>) => void;

/**
 * S6: ejecuta una acción HTTP de un panel con el patrón común:
 * loading + limpiar éxito → petición → alerta de éxito y recarga (diferida) / toast de error.
 * Debe crearse en un contexto de inyección: las recargas pendientes se cancelan al destruirlo.
 */
export function crearAccion(opciones: OpcionesCrearAccion): EjecutarAccion {
  const notifications = inject(NotificationService);
  const temporizadores = new Set<ReturnType<typeof setTimeout>>();

  inject(DestroyRef).onDestroy(() => {
    temporizadores.forEach(t => clearTimeout(t));
    temporizadores.clear();
  });

  function recargarDiferido(): void {
    const t = setTimeout(() => {
      temporizadores.delete(t);
      opciones.recargar();
    }, RETRASO_RECARGA_MS);
    temporizadores.add(t);
  }

  return <T>(peticion: Observable<T>, config: ConfigAccion<T>): void => {
    opciones.loading.set(true);
    opciones.success.set('');

    peticion.subscribe({
      next: (respuesta) => {
        opciones.success.set(config.exito(respuesta));
        config.alExito?.(respuesta);
        opciones.loading.set(false);
        if (config.recargaInmediata) {
          opciones.recargar();
        } else {
          recargarDiferido();
        }
      },
      error: (err) => {
        opciones.loading.set(false);
        notifications.errorHttp(config.error, err);
      }
    });
  };
}
