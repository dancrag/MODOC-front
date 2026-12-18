import { Component, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { Subscription } from 'rxjs';
import { FiltrosOrden, Orden, Pagina, EstadusOrden } from '../../models';
import { OrdenCardComponent } from '../orden-card/orden-card.component';
import { FiltrosOrdenesComponent } from '../filtros-ordenes/filtros-ordenes.component';
import { PaginadorComponent } from '../paginador/paginador.component';
import { PanelLayoutComponent } from '../panel-layout/panel-layout.component';
import { OrdenFormDialogComponent } from '../orden-form-dialog/orden-form-dialog.component';

@Component({
  selector: 'app-panel-comprador',
  standalone: true,
  imports: [CommonModule, OrdenCardComponent, FiltrosOrdenesComponent, PaginadorComponent, PanelLayoutComponent, OrdenFormDialogComponent],
  templateUrl: './panel-comprador.component.html',
  styleUrls: ['./panel-comprador.component.css']
})
export class PanelCompradorComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  readonly currentUser = this.authService.currentUser;

  /** Estado del listado paginado (una sola lista; las rechazadas se ven filtrando por estado). */
  readonly filtros = signal<FiltrosOrden>({});
  readonly page = signal(0);
  readonly size = signal(10);
  readonly pagina = signal<Pagina<Orden> | null>(null);
  readonly cargando = signal(false);
  readonly ordenes = computed(() => this.pagina()?.content ?? []);
  private cargaActual?: Subscription;

  readonly loading = signal(false);
  readonly success = signal('');
  /** Modal del formulario de orden (crear / editar BORRADOR / corregir RECHAZADA). */
  private readonly ordenDialog = viewChild.required(OrdenFormDialogComponent);

  ngOnInit(): void {
    console.log('🔍 Panel Comprador - Inicializando...');
    console.log('👤 Usuario actual:', this.currentUser());
    if (!this.currentUser()) {
      this.router.navigate(['/login']);
    }
    this.loadOrdenes();
  }

  /** Carga (o recarga) la página actual con los filtros vigentes. */
  loadOrdenes(): void {
    this.cargaActual?.unsubscribe();
    this.cargando.set(true);
    this.cargaActual = this.ordenService.getOrdenesPaginadas(this.filtros(), this.page(), this.size()).subscribe({
      next: (pagina) => {
        // Si la página quedó vacía (p. ej. tras un cambio de estado) se retrocede una.
        if (pagina.content.length === 0 && this.page() > 0) {
          this.page.update(p => p - 1);
          this.loadOrdenes();
          return;
        }
        this.pagina.set(pagina);
        this.cargando.set(false);
      },
      error: (err) => {
        this.notifications.errorHttp('Error al cargar las órdenes', err);
        this.pagina.set(null);
        this.cargando.set(false);
      }
    });
  }

  /** Cambiar cualquier filtro vuelve a la primera página. */
  onFiltrosChange(filtros: FiltrosOrden): void {
    this.filtros.set(filtros);
    this.page.set(0);
    this.loadOrdenes();
  }

  onPaginaChange(page: number): void {
    this.page.set(page);
    this.loadOrdenes();
  }

  /** Cambiar el tamaño de página vuelve a la primera página. */
  onSizeChange(size: number): void {
    this.size.set(size);
    this.page.set(0);
    this.loadOrdenes();
  }

  /** Abre el modal con una orden nueva y vacía. */
  onNuevaOrden(): void {
    this.ordenDialog().abrirNueva();
  }

  /** Abre una orden BORRADOR en el modal para editarla. */
  onEditar(orden: Orden): void {
    if (!orden.id || orden.estatus !== EstadusOrden.BORRADOR) return;
    this.success.set('');
    this.ordenDialog().abrir(orden);
  }

  /** El modal guardó la orden (y ya se cerró): alerta de éxito y recarga de la página actual. */
  onOrdenGuardada(mensaje: string): void {
    this.success.set(mensaje);
    this.loadOrdenes();
  }

  /**
   * Envía una orden: BORRADOR → ENVIADA
   */
  onEnviar(orden: Orden): void {
    if (!orden.id) return;

    this.loading.set(true);
    this.success.set('');

    this.ordenService.enviarOrden(orden.id).subscribe({
      next: () => {
        this.success.set(`✓ Orden ${orden.folio} enviada a autorización.`);
        this.loading.set(false);
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al enviar la orden', err);
      }
    });
  }

  /**
   * Elimina una orden en estado BORRADOR (con confirmación)
   */
  onEliminar(orden: Orden): void {
    if (!orden.id) return;

    const confirmado = confirm(`¿Eliminar la orden ${orden.folio}? Esta acción no se puede deshacer.`);
    if (!confirmado) return;

    this.loading.set(true);
    this.success.set('');

    this.ordenService.deleteOrden(orden.id).subscribe({
      next: () => {
        this.success.set(`✓ Orden ${orden.folio} eliminada.`);
        this.loading.set(false);
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al eliminar la orden', err);
      }
    });
  }

  /**
   * Abre una orden RECHAZADA en el modal para corregirla, mostrando el motivo del rechazo.
   * El estatus no cambia hasta guardar: cancelar la deja RECHAZADA con su motivo.
   */
  onCorregir(orden: Orden): void {
    if (!orden.id || orden.estatus !== EstadusOrden.RECHAZADA) return;
    this.success.set('');
    this.ordenDialog().abrir(orden);
  }
}
