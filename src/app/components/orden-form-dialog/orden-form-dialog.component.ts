import { Component, ElementRef, computed, effect, inject, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { Observable } from 'rxjs';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { EstadusOrden, Orden, TipoOrden } from '../../models';
import { calcularImporte, calcularTotales, extraerPartidas, tipoOrdenDesdePartidas } from '../../utils/importes';
import { fechaLocalISO, toDateInput } from '../../utils/fechas';
import { SoloDecimalDirective } from '../../directives/solo-decimal.directive';
import { MotivoRechazoComponent } from '../motivo-rechazo/motivo-rechazo.component';

/**
 * Modal (<dialog> nativo) para crear una orden, editar un BORRADOR o corregir una RECHAZADA.
 * Emite `guardando` al iniciar el guardado y `guardada` con el mensaje de éxito.
 */
@Component({
  selector: 'app-orden-form-dialog',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, SoloDecimalDirective, MotivoRechazoComponent],
  templateUrl: './orden-form-dialog.component.html',
  styleUrls: ['./orden-form-dialog.component.css']
})
export class OrdenFormDialogComponent {
  private readonly fb = inject(FormBuilder);
  private readonly ordenService = inject(OrdenService);
  private readonly notifications = inject(NotificationService);

  /** Se emite al iniciar un guardado válido (antes de la petición). */
  readonly guardando = output<void>();
  /** Se emite con el mensaje de éxito tras guardar; el modal ya está cerrado. */
  readonly guardada = output<string>();

  /** Fuente de verdad de la visibilidad del modal. */
  readonly abierto = signal(false);
  readonly loading = signal(false);
  readonly ordenEnEdicion = signal<Orden | null>(null);
  /** Barra de confirmación "Hay cambios sin guardar" dentro del modal. */
  readonly confirmarDescarte = signal(false);
  /** True cuando el modal edita una orden RECHAZADA (se guarda con /corregir). */
  readonly enCorreccion = computed(() => this.ordenEnEdicion()?.estatus === EstadusOrden.RECHAZADA);

  private readonly ordenDialog = viewChild<ElementRef<HTMLDialogElement>>('ordenDialog');
  /** Partidas agregadas/eliminadas desde que se abrió el modal (FormArray no marca dirty). */
  private partidasModificadas = false;

  readonly ordenForm: FormGroup = this.fb.group({
    proveedor: ['', [Validators.required, Validators.maxLength(150)]],
    fechaSolicitud: [fechaLocalISO(), Validators.required],
    fechaRequerida: [fechaLocalISO(), Validators.required],
    observaciones: ['', Validators.maxLength(500)],
    partidasMaterial: this.fb.array([]),
    partidasHoras: this.fb.array([])
  });

  /** Valor del formulario como signal: fuente de tipo, importes y totales en vivo. */
  private readonly formValue = toSignal(this.ordenForm.valueChanges, { initialValue: this.ordenForm.value });

  readonly tipoOrdenCalculado = computed<TipoOrden | null>(() => {
    const { partidasMaterial = [], partidasHoras = [] } = this.formValue();
    return tipoOrdenDesdePartidas(partidasMaterial.length, partidasHoras.length);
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
  readonly totales = computed(() => calcularTotales([...this.importesMaterial(), ...this.importesHoras()]));

  constructor() {
    // Sincroniza el <dialog> nativo con el signal abierto.
    effect(() => {
      const dialog = this.ordenDialog()?.nativeElement;
      if (!dialog) return;
      if (this.abierto()) {
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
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
    this.partidasMaterial.push(this.fb.group({
      descripcion: ['', [Validators.required, Validators.maxLength(200)]],
      cantidad: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,3})?$/)]],
      unidad: ['PZA', Validators.required],
      precioUnitario: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    }));
    this.partidasModificadas = true;
  }

  addPartidaHoras(): void {
    this.partidasHoras.push(this.fb.group({
      actividad: ['', [Validators.required, Validators.maxLength(200)]],
      persona: ['', [Validators.required, Validators.maxLength(100)]],
      horas: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
      tarifaHora: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    }));
    this.partidasModificadas = true;
  }

  removePartidaMaterial(index: number): void {
    this.partidasMaterial.removeAt(index);
    this.partidasModificadas = true;
  }

  removePartidaHoras(index: number): void {
    this.partidasHoras.removeAt(index);
    this.partidasModificadas = true;
  }

  /** Abre el modal con una orden nueva y vacía. */
  abrirNueva(): void {
    this.resetFormulario();
    this.abierto.set(true);
  }

