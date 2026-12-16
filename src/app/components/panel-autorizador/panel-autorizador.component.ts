import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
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
  currentUser: any;
  ordenes: Orden[] = [];
  loading = false;
  error = '';
  success = '';
  showRejectForm = false;
  rejectForm: FormGroup;
  selectedOrdenId: number | null = null;

  constructor(
    private authService: AuthService,
    private ordenService: OrdenService,
    private router: Router,
    private fb: FormBuilder,
    private cdr: ChangeDetectorRef
  ) {
    this.rejectForm = this.fb.group({
      motivo: ['', [Validators.required, Validators.maxLength(500)]]
    });
  }

  ngOnInit(): void {
    console.log('🔍 Panel Autorizador - Inicializando...');
    this.currentUser = this.authService.getCurrentUser();
    console.log('👤 Usuario actual:', this.currentUser);
    if (!this.currentUser) {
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
        this.ordenes = ordenes.filter(o => o.estatus === 'ENVIADA');
        console.log('✅ Órdenes ENVIADA cargadas:', this.ordenes);
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('❌ Error cargando órdenes:', err);
        this.ordenes = [];
        this.cdr.markForCheck();
      }
    });
  }

  /**
   * Aprueba una orden
   */
  onAprobar(orden: Orden): void {
    if (!orden.id) return;

    this.loading = true;
    this.error = '';
    this.success = '';

    this.ordenService.aprobarOrden(orden.id).subscribe({
      next: () => {
        this.success = `✓ Orden ${orden.folio} aprobada exitosamente.`;
        this.loading = false;
        setTimeout(() => {
          this.loadOrdenesEnviadas();
        }, 1000);
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al aprobar la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  /**
   * Abre modal para rechazar
   */
  openRejectForm(orden: Orden): void {
    this.selectedOrdenId = orden.id || null;
    this.showRejectForm = true;
    this.rejectForm.reset();
  }

  /**
   * Rechaza una orden con motivo
   */
  onRechazar(): void {
    if (!this.rejectForm.valid || !this.selectedOrdenId) {
      this.error = 'Por favor ingresa un motivo';
      return;
    }

    this.loading = true;
    this.error = '';
    this.success = '';
    const motivo = this.rejectForm.get('motivo')?.value;

    this.ordenService.rechazarOrden(this.selectedOrdenId, motivo).subscribe({
      next: (orden) => {
        this.success = `✓ Orden ${orden.folio} rechazada. El comprador recibirá la notificación.`;
        this.showRejectForm = false;
        this.selectedOrdenId = null;
        this.loading = false;
        setTimeout(() => {
          this.loadOrdenesEnviadas();
        }, 1000);
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al rechazar la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  /**
   * Cierra modal de rechazo
   */
  closeRejectForm(): void {
    this.showRejectForm = false;
    this.selectedOrdenId = null;
    this.rejectForm.reset();
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
