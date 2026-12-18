import { signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PanelAutorizadorComponent } from './panel-autorizador.component';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { BitacoraService } from '../../services/bitacora.service';
import { ApiError } from '../../models/api-error';

const pagina = (content: any[], page = 0, size = 10, totalElements = content.length): any => ({
  content, page, size, totalElements, totalPages: Math.ceil(totalElements / size)
});

describe('PanelAutorizadorComponent — detalle de partidas', () => {
  let fixture: ComponentFixture<PanelAutorizadorComponent>;
  let component: PanelAutorizadorComponent;
  let el: HTMLElement;

  const authService = { currentUser: signal<any>(null), logout: vi.fn() };
  const ordenService = { getOrdenesPaginadas: vi.fn(), aprobarOrden: vi.fn(), rechazarOrden: vi.fn() };

  const enviada: any = {
    id: 5, folio: 'OC-2025-0005', tipo: 'MIXTA', proveedor: 'ACME', estatus: 'ENVIADA',
    fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
    partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5, importe: 21 }],
    partidasHoras: [{ actividad: 'Instalación', persona: 'Juan', horas: 3, tarifaHora: 100 }],
    subtotal: 321, iva: 51.36, total: 372.36
  };
  const borrador: any = { ...enviada, id: 6, folio: 'OC-2025-0006', estatus: 'BORRADOR' };

  async function setup(ordenes: any[]): Promise<void> {
    authService.currentUser.set({ id: 'a1', nombre: 'Autorizador', email: 'a@modoc.com', roles: ['AUTORIZADOR'] });
    ordenService.getOrdenesPaginadas.mockReset().mockReturnValue(of(pagina(ordenes)));
    ordenService.aprobarOrden.mockReset();
    await TestBed.configureTestingModule({
      imports: [PanelAutorizadorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: OrdenService, useValue: ordenService }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(PanelAutorizadorComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  function render(): void {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  it('usa app-panel-layout con título "Panel del Autorizador" y sus tabs dentro', async () => {
    await setup([enviada]);
    render();
    const layout = el.querySelector('app-panel-layout')!;
    expect(layout.querySelector('.header h1')?.textContent?.trim()).toBe('Panel del Autorizador');
    expect(layout.querySelector('.header .subtitle')?.textContent?.trim()).toBe('Revisión y Aprobación de Órdenes');
    expect(layout.querySelector('.main-content nav.tabs')).toBeTruthy();
    expect(layout.querySelector('.main-content .orden-card')).toBeTruthy();
  });

  it('S15: la tarjeta ENVIADA muestra el toggle oculto y al desplegar sus partidas y subtotal', async () => {
    await setup([enviada]);
    render();
    const card = el.querySelector('.orden-card')!;
    const boton = card.querySelector('button.toggle-detalle') as HTMLButtonElement;
    expect(boton?.textContent?.trim()).toBe('Ver detalle ▾');
    expect(card.querySelectorAll('.partida-linea').length).toBe(0);
    expect(card.textContent).toContain('MIXTA'); // tipo siempre visible
    expect(card.textContent).toContain('$372.36'); // total siempre visible

    boton.click();
    fixture.detectChanges();
    const lineas = Array.from(card.querySelectorAll('.orden-partidas .partida-linea')).map(e => e.textContent!.replace(/\s+/g, ' ').trim());
    expect(lineas.length).toBe(2);
    expect(lineas[0]).toContain('Tornillo');
    expect(lineas[0]).toContain('$21.00');
    expect(lineas[1]).toContain('Instalación');
    expect(lineas[1]).toContain('$300.00');
    expect(card.querySelector('.orden-subtotal')?.textContent).toContain('$321.00');
  });

  describe('S24: filtros con ENVIADA por defecto', () => {
    const selectEstatus = () => el.querySelector('app-filtros-ordenes select#filtro-estatus') as HTMLSelectElement;
    const boton = (root: ParentNode, texto: string) =>
      Array.from(root.querySelectorAll('button')).find(b => b.textContent!.trim() === texto);

    it('carga inicial con estatus=ENVIADA, page=0, size=10 y el select en ENVIADA', async () => {
      await setup([enviada]);
      render();
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledWith({ estatus: 'ENVIADA' }, 0, 10);
      expect(selectEstatus().value).toBe('ENVIADA');
      expect(el.querySelector('app-paginador')).not.toBeNull();
    });

    it('Aprobar/Rechazar solo en tarjetas ENVIADA', async () => {
      await setup([enviada, borrador]);
      render();
      const cards = Array.from(el.querySelectorAll('.orden-card'));
      expect(cards.length).toBe(2);
      expect(boton(cards[0], '✓ Aprobar')).toBeTruthy();
      expect(boton(cards[0], '✕ Rechazar')).toBeTruthy();
      expect(cards[1].textContent).toContain('OC-2025-0006');
      expect(boton(cards[1], '✓ Aprobar')).toBeUndefined();
      expect(boton(cards[1], '✕ Rechazar')).toBeUndefined();
    });

    it('elegir "Todos" quita el estatus y vuelve a la página 0', async () => {
      await setup([enviada]);
      component.onPaginaChange(1);
      selectEstatus().value = '';
      selectEstatus().dispatchEvent(new Event('change'));
      expect(ordenService.getOrdenesPaginadas.mock.calls.at(-1)).toEqual([{}, 0, 10]);
      expect(component.page()).toBe(0);
    });

    it('sin resultados muestra "No hay órdenes que coincidan con los filtros"', async () => {
      await setup([]);
      render();
      expect(el.querySelector('.ordenes-section .empty-state')?.textContent?.trim()).toBe('No hay órdenes que coincidan con los filtros');
    });

    it('tras aprobar recarga la página actual con los filtros vigentes', async () => {
      await setup([enviada]);
      ordenService.aprobarOrden.mockReturnValue(of({ ...enviada, estatus: 'APROBADA' }));
      vi.useFakeTimers();
      try {
        component.onAprobar(enviada);
        ordenService.getOrdenesPaginadas.mockClear();
        vi.advanceTimersByTime(1000);
        expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
        expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledWith({ estatus: 'ENVIADA' }, 0, 10);
      } finally {
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    });
  });

  it('PRESERVE: aprobar llama ordenService.aprobarOrden(id)', async () => {
    await setup([enviada]);
    ordenService.aprobarOrden.mockReturnValue(of({ ...enviada, estatus: 'APROBADA' }));
    vi.useFakeTimers();
    try {
      component.onAprobar(enviada);
      expect(ordenService.aprobarOrden).toHaveBeenCalledTimes(1);
      expect(ordenService.aprobarOrden).toHaveBeenCalledWith(5);
    } finally {
      vi.clearAllTimers();
      vi.useRealTimers();
    }
  });

  it('Signals: ordenes y estado de UI son signals; la vista se actualiza sin ChangeDetectorRef', async () => {
    await setup([enviada, borrador]);
    expect(component.currentUser()?.nombre).toBe('Autorizador');
    expect(component.ordenes().map(o => o.folio)).toEqual(['OC-2025-0005', 'OC-2025-0006']);
    expect(component.loading()).toBe(false);

    component.openRejectForm(enviada);
    expect(component.showRejectForm()).toBe(true);
    expect(component.selectedOrdenId()).toBe(5);
    fixture.detectChanges(); // sin markForCheck
    expect(el.querySelector('.modal')).not.toBeNull();

    component.closeRejectForm();
    expect(component.showRejectForm()).toBe(false);
    expect(component.selectedOrdenId()).toBeNull();
    fixture.detectChanges();
    expect(el.querySelector('.modal')).toBeNull();
  });

  describe('S21: errores como toast', () => {
    const apiError = (status: number, message: string, details: string[] = []): ApiError => ({
      timestamp: '2025-01-15T10:00:00Z', status, error: 'X', message, path: '/api/ordenes', details
    });
    let notifications: NotificationService;

    beforeEach(() => vi.useFakeTimers());
    afterEach(() => {
      vi.clearAllTimers();
      vi.useRealTimers();
    });

    async function setupToast(): Promise<void> {
      await setup([enviada]);
      notifications = TestBed.inject(NotificationService);
      ordenService.rechazarOrden.mockReset();
    }

    it('un fallo al cargar las órdenes muestra el toast "Error al cargar las órdenes"', async () => {
      await setupToast();
      ordenService.getOrdenesPaginadas.mockReturnValue(throwError(() => apiError(403, 'Acceso denegado')));
      component.loadOrdenes();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({
        tipo: 'error', titulo: 'Error al cargar las órdenes', mensaje: 'Acceso denegado'
      })]);
      expect(component.ordenes()).toEqual([]);
    });

    it('aprobar: error HTTP → toast "Error al aprobar la orden" con message y details; sin alerta en página', async () => {
      await setupToast();
      ordenService.aprobarOrden.mockReturnValue(throwError(() => apiError(409, 'Transición inválida', ['estatus: APROBADA'])));
      component.onAprobar(enviada);
      render();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({
        tipo: 'error', titulo: 'Error al aprobar la orden', mensaje: 'Transición inválida', detalles: ['estatus: APROBADA']
      })]);
      expect(component.loading()).toBe(false);
      expect(el.querySelector('.alert-error')).toBeNull();
    });

    it('rechazar: error HTTP → toast "Error al rechazar la orden"', async () => {
      await setupToast();
      ordenService.rechazarOrden.mockReturnValue(throwError(() => apiError(400, 'Datos inválidos', ['motivo: máximo 500'])));
      component.openRejectForm(enviada);
      component.rejectForm.setValue({ motivo: 'Muy caro' });
      component.onRechazar();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({
        titulo: 'Error al rechazar la orden', mensaje: 'Datos inválidos', detalles: ['motivo: máximo 500']
      })]);
    });

    it('PRESERVE: rechazar con éxito → rechazarOrden(id, motivo), alerta, cierra el modal y recarga a los 1000 ms', async () => {
      await setupToast();
      ordenService.rechazarOrden.mockReturnValue(of({ ...enviada, estatus: 'RECHAZADA' }));
      component.openRejectForm(enviada);
      component.rejectForm.setValue({ motivo: 'Muy caro' });
      component.onRechazar();
      render();
      expect(ordenService.rechazarOrden).toHaveBeenCalledWith(5, 'Muy caro');
      expect(el.querySelector('.alert-success')?.textContent?.trim())
        .toBe('✓ Orden OC-2025-0005 rechazada. El comprador recibirá la notificación.');
      expect(component.showRejectForm()).toBe(false);
      expect(component.selectedOrdenId()).toBeNull();
      expect(component.loading()).toBe(false);
      expect(el.querySelector('.modal')).toBeNull();
      ordenService.getOrdenesPaginadas.mockClear();
      vi.advanceTimersByTime(999);
      expect(ordenService.getOrdenesPaginadas).not.toHaveBeenCalled();
      vi.advanceTimersByTime(1);
      expect(ordenService.getOrdenesPaginadas).toHaveBeenCalledTimes(1);
      expect(notifications.notificaciones()).toEqual([]);
    });

    it('PRESERVE: destruir el panel cancela la recarga diferida tras aprobar', async () => {
      await setupToast();
      ordenService.aprobarOrden.mockReturnValue(of({ ...enviada, estatus: 'APROBADA' }));
      component.onAprobar(enviada);
      ordenService.getOrdenesPaginadas.mockClear();
      fixture.destroy();
      vi.advanceTimersByTime(2000);
      expect(ordenService.getOrdenesPaginadas).not.toHaveBeenCalled();
    });

    it('rechazar sin motivo → toast "Por favor ingresa un motivo" y no llama al backend', async () => {
      await setupToast();
      component.openRejectForm(enviada);
      component.onRechazar();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({
        tipo: 'error', titulo: 'Por favor ingresa un motivo', detalles: []
      })]);
      expect(ordenService.rechazarOrden).not.toHaveBeenCalled();
    });
  });
});

