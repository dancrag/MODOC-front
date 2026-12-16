import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { Orden, TipoOrden, Unidad, EstadusOrden, PartidaMaterial, PartidaHoras } from '../../models';

const IVA_TASA = 0.16;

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
  ordenesRechazadas: Orden[] = [];
  loading = false;
  error = '';
  success = '';
  showForm = false;
  ordenEnEdicion: Orden | null = null;

  tipoOrdenCalculado: TipoOrden | null = null;
  unidades = Object.values(Unidad);

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private ordenService: OrdenService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.ordenForm = this.fb.group({
      proveedor: ['', [Validators.required, Validators.maxLength(150)]],
      fechaSolicitud: [new Date().toISOString().split('T')[0], Validators.required],
      fechaRequerida: [new Date().toISOString().split('T')[0], Validators.required],
      observaciones: ['', Validators.maxLength(500)],
      partidasMaterial: this.fb.array([]),
      partidasHoras: this.fb.array([])
    });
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
        // Separar por estatus: Activas y Rechazadas
        this.ordenes = ordenes.filter(o => o.estatus !== 'RECHAZADA');
        this.ordenesRechazadas = ordenes.filter(o => o.estatus === 'RECHAZADA');
        this.cdr.markForCheck();
      },
      error: (err) => {
        console.error('❌ Error cargando órdenes:', err);
        this.ordenes = [];
        this.ordenesRechazadas = [];
        this.cdr.markForCheck();
      }
    });
  }

  get partidasMaterial(): FormArray {
    return this.ordenForm.get('partidasMaterial') as FormArray;
  }

  get partidasHoras(): FormArray {
    return this.ordenForm.get('partidasHoras') as FormArray;
  }

  getPartidaMaterialAsFormGroup(index: number): FormGroup {
    return this.partidasMaterial.at(index) as FormGroup;
  }

  getPartidaHorasAsFormGroup(index: number): FormGroup {
    return this.partidasHoras.at(index) as FormGroup;
  }

  addPartidaMaterial(): void {
    const partida = this.fb.group({
      descripcion: ['', [Validators.required, Validators.maxLength(200)]],
      cantidad: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,3})?$/)]],
      unidad: ['PZA', Validators.required],
      precioUnitario: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    });
    this.partidasMaterial.push(partida);
    this.calcularTipoOrden();
  }

  addPartidaHoras(): void {
    const partida = this.fb.group({
      actividad: ['', [Validators.required, Validators.maxLength(200)]],
      persona: ['', [Validators.required, Validators.maxLength(100)]],
      horas: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
      tarifaHora: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    });
    this.partidasHoras.push(partida);
    this.calcularTipoOrden();
  }

  removePartidaMaterial(index: number): void {
    this.partidasMaterial.removeAt(index);
    this.calcularTipoOrden();
  }

  removePartidaHoras(index: number): void {
    this.partidasHoras.removeAt(index);
    this.calcularTipoOrden();
  }

  /**
   * Calcula el tipo de orden basado en las partidas:
   * - Solo material → COMPRA
   * - Solo horas → SERVICIO
   * - Ambas → MIXTA
   */
  calcularTipoOrden(): void {
    const tieneMaterial = this.partidasMaterial.length > 0;
    const tieneHoras = this.partidasHoras.length > 0;

    if (tieneMaterial && tieneHoras) {
      this.tipoOrdenCalculado = TipoOrden.MIXTA;
    } else if (tieneHoras) {
      this.tipoOrdenCalculado = TipoOrden.SERVICIO;
    } else if (tieneMaterial) {
      this.tipoOrdenCalculado = TipoOrden.COMPRA;
    } else {
      this.tipoOrdenCalculado = null;
    }
  }

  onCreateOrden(): void {
    if (this.ordenEnEdicion) {
      this.onGuardarEdicion();
      return;
    }

    if (this.ordenForm.invalid) {
      this.error = 'Por favor completa todos los campos requeridos';
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.error = 'Debe agregar al menos una partida (material u horas)';
      return;
    }

    if (!this.tipoOrdenCalculado) {
      this.error = 'No se pudo determinar el tipo de orden';
      return;
    }

    this.loading = true;
    this.error = '';
    this.success = '';

    // Calcular subtotal, iva y total
    const { subtotal, iva, total } = this.calcularTotales();

    const formData = { ...this.ordenForm.value };
    
    const ordenData = {
      ...formData,
      tipo: this.tipoOrdenCalculado,
      estatus: 'BORRADOR',
      subtotal: subtotal,
      iva: iva,
      total: total
    };

    this.ordenService.createOrden(ordenData).subscribe({
      next: (orden) => {
        this.success = `✓ Orden creada exitosamente. Folio: ${orden.folio}. Tipo: ${orden.tipo}`;
        this.ordenForm.reset({
          proveedor: '',
          fechaSolicitud: new Date().toISOString().split('T')[0],
          fechaRequerida: new Date().toISOString().split('T')[0],
          observaciones: ''
        });
        this.partidasMaterial.clear();
        this.partidasHoras.clear();
        this.tipoOrdenCalculado = null;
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

  /**
   * Carga una orden BORRADOR en el formulario para editarla
   */
  onEditar(orden: Orden): void {
    if (!orden.id || orden.estatus !== EstadusOrden.BORRADOR) return;

    this.error = '';
    this.success = '';
    this.ordenEnEdicion = orden;

    this.ordenForm.reset({
      proveedor: orden.proveedor ?? '',
      fechaSolicitud: this.toDateInput(orden.fechaSolicitud),
      fechaRequerida: this.toDateInput(orden.fechaRequerida),
      observaciones: orden.observaciones ?? ''
    });
    this.partidasMaterial.clear();
    this.partidasHoras.clear();

    const { materiales, horas } = this.extraerPartidas(orden);
    for (const p of materiales) {
      this.addPartidaMaterial();
      this.partidasMaterial.at(this.partidasMaterial.length - 1).patchValue({
        descripcion: p.descripcion ?? '',
        cantidad: p.cantidad != null ? String(p.cantidad) : '',
        unidad: p.unidad ?? 'PZA',
        precioUnitario: p.precioUnitario != null ? String(p.precioUnitario) : ''
      });
    }
    for (const p of horas) {
      this.addPartidaHoras();
      this.partidasHoras.at(this.partidasHoras.length - 1).patchValue({
        actividad: p.actividad ?? '',
        persona: p.persona ?? '',
        horas: p.horas != null ? String(p.horas) : '',
        tarifaHora: p.tarifaHora != null ? String(p.tarifaHora) : ''
      });
    }
    this.calcularTipoOrden();
    this.showForm = true;
    this.cdr.markForCheck();
  }

  /**
   * Valida y guarda los cambios de la orden en edición (PUT)
   */
  onGuardarEdicion(): void {
    const orden = this.ordenEnEdicion;
    if (!orden || !orden.id) return;

    if (this.ordenForm.invalid) {
      this.error = 'Por favor completa todos los campos requeridos';
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.error = 'Debe agregar al menos una partida (material u horas)';
      return;
    }

    if (!this.tipoOrdenCalculado) {
      this.error = 'No se pudo determinar el tipo de orden';
      return;
    }

    this.loading = true;
    this.error = '';
    this.success = '';

    const { subtotal, iva, total } = this.calcularTotales();
    const ordenData = {
      ...orden,
      ...this.ordenForm.value,
      tipo: this.tipoOrdenCalculado,
      estatus: EstadusOrden.BORRADOR,
      subtotal,
      iva,
      total
    };

    this.ordenService.actualizarOrden(orden.id, ordenData).subscribe({
      next: (actualizada) => {
        this.success = `✓ Orden ${actualizada?.folio ?? orden.folio} actualizada exitosamente.`;
        this.loading = false;
        this.resetFormulario();
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al actualizar la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  /**
   * Cancela la edición: limpia formulario y estado
   */
  onCancelarEdicion(): void {
    this.error = '';
    this.resetFormulario();
  }

  private resetFormulario(): void {
    this.ordenForm.reset({
      proveedor: '',
      fechaSolicitud: new Date().toISOString().split('T')[0],
      fechaRequerida: new Date().toISOString().split('T')[0],
      observaciones: ''
    });
    this.partidasMaterial.clear();
    this.partidasHoras.clear();
    this.tipoOrdenCalculado = null;
    this.ordenEnEdicion = null;
    this.showForm = false;
    this.cdr.markForCheck();
  }

  /**
   * Importe de una partida: a × b. Valores vacíos o inválidos cuentan como 0.
   */
  private calcularImporte(a: unknown, b: unknown): number {
    if (a === '' || a == null || b === '' || b == null) return 0;
    const resultado = Number(a) * Number(b);
    return Number.isFinite(resultado) ? resultado : 0;
  }

  /** Importe en vivo de la partida de material i (cantidad × precio unitario). */
  importeMaterial(index: number): number {
    const p = this.partidasMaterial.at(index)?.value ?? {};
    return this.calcularImporte(p.precioUnitario, p.cantidad);
  }

  /** Importe en vivo de la partida de horas i (horas × tarifa por hora). */
  importeHoras(index: number): number {
    const p = this.partidasHoras.at(index)?.value ?? {};
    return this.calcularImporte(p.tarifaHora, p.horas);
  }

  /** Totales del formulario: misma fuente que lo enviado al guardar. */
  get totales(): { subtotal: number; iva: number; total: number } {
    return this.calcularTotales();
  }

  private calcularTotales(): { subtotal: number; iva: number; total: number } {
    let subtotal = 0;
    for (let i = 0; i < this.partidasMaterial.length; i++) {
      subtotal += this.importeMaterial(i);
    }
    for (let i = 0; i < this.partidasHoras.length; i++) {
      subtotal += this.importeHoras(i);
    }
    const iva = subtotal * IVA_TASA;
    return { subtotal, iva, total: subtotal + iva };
  }

  /** Partidas de una orden del listado. */
  partidasMaterialDe(orden: Orden): PartidaMaterial[] {
    return this.extraerPartidas(orden).materiales;
  }

  partidasHorasDe(orden: Orden): PartidaHoras[] {
    return this.extraerPartidas(orden).horas;
  }

  /** Importe de partida del listado: usa el del backend si existe, si no lo calcula. */
  importeListadoMaterial(p: PartidaMaterial): number {
    return p.importe ?? this.calcularImporte(p.precioUnitario, p.cantidad);
  }

  importeListadoHoras(p: PartidaHoras): number {
    return p.importe ?? this.calcularImporte(p.tarifaHora, p.horas);
  }

  /** Subtotal de una orden del listado: el del backend si existe, si no la suma de importes. */
  subtotalListado(orden: Orden): number {
    if (orden.subtotal != null) return orden.subtotal;
    return this.partidasMaterialDe(orden).reduce((s, p) => s + this.importeListadoMaterial(p), 0)
      + this.partidasHorasDe(orden).reduce((s, p) => s + this.importeListadoHoras(p), 0);
  }

  /**
   * Obtiene partidas de material y horas, ya sea de los arreglos separados
   * (partidasMaterial/partidasHoras) o del arreglo combinado `partidas`.
   */
  private extraerPartidas(orden: Orden): { materiales: any[]; horas: any[] } {
    const o = orden as any;
    if (Array.isArray(o.partidasMaterial) || Array.isArray(o.partidasHoras)) {
      return { materiales: o.partidasMaterial ?? [], horas: o.partidasHoras ?? [] };
    }
    const partidas: any[] = Array.isArray(o.partidas) ? o.partidas : [];
    return {
      materiales: partidas.filter(p => 'descripcion' in p),
      horas: partidas.filter(p => 'actividad' in p)
    };
  }

  private toDateInput(fecha: Date | string | undefined): string {
    if (!fecha) return new Date().toISOString().split('T')[0];
    if (typeof fecha === 'string') return fecha.split('T')[0];
    return fecha.toISOString().split('T')[0];
  }

  /**
   * Envía una orden: BORRADOR → ENVIADA
   */
  onEnviar(orden: Orden): void {
    if (!orden.id) return;

    this.loading = true;
    this.error = '';
    this.success = '';

    this.ordenService.enviarOrden(orden.id).subscribe({
      next: () => {
        this.success = `✓ Orden ${orden.folio} enviada a autorización.`;
        this.loading = false;
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al enviar la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  /**
   * Corrige una orden rechazada: RECHAZADA → BORRADOR
   */
  onCorregir(orden: Orden): void {
    if (!orden.id) return;

    this.loading = true;
    this.error = '';
    this.success = '';

    // Crear copia con estatus BORRADOR
    const ordenCorregida = { ...orden, estatus: EstadusOrden.BORRADOR, motivoRechazo: undefined };

    this.ordenService.corregirOrden(orden.id, ordenCorregida).subscribe({
      next: () => {
        this.success = `✓ Orden ${orden.folio} volvió a BORRADOR. Puedes editarla nuevamente.`;
        this.loading = false;
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading = false;
        this.error = 'Error al corregir la orden. Intenta de nuevo.';
        console.error('Error:', err);
      }
    });
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
