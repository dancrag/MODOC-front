import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { Orden, TipoOrden, Unidad } from '../../models';

@Component({
  selector: 'app-panel-comprador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './panel-comprador.component.html',
  styleUrls: ['./panel-comprador.component.css']
})
export class PanelCompradorComponent implements OnInit {
  currentUser: any;
  ordenForm: FormGroup;
  ordenes: Orden[] = [];
  loading = false;
  error = '';
  success = '';
  showForm = false;

  tiposOrden = Object.values(TipoOrden);
  unidades = Object.values(Unidad);

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private ordenService: OrdenService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.ordenForm = this.fb.group({
      folio: [this.generateFolio(), Validators.required],
      tipo: ['COMPRA', Validators.required],
      proveedor: ['', [Validators.required, Validators.maxLength(150)]],
      fechaSolicitud: [new Date().toISOString().split('T')[0], Validators.required],
      fechaRequerida: [new Date().toISOString().split('T')[0], Validators.required],
      observaciones: ['', Validators.maxLength(500)],
      partidas: this.fb.array([])
    });
  }

  /**
   * Genera un folio único en formato OC-YYYY-NNNN
   */
  private generateFolio(): string {
    const year = new Date().getFullYear();
    const random = Math.floor(Math.random() * 10000).toString().padStart(4, '0');
    return `OC-${year}-${random}`;
  }

  ngOnInit(): void {
    console.log('🔍 Panel Comprador - Inicializando...');
    this.currentUser = this.authService.getCurrentUser();
    console.log('👤 Usuario actual:', this.currentUser);
    if (!this.currentUser) {
      this.router.navigate(['/login']);
    }
    this.loadOrdenes();
  }

  loadOrdenes(): void {
    console.log('🔄 Cargando órdenes...');
    this.ordenService.getOrdenes().subscribe({
      next: (ordenes) => {
        console.log('✅ Órdenes cargadas:', ordenes);
        this.ordenes = ordenes;
        this.cdr.markForCheck(); // Forzar detección de cambios
      },
      error: (err) => {
        console.error('❌ Error cargando órdenes:', err);
        this.ordenes = [];
        this.cdr.markForCheck();
      }
    });
  }

  get partidas(): FormArray {
    return this.ordenForm.get('partidas') as FormArray;
  }

  getPartidaAsFormGroup(index: number): FormGroup {
    return this.partidas.at(index) as FormGroup;
  }

  addPartidaMaterial(): void {
    const partida = this.fb.group({
      descripcion: ['', [Validators.required, Validators.maxLength(200)]],
      cantidad: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,3})?$/)]],
      unidad: ['PZA', Validators.required],
      precioUnitario: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    });
    this.partidas.push(partida);
  }

  removePartida(index: number): void {
    this.partidas.removeAt(index);
  }

  onCreateOrden(): void {
    if (this.ordenForm.invalid) {
      this.error = 'Por favor completa todos los campos requeridos';
      return;
    }

    if (this.partidas.length === 0) {
      this.error = 'Debe agregar al menos una partida';
      return;
    }

    this.loading = true;
    this.error = '';
    this.success = '';

    // Calcular subtotal, iva y total
    let subtotal = 0;
    for (const partida of this.partidas.value) {
      if (partida.precioUnitario && partida.cantidad) {
        subtotal += parseFloat(partida.precioUnitario) * parseFloat(partida.cantidad);
      }
    }
    const iva = subtotal * 0.16; // 16% IVA
    const total = subtotal + iva;

    const ordenData = {
      ...this.ordenForm.value,
      partidas: this.partidas.value,
      estatus: 'BORRADOR',
      subtotal: subtotal,
      iva: iva,
      total: total
    };

    this.ordenService.createOrden(ordenData).subscribe({
      next: (orden) => {
        this.success = `✓ Orden creada exitosamente. Folio: ${orden.folio}`;
        this.ordenForm.reset({
          folio: this.generateFolio(),
          tipo: 'COMPRA',
          fechaSolicitud: new Date().toISOString().split('T')[0],
          fechaRequerida: new Date().toISOString().split('T')[0]
        });
        this.partidas.clear();
        this.showForm = false;
        this.loading = false;
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al crear la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
