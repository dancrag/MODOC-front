import { Component, ElementRef, OnInit, computed, effect, inject, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { ReactiveFormsModule, FormBuilder, FormGroup, Validators, FormArray } from '@angular/forms';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { Subscription } from 'rxjs';
import { Avatar, AVATAR_IMAGES, AVATAR_LABELS, FiltrosOrden, Orden, Pagina, TipoOrden, Unidad, EstadusOrden } from '../../models';
import { calcularImporte, extraerPartidas } from '../../utils/importes';
import { fechaLocalISO } from '../../utils/fechas';
import { SoloDecimalDirective } from '../../directives/solo-decimal.directive';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';
import { FiltrosOrdenesComponent } from '../filtros-ordenes/filtros-ordenes.component';
import { PaginadorComponent } from '../paginador/paginador.component';
import { DESCARGAR_ARCHIVO } from '../../utils/descarga';

const IVA_TASA = 0.16;

@Component({
  selector: 'app-panel-comprador',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule, OrdenPartidasComponent, SoloDecimalDirective, FiltrosOrdenesComponent, PaginadorComponent],
  templateUrl: './panel-comprador.component.html',
  styleUrls: ['./panel-comprador.component.css']
})
export class PanelCompradorComponent implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly ordenService = inject(OrdenService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);
  private readonly descargarArchivo = inject(DESCARGAR_ARCHIVO);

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
  /** Fuente de verdad de la visibilidad del modal del formulario. */
  readonly showForm = signal(false);
  readonly ordenEnEdicion = signal<Orden | null>(null);
  /** Barra de confirmación "Hay cambios sin guardar" dentro del modal. */
  readonly confirmarDescarte = signal(false);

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

  private readonly ordenDialog = viewChild<ElementRef<HTMLDialogElement>>('ordenDialog');
  /** Partidas agregadas/eliminadas desde que se abrió el modal (FormArray no marca dirty). */
  private partidasModificadas = false;

  constructor() {
    // Sincroniza el <dialog> nativo con el signal showForm.
    effect(() => {
      const dialog = this.ordenDialog()?.nativeElement;
      if (!dialog) return;
      if (this.showForm()) {
        if (!dialog.open) dialog.showModal();
      } else if (dialog.open) {
        dialog.close();
      }
    });
  }

  readonly unidades = Object.values(Unidad);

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
    this.partidasModificadas = true;
  }

  addPartidaHoras(): void {
    const partida = this.fb.group({
      actividad: ['', [Validators.required, Validators.maxLength(200)]],
      persona: ['', [Validators.required, Validators.maxLength(100)]],
      horas: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]],
      tarifaHora: ['', [Validators.required, Validators.pattern(/^\d+(\.\d{1,2})?$/)]]
    });
    this.partidasHoras.push(partida);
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
  abrirNuevaOrden(): void {
    this.resetFormulario();
    this.showForm.set(true);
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
    if (this.showForm()) {
      this.resetFormulario();
    }
  }

  onCreateOrden(): void {
    if (this.ordenEnEdicion()) {
      this.onGuardarEdicion();
      return;
    }

    if (this.ordenForm.invalid) {
      this.notifications.error('Por favor completa todos los campos requeridos');
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.notifications.error('Debe agregar al menos una partida (material u horas)');
      return;
    }

    const tipo = this.tipoOrdenCalculado();
    if (!tipo) {
      this.notifications.error('No se pudo determinar el tipo de orden');
      return;
    }

    this.loading.set(true);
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
        this.resetFormulario();
        this.loading.set(false);
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al crear la orden', err);
      }
    });
  }

  /**
   * Carga una orden BORRADOR en el formulario para editarla
   */
  onEditar(orden: Orden): void {
    if (!orden.id || orden.estatus !== EstadusOrden.BORRADOR) return;
    this.abrirEnFormulario(orden);
  }

  /** True cuando el modal edita una orden RECHAZADA (se guarda con /corregir). */
  readonly enCorreccion = computed(() => this.ordenEnEdicion()?.estatus === EstadusOrden.RECHAZADA);

  /** Precarga la orden en el formulario y abre el modal. */
  private abrirEnFormulario(orden: Orden): void {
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
    // Cargar la orden no cuenta como cambio sin guardar.
    this.ordenForm.markAsPristine();
    this.partidasModificadas = false;
    this.confirmarDescarte.set(false);
    this.showForm.set(true);
  }

  /**
   * Valida y guarda los cambios de la orden en edición (PUT)
   */
  onGuardarEdicion(): void {
    const orden = this.ordenEnEdicion();
    if (!orden || !orden.id) return;

    if (this.ordenForm.invalid) {
      this.notifications.error('Por favor completa todos los campos requeridos');
      return;
    }

    const totalPartidas = this.partidasMaterial.length + this.partidasHoras.length;
    if (totalPartidas === 0) {
      this.notifications.error('Debe agregar al menos una partida (material u horas)');
      return;
    }

    const tipo = this.tipoOrdenCalculado();
    if (!tipo) {
      this.notifications.error('No se pudo determinar el tipo de orden');
      return;
    }

    this.loading.set(true);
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

    if (this.enCorreccion()) {
      this.guardarCorreccion(orden.id, ordenData, orden.folio);
      return;
    }

    this.ordenService.actualizarOrden(orden.id, ordenData).subscribe({
      next: (actualizada) => {
        this.success.set(`✓ Orden ${actualizada?.folio ?? orden.folio} actualizada exitosamente.`);
        this.loading.set(false);
        this.resetFormulario();
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al actualizar la orden', err);
      }
    });
  }

  /**
   * Cancela la edición: limpia formulario y estado
   */
  onCancelarEdicion(): void {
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
    this.partidasModificadas = false;
    this.confirmarDescarte.set(false);
    this.ordenEnEdicion.set(null);
    this.showForm.set(false);
  }

  private toDateInput(fecha: Date | string | undefined): string {
    if (!fecha) return fechaLocalISO();
    // Las fechas del backend ya vienen como YYYY-MM-DD: sin conversión de zona.
    if (typeof fecha === 'string') return fecha.split('T')[0];
    return fechaLocalISO(fecha);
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
    this.abrirEnFormulario(orden);
  }

  /** Envía los datos corregidos (PUT /corregir): el backend la pasa a BORRADOR. */
  private guardarCorreccion(id: number, ordenData: Orden, folio?: string): void {
    this.ordenService.corregirOrden(id, ordenData).subscribe({
      next: (corregida) => {
        this.success.set(`✓ Orden ${corregida?.folio ?? folio} corregida. Volvió a BORRADOR.`);
        this.loading.set(false);
        this.resetFormulario();
        this.loadOrdenes();
      },
      error: (err) => {
        this.loading.set(false);
        this.notifications.errorHttp('Error al corregir la orden', err);
      }
    });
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
