import { Component, OnInit, ChangeDetectorRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray, AbstractControl } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { Orden, TipoOrden, Unidad, EstadusOrden } from '../../models';
import { calcularImporte, extraerPartidas } from '../../utils/importes';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';
import {
  fechaLocalISO,
  fechaNoFutura,
  fechaRequeridaNoAnterior,
  mensajeBackend,
  mensajeError,
  numeroDecimal,
  rangoPositivo,
  MENSAJE_FECHA_REQUERIDA_ANTERIOR,
  MENSAJE_SIN_PARTIDAS
} from '../../utils/validaciones';

const MAX_IMPORTE = 999999.99;
const MAX_CANTIDAD = 999999.999;
const MAX_HORAS = 160;

const IVA_TASA = 0.16;

@Component({
  selector: 'app-panel-comprador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenPartidasComponent],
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
  readonly mensajeSinPartidas = MENSAJE_SIN_PARTIDAS;

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private ordenService: OrdenService,
    private router: Router,
    private cdr: ChangeDetectorRef
  ) {
    this.ordenForm = this.fb.group({
      proveedor: ['', [Validators.required, Validators.maxLength(150)]],
      fechaSolicitud: [fechaLocalISO(), [Validators.required, fechaNoFutura]],
      fechaRequerida: [fechaLocalISO(), Validators.required],
      observaciones: ['', Validators.maxLength(500)],
      partidasMaterial: this.fb.array([]),
      partidasHoras: this.fb.array([])
    }, { validators: fechaRequeridaNoAnterior });
  }

  /** Mensaje de validación de un control (solo cuando fue tocado). */
  errorCampo(control: AbstractControl | null): string | null {
    return mensajeError(control);
  }

  /** Fecha Requerida: su propio error o el cruzado con Fecha de Solicitud (al tocar cualquiera). */
  errorFechaRequerida(): string | null {
    const propio = mensajeError(this.ordenForm.get('fechaRequerida'));
    if (propio) return propio;
    const tocada = this.ordenForm.get('fechaSolicitud')!.touched || this.ordenForm.get('fechaRequerida')!.touched;
    return tocada && this.ordenForm.hasError('fechaRequeridaAnterior') ? MENSAJE_FECHA_REQUERIDA_ANTERIOR : null;
  }

  /** Aviso "sin partidas" una vez que el formulario fue tocado o editado. */
  get mostrarErrorPartidas(): boolean {
    const total = this.partidasMaterial.length + this.partidasHoras.length;
    return total === 0 && (this.ordenForm.touched || this.ordenForm.dirty);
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
      cantidad: ['', [Validators.required, numeroDecimal(3), rangoPositivo(MAX_CANTIDAD)]],
      unidad: ['PZA', Validators.required],
      precioUnitario: ['', [Validators.required, numeroDecimal(2), rangoPositivo(MAX_IMPORTE)]]
    });
    this.partidasMaterial.push(partida);
    this.calcularTipoOrden();
  }

  addPartidaHoras(): void {
    const partida = this.fb.group({
      actividad: ['', [Validators.required, Validators.maxLength(200)]],
      persona: ['', [Validators.required, Validators.maxLength(100)]],
      horas: ['', [Validators.required, numeroDecimal(2), rangoPositivo(MAX_HORAS, 'maxHoras')]],
      tarifaHora: ['', [Validators.required, numeroDecimal(2), rangoPositivo(MAX_IMPORTE)]]
    });
    this.partidasHoras.push(partida);
    this.calcularTipoOrden();
  }

  removePartidaMaterial(index: number): void {
    this.partidasMaterial.removeAt(index);
    this.partidasMaterial.markAsTouched();
    this.calcularTipoOrden();
  }

  removePartidaHoras(index: number): void {
    this.partidasHoras.removeAt(index);
    this.partidasHoras.markAsTouched();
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
          fechaSolicitud: fechaLocalISO(),
          fechaRequerida: fechaLocalISO(),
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
        this.error = mensajeBackend(err, 'Error al crear la orden. Intenta de nuevo.');
        this.cdr.markForCheck();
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

    const { materiales, horas } = extraerPartidas(orden);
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
        this.error = mensajeBackend(err, 'Error al actualizar la orden. Intenta de nuevo.');
        this.cdr.markForCheck();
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
      fechaSolicitud: fechaLocalISO(),
      fechaRequerida: fechaLocalISO(),
      observaciones: ''
    });
    this.partidasMaterial.clear();
    this.partidasHoras.clear();
    this.tipoOrdenCalculado = null;
    this.ordenEnEdicion = null;
    this.showForm = false;
    this.cdr.markForCheck();
  }

  /** Importe en vivo de la partida de material i (cantidad × precio unitario). */
  importeMaterial(index: number): number {
    const p = this.partidasMaterial.at(index)?.value ?? {};
    return calcularImporte(p.precioUnitario, p.cantidad);
  }

  /** Importe en vivo de la partida de horas i (horas × tarifa por hora). */
  importeHoras(index: number): number {
    const p = this.partidasHoras.at(index)?.value ?? {};
    return calcularImporte(p.tarifaHora, p.horas);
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

  private toDateInput(fecha: Date | string | undefined): string {
    if (!fecha) return fechaLocalISO();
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
