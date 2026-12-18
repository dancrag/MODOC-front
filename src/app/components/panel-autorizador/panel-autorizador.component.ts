import { Component, Injector, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { Subscription } from 'rxjs';
import { BitacoraService } from '../../services/bitacora.service';
import { Avatar, AVATAR_IMAGES, AVATAR_LABELS, Bitacora, EstadusOrden, FiltrosBitacora, FiltrosOrden, Orden, Pagina } from '../../models';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';
import { FiltrosOrdenesComponent } from '../filtros-ordenes/filtros-ordenes.component';
import { PaginadorComponent } from '../paginador/paginador.component';
import { DESCARGAR_ARCHIVO } from '../../utils/descarga';

@Component({
  selector: 'app-panel-autorizador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenPartidasComponent, FiltrosOrdenesComponent, PaginadorComponent],
  templateUrl: './panel-autorizador.component.html',
  styleUrls: ['./panel-autorizador.component.css']
})
export class PanelAutorizadorComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);
  private readonly descargarArchivo = inject(DESCARGAR_ARCHIVO);
  private readonly injector = inject(Injector);

  /** S6: tab activo del panel. */
  readonly tabActivo = signal<'ordenes' | 'bitacora'>('ordenes');

  /** S9: estado del listado paginado de la bitácora. */
  readonly filtrosBitacora = signal<FiltrosBitacora>({});
  readonly pageBitacora = signal(0);
  readonly sizeBitacora = signal(10);
  readonly paginaBitacora = signal<Pagina<Bitacora> | null>(null);
  readonly cargandoBitacora = signal(false);
  readonly registrosBitacora = computed(() => this.paginaBitacora()?.content ?? []);
  private cargaBitacora?: Subscription;
  private bitacoraCargada = false;

  readonly currentUser = this.authService.currentUser;
  /** Estado del listado paginado; el filtro de estado inicia en ENVIADA pero es libre. */
  readonly filtros = signal<FiltrosOrden>({ estatus: EstadusOrden.ENVIADA });
  readonly page = signal(0);
  readonly size = signal(10);
  readonly pagina = signal<Pagina<Orden> | null>(null);
  readonly cargando = signal(false);
  readonly ordenes = computed(() => this.pagina()?.content ?? []);
  private cargaActual?: Subscription;

  readonly loading = signal(false);
  readonly success = signal('');
  readonly showRejectForm = signal(false);
  readonly selectedOrdenId = signal<number | null>(null);

  // Sidebar
  readonly sidebarOpen = signal(false);

  // Avatar selector
  readonly showAvatarSelector = signal(false);
  readonly savingAvatar = signal(false);
  readonly availableAvatars = Object.values(Avatar).map(value => ({
    value,
    image: AVATAR_IMAGES[value],
    label: AVATAR_LABELS[value]
  }));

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
    this.cargaActual?.unsubscribe();
    this.cargando.set(true);
    this.cargaActual = this.ordenService.getOrdenesPaginadas(this.filtros(), this.page(), this.size()).subscribe({
      next: (pagina) => {
        // Si la página quedó vacía (p. ej. tras aprobar la última) se retrocede una.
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
    this.cargaBitacora?.unsubscribe();
    this.cargandoBitacora.set(true);
    // Se resuelve bajo demanda: el servicio solo se necesita al abrir el tab Bitácora.
    const bitacoraService = this.injector.get(BitacoraService);
    this.cargaBitacora = bitacoraService
      .getBitacoraPaginada(this.filtrosBitacora(), this.pageBitacora(), this.sizeBitacora())
      .subscribe({
        next: (pagina) => {
          this.paginaBitacora.set(pagina);
          this.cargandoBitacora.set(false);
        },
        error: (err) => {
          this.notifications.errorHttp('Error al cargar la bitácora', err);
          this.paginaBitacora.set(null);
          this.cargandoBitacora.set(false);
        }
      });
  }

  /** S9: cambiar un filtro de la bitácora vuelve a la primera página. */
  onFiltroBitacoraChange(campo: 'folio' | 'fechaDesde' | 'fechaHasta', valor: string): void {
    this.filtrosBitacora.update(f => ({ ...f, [campo]: valor || undefined }));
    this.pageBitacora.set(0);
    this.loadBitacora();
  }

  limpiarFiltrosBitacora(): void {
    this.filtrosBitacora.set({});
    this.pageBitacora.set(0);
    this.loadBitacora();
  }

  onPaginaBitacoraChange(page: number): void {
    this.pageBitacora.set(page);
    this.loadBitacora();
  }

  onSizeBitacoraChange(size: number): void {
    this.sizeBitacora.set(size);
    this.pageBitacora.set(0);
    this.loadBitacora();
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

  /** S27: ids de las órdenes cuyo PDF se está generando (bloquea solo su botón). */
  readonly exportandoPdf = signal<ReadonlySet<number>>(new Set());

  exportando(id: number | undefined): boolean {
    return id != null && this.exportandoPdf().has(id);
  }

  /** S27: descarga el PDF de una orden APROBADA con el nombre que envía el backend. */
  onExportarPdf(orden: Orden): void {
    const id = orden.id;
    if (id == null || this.exportando(id)) return;
    this.exportandoPdf.update(s => new Set(s).add(id));
    const terminar = () => this.exportandoPdf.update(s => {
      const n = new Set(s);
      n.delete(id);
      return n;
    });
    this.ordenService.descargarPdf(id, `${orden.folio}.pdf`).subscribe({
      next: ({ blob, nombreArchivo }) => {
        terminar();
        this.descargarArchivo(blob, nombreArchivo);
      },
      error: (err) => {
        terminar();
        this.notifications.errorHttp('Error al exportar el PDF', err);
      }
    });
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  // Sidebar
  toggleSidebar(): void {
    this.sidebarOpen.update(v => !v);
  }

  // Avatar methods
  getAvatarImage(avatar: Avatar): string {
    return AVATAR_IMAGES[avatar];
  }

  openAvatarSelector(): void {
    this.showAvatarSelector.set(true);
  }

  closeAvatarSelector(): void {
    this.showAvatarSelector.set(false);
  }

  selectAvatar(avatar: Avatar): void {
    this.savingAvatar.set(true);
    this.authService.updateAvatar(avatar).subscribe({
      next: () => {
        this.savingAvatar.set(false);
        this.closeAvatarSelector();
        this.notifications.success('✓ Avatar actualizado');
      },
      error: (err) => {
        this.savingAvatar.set(false);
        this.notifications.errorHttp('Error al actualizar el avatar', err);
      }
    });
  }
}
