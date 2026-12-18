import { Component, Injector, inject, input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { NotificationService } from '../../services/notification.service';
import { BitacoraService } from '../../services/bitacora.service';
import { Bitacora, FiltrosBitacora } from '../../models';
import { crearListadoPaginado } from '../../utils/listado-paginado';
import { PaginadorComponent } from '../paginador/paginador.component';

/**
 * S9/S6: bitácora de operaciones (filtros, tabla, copiar folio y paginador).
 * Conserva su estado mientras el panel vive; se muestra solo con `activo` y
 * carga la primera página al llamar a `abrir()` por primera vez.
 */
@Component({
  selector: 'app-bitacora',
  standalone: true,
  imports: [CommonModule, PaginadorComponent],
  templateUrl: './bitacora.component.html',
  styleUrls: ['./bitacora.component.css']
})
export class BitacoraComponent {
  private readonly notifications = inject(NotificationService);
  private readonly injector = inject(Injector);

  /** Si la sección se muestra (tab Bitácora activo). */
  readonly activo = input(false);

  /** Sin retroceso de página vacía (comportamiento previo de la bitácora). */
  private readonly listado = crearListadoPaginado<Bitacora, FiltrosBitacora>(
    // Se resuelve bajo demanda: el servicio solo se necesita al abrir el tab Bitácora.
    (filtros, page, size) => this.injector.get(BitacoraService).getBitacoraPaginada(filtros, page, size),
    {
      filtros: {},
      retrocederSiVacia: false,
      onError: (err) => this.notifications.errorHttp('Error al cargar la bitácora', err)
    }
  );
  readonly filtros = this.listado.filtros;
  readonly page = this.listado.page;
  readonly size = this.listado.size;
  readonly pagina = this.listado.pagina;
  readonly cargando = this.listado.cargando;
  readonly registros = this.listado.items;
  private cargada = false;

  /** Al abrir el tab: la bitácora se carga solo la primera vez. */
  abrir(): void {
    if (!this.cargada) {
      this.cargar();
    }
  }

  /** Carga (o recarga) la página actual con los filtros vigentes. */
  cargar(): void {
    this.cargada = true;
    this.listado.cargar();
  }

  /** Cambiar un filtro vuelve a la primera página. */
  onFiltroChange(campo: 'folio' | 'fechaDesde' | 'fechaHasta', valor: string): void {
    this.cargada = true;
    this.listado.cambiarFiltros({ ...this.filtros(), [campo]: valor || undefined });
  }

  limpiarFiltros(): void {
    this.cargada = true;
    this.listado.cambiarFiltros({});
  }

  onPaginaChange(page: number): void {
    this.cargada = true;
    this.listado.cambiarPagina(page);
  }

  onSizeChange(size: number): void {
    this.cargada = true;
    this.listado.cambiarTamano(size);
  }

  /** Click en folio lo copia al portapapeles. */
  copiarFolio(folio: string): void {
    const clipboard = typeof navigator !== 'undefined' ? navigator.clipboard : undefined;
    if (!clipboard) {
      this.notifications.info(`Folio: ${folio}`);
      return;
    }
    clipboard.writeText(folio).then(
      () => this.notifications.success(`Folio ${folio} copiado al portapapeles`),
      () => this.notifications.info(`Folio: ${folio}`)
    );
  }
}
