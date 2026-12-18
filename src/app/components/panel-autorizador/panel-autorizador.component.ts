import { Component, Injector, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { BitacoraService } from '../../services/bitacora.service';
import { Bitacora, EstadusOrden, FiltrosBitacora, FiltrosOrden, Orden } from '../../models';
import { crearListadoPaginado } from '../../utils/listado-paginado';
import { OrdenCardComponent } from '../orden-card/orden-card.component';
import { FiltrosOrdenesComponent } from '../filtros-ordenes/filtros-ordenes.component';
import { PaginadorComponent } from '../paginador/paginador.component';
import { PanelLayoutComponent } from '../panel-layout/panel-layout.component';

@Component({
  selector: 'app-panel-autorizador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenCardComponent, FiltrosOrdenesComponent, PaginadorComponent, PanelLayoutComponent],
  templateUrl: './panel-autorizador.component.html',
  styleUrls: ['./panel-autorizador.component.css']
})
export class PanelAutorizadorComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);
  private readonly injector = inject(Injector);

  /** S6: tab activo del panel. */
  readonly tabActivo = signal<'ordenes' | 'bitacora'>('ordenes');

  /** S9: estado del listado paginado de la bitácora. */
  /** Sin retroceso de página vacía (comportamiento previo de la bitácora). */
  private readonly listadoBitacora = crearListadoPaginado<Bitacora, FiltrosBitacora>(
    // Se resuelve bajo demanda: el servicio solo se necesita al abrir el tab Bitácora.
    (filtros, page, size) => this.injector.get(BitacoraService).getBitacoraPaginada(filtros, page, size),
    {
      filtros: {},
      retrocederSiVacia: false,
      onError: (err) => this.notifications.errorHttp('Error al cargar la bitácora', err)
    }
  );
  readonly filtrosBitacora = this.listadoBitacora.filtros;
  readonly pageBitacora = this.listadoBitacora.page;
  readonly sizeBitacora = this.listadoBitacora.size;
  readonly paginaBitacora = this.listadoBitacora.pagina;
  readonly cargandoBitacora = this.listadoBitacora.cargando;
  readonly registrosBitacora = this.listadoBitacora.items;
  private bitacoraCargada = false;

  readonly currentUser = this.authService.currentUser;
  /** Estado del listado paginado; el filtro de estado inicia en ENVIADA pero es libre. */
  private readonly listado = crearListadoPaginado<Orden, FiltrosOrden>(
    (filtros, page, size) => this.ordenService.getOrdenesPaginadas(filtros, page, size),
    {
      filtros: { estatus: EstadusOrden.ENVIADA },
      onError: (err) => this.notifications.errorHttp('Error al cargar las órdenes', err)
    }
  );
  readonly filtros = this.listado.filtros;
  readonly page = this.listado.page;
  readonly size = this.listado.size;
  readonly pagina = this.listado.pagina;
  readonly cargando = this.listado.cargando;
  readonly ordenes = this.listado.items;

  readonly loading = signal(false);
  readonly success = signal('');
  readonly showRejectForm = signal(false);
  readonly selectedOrdenId = signal<number | null>(null);


  readonly rejectForm: FormGroup = this.fb.group({
    motivo: ['', [Validators.required, Validators.maxLength(500)]]
  });

  ngOnInit(): void {
    console.log('🔍 Panel Autorizador - Inicializando...');
    console.log('👤 Usuario actual:', this.currentUser());
    if (!this.currentUser()) {
      this.router.navigate(['/login']);
    }
    this.loadOrdenes();
  }

  /** Carga (o recarga) la página actual con los filtros vigentes. */
  loadOrdenes(): void {
    this.listado.cargar();
  }

  /** Cambiar cualquier filtro vuelve a la primera página. */
  onFiltrosChange(filtros: FiltrosOrden): void {
    this.listado.cambiarFiltros(filtros);
  }

  onPaginaChange(page: number): void {
    this.listado.cambiarPagina(page);
  }

  /** Cambiar el tamaño de página vuelve a la primera página. */
  onSizeChange(size: number): void {
    this.listado.cambiarTamano(size);
  }

  /** S6: cambia de tab; la bitácora se carga la primera vez que se abre. */
  seleccionarTab(tab: 'ordenes' | 'bitacora'): void {
    this.tabActivo.set(tab);
    if (tab === 'bitacora' && !this.bitacoraCargada) {
      this.loadBitacora();
    }
  }

  /** S9: carga (o recarga) la página actual de la bitácora con los filtros vigentes. */
  loadBitacora(): void {
    this.bitacoraCargada = true;
    this.listadoBitacora.cargar();
  }

  /** S9: cambiar un filtro de la bitácora vuelve a la primera página. */
  onFiltroBitacoraChange(campo: 'folio' | 'fechaDesde' | 'fechaHasta', valor: string): void {
    this.bitacoraCargada = true;
    this.listadoBitacora.cambiarFiltros({ ...this.filtrosBitacora(), [campo]: valor || undefined });
  }

  limpiarFiltrosBitacora(): void {
    this.bitacoraCargada = true;
    this.listadoBitacora.cambiarFiltros({});
  }

  onPaginaBitacoraChange(page: number): void {
    this.bitacoraCargada = true;
    this.listadoBitacora.cambiarPagina(page);
  }

  onSizeBitacoraChange(size: number): void {
    this.bitacoraCargada = true;
    this.listadoBitacora.cambiarTamano(size);
  }

  /** S9: click en folio lo copia al portapapeles. */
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

  /**
   * Aprueba una orden
   */
  onAprobar(orden: Orden): void {
    if (!orden.id) return;

    this.loading.set(true);
    this.success.set('');

    this.ordenService.aprobarOrden(orden.id).subscribe({
      next: () => {
        this.success.set(`✓ Orden ${orden.folio} aprobada exitosamente.`);
        this.loading.set(false);
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al aprobar la orden', err);
      }
    });
  }

  /**
   * Abre modal para rechazar
   */
  openRejectForm(orden: Orden): void {
    this.selectedOrdenId.set(orden.id || null);
    this.showRejectForm.set(true);
    this.rejectForm.reset();
  }

  /**
   * Rechaza una orden con motivo
   */
  onRechazar(): void {
    const ordenId = this.selectedOrdenId();
    if (!this.rejectForm.valid || !ordenId) {
      this.notifications.error('Por favor ingresa un motivo');
      return;
    }

    this.loading.set(true);
    this.success.set('');
    const motivo = this.rejectForm.get('motivo')?.value;

    this.ordenService.rechazarOrden(ordenId, motivo).subscribe({
      next: (orden) => {
        this.success.set(`✓ Orden ${orden.folio} rechazada. El comprador recibirá la notificación.`);
        this.showRejectForm.set(false);
        this.selectedOrdenId.set(null);
        this.loading.set(false);
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al rechazar la orden', err);
      }
    });
  }

  /**
   * Cierra modal de rechazo
   */
  closeRejectForm(): void {
    this.showRejectForm.set(false);
    this.selectedOrdenId.set(null);
    this.rejectForm.reset();
  }
}
