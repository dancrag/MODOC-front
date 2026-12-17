import { Component, DestroyRef, inject, input, linkedSignal, output } from '@angular/core';
import { EstadusOrden, FiltrosOrden, TipoOrden } from '../../models';

/** Espera tras la última tecla en "Proveedor" antes de emitir. */
export const DEBOUNCE_PROVEEDOR_MS = 300;

/**
 * Filtros del listado de órdenes: proveedor (con debounce), estado y tipo ("Todos" = sin filtro).
 * Emite el objeto completo solo con las claves que tienen valor.
 */
@Component({
  selector: 'app-filtros-ordenes',
  standalone: true,
  templateUrl: './filtros-ordenes.component.html',
  styleUrls: ['./filtros-ordenes.component.css']
})
export class FiltrosOrdenesComponent {
  /** Valores iniciales/actuales que fija el panel. */
  readonly filtros = input<FiltrosOrden>({});
  readonly filtrosChange = output<FiltrosOrden>();

  readonly estados = Object.values(EstadusOrden);
  readonly tipos = Object.values(TipoOrden);

  /**
   * Estado local editable; se resincroniza si el panel cambia los filtros.
   * Si lo que vuelve del panel es el mismo proveedor ya recortado (trim) que se emitió,
   * se conserva el texto escrito para no borrar espacios mientras se teclea.
   */
  readonly estado = linkedSignal<FiltrosOrden, FiltrosOrden>({
    source: this.filtros,
    computation: (filtros, previo) => {
      const escrito = previo?.value.proveedor;
      const mismoProveedor = escrito !== undefined && escrito.trim() === (filtros.proveedor ?? '');
      return mismoProveedor ? { ...filtros, proveedor: escrito } : { ...filtros };
    }
  });

  private timer: ReturnType<typeof setTimeout> | null = null;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.cancelarDebounce());
  }

  onProveedorInput(valor: string): void {
    this.estado.update(f => ({ ...f, proveedor: valor }));
    this.cancelarDebounce();
    this.timer = setTimeout(() => {
      this.timer = null;
      this.emitir();
    }, DEBOUNCE_PROVEEDOR_MS);
  }

  onEstatusChange(valor: string): void {
    this.estado.update(f => ({ ...f, estatus: (valor || undefined) as EstadusOrden | undefined }));
    this.emitirYa();
  }

  onTipoChange(valor: string): void {
    this.estado.update(f => ({ ...f, tipo: (valor || undefined) as TipoOrden | undefined }));
    this.emitirYa();
  }

  /** Un select emite de inmediato e incluye lo escrito en proveedor (sin doble emisión). */
  private emitirYa(): void {
    this.cancelarDebounce();
    this.emitir();
  }

  private emitir(): void {
    const { proveedor, estatus, tipo } = this.estado();
    const filtros: FiltrosOrden = {};
    const p = proveedor?.trim();
    if (p) filtros.proveedor = p;
    if (estatus) filtros.estatus = estatus;
    if (tipo) filtros.tipo = tipo;
    this.filtrosChange.emit(filtros);
  }

  private cancelarDebounce(): void {
    if (this.timer !== null) {
      clearTimeout(this.timer);
      this.timer = null;
    }
  }
}