  /** Abre el modal precargado: BORRADOR → edición; RECHAZADA → corrección (con su motivo). */
  abrir(orden: Orden): void {
    this.ordenEnEdicion.set(orden);
    this.ordenForm.reset({
      proveedor: orden.proveedor ?? '',
      fechaSolicitud: toDateInput(orden.fechaSolicitud),
      fechaRequerida: toDateInput(orden.fechaRequerida),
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
    // Cargar la orden no cuenta como cambio sin guardar.
    this.ordenForm.markAsPristine();
    this.partidasModificadas = false;
    this.confirmarDescarte.set(false);
    this.abierto.set(true);
  }

  private tieneCambiosSinGuardar(): boolean {
    return this.ordenForm.dirty || this.partidasModificadas;
  }

  /** ✕, Cancelar, Esc y clic en el backdrop: pide confirmación si hay cambios. */
  solicitarCierre(): void {
    if (this.loading()) return;
    if (this.tieneCambiosSinGuardar()) {
      this.confirmarDescarte.set(true);
      return;
    }
    this.resetFormulario();
  }

  seguirEditando(): void {
    this.confirmarDescarte.set(false);
  }

  descartarCambios(): void {
    this.resetFormulario();
  }

  /** Esc: el navegador cerraría el dialog; se previene y pasa por la misma lógica. */
  onDialogCancel(event: Event): void {
    event.preventDefault();
    this.solicitarCierre();
  }

  /** Un clic cuyo target es el propio <dialog> cae en el backdrop. */
  onDialogClick(event: MouseEvent): void {
    if (event.target === this.ordenDialog()?.nativeElement) {
      this.solicitarCierre();
    }
  }

  /** Si el navegador cierra el dialog por su cuenta, se sincroniza el estado. */
  onDialogClose(): void {
    if (this.abierto()) {
      this.resetFormulario();
    }
  }

  /** Submit: crea, actualiza (BORRADOR) o corrige (RECHAZADA) según la orden en edición. */
  onGuardar(): void {
    const orden = this.ordenEnEdicion();
    if (orden && !orden.id) return;

    const ordenData = this.construirOrdenValida(orden);
    if (!ordenData) return;

    this.loading.set(true);
    this.guardando.emit();

    if (!orden) {
      this.enviar(this.ordenService.createOrden(ordenData), 'Error al crear la orden',
        creada => `✓ Orden creada exitosamente. Folio: ${creada.folio}. Tipo: ${creada.tipo}`);
    } else if (this.enCorreccion()) {
      this.enviar(this.ordenService.corregirOrden(orden.id!, ordenData), 'Error al corregir la orden',
        corregida => `✓ Orden ${corregida?.folio ?? orden.folio} corregida. Volvió a BORRADOR.`);
    } else {
      this.enviar(this.ordenService.actualizarOrden(orden.id!, ordenData), 'Error al actualizar la orden',
        actualizada => `✓ Orden ${actualizada?.folio ?? orden.folio} actualizada exitosamente.`);
    }
  }

  /** Valida el formulario (con toast si falla) y arma el payload común a crear/editar/corregir. */
  private construirOrdenValida(base: Orden | null): Orden | null {
    if (this.ordenForm.invalid) {
      this.notifications.error('Por favor completa todos los campos requeridos');
      return null;
    }
    if (this.partidasMaterial.length + this.partidasHoras.length === 0) {
      this.notifications.error('Debe agregar al menos una partida (material u horas)');
      return null;
    }
    const tipo = this.tipoOrdenCalculado();
    if (!tipo) {
      this.notifications.error('No se pudo determinar el tipo de orden');
      return null;
    }
    const { subtotal, iva, total } = this.totales();
    return {
      ...(base ?? {}),
      ...this.ordenForm.value,
      tipo,
      estatus: EstadusOrden.BORRADOR,
      subtotal,
      iva,
      total
    };
  }

  /** Éxito: cierra, resetea y emite el mensaje. Error: toast y el modal sigue abierto. */
  private enviar(peticion: Observable<Orden>, tituloError: string, mensaje: (o: Orden) => string): void {
    peticion.subscribe({
      next: (orden) => {
        const texto = mensaje(orden);
        this.loading.set(false);
        this.resetFormulario();
        this.guardada.emit(texto);
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp(tituloError, err);
      }
    });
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
    this.partidasModificadas = false;
    this.confirmarDescarte.set(false);
    this.ordenEnEdicion.set(null);
    this.abierto.set(false);
  }
}
