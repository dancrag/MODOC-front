import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { Orden } from '../../models';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';

@Component({
  selector: 'app-panel-autorizador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenPartidasComponent],
  templateUrl: './panel-autorizador.component.html',
  styleUrls: ['./panel-autorizador.component.css']
})
export class PanelAutorizadorComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly fb = inject(FormBuilder);
  private readonly notifications = inject(NotificationService);

  readonly currentUser = this.authService.currentUser;
  readonly ordenes = signal<Orden[]>([]);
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
    this.loadOrdenesEnviadas();
  }

  /**
   * Carga órdenes con estatus ENVIADA
   */
  loadOrdenesEnviadas(): void {
    console.log('🔄 Cargando órdenes ENVIADA...');
    this.ordenService.getOrdenes().subscribe({
      next: (ordenes) => {
        // Filtrar solo ENVIADA
        this.ordenes.set(ordenes.filter(o => o.estatus === 'ENVIADA'));
        console.log('✅ Órdenes ENVIADA cargadas:', this.ordenes());
      },
      error: (err) => {
        this.notifications.errorHttp('Error al cargar las órdenes', err);
        this.ordenes.set([]);
      }
    });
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
          this.loadOrdenesEnviadas();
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
          this.loadOrdenesEnviadas();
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

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