// Caracterización (T6): comportamiento de la bitácora observado a través del DOM del panel.
describe('PanelAutorizadorComponent — bitácora (S9)', () => {
  let fixture: ComponentFixture<PanelAutorizadorComponent>;
  let el: HTMLElement;
  let notifications: NotificationService;

  const authService = { currentUser: signal<any>({ id: 'a1', nombre: 'Autorizador', roles: ['AUTORIZADOR'] }), logout: vi.fn() };
  const ordenService = { getOrdenesPaginadas: vi.fn(), aprobarOrden: vi.fn(), rechazarOrden: vi.fn() };
  const bitacoraService = { getBitacoraPaginada: vi.fn() };
  const resolverBitacora = vi.fn();

  const registros: any[] = [
    {
      id: 1, ordenId: 5, folio: 'OC-2025-0005', usuario: 'Ana Autorizadora', email: 'ana@modoc.com',
      fechaActividad: '2025-01-15T10:30:00', operacion: 'APROBACION', estadoAnterior: 'ENVIADA', estadoNuevo: 'APROBADA',
      detalle: 'Todo en orden'
    },
    {
      id: 2, ordenId: 6, folio: 'OC-2025-0006', usuario: 'Carlos Comprador', email: 'carlos@modoc.com',
      fechaActividad: '2025-01-16T08:05:00', operacion: 'CREACION', estadoNuevo: 'BORRADOR'
    }
  ];

  async function setup(respuesta = of(pagina(registros, 0, 10, 25))): Promise<void> {
    ordenService.getOrdenesPaginadas.mockReset().mockReturnValue(of(pagina([])));
    bitacoraService.getBitacoraPaginada.mockReset().mockReturnValue(respuesta);
    resolverBitacora.mockReset();
    await TestBed.configureTestingModule({
      imports: [PanelAutorizadorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: OrdenService, useValue: ordenService },
        { provide: BitacoraService, useFactory: () => { resolverBitacora(); return bitacoraService; } }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(PanelAutorizadorComponent);
    el = fixture.nativeElement as HTMLElement;
    notifications = TestBed.inject(NotificationService);
    fixture.detectChanges();
  }

  const tab = (texto: string) =>
    Array.from(el.querySelectorAll('nav.tabs button.tab')).find(b => b.textContent!.trim() === texto) as HTMLButtonElement;
  const boton = (texto: string) =>
    Array.from(el.querySelectorAll('.bitacora-section button')).find(b => b.textContent!.trim() === texto) as HTMLButtonElement;
  const filas = () => Array.from(el.querySelectorAll('.tabla-bitacora tbody tr'));
  const celdas = (fila: Element) => Array.from(fila.querySelectorAll('td')).map(td => td.textContent!.replace(/\s+/g, ' ').trim());
  const inputs = () => Array.from(el.querySelectorAll('.bitacora-filtros input')) as HTMLInputElement[];

  function abrirBitacora(): void {
    tab('Bitácora').click();
    fixture.detectChanges();
  }

  function cambiar(input: HTMLInputElement | HTMLSelectElement, valor: string): void {
    input.value = valor;
    input.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  }

  it('no carga (ni resuelve el servicio) antes de abrir el tab; la sección no está en el DOM', async () => {
    await setup();
    expect(resolverBitacora).not.toHaveBeenCalled();
    expect(bitacoraService.getBitacoraPaginada).not.toHaveBeenCalled();
    expect(el.querySelector('.bitacora-section')).toBeNull();
    expect(el.querySelector('.ordenes-section')).not.toBeNull();
  });

  it('al seleccionar "Bitácora" carga la primera página con ({}, 0, 10) y marca el tab activo', async () => {
    await setup();
    abrirBitacora();
    expect(bitacoraService.getBitacoraPaginada).toHaveBeenCalledTimes(1);
    expect(bitacoraService.getBitacoraPaginada).toHaveBeenCalledWith({}, 0, 10);
    expect(tab('Bitácora').classList.contains('tab-activo')).toBe(true);
    expect(tab('Bitácora').getAttribute('aria-selected')).toBe('true');
    expect(tab('Órdenes').classList.contains('tab-activo')).toBe(false);
    expect(el.querySelector('.ordenes-section')).toBeNull();
    expect(el.querySelector('.bitacora-section h2')?.textContent?.trim()).toBe('Bitácora de Operaciones');
  });

  it('volver a Órdenes y reabrir la bitácora no la recarga y conserva sus registros', async () => {
    await setup();
    abrirBitacora();
    tab('Órdenes').click();
    fixture.detectChanges();
    expect(el.querySelector('.bitacora-section')).toBeNull();
    abrirBitacora();
    expect(bitacoraService.getBitacoraPaginada).toHaveBeenCalledTimes(1);
    expect(filas().length).toBe(2);
  });

  it('renderiza las filas: fecha, folio, usuario/email, operación con clase op-*, transición y detalle', async () => {
    await setup();
    abrirBitacora();
    const [primera, segunda] = filas();
    expect(filas().length).toBe(2);
    expect(celdas(primera)).toEqual([
      '15/01/2025 10:30', 'OC-2025-0005', 'Ana Autorizadoraana@modoc.com', 'APROBACION', 'ENVIADA → APROBADA', 'Todo en orden'
    ]);
    expect(celdas(segunda)).toEqual([
      '16/01/2025 08:05', 'OC-2025-0006', 'Carlos Compradorcarlos@modoc.com', 'CREACION', '— → BORRADOR', ''
    ]);
    const usuario = primera.querySelectorAll('td')[2];
    expect(usuario.querySelector('div')?.textContent?.trim()).toBe('Ana Autorizadora');
    expect(usuario.querySelector('small.text-muted')?.textContent?.trim()).toBe('ana@modoc.com');
    const op1 = primera.querySelector('span.operacion')!;
    expect(op1.className).toBe('operacion op-aprobacion');
    expect(segunda.querySelector('span.operacion')!.className).toBe('operacion op-creacion');
    expect(segunda.querySelector('td.nowrap .text-muted')?.textContent?.trim()).toBe('—');
    const folio = primera.querySelector('button.folio-link') as HTMLButtonElement;
    expect(folio.getAttribute('title')).toBe('Copiar folio');
    expect(el.querySelector('.bitacora-section .empty-state')).toBeNull();
    expect(el.querySelector('.bitacora-section app-paginador .paginador-total')?.textContent?.trim()).toBe('25 resultados');
  });

  it('sin registros muestra el estado vacío y no la tabla', async () => {
    await setup(of(pagina([])));
    abrirBitacora();
    expect(el.querySelector('.bitacora-section .empty-state')?.textContent?.trim())
      .toBe('No hay registros en la bitácora que coincidan con los filtros');
    expect(el.querySelector('.tabla-bitacora')).toBeNull();
  });

  it('el paginador pide la página siguiente y el cambio de tamaño vuelve a la página 0', async () => {
    await setup();
    abrirBitacora();
    boton('Siguiente').click();
    fixture.detectChanges();
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1)).toEqual([{}, 1, 10]);
    cambiar(el.querySelector('.bitacora-section select#paginador-tamano') as HTMLSelectElement, '20');
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1)).toEqual([{}, 0, 20]);
  });

  it('cambiar un filtro vuelve a la página 0 con los filtros acumulados; vacío lo quita; "Limpiar" los borra', async () => {
    await setup();
    abrirBitacora();
    boton('Siguiente').click();
    fixture.detectChanges();
    const [folio, desde, hasta] = inputs();
    expect(folio.placeholder).toBe('Buscar folio...');
    cambiar(folio, 'OC-2025-0005');
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1)).toEqual([{ folio: 'OC-2025-0005' }, 0, 10]);
    cambiar(desde, '2025-01-01');
    cambiar(hasta, '2025-01-31');
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1))
      .toEqual([{ folio: 'OC-2025-0005', fechaDesde: '2025-01-01', fechaHasta: '2025-01-31' }, 0, 10]);
    cambiar(folio, '');
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1))
      .toEqual([{ folio: undefined, fechaDesde: '2025-01-01', fechaHasta: '2025-01-31' }, 0, 10]);
    boton('Limpiar').click();
    fixture.detectChanges();
    expect(bitacoraService.getBitacoraPaginada.mock.calls.at(-1)).toEqual([{}, 0, 10]);
    expect(inputs().map(i => i.value)).toEqual(['', '', '']);
  });

  it('un fallo al cargar muestra el toast "Error al cargar la bitácora" y deja la tabla vacía', async () => {
    const apiError: ApiError = {
      timestamp: '2025-01-15T10:00:00Z', status: 500, error: 'X', message: 'Fallo interno', path: '/api/bitacora', details: ['db']
    };
    await setup(throwError(() => apiError));
    abrirBitacora();
    expect(notifications.notificaciones()).toEqual([expect.objectContaining({
      tipo: 'error', titulo: 'Error al cargar la bitácora', mensaje: 'Fallo interno', detalles: ['db']
    })]);
    expect(el.querySelector('.tabla-bitacora')).toBeNull();
    expect(el.querySelector('.bitacora-section .empty-state')).not.toBeNull();
  });

  describe('copiar folio', () => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
    afterEach(() => {
      if (original) Object.defineProperty(navigator, 'clipboard', original);
      else delete (navigator as any).clipboard;
    });

    const clickFolio = () => (filas()[0].querySelector('button.folio-link') as HTMLButtonElement).click();

    it('con portapapeles: copia el folio y muestra "Folio X copiado al portapapeles"', async () => {
      const writeText = vi.fn().mockResolvedValue(undefined);
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await setup();
      abrirBitacora();
      clickFolio();
      await Promise.resolve();
      await Promise.resolve();
      expect(writeText).toHaveBeenCalledWith('OC-2025-0005');
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({
        tipo: 'success', titulo: 'Folio OC-2025-0005 copiado al portapapeles'
      })]);
    });

    it('si la copia falla muestra el toast informativo "Folio: X"', async () => {
      const writeText = vi.fn().mockRejectedValue(new Error('denegado'));
      Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
      await setup();
      abrirBitacora();
      clickFolio();
      await Promise.resolve();
      await Promise.resolve();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({ tipo: 'info', titulo: 'Folio: OC-2025-0005' })]);
    });

    it('sin portapapeles muestra el toast informativo "Folio: X"', async () => {
      Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
      await setup();
      abrirBitacora();
      clickFolio();
      expect(notifications.notificaciones()).toEqual([expect.objectContaining({ tipo: 'info', titulo: 'Folio: OC-2025-0005' })]);
    });
  });
});
