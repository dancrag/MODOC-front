import { Component, OnInit, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { EstadusOrden, FiltrosOrden, Orden } from '../../models';
import { crearListadoPaginado } from '../../utils/listado-paginado';
import { crearAccion } from '../../utils/accion';
import { OrdenCardComponent } from '../orden-card/orden-card.component';
import { FiltrosOrdenesComponent } from '../filtros-ordenes/filtros-ordenes.component';
import { PaginadorComponent } from '../paginador/paginador.component';
import { PanelLayoutComponent } from '../panel-layout/panel-layout.component';
import { BitacoraComponent } from '../bitacora/bitacora.component';

@Component({
  selector: 'app-panel-autorizador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenCardComponent, FiltrosOrdenesComponent, PaginadorComponent, PanelLayoutComponent, BitacoraComponent],
  templateUrl: './panel-autorizador.component.html',
  styleUrls: ['./panel-autorizador.component.css']
})
export class PanelAutorizadorComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);

  /** S6: tab activo del panel. */
  readonly tabActivo = signal<'ordenes' | 'bitacora'>('ordenes');
  /** S9: bitácora (estado propio; carga diferida al abrir su tab). */
  private readonly bitacora = viewChild.required(BitacoraComponent);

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
  /** S6: acciones sobre una orden (loading, alerta de éxito, toast de error y recarga diferida). */
  private readonly accion = crearAccion({ loading: this.loading, success: this.success, recargar: () => this.loadOrdenes() });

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
    if (tab === 'bitacora') {
      this.bitacora().abrir();
    }
  }

  /**
   * Aprueba una orden
   */
  onAprobar(orden: Orden): void {
    if (!orden.id) return;

    this.accion(this.ordenService.aprobarOrden(orden.id), {
      exito: () => `✓ Orden ${orden.folio} aprobada exitosamente.`,
      error: 'Error al aprobar la orden'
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

    const motivo = this.rejectForm.get('motivo')?.value;

    this.accion(this.ordenService.rechazarOrden(ordenId, motivo), {
      exito: (orden) => `✓ Orden ${orden.folio} rechazada. El comprador recibirá la notificación.`,
      error: 'Error al rechazar la orden',
      alExito: () => {
        this.showRejectForm.set(false);
        this.selectedOrdenId.set(null);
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
