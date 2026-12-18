import { TestBed, ComponentFixture } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { OrdenFormDialogComponent } from './orden-form-dialog.component';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';

// jsdom no implementa showModal/close de <dialog>: polyfill mínimo para las pruebas.
function polyfillDialog(): void {
  const proto = HTMLDialogElement.prototype as any;
  if (!Object.getOwnPropertyDescriptor(proto, 'open')) {
    Object.defineProperty(proto, 'open', {
      configurable: true,
      get(this: HTMLDialogElement) { return this.hasAttribute('open'); },
      set(this: HTMLDialogElement, v: boolean) { v ? this.setAttribute('open', '') : this.removeAttribute('open'); }
    });
  }
  if (typeof proto.showModal !== 'function') {
    proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
  }
  if (typeof proto.close !== 'function') {
    proto.close = function (this: HTMLDialogElement) {
      if (!this.hasAttribute('open')) return;
      this.removeAttribute('open');
      this.dispatchEvent(new Event('close'));
    };
  }
}
polyfillDialog();

describe('OrdenFormDialogComponent', () => {
  let fixture: ComponentFixture<OrdenFormDialogComponent>;
  let dlg: OrdenFormDialogComponent;
  let el: HTMLElement;
  let notifications: NotificationService;
  let guardadas: string[];
  let guardando: number;

  const ordenService = {
    createOrden: vi.fn(),
    actualizarOrden: vi.fn(),
    corregirOrden: vi.fn()
  };

  const borrador = (): any => ({
    id: 7, folio: 'OC-2025-0007', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
    fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20', observaciones: 'Urgente',
    partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5 }],
    partidasHoras: [], subtotal: 21, iva: 3.36, total: 24.36
  });
  const rechazada = (): any => ({
    ...borrador(), id: 9, folio: 'OC-2025-0009', estatus: 'RECHAZADA', motivoRechazo: 'Precio muy alto'
  });

  beforeEach(async () => {
    ordenService.createOrden.mockReset();
    ordenService.actualizarOrden.mockReset();
    ordenService.corregirOrden.mockReset();
    await TestBed.configureTestingModule({
      imports: [OrdenFormDialogComponent],
      providers: [{ provide: OrdenService, useValue: ordenService }]
    }).compileComponents();
    fixture = TestBed.createComponent(OrdenFormDialogComponent);
    dlg = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    notifications = TestBed.inject(NotificationService);
    guardadas = [];
    guardando = 0;
    dlg.guardada.subscribe(m => guardadas.push(m));
    dlg.guardando.subscribe(() => guardando++);
    fixture.detectChanges();
  });

  function render(): void {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }
  const dialog = () => el.querySelector('dialog.orden-dialog') as HTMLDialogElement;
  const abierto = () => dialog().hasAttribute('open');
  const titulo = () => dialog().querySelector('h2')?.textContent?.trim();
  const submit = () => dialog().querySelector('button[type="submit"]') as HTMLButtonElement;

  function addMaterial(cantidad: string, precioUnitario: string): void {
    dlg.addPartidaMaterial();
    dlg.partidasMaterial.at(dlg.partidasMaterial.length - 1).patchValue({
      descripcion: 'Tornillo', cantidad, unidad: 'PZA', precioUnitario
    });
  }

  it('inicia cerrado; abrirNueva() abre vacío con título "Nueva Orden" y "✓ Crear Orden"', () => {
    expect(abierto()).toBe(false);
    dlg.abrirNueva();
    render();
    expect(abierto()).toBe(true);
    expect(dlg.abierto()).toBe(true);
    expect(titulo()).toBe('Nueva Orden');
    expect(dlg.ordenForm.value.proveedor).toBe('');
    expect(dlg.partidasMaterial.length).toBe(0);
    expect(submit().textContent?.trim()).toBe('✓ Crear Orden');
  });

  it('abrir(BORRADOR) precarga la orden con título "Editar Orden", sin motivo y sin cambios pendientes', () => {
    dlg.abrir(borrador());
    render();
    expect(abierto()).toBe(true);
    expect(titulo()).toBe('Editar Orden');
    expect(dlg.ordenForm.value).toEqual(expect.objectContaining({
      proveedor: 'ACME', fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20', observaciones: 'Urgente'
    }));
    expect(dlg.partidasMaterial.at(0).value).toEqual({ descripcion: 'Tornillo', cantidad: '2', unidad: 'PZA', precioUnitario: '10.5' });
    expect(dlg.ordenForm.dirty).toBe(false);
    expect(dialog().querySelector('.motivo-rechazo-modal')).toBeNull();
    expect(submit().textContent?.trim()).toBe('✓ Guardar Cambios');
    dlg.solicitarCierre();
    expect(dlg.confirmarDescarte()).toBe(false);
    expect(dlg.abierto()).toBe(false);
  });

  it('abrir(RECHAZADA) titula "Corregir Orden" y muestra el motivo de solo lectura', () => {
    dlg.abrir(rechazada());
    render();
    expect(titulo()).toBe('Corregir Orden');
    expect(dlg.enCorreccion()).toBe(true);
    expect(dialog().querySelector('.motivo-rechazo-modal .motivo-texto')?.textContent?.trim()).toBe('Precio muy alto');
  });

  it('tipo, importes y totales derivados de las partidas (IVA 16%)', () => {
    expect(dlg.tipoOrdenCalculado()).toBeNull();
    addMaterial('2', '10.50');
    expect(dlg.tipoOrdenCalculado()).toBe('COMPRA');
    dlg.addPartidaHoras();
    dlg.partidasHoras.at(0).patchValue({ actividad: 'Instalación', persona: 'Juan', horas: '3', tarifaHora: '100' });
    expect(dlg.tipoOrdenCalculado()).toBe('MIXTA');
    expect(dlg.importesMaterial()).toEqual([21]);
    expect(dlg.importesHoras()).toEqual([300]);
    expect(dlg.totales()).toEqual({ subtotal: 321, iva: 321 * 0.16, total: 321 + 321 * 0.16 });
  });

  it('crear: envía el payload a createOrden, cierra, emite guardando y guardada con el mensaje', () => {
    ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2025-0001', tipo: 'COMPRA' }));
    dlg.abrirNueva();
    dlg.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial('2', '10.50');
    dlg.onGuardar();
    expect(ordenService.createOrden).toHaveBeenCalledWith(expect.objectContaining({
      proveedor: 'ACME', tipo: 'COMPRA', estatus: 'BORRADOR', subtotal: 21, iva: 21 * 0.16, total: 21 + 21 * 0.16
    }));
    expect(guardando).toBe(1);
    expect(guardadas).toEqual(['✓ Orden creada exitosamente. Folio: OC-2025-0001. Tipo: COMPRA']);
    expect(dlg.abierto()).toBe(false);
    expect(dlg.loading()).toBe(false);
    expect(dlg.partidasMaterial.length).toBe(0);
  });

  it('editar BORRADOR: actualizarOrden con la orden + formulario; emite "actualizada exitosamente"', () => {
    ordenService.actualizarOrden.mockReturnValue(of({ folio: 'OC-2025-0007' }));
    dlg.abrir(borrador());
    dlg.onGuardar();
    expect(ordenService.createOrden).not.toHaveBeenCalled();
    expect(ordenService.corregirOrden).not.toHaveBeenCalled();
    expect(ordenService.actualizarOrden).toHaveBeenCalledWith(7, expect.objectContaining({
      id: 7, folio: 'OC-2025-0007', proveedor: 'ACME', tipo: 'COMPRA', estatus: 'BORRADOR',
      subtotal: 21, iva: 21 * 0.16, total: 21 + 21 * 0.16
    }));
    expect(guardadas).toEqual(['✓ Orden OC-2025-0007 actualizada exitosamente.']);
    expect(dlg.ordenEnEdicion()).toBeNull();
  });

  it('corregir RECHAZADA: corregirOrden con los datos editados; emite "corregida. Volvió a BORRADOR."', () => {
    ordenService.corregirOrden.mockReturnValue(of({ folio: 'OC-2025-0009', estatus: 'BORRADOR' }));
    dlg.abrir(rechazada());
    dlg.ordenForm.patchValue({ proveedor: 'ACME Corregido' });
    dlg.onGuardar();
    expect(ordenService.actualizarOrden).not.toHaveBeenCalled();
    expect(ordenService.corregirOrden).toHaveBeenCalledWith(9, expect.objectContaining({
      proveedor: 'ACME Corregido', tipo: 'COMPRA', estatus: 'BORRADOR', subtotal: 21
    }));
    expect(guardadas).toEqual(['✓ Orden OC-2025-0009 corregida. Volvió a BORRADOR.']);
    expect(dlg.abierto()).toBe(false);
  });

  it('validación compartida: mismos toasts al crear y al editar, sin llamar al backend', () => {
    dlg.onGuardar(); // proveedor vacío
    expect(notifications.notificaciones().at(-1)!.titulo).toBe('Por favor completa todos los campos requeridos');

    dlg.ordenForm.patchValue({ proveedor: 'ACME' });
    dlg.onGuardar();
    expect(notifications.notificaciones().at(-1)!.titulo).toBe('Debe agregar al menos una partida (material u horas)');

    dlg.abrir({ ...borrador(), partidasMaterial: [] });
    dlg.onGuardar();
    expect(notifications.notificaciones().at(-1)!.titulo).toBe('Debe agregar al menos una partida (material u horas)');

    expect(ordenService.createOrden).not.toHaveBeenCalled();
    expect(ordenService.actualizarOrden).not.toHaveBeenCalled();
    expect(notifications.notificaciones().length).toBe(3);
    expect(guardando).toBe(0);
    expect(guardadas).toEqual([]);
  });

  for (const [accion, metodo, titulo, abrir] of [
    ['crear', 'createOrden', 'Error al crear la orden', (d: OrdenFormDialogComponent) => { d.abrirNueva(); d.ordenForm.patchValue({ proveedor: 'ACME' }); addMaterial('2', '10.50'); }],
    ['editar', 'actualizarOrden', 'Error al actualizar la orden', (d: OrdenFormDialogComponent) => d.abrir(borrador())],
    ['corregir', 'corregirOrden', 'Error al corregir la orden', (d: OrdenFormDialogComponent) => d.abrir(rechazada())]
  ] as const) {
    it(`${accion}: error HTTP → toast "${titulo}", el modal sigue abierto y no emite guardada`, () => {
      (ordenService as any)[metodo].mockReturnValue(throwError(() => ({
        timestamp: '', status: 500, error: 'X', message: 'Error interno del servidor', path: '/api/ordenes', details: []
      })));
      abrir(dlg);
      dlg.onGuardar();
      expect(notifications.notificaciones()[0]).toEqual(expect.objectContaining({
        tipo: 'error', titulo, mensaje: 'Error interno del servidor'
      }));
      expect(dlg.abierto()).toBe(true);
      expect(dlg.loading()).toBe(false);
      expect(guardadas).toEqual([]);
    });
  }

  it('mientras guarda: submit deshabilitado con "Creando..." y no se puede cerrar', () => {
    ordenService.createOrden.mockReturnValue(of());
    dlg.abrirNueva();
    dlg.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial('2', '10.50');
    dlg.onGuardar();
    render();
    expect(dlg.loading()).toBe(true);
    expect(submit().disabled).toBe(true);
    expect(submit().textContent?.trim()).toBe('Creando...');
    dlg.solicitarCierre();
    expect(dlg.abierto()).toBe(true);
  });

  it('cambios sin guardar: solicitarCierre pide confirmación; seguirEditando / descartarCambios', () => {
    dlg.abrirNueva();
    dlg.addPartidaMaterial();
    dlg.solicitarCierre();
    render();
    expect(dlg.abierto()).toBe(true);
    expect(dialog().querySelector('.confirmar-descarte')?.textContent).toContain('Hay cambios sin guardar. ¿Descartarlos?');
    dlg.seguirEditando();
    expect(dlg.confirmarDescarte()).toBe(false);
    expect(dlg.partidasMaterial.length).toBe(1);
    dlg.solicitarCierre();
    dlg.descartarCambios();
    expect(dlg.abierto()).toBe(false);
    expect(dlg.partidasMaterial.length).toBe(0);
  });
});
