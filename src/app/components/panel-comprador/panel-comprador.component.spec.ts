import { signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { PanelCompradorComponent } from './panel-comprador.component';
import { OrdenFormDialogComponent } from '../orden-form-dialog/orden-form-dialog.component';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { ApiError } from '../../models/api-error';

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

const pagina = (content: any[], page = 0, size = 10, totalElements = content.length): any => ({
  content, page, size, totalElements, totalPages: Math.ceil(totalElements / size)
});

describe('PanelCompradorComponent — importes y subtotal', () => {
  let fixture: ComponentFixture<PanelCompradorComponent>;
  let component: PanelCompradorComponent;
  /** Modal del formulario (componente hijo app-orden-form-dialog). */
  let dlg: OrdenFormDialogComponent;
  let el: HTMLElement;

  const authService = {
    currentUser: signal<any>(null),
    logout: vi.fn()
  };
  const ordenService = {
    getOrdenesPaginadas: vi.fn(),
    createOrden: vi.fn(),
    actualizarOrden: vi.fn(),
    enviarOrden: vi.fn(),
    corregirOrden: vi.fn(),
    deleteOrden: vi.fn()
  };

  async function setup(ordenes: any[] = []): Promise<void> {
    authService.currentUser.set({ id: 'c1', nombre: 'Comprador', email: 'c@modoc.com', roles: ['COMPRADOR'] });
    ordenService.getOrdenesPaginadas.mockReset().mockReturnValue(of(pagina(ordenes)));
    ordenService.createOrden.mockReset();
    ordenService.actualizarOrden.mockReset();
    await TestBed.configureTestingModule({
      imports: [PanelCompradorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: OrdenService, useValue: ordenService }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(PanelCompradorComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
    dlg = fixture.debugElement.query(By.directive(OrdenFormDialogComponent)).componentInstance;
  }

  // Zoneless: los cambios programáticos no marcan la vista; se marca antes de renderizar.
  function render(): void {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  function openForm(): void {
    dlg.abierto.set(true);
    render();
  }

  function addMaterial(cantidad: string, precioUnitario: string): void {
    dlg.addPartidaMaterial();
    dlg.partidasMaterial.at(dlg.partidasMaterial.length - 1).patchValue({
      descripcion: 'Tornillo', cantidad, unidad: 'PZA', precioUnitario
    });
  }

  function addHoras(horas: string, tarifaHora: string): void {
    dlg.addPartidaHoras();
    dlg.partidasHoras.at(dlg.partidasHoras.length - 1).patchValue({
      actividad: 'Instalación', persona: 'Juan', horas, tarifaHora
    });
  }

  function importes(): string[] {
    return Array.from(el.querySelectorAll('.partida-card .importe-partida')).map(e => e.textContent!.trim());
  }

  function totales(): { subtotal: string; iva: string; total: string } {
    const txt = (sel: string) => el.querySelector(`.totales-form ${sel}`)?.textContent?.trim() ?? '';
    return { subtotal: txt('.subtotal-valor'), iva: txt('.iva-valor'), total: txt('.total-valor') };
  }

  it('usa app-panel-layout con título "Panel del Comprador" y su contenido dentro', async () => {
    await setup();
    const layout = el.querySelector('app-panel-layout')!;
    expect(layout.querySelector('.header h1')?.textContent?.trim()).toBe('Panel del Comprador');
    expect(layout.querySelector('.header .subtitle')?.textContent?.trim()).toBe('Gestión de Órdenes de Compra');
    expect(layout.querySelector('.main-content .ordenes-section')).toBeTruthy();
    expect(layout.querySelector('.main-content dialog.orden-dialog')).toBeTruthy();
  });

  it('S10: muestra el importe de cada partida de material y de horas', async () => {
    await setup();
    openForm();
    addMaterial('2', '10.50');
    addHoras('3', '100');
    render();
    expect(importes()).toEqual(['Importe: $21.00', 'Importe: $300.00']);
  });

  it('S10: valores vacíos o inválidos muestran $0.00', async () => {
    await setup();
    openForm();
    dlg.addPartidaMaterial();
    addHoras('abc', '100');
    render();
    expect(importes()).toEqual(['Importe: $0.00', 'Importe: $0.00']);
    expect(totales()).toEqual({ subtotal: '$0.00', iva: '$0.00', total: '$0.00' });
  });

  it('S11: muestra subtotal, IVA 16% y total con partidas mixtas', async () => {
    await setup();
    openForm();
    addMaterial('2', '10.50');
    addHoras('3', '100');
    render();
    expect(totales()).toEqual({ subtotal: '$321.00', iva: '$51.36', total: '$372.36' });
  });

  it('S10/S11: recalcula al cambiar un valor y al eliminar una partida', async () => {
    await setup();
    openForm();
    addMaterial('2', '10.50');
    addHoras('3', '100');
    render();

    dlg.partidasMaterial.at(0).patchValue({ cantidad: '4' });
    render();
    expect(importes()).toEqual(['Importe: $42.00', 'Importe: $300.00']);
    expect(totales()).toEqual({ subtotal: '$342.00', iva: '$54.72', total: '$396.72' });

    dlg.removePartidaHoras(0);
    render();
    expect(importes()).toEqual(['Importe: $42.00']);
    expect(totales()).toEqual({ subtotal: '$42.00', iva: '$6.72', total: '$48.72' });
  });

  it('PRESERVE: createOrden sigue enviando el mismo subtotal/iva/total', async () => {
    await setup();
    ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2025-0001', tipo: 'MIXTA' }));
    dlg.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial('2', '10.50');
    addHoras('3', '100');
    dlg.onGuardar();
    const subtotal = 10.5 * 2 + 100 * 3;
    expect(ordenService.createOrden).toHaveBeenCalledTimes(1);
    expect(ordenService.createOrden).toHaveBeenCalledWith(expect.objectContaining({
      proveedor: 'ACME',
      tipo: 'MIXTA',
      estatus: 'BORRADOR',
      subtotal,
      iva: subtotal * 0.16,
      total: subtotal + subtotal * 0.16
    }));
  });

  it('PRESERVE: actualizarOrden sigue enviando el mismo subtotal/iva/total', async () => {
    await setup();
    ordenService.actualizarOrden.mockReturnValue(of({ folio: 'OC-2025-0001' }));
    component.onEditar({
      id: 7, folio: 'OC-2025-0001', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
      fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
      partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5 }],
      partidasHoras: []
    } as any);
    dlg.onGuardar();
    expect(ordenService.actualizarOrden).toHaveBeenCalledWith(7, expect.objectContaining({
      subtotal: 21, iva: 21 * 0.16, total: 21 + 21 * 0.16
    }));
  });

  describe('Fecha local en el formulario (no UTC)', () => {
    // 16/dic/2026 23:59 hora local: en zonas al oeste de UTC, toISOString ya da el 17.
    const NOCHE_LOCAL = new Date(2026, 11, 16, 23, 59);
    const HOY = '2026-12-16';

    beforeEach(() => {
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(NOCHE_LOCAL);
    });
    afterEach(() => vi.useRealTimers());

    function fechasEnVista(): string[] {
      return ['fechaSolicitud', 'fechaRequerida'].map(
        n => (el.querySelector(`input[formControlName="${n}"]`) as HTMLInputElement).value
      );
    }

    it('la nueva orden muestra la fecha local en solicitud y requerida', async () => {
      await setup();
      openForm();
      expect(dlg.ordenForm.value.fechaSolicitud).toBe(HOY);
      expect(dlg.ordenForm.value.fechaRequerida).toBe(HOY);
      expect(fechasEnVista()).toEqual([HOY, HOY]);
    });

    it('tras crear una orden el formulario se reinicia con la fecha local', async () => {
      await setup();
      ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2026-0001', tipo: 'COMPRA' }));
      dlg.ordenForm.patchValue({ proveedor: 'ACME', fechaSolicitud: '2026-01-01', fechaRequerida: '2026-01-02' });
      addMaterial('2', '10.50');
      dlg.onGuardar();
      expect(ordenService.createOrden).toHaveBeenCalledTimes(1);
      openForm();
      expect(fechasEnVista()).toEqual([HOY, HOY]);
    });

    it('al cancelar la edición el formulario vuelve a la fecha local', async () => {
      await setup();
      component.onEditar({
        id: 7, folio: 'OC-2026-0007', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
        fechaSolicitud: '2026-01-15', fechaRequerida: '2026-01-20',
        partidasMaterial: [], partidasHoras: []
      } as any);
      expect(dlg.ordenForm.value.fechaSolicitud).toBe('2026-01-15'); // string del backend intacto
      dlg.descartarCambios();
      openForm();
      expect(fechasEnVista()).toEqual([HOY, HOY]);
    });

    it('al editar, una fecha Date usa el día local y una ausente usa hoy local', async () => {
      await setup();
      component.onEditar({
        id: 8, folio: 'OC-2026-0008', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
        fechaSolicitud: new Date(2026, 11, 16, 23, 59), fechaRequerida: undefined,
        partidasMaterial: [], partidasHoras: []
      } as any);
      expect(dlg.ordenForm.value.fechaSolicitud).toBe(HOY);
      expect(dlg.ordenForm.value.fechaRequerida).toBe(HOY);
    });
  });

  describe('Campos numéricos no aceptan letras al escribir', () => {
    const NUMERICOS = ['cantidad', 'precioUnitario', 'horas', 'tarifaHora'];

    function campo(nombre: string): HTMLInputElement {
      return el.querySelector(`input[formControlName="${nombre}"]`) as HTMLInputElement;
    }

    function escribir(nombre: string, valor: string, inputType = 'insertText'): void {
      const input = campo(nombre);
      input.value = valor;
      input.dispatchEvent(new InputEvent('input', { inputType }));
    }

    it('los 4 campos numéricos son type="text" con inputmode="decimal"', async () => {
      await setup();
      openForm();
      dlg.addPartidaMaterial();
      dlg.addPartidaHoras();
      render();
      for (const n of NUMERICOS) {
        expect(campo(n).getAttribute('type')).toBe('text');
        expect(campo(n).getAttribute('inputmode')).toBe('decimal');
      }
    });

    it('material: cantidad "2x" + precio "10.5" → control saneado e Importe: $21.00', async () => {
      await setup();
      openForm();
      dlg.addPartidaMaterial();
      render();
      escribir('cantidad', '2x');
      escribir('precioUnitario', '1a0.5', 'insertFromPaste');
      render();
      expect(campo('cantidad').value).toBe('2');
      expect(campo('precioUnitario').value).toBe('10.5');
      expect(dlg.partidasMaterial.at(0).value).toEqual(expect.objectContaining({ cantidad: '2', precioUnitario: '10.5' }));
      expect(importes()).toEqual(['Importe: $21.00']);
      expect(totales()).toEqual({ subtotal: '$21.00', iva: '$3.36', total: '$24.36' });
    });

    it('horas: "3h" + tarifa "1.0.0" → "3" y "1.00"; Importe: $3.00', async () => {
      await setup();
      openForm();
      dlg.addPartidaHoras();
      render();
      escribir('horas', '3h');
      escribir('tarifaHora', '1.0.0');
      render();
      expect(campo('horas').value).toBe('3');
      expect(campo('tarifaHora').value).toBe('1.00');
      expect(dlg.partidasHoras.at(0).value).toEqual(expect.objectContaining({ horas: '3', tarifaHora: '1.00' }));
      expect(importes()).toEqual(['Importe: $3.00']);
    });

    it('PRESERVE: los campos de texto (proveedor, descripción) siguen aceptando letras', async () => {
      await setup();
      openForm();
      dlg.addPartidaMaterial();
      render();
      escribir('proveedor', 'ACME 2');
      escribir('descripcion', 'Tornillo 3x');
      expect(dlg.ordenForm.value.proveedor).toBe('ACME 2');
      expect(dlg.partidasMaterial.at(0).value.descripcion).toBe('Tornillo 3x');
    });
  });

  const ordenesListado = (): any[] => [
      {
        id: 1, folio: 'OC-2025-0001', tipo: 'MIXTA', proveedor: 'ACME', estatus: 'BORRADOR',
        fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
        partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5, importe: 21 }],
        partidasHoras: [{ actividad: 'Instalación', persona: 'Juan', horas: 3, tarifaHora: 100 }],
        subtotal: 321, iva: 51.36, total: 372.36
      },
      {
        id: 2, folio: 'OC-2025-0002', tipo: 'COMPRA', proveedor: 'Beta', estatus: 'RECHAZADA',
        fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20', motivoRechazo: 'Caro',
        partidasMaterial: [{ descripcion: 'Cable', cantidad: 5, unidad: 'M', precioUnitario: 4, importe: 20 }],
        partidasHoras: [],
        subtotal: 20, iva: 3.2, total: 23.2
      }
  ];

  it('S13: tarjetas inician ocultas; tipo, fechas y total siempre visibles', async () => {
    await setup(ordenesListado());
    render();
    const cards = Array.from(el.querySelectorAll('.orden-card'));
    expect(cards.length).toBe(2);
    for (const card of cards) {
      const boton = card.querySelector('button.toggle-detalle');
      expect(boton?.textContent?.trim()).toBe('Ver detalle ▾');
      expect(boton?.getAttribute('aria-expanded')).toBe('false');
      expect(card.querySelectorAll('.partida-linea').length).toBe(0);
      expect(card.querySelector('.orden-subtotal')).toBeNull();
    }
    expect(cards[0].textContent).toContain('MIXTA');
    expect(cards[0].textContent).toContain('15/01/2025');
    expect(cards[0].textContent).toContain('20/01/2025');
    expect(cards[0].textContent).toContain('$372.36');
  });

  it('S13: cada tarjeta se despliega de forma independiente', async () => {
    await setup(ordenesListado());
    render();
    const cards = Array.from(el.querySelectorAll('.orden-card'));
    (cards[0].querySelector('button.toggle-detalle') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(cards[0].querySelectorAll('.partida-linea').length).toBe(2);
    expect(cards[1].querySelectorAll('.partida-linea').length).toBe(0);
    expect(cards[1].querySelector('button.toggle-detalle')?.textContent?.trim()).toBe('Ver detalle ▾');
  });

  it('S12: las tarjetas del listado muestran partidas con importe y subtotal (al desplegar)', async () => {
    await setup(ordenesListado());
    render();
    const cards = Array.from(el.querySelectorAll('.orden-card'));
    expect(cards.length).toBe(2);
    for (const card of cards) {
      (card.querySelector('button.toggle-detalle') as HTMLButtonElement).click();
    }
    fixture.detectChanges();

    const activa = cards[0];
    const lineas = Array.from(activa.querySelectorAll('.orden-partidas .partida-linea')).map(e => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(lineas.length).toBe(2);
    expect(lineas[0]).toContain('Tornillo');
    expect(lineas[0]).toContain('2 PZA');
    expect(lineas[0]).toContain('$10.50');
    expect(lineas[0]).toContain('$21.00');
    expect(lineas[1]).toContain('Instalación');
    expect(lineas[1]).toContain('Juan');
    expect(lineas[1]).toContain('3 h');
    expect(lineas[1]).toContain('$100.00');
    expect(lineas[1]).toContain('$300.00'); // calculado: no viene importe del backend
    expect(activa.querySelector('.orden-subtotal')?.textContent).toContain('$321.00');
    expect(activa.textContent).toContain('$372.36'); // Total existente se conserva

    const rechazada = cards[1];
    const lineasR = Array.from(rechazada.querySelectorAll('.orden-partidas .partida-linea')).map(e => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(lineasR.length).toBe(1);
    expect(lineasR[0]).toContain('Cable');
    expect(lineasR[0]).toContain('$20.00');
    expect(rechazada.querySelector('.orden-subtotal')?.textContent).toContain('$20.00');
  });

  it('Signals: listas, tipo y totales derivados con computed; la vista sigue a los signals', async () => {
    await setup(ordenesListado());
    expect(component.currentUser()?.nombre).toBe('Comprador');
    expect(component.ordenes().map(o => o.folio)).toEqual(['OC-2025-0001', 'OC-2025-0002']);

    expect(dlg.tipoOrdenCalculado()).toBeNull();
    addMaterial('2', '10.50');
    expect(dlg.tipoOrdenCalculado()).toBe('COMPRA');
    addHoras('3', '100');
    expect(dlg.tipoOrdenCalculado()).toBe('MIXTA');
    expect(dlg.importesMaterial()).toEqual([21]);
    expect(dlg.importesHoras()).toEqual([300]);
    const t = dlg.totales();
    expect(t.subtotal).toBeCloseTo(321, 2);
    expect(t.iva).toBeCloseTo(51.36, 2);
    expect(t.total).toBeCloseTo(372.36, 2);

    dlg.removePartidaMaterial(0);
    expect(dlg.tipoOrdenCalculado()).toBe('SERVICIO');
    expect(dlg.totales().subtotal).toBeCloseTo(300, 2);

    dlg.abierto.set(true);
    fixture.detectChanges(); // sin markForCheck
    expect(el.querySelector('dialog.orden-dialog')?.hasAttribute('open')).toBe(true);
    expect(importes()).toEqual(['Importe: $300.00']);
  });

  describe('Formulario en <dialog> modal', () => {
    const borrador = (): any => ({
      id: 7, folio: 'OC-2025-0007', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
      fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20', observaciones: 'Urgente',
      partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5 }],
      partidasHoras: [], subtotal: 21, iva: 3.36, total: 24.36
    });

    const dialog = () => el.querySelector('dialog.orden-dialog') as HTMLDialogElement;
    const abierto = () => dialog().hasAttribute('open');
    const titulo = () => dialog().querySelector('h2')?.textContent?.trim();
    const confirmacion = () => dialog().querySelector('.confirmar-descarte');
    const botonPorTexto = (root: ParentNode, texto: string) =>
      Array.from(root.querySelectorAll('button')).find(b => b.textContent!.trim() === texto) as HTMLButtonElement;
    const valorCampo = (n: string) => (dialog().querySelector(`[formControlName="${n}"]`) as HTMLInputElement).value;

    function click(btn: HTMLElement): void {
      btn.click();
      render();
    }
    function abrirNueva(): void {
      click(botonPorTexto(el, '✚ Nueva Orden de Compra'));
    }
    function editarPrimera(): void {
      click(botonPorTexto(el.querySelector('.orden-card')!, '✎ Editar'));
    }
    function escribirProveedor(valor: string): void {
      const input = dialog().querySelector('input[formControlName="proveedor"]') as HTMLInputElement;
      input.value = valor;
      input.dispatchEvent(new Event('input'));
      render();
    }
    const cerrarX = () => click(dialog().querySelector('button[aria-label="Cerrar"]') as HTMLButtonElement);
    const cancelar = () => click(botonPorTexto(dialog(), 'Cancelar'));
    const esc = () => {
      const ev = new Event('cancel', { cancelable: true });
      dialog().dispatchEvent(ev);
      render();
      return ev;
    };

    describe('Corregir una orden RECHAZADA', () => {
      const rechazada = (): any => ({
        ...borrador(), id: 9, folio: 'OC-2025-0009', estatus: 'RECHAZADA', motivoRechazo: 'Precio muy alto'
      });
      const motivoEnModal = () => dialog().querySelector('.motivo-rechazo-modal');
      function corregirPrimera(): void {
        click(botonPorTexto(el.querySelector('.orden-card')!, '✎ Corregir'));
      }
      function guardar(): void {
        click(dialog().querySelector('button[type="submit"]') as HTMLButtonElement);
      }

      it('abre el modal precargado con el motivo del rechazo, sin cambiar el estatus', async () => {
        await setup([rechazada()]);
        ordenService.corregirOrden.mockReset();
        render();
        corregirPrimera();
        expect(abierto()).toBe(true);
        expect(titulo()).toBe('Corregir Orden');
        expect(valorCampo('proveedor')).toBe('ACME');
        expect(valorCampo('observaciones')).toBe('Urgente');
        expect(dlg.partidasMaterial.length).toBe(1);
        expect(motivoEnModal()?.querySelector('.motivo-label')?.textContent?.trim()).toBe('📋 Motivo del Rechazo:');
        expect(motivoEnModal()?.querySelector('.motivo-texto')?.textContent?.trim()).toBe('Precio muy alto');
        expect(ordenService.corregirOrden).not.toHaveBeenCalled();
        expect(ordenService.actualizarOrden).not.toHaveBeenCalled();
      });

      it('al guardar envía los datos corregidos a corregirOrden y cierra el modal', async () => {
        await setup([rechazada()]);
        ordenService.corregirOrden.mockReset().mockReturnValue(of({ folio: 'OC-2025-0009', estatus: 'BORRADOR' }));
        render();
        corregirPrimera();
        escribirProveedor('ACME Corregido');
        const llamadasAntes = ordenService.getOrdenesPaginadas.mock.calls.length;
        guardar();
        expect(ordenService.corregirOrden).toHaveBeenCalledTimes(1);
        expect(ordenService.corregirOrden).toHaveBeenCalledWith(9, expect.objectContaining({
          proveedor: 'ACME Corregido', tipo: 'COMPRA', subtotal: 21, iva: 21 * 0.16, total: 21 + 21 * 0.16,
          partidasMaterial: [expect.objectContaining({ descripcion: 'Tornillo', cantidad: '2', precioUnitario: '10.5' })]
        }));
        expect(ordenService.actualizarOrden).not.toHaveBeenCalled();
        expect(abierto()).toBe(false);
        expect(dlg.ordenEnEdicion()).toBeNull();
        expect(component.success()).toBe('✓ Orden OC-2025-0009 corregida. Volvió a BORRADOR.');
        expect(ordenService.getOrdenesPaginadas.mock.calls.length).toBe(llamadasAntes + 1);
      });

      it('al cancelar no llama al backend y la orden sigue RECHAZADA con su motivo', async () => {
        await setup([rechazada()]);
        ordenService.corregirOrden.mockReset();
        render();
        corregirPrimera();
        cancelar();
        expect(abierto()).toBe(false);
        expect(ordenService.corregirOrden).not.toHaveBeenCalled();
        expect(ordenService.actualizarOrden).not.toHaveBeenCalled();
        const card = el.querySelector('.orden-card')!;
        expect(card.querySelector('.motivo-texto')?.textContent?.trim()).toBe('Precio muy alto');
        expect(botonPorTexto(card, '✎ Corregir')).toBeTruthy();
      });

      it('PRESERVE: editar un BORRADOR sigue titulándose "Editar Orden" sin bloque de motivo', async () => {
        await setup([borrador()]);
        render();
        editarPrimera();
        expect(titulo()).toBe('Editar Orden');
        expect(motivoEnModal()).toBeNull();
      });
    });
    const backdrop = () => {
      dialog().dispatchEvent(new MouseEvent('click', { bubbles: true }));
      render();
    };

    it('estructura: dialog cerrado al inicio, aria-labelledby al título, sin .form-section', async () => {
      await setup();
      render();
      expect(dialog()).not.toBeNull();
      expect(abierto()).toBe(false);
      const id = dialog().getAttribute('aria-labelledby');
      expect(id).toBeTruthy();
      expect(dialog().querySelector(`#${id}`)?.tagName).toBe('H2');
      expect(el.querySelector('.form-section')).toBeNull();
    });

    it('"✚ Nueva Orden de Compra" abre el dialog vacío con título "Nueva Orden" y no cambia a "✕ Cancelar"', async () => {
      await setup();
      render();
      abrirNueva();
      expect(abierto()).toBe(true);
      expect(titulo()).toBe('Nueva Orden');
      expect(valorCampo('proveedor')).toBe('');
      expect(dialog().querySelectorAll('.partida-card').length).toBe(0);
      expect(botonPorTexto(el, '✚ Nueva Orden de Compra')).toBeTruthy();
      expect(botonPorTexto(el, '✕ Cancelar')).toBeUndefined();
      expect(botonPorTexto(dialog(), '✓ Crear Orden')).toBeTruthy();
    });

    it('"Nueva" tras editar abre vacío', async () => {
      await setup([borrador()]);
      render();
      editarPrimera();
      cancelar();
      abrirNueva();
      expect(titulo()).toBe('Nueva Orden');
      expect(valorCampo('proveedor')).toBe('');
      expect(dlg.ordenEnEdicion()).toBeNull();
    });

    it('"Editar" abre el dialog con los datos y título "Editar Orden"', async () => {
      await setup([borrador()]);
      render();
      editarPrimera();
      expect(abierto()).toBe(true);
      expect(titulo()).toBe('Editar Orden');
      expect(valorCampo('proveedor')).toBe('ACME');
      expect(valorCampo('observaciones')).toBe('Urgente');
      expect(dialog().querySelectorAll('.partida-card').length).toBe(1);
      expect(botonPorTexto(dialog(), '✓ Guardar Cambios')).toBeTruthy();
    });

    for (const [nombre, cerrar] of [['✕', cerrarX], ['Cancelar', cancelar], ['Esc', esc], ['clic en backdrop', backdrop]] as const) {
      it(`${nombre} sin cambios cierra de inmediato y resetea`, async () => {
        await setup();
        render();
        abrirNueva();
        cerrar();
        expect(abierto()).toBe(false);
        expect(dlg.abierto()).toBe(false);
        expect(confirmacion()).toBeNull();
      });

      it(`${nombre} con cambios muestra la confirmación; "Seguir editando" la oculta y conserva datos`, async () => {
        await setup();
        render();
        abrirNueva();
        escribirProveedor('ACME');
        cerrar();
        expect(abierto()).toBe(true);
        expect(confirmacion()?.textContent).toContain('Hay cambios sin guardar. ¿Descartarlos?');
        click(botonPorTexto(confirmacion()!, 'Seguir editando'));
        expect(confirmacion()).toBeNull();
        expect(abierto()).toBe(true);
        expect(valorCampo('proveedor')).toBe('ACME');
      });

      it(`${nombre} con cambios → "Descartar cambios" cierra y resetea`, async () => {
        await setup();
        render();
        abrirNueva();
        escribirProveedor('ACME');
        cerrar();
        click(botonPorTexto(confirmacion()!, 'Descartar cambios'));
        expect(abierto()).toBe(false);
        expect(dlg.abierto()).toBe(false);
        expect(dlg.ordenForm.value.proveedor).toBe('');
        expect(dlg.ordenForm.dirty).toBe(false);
        abrirNueva();
        expect(confirmacion()).toBeNull();
        expect(valorCampo('proveedor')).toBe('');
      });
    }

    it('Esc: el evento cancel se previene (lo gestiona el componente)', async () => {
      await setup();
      render();
      abrirNueva();
      escribirProveedor('ACME');
      expect(esc().defaultPrevented).toBe(true);
    });

    it('clic dentro del contenido (no en el backdrop) no cierra', async () => {
      await setup();
      render();
      abrirNueva();
      click(dialog().querySelector('h2') as HTMLElement);
      expect(abierto()).toBe(true);
    });

    it('agregar una partida cuenta como cambio sin guardar', async () => {
      await setup();
      render();
      abrirNueva();
      click(botonPorTexto(dialog(), '✚ Agregar Material'));
      cerrarX();
      expect(abierto()).toBe(true);
      expect(confirmacion()).not.toBeNull();
    });

    it('eliminar una partida al editar cuenta como cambio sin guardar', async () => {
      await setup([borrador()]);
      render();
      editarPrimera();
      click(botonPorTexto(dialog(), '✕ Eliminar'));
      cancelar();
      expect(abierto()).toBe(true);
      expect(confirmacion()).not.toBeNull();
    });

    it('editar y cerrar sin tocar nada cierra sin confirmación', async () => {
      await setup([borrador()]);
      render();
      editarPrimera();
      expect(dlg.ordenForm.dirty).toBe(false);
      cerrarX();
      expect(abierto()).toBe(false);
      expect(confirmacion()).toBeNull();
      expect(dlg.ordenEnEdicion()).toBeNull();
    });

    it('crear con éxito cierra el modal, resetea y muestra la alerta de éxito', async () => {
      await setup();
      ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2025-0001', tipo: 'COMPRA' }));
      render();
      abrirNueva();
      escribirProveedor('ACME');
      addMaterial('2', '10.50');
      render();
      click(botonPorTexto(dialog(), '✓ Crear Orden'));
      expect(ordenService.createOrden).toHaveBeenCalledTimes(1);
      expect(abierto()).toBe(false);
      expect(dlg.ordenForm.value.proveedor).toBe('');
      expect(dlg.partidasMaterial.length).toBe(0);
      expect(el.querySelector('.alert-success')?.textContent).toContain('Orden creada exitosamente. Folio: OC-2025-0001');
    });

    it('actualizar con éxito cierra el modal y muestra la alerta de éxito', async () => {
      await setup([borrador()]);
      ordenService.actualizarOrden.mockReturnValue(of({ folio: 'OC-2025-0007' }));
      render();
      editarPrimera();
      click(botonPorTexto(dialog(), '✓ Guardar Cambios'));
      expect(ordenService.actualizarOrden).toHaveBeenCalledTimes(1);
      expect(abierto()).toBe(false);
      expect(dlg.ordenEnEdicion()).toBeNull();
      expect(el.querySelector('.alert-success')?.textContent).toContain('Orden OC-2025-0007 actualizada exitosamente.');
    });

    it('error HTTP al crear: el modal sigue abierto con los datos y aparece el toast', async () => {
      await setup();
      const notifications = TestBed.inject(NotificationService);
      ordenService.createOrden.mockReturnValue(throwError(() => ({
        timestamp: '', status: 500, error: 'X', message: 'Error interno del servidor', path: '/api/ordenes', details: []
      })));
      render();
      abrirNueva();
      escribirProveedor('ACME');
      addMaterial('2', '10.50');
      render();
      click(botonPorTexto(dialog(), '✓ Crear Orden'));
      expect(abierto()).toBe(true);
      expect(valorCampo('proveedor')).toBe('ACME');
      expect(dlg.partidasMaterial.length).toBe(1);
      expect(notifications.notificaciones()[0]).toEqual(expect.objectContaining({
        tipo: 'error', titulo: 'Error al crear la orden', mensaje: 'Error interno del servidor'
      }));
      expect(el.querySelector('.alert-success')).toBeNull();
    });
  });

  describe('S23/S24: lista paginada con filtros', () => {
    const boton = (root: ParentNode, texto: string) =>
      Array.from(root.querySelectorAll('button')).find(b => b.textContent!.trim() === texto) as HTMLButtonElement;
    const ultimaLlamada = () => ordenService.getOrdenesPaginadas.mock.calls.at(-1);
    const selectEstatus = () => el.querySelector('app-filtros-ordenes select#filtro-estatus') as HTMLSelectElement;

    function click(btn: HTMLElement): void {
      btn.click();
      render();
    }
    function elegir(s: HTMLSelectElement, valor: string): void {
      s.value = valor;
      s.dispatchEvent(new Event('change'));
      render();
    }
    /** 25 órdenes en el backend: 3 páginas de 10. */
    function backendCon25(): void {
      ordenService.getOrdenesPaginadas.mockImplementation((_f: any, page: number, size: number) =>
        of(pagina([ordenesListado()[0]], page, size, 25)));
    }

    it('carga inicial: una sola petición page=0, size=10, sin estatus', async () => {
      await setup(ordenesListado());
      render();
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledWith({}, 0, 10);
      expect(ultimaLlamada()![0].estatus).toBeUndefined();
      expect(selectEstatus().value).toBe('');
      expect(el.querySelector('app-paginador .paginador-pagina')?.textContent?.trim()).toBe('Página 1 de 1');
      expect(el.querySelector('app-paginador .paginador-total')?.textContent?.trim()).toBe('2 resultados');
    });

    it('cambiar un filtro o el tamaño vuelve a la página 0', async () => {
      await setup();
      backendCon25();
      component.loadOrdenes();
      render();
      click(boton(el, 'Siguiente'));
      expect(ultimaLlamada()).toEqual([{}, 1, 10]);
      expect(component.page()).toBe(1);

      elegir(selectEstatus(), 'RECHAZADA');
      expect(ultimaLlamada()).toEqual([{ estatus: 'RECHAZADA' }, 0, 10]);
      expect(component.page()).toBe(0);

      click(boton(el, 'Siguiente'));
      const tamano = el.querySelector('app-paginador select#paginador-tamano') as HTMLSelectElement;
      elegir(tamano, '20');
      expect(ultimaLlamada()).toEqual([{ estatus: 'RECHAZADA' }, 0, 20]);
      expect(component.size()).toBe(20);
    });

    it('una sola lista: sin sección "Órdenes Rechazadas"; la RECHAZADA muestra motivo y Corregir, el BORRADOR Editar/Enviar', async () => {
      await setup(ordenesListado());
      render();
      expect(el.querySelector('.rechazadas-section')).toBeNull();
      expect(el.textContent).not.toContain('Órdenes Rechazadas');
      const cards = Array.from(el.querySelectorAll('.ordenes-section .orden-card'));
      expect(cards.length).toBe(2);
      const [borradorCard, rechazadaCard] = cards;
      expect(boton(borradorCard, '✎ Editar')).toBeTruthy();
      expect(boton(borradorCard, '✈ Enviar a Autorización')).toBeTruthy();
      expect(boton(borradorCard, '✎ Corregir')).toBeUndefined();
      expect(rechazadaCard.querySelector('.motivo-texto')?.textContent?.trim()).toBe('Caro');
      expect(boton(rechazadaCard, '✎ Corregir')).toBeTruthy();
      expect(boton(rechazadaCard, '✎ Editar')).toBeUndefined();
    });

    it('sin resultados muestra "No hay órdenes que coincidan con los filtros"', async () => {
      await setup([]);
      render();
      expect(el.querySelector('.ordenes-section .empty-state')?.textContent?.trim()).toBe('No hay órdenes que coincidan con los filtros');
      expect(el.querySelectorAll('.orden-card').length).toBe(0);
    });

    it('tras crear una orden recarga la página actual con los filtros vigentes', async () => {
      await setup();
      backendCon25();
      component.onFiltrosChange({ proveedor: 'acme' });
      component.onPaginaChange(1);
      ordenService.getOrdenesPaginadas.mockClear();
      ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2025-0009', tipo: 'COMPRA' }));
      dlg.ordenForm.patchValue({ proveedor: 'ACME' });
      addMaterial('2', '10.50');
      dlg.onGuardar();
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledWith({ proveedor: 'acme' }, 1, 10);
    });

    it('si la página actual queda vacía (page > 0) retrocede una página', async () => {
      await setup();
      ordenService.getOrdenesPaginadas.mockImplementation((_f: any, page: number, size: number) =>
        of(page >= 2 ? pagina([], page, size, 20) : pagina([ordenesListado()[0]], page, size, 20)));
      component.onPaginaChange(2);
      expect(ultimaLlamada()).toEqual([{}, 1, 10]);
      expect(component.page()).toBe(1);
      expect(component.ordenes().length).toBe(1);
    });
  });

  describe('S21: errores como toast', () => {
    const apiError = (status: number, message: string, details: string[] = []): ApiError => ({
      timestamp: '2025-01-15T10:00:00Z', status, error: 'X', message, path: '/api/ordenes', details
    });
    let notifications: NotificationService;
    const borrador: any = {
      id: 7, folio: 'OC-2025-0007', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
      fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
      partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5 }],
      partidasHoras: []
    };

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
    });

    async function setupToast(): Promise<void> {
      await setup();
      notifications = TestBed.inject(NotificationService);
    }

    function unicoToast() {
      const lista = notifications.notificaciones();
      expect(lista.length).toBe(1);
      return lista[0];
    }

    it('un fallo al cargar las órdenes muestra el toast "Error al cargar las órdenes"', async () => {
      await setupToast();
      ordenService.getOrdenesPaginadas.mockReturnValue(throwError(() => apiError(0, 'No se pudo conectar con el servidor')));
      component.loadOrdenes();
      expect(unicoToast()).toEqual(expect.objectContaining({
        tipo: 'error', titulo: 'Error al cargar las órdenes', mensaje: 'No se pudo conectar con el servidor'
      }));
      expect(component.ordenes()).toEqual([]);
    });

    it('crear: error HTTP → toast con título de la acción, message y details; sin alerta en página', async () => {
      await setupToast();
      ordenService.createOrden.mockReturnValue(throwError(() => apiError(400, 'Datos inválidos', ['proveedor: es obligatorio'])));
      dlg.ordenForm.patchValue({ proveedor: 'ACME' });
      addMaterial('2', '10.50');
      dlg.onGuardar();
      render();
      expect(unicoToast()).toEqual(expect.objectContaining({
        tipo: 'error', titulo: 'Error al crear la orden', mensaje: 'Datos inválidos', detalles: ['proveedor: es obligatorio']
      }));
      expect(dlg.loading()).toBe(false);
      expect(el.querySelector('.alert-error')).toBeNull();
    });

    it('crear sin partidas → toast "Debe agregar al menos una partida (material u horas)"', async () => {
      await setupToast();
      dlg.ordenForm.patchValue({ proveedor: 'ACME' });
      dlg.onGuardar();
      expect(unicoToast()).toEqual(expect.objectContaining({
        tipo: 'error', titulo: 'Debe agregar al menos una partida (material u horas)', detalles: []
      }));
      expect(ordenService.createOrden).not.toHaveBeenCalled();
    });

    it('crear con formulario inválido → toast "Por favor completa todos los campos requeridos"', async () => {
      await setupToast();
      addMaterial('2', '10.50');
      dlg.onGuardar(); // proveedor vacío
      expect(unicoToast().titulo).toBe('Por favor completa todos los campos requeridos');
      expect(ordenService.createOrden).not.toHaveBeenCalled();
    });

    it('actualizar: error HTTP → toast "Error al actualizar la orden"', async () => {
      await setupToast();
      ordenService.actualizarOrden.mockReturnValue(throwError(() => apiError(409, 'Solo se editan órdenes en BORRADOR')));
      component.onEditar(borrador);
      dlg.onGuardar();
      expect(unicoToast()).toEqual(expect.objectContaining({
        titulo: 'Error al actualizar la orden', mensaje: 'Solo se editan órdenes en BORRADOR'
      }));
    });

    it('enviar: error HTTP → toast "Error al enviar la orden"', async () => {
      await setupToast();
      ordenService.enviarOrden.mockReturnValue(throwError(() => apiError(500, 'Error interno del servidor')));
      component.onEnviar(borrador);
      expect(unicoToast()).toEqual(expect.objectContaining({
        titulo: 'Error al enviar la orden', mensaje: 'Error interno del servidor'
      }));
      expect(component.loading()).toBe(false);
    });

    it('PRESERVE: enviar con éxito → alerta "✓ Orden X enviada a autorización.", loading=false y recarga a los 1000 ms', async () => {
      await setupToast();
      ordenService.enviarOrden.mockReturnValue(of({ ...borrador, estatus: 'ENVIADA' }));
      component.onEnviar(borrador);
      render();
      expect(ordenService.enviarOrden).toHaveBeenCalledWith(7);
      expect(el.querySelector('.alert-success')?.textContent?.trim()).toBe('✓ Orden OC-2025-0007 enviada a autorización.');
      expect(component.loading()).toBe(false);
      ordenService.getOrdenesPaginadas.mockClear();
      vi.advanceTimersByTime(999);
      expect(ordenService.getOrdenesPaginadas).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      expect(notifications.notificaciones()).toEqual([]);
    });

    it('PRESERVE: destruir el panel cancela la recarga diferida tras enviar', async () => {
      await setupToast();
      ordenService.enviarOrden.mockReturnValue(of({ ...borrador, estatus: 'ENVIADA' }));
      component.onEnviar(borrador);
      ordenService.getOrdenesPaginadas.mockClear();
      fixture.destroy();
      vi.advanceTimersByTime(2000);
      expect(ordenService.getOrdenesPaginadas).not.toHaveBeenCalled();
    });

    it('PRESERVE: eliminar confirmado → deleteOrden(id), alerta "✓ Orden X eliminada." y recarga inmediata', async () => {
      await setupToast();
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      try {
        ordenService.deleteOrden.mockReset().mockReturnValue(of(undefined));
        ordenService.getOrdenesPaginadas.mockClear();
        component.onEliminar(borrador);
        render();
        expect(confirmSpy).toHaveBeenCalledWith('¿Eliminar la orden OC-2025-0007? Esta acción no se puede deshacer.');
        expect(ordenService.deleteOrden).toHaveBeenCalledWith(7);
        expect(el.querySelector('.alert-success')?.textContent?.trim()).toBe('✓ Orden OC-2025-0007 eliminada.');
        expect(component.loading()).toBe(false);
        expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      } finally {
        confirmSpy.mockRestore();
      }
    });

    it('PRESERVE: eliminar con error HTTP → toast "Error al eliminar la orden" y loading=false', async () => {
      await setupToast();
      const confirmSpy = vi.spyOn(window, 'confirm').mockReturnValue(true);
      try {
        ordenService.deleteOrden.mockReset().mockReturnValue(throwError(() => apiError(409, 'Solo se eliminan BORRADOR')));
        component.onEliminar(borrador);
        expect(unicoToast()).toEqual(expect.objectContaining({
          titulo: 'Error al eliminar la orden', mensaje: 'Solo se eliminan BORRADOR'
        }));
        expect(component.loading()).toBe(false);
      } finally {
        confirmSpy.mockRestore();
      }
    });

    it('corregir: error HTTP → toast "Error al corregir la orden"', async () => {
      await setupToast();
      ordenService.corregirOrden.mockReturnValue(throwError(() => apiError(404, 'Orden no encontrada')));
      component.onCorregir({ ...borrador, estatus: 'RECHAZADA' });
      dlg.onGuardar();
      expect(dlg.loading()).toBe(false);
      expect(dlg.abierto()).toBe(true); // el modal sigue abierto para reintentar
      expect(unicoToast()).toEqual(expect.objectContaining({
        titulo: 'Error al corregir la orden', mensaje: 'Orden no encontrada'
      }));
    });
  });
});
