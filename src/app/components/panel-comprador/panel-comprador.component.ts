import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { Orden, TipoOrden, Unidad, EstadusOrden } from '../../models';
import { calcularImporte, extraerPartidas } from '../../utils/importes';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';

const IVA_TASA = 0.16;

@Component({
  selector: 'app-panel-comprador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenPartidasComponent],
  templateUrl: './panel-comprador.component.html',
  styleUrls: ['./panel-comprador.component.css']
})
export class PanelCompradorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);

  readonly currentUser = this.authService.currentUser;

  /** Todas las órdenes del comprador; las listas visibles se derivan con computed. */
  private readonly todasLasOrdenes = signal<Orden[]>([]);
  readonly ordenes = computed(() => this.todasLasOrdenes().filter(o => o.estatus !== 'RECHAZADA'));
  readonly ordenesRechazadas = computed(() => this.todasLasOrdenes().filter(o => o.estatus === 'RECHAZADA'));

  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');
  readonly showForm = signal(false);
  readonly ordenEnEdicion = signal<Orden | null>(null);

  readonly unidades = Object.values(Unidad);

  readonly ordenForm: FormGroup = this.fb.group({
    proveedor: ['', [Validators.required, Validators.maxLength(150)]],
    fechaSolicitud: [new Date().toISOString().split('T')[0], Validators.required],
    fechaRequerida: [new Date().toISOString().split('T')[0], Validators.required],
    observaciones: ['', Validators.maxLength(500)],
    partidasMaterial: this.fb.array([]),
    partidasHoras: this.fb.array([])
  });

  /** Valor del formulario como signal: fuente de tipo, importes y totales en vivo. */
  private readonly formValue = toSignal(this.ordenForm.valueChanges, { initialValue: this.ordenForm.value });

  /**
   * Tipo de orden según las partidas:
   * - Solo material → COMPRA
   * - Solo horas → SERVICIO
   * - Ambas → MIXTA
   */
  readonly tipoOrdenCalculado = computed<TipoOrden | null>(() => {
    const { partidasMaterial = [], partidasHoras = [] } = this.formValue();
    const tieneMaterial = partidasMaterial.length > 0;
    const tieneHoras = partidasHoras.length > 0;
    if (tieneMaterial && tieneHoras) return TipoOrden.MIXTA;
    if (tieneHoras) return TipoOrden.SERVICIO;
    if (tieneMaterial) return TipoOrden.COMPRA;
    return null;
  });

  /** Importe en vivo de cada partida de material (cantidad × precio unitario). */
  readonly importesMaterial = computed<number[]>(() =>
    (this.formValue().partidasMaterial ?? []).map((p: any) => calcularImporte(p?.precioUnitario, p?.cantidad))
  );

  /** Importe en vivo de cada partida de horas (horas × tarifa por hora). */
  readonly importesHoras = computed<number[]>(() =>
    (this.formValue().partidasHoras ?? []).map((p: any) => calcularImporte(p?.tarifaHora, p?.horas))
  );

  /** Totales del formulario: misma fuente que lo enviado al guardar. */
  readonly totales = computed(() => {
    const subtotal = [...this.importesMaterial(), ...this.importesHoras()].reduce((s, i) => s + i, 0);
    const iva = subtotal * IVA_TASA;
    return { subtotal, iva, total: subtotal + iva };
  });


  ngOnInit(): void {
    console.log('🔍 Panel Comprador - Inicializando...');
    console.log('👤 Usuario actual:', this.currentUser());
    if (!this.currentUser()) {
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
        this.todasLasOrdenes.set(ordenes);
      },
      error: (err) => {
        console.error('❌ Error cargando órdenes:', err);
        this.todasLasOrdenes.set([]);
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
  }

  addPartidaHoras(): void {
    const partida = this.fb.group({
      actividad: ['', [Validators.required, Validators.maxLength(200)]],
      persona: ['', [Validators.required, Validators.maxLength(100)]],
      horas: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
      tarifaHora: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    });
    this.partidasHoras.push(partida);
  }

  removePartidaMaterial(index: number): void {
    this.partidasMaterial.removeAt(index);
  }

  removePartidaHoras(index: number): void {
    this.partidasHoras.removeAt(index);
  }

  onCreateOrden(): void {
    if (this.ordenEnEdicion()) {
      this.onGuardarEdicion();
      return;
    }

    if (this.ordenForm.invalid) {
      this.error.set('Por favor completa todos los campos requeridos');
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.error.set('Debe agregar al menos una partida (material u horas)');
      return;
    }

    const tipo = this.tipoOrdenCalculado();
    if (!tipo) {
      this.error.set('No se pudo determinar el tipo de orden');
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    // Calcular subtotal, iva y total
    const { subtotal, iva, total } = this.totales();

    const formData = { ...this.ordenForm.value };
    
    const ordenData = {
      ...formData,
      tipo,
      estatus: 'BORRADOR',
      subtotal: subtotal,
      iva: iva,
      total: total
    };

    this.ordenService.createOrden(ordenData).subscribe({
      next: (orden) => {
        this.success.set(`✓ Orden creada exitosamente. Folio: ${orden.folio}. Tipo: ${orden.tipo}`);
        this.ordenForm.reset({
          proveedor: '',
          fechaSolicitud: new Date().toISOString().split('T')[0],
          fechaRequerida: new Date().toISOString().split('T')[0],
          observaciones: ''
        });
        this.partidasMaterial.clear();
        this.partidasHoras.clear();
        this.showForm.set(false);
        this.loading.set(false);
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set('Error al crear la orden. Intenta de nuevo.');
        console.error('Error:', err);
      }
    });
  }

  /**
   * Carga una orden BORRADOR en el formulario para editarla
   */
  onEditar(orden: Orden): void {
    if (!orden.id || orden.estatus !== EstadusOrden.BORRADOR) return;

    this.error.set('');
    this.success.set('');
    this.ordenEnEdicion.set(orden);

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
    this.showForm.set(true);
  }

  /**
   * Valida y guarda los cambios de la orden en edición (PUT)
   */
  onGuardarEdicion(): void {
    const orden = this.ordenEnEdicion();
    if (!orden || !orden.id) return;

    if (this.ordenForm.invalid) {
      this.error.set('Por favor completa todos los campos requeridos');
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.error.set('Debe agregar al menos una partida (material u horas)');
      return;
    }

    const tipo = this.tipoOrdenCalculado();
    if (!tipo) {
      this.error.set('No se pudo determinar el tipo de orden');
      return;
    }

    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    const { subtotal, iva, total } = this.totales();
    const ordenData = {
      ...orden,
      ...this.ordenForm.value,
      tipo,
      estatus: EstadusOrden.BORRADOR,
      subtotal,
      iva,
      total
    };

    this.ordenService.actualizarOrden(orden.id, ordenData).subscribe({
      next: (actualizada) => {
        this.success.set(`✓ Orden ${actualizada?.folio ?? orden.folio} actualizada exitosamente.`);
        this.loading.set(false);
        this.resetFormulario();
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set('Error al actualizar la orden. Intenta de nuevo.');
        console.error('Error:', err);
      }
    });
  }

  /**
   * Cancela la edición: limpia formulario y estado
   */
  onCancelarEdicion(): void {
    this.error.set('');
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
    this.ordenEnEdicion.set(null);
    this.showForm.set(false);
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

    this.loading.set(true);
    this.error.set('');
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
        this.error.set('Error al enviar la orden. Intenta de nuevo.');
        console.error('Error:', err);
      }
    });
  }

  /**
   * Corrige una orden rechazada: RECHAZADA → BORRADOR
   */
  onCorregir(orden: Orden): void {
    if (!orden.id) return;

    this.loading.set(true);
    this.error.set('');
    this.success.set('');

    // Crear copia con estatus BORRADOR
    const ordenCorregida = { ...orden, estatus: EstadusOrden.BORRADOR, motivoRechazo: undefined };

    this.ordenService.corregirOrden(orden.id, ordenCorregida).subscribe({
      next: () => {
        this.success.set(`✓ Orden ${orden.folio} volvió a BORRADOR. Puedes editarla nuevamente.`);
        this.loading.set(false);
        setTimeout(() => {
          this.loadOrdenes();
        }, 1000);
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set('Error al corregir la orden. Intenta de nuevo.');
        console.error('Error:', err);
      }
    });
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
