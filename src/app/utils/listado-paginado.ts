import { DestroyRef, Signal, computed, inject, signal } from '@angular/core';
import { Observable, Subscription } from 'rxjs';
import { Pagina } from '../models';

export interface OpcionesListadoPaginado<F> {
  /** Filtros iniciales. */
  filtros: F;
  /** Tamaño de página inicial (10 por defecto). */
  size?: number;
  /** Si la página llega vacía con page > 0 se retrocede una y se vuelve a pedir (true por defecto). */
  retrocederSiVacia?: boolean;
  /** Se llama ante un error de carga, antes de limpiar la página (p. ej. para mostrar un toast). */
  onError?: (err: unknown) => void;
}

export interface ListadoPaginado<T, F> {
  readonly filtros: Signal<F>;
  readonly page: Signal<number>;
  readonly size: Signal<number>;
  readonly pagina: Signal<Pagina<T> | null>;
  readonly cargando: Signal<boolean>;
  readonly items: Signal<T[]>;
  /** Carga (o recarga) la página actual con los filtros vigentes; cancela la petición anterior en curso. */
  cargar(): void;
  /** Fija los filtros y vuelve a la primera página. */
  cambiarFiltros(filtros: F): void;
  cambiarPagina(page: number): void;
  /** Fija el tamaño de página y vuelve a la primera página. */
  cambiarTamano(size: number): void;
}

/**
 * S5: estado y carga de un listado paginado en el backend.
 * Debe crearse en un contexto de inyección: la petición en curso se cancela al destruirlo.
 */
export function crearListadoPaginado<T, F>(
  cargarPagina: (filtros: F, page: number, size: number) => Observable<Pagina<T>>,
  opciones: OpcionesListadoPaginado<F>
): ListadoPaginado<T, F> {
  const destroyRef = inject(DestroyRef);
  const retrocederSiVacia = opciones.retrocederSiVacia ?? true;

  const filtros = signal<F>(opciones.filtros);
  const page = signal(0);
  const size = signal(opciones.size ?? 10);
  const pagina = signal<Pagina<T> | null>(null);
  const cargando = signal(false);
  const items = computed(() => pagina()?.content ?? []);
  let cargaActual: Subscription | undefined;

  destroyRef.onDestroy(() => cargaActual?.unsubscribe());

  function cargar(): void {
    cargaActual?.unsubscribe();
    cargando.set(true);
    cargaActual = cargarPagina(filtros(), page(), size()).subscribe({
      next: (resultado) => {
        // Si la página quedó vacía (p. ej. tras un cambio de estado) se retrocede una.
        if (retrocederSiVacia && resultado.content.length === 0 && page() > 0) {
          page.update(p => p - 1);
          cargar();
          return;
        }
        pagina.set(resultado);
        cargando.set(false);
      },
      error: (err) => {
        opciones.onError?.(err);
        pagina.set(null);
        cargando.set(false);
      }
    });
  }

  return {
    filtros: filtros.asReadonly(),
    page: page.asReadonly(),
    size: size.asReadonly(),
    pagina: pagina.asReadonly(),
    cargando: cargando.asReadonly(),
    items,
    cargar,
    cambiarFiltros(nuevos: F): void {
      filtros.set(nuevos);
      page.set(0);
      cargar();
    },
    cambiarPagina(nueva: number): void {
      page.set(nueva);
      cargar();
    },
    cambiarTamano(nuevo: number): void {
      size.set(nuevo);
      page.set(0);
      cargar();
    }
  };
}
