import { Type, signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of, throwError } from 'rxjs';
import { PanelCompradorComponent } from './panel-comprador/panel-comprador.component';
import { PanelAutorizadorComponent } from './panel-autorizador/panel-autorizador.component';
import { AuthService } from '../services/auth.service';
import { OrdenService } from '../services/orden.service';
import { NotificationService } from '../services/notification.service';
import { DESCARGAR_ARCHIVO } from '../utils/descarga';
import { ApiError } from '../models/api-error';

// jsdom no implementa showModal/close de <dialog> (lo usa el panel del comprador).
const proto = HTMLDialogElement.prototype as any;
if (typeof proto.showModal !== 'function') proto.showModal = function (this: HTMLDialogElement) { this.setAttribute('open', ''); };
if (typeof proto.close !== 'function') proto.close = function (this: HTMLDialogElement) { this.removeAttribute('open'); };

const base: any = {
  tipo: 'COMPRA', proveedor: 'ACME', fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
  partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10, importe: 20 }],
  partidasHoras: [], subtotal: 20, iva: 3.2, total: 23.2
};
const aprobada: any = {
  ...base, id: 11, folio: 'OC-2025-0011', estatus: 'APROBADA',
  fechaAprobacion: '2025-01-18T09:30:00', usuarioAprobacion: 'autorizador1'
};
const aprobada2: any = { ...base, id: 12, folio: 'OC-2025-0012', estatus: 'APROBADA' };
const otras: any[] = ['BORRADOR', 'ENVIADA', 'RECHAZADA'].map((estatus, i) => ({
  ...base, id: 20 + i, folio: `OC-2025-002${i}`, estatus
}));

const TEXTO = '📄 Exportar PDF';

const paneles: [string, Type<unknown>][] = [
  ['PanelCompradorComponent', PanelCompradorComponent],
  ['PanelAutorizadorComponent', PanelAutorizadorComponent]
];

for (const [nombre, Panel] of paneles) {
  describe(`${nombre} — Exportar PDF (S27)`, () => {
    let fixture: ComponentFixture<any>;
    let el: HTMLElement;
    let notifications: NotificationService;
    const descargar = vi.fn();
    const ordenService = {
      getOrdenesPaginadas: vi.fn(), descargarPdf: vi.fn(),
      aprobarOrden: vi.fn(), rechazarOrden: vi.fn(), createOrden: vi.fn(),
      actualizarOrden: vi.fn(), enviarOrden: vi.fn(), corregirOrden: vi.fn()
    };

    async function setup(ordenes: any[]): Promise<void> {
      descargar.mockReset();
      ordenService.descargarPdf.mockReset();
      ordenService.getOrdenesPaginadas.mockReset().mockReturnValue(
        of({ content: ordenes, page: 0, size: 10, totalElements: ordenes.length, totalPages: 1 })
      );
      await TestBed.configureTestingModule({
        imports: [Panel],
        providers: [
          provideRouter([]),
          { provide: AuthService, useValue: { currentUser: signal({ nombre: 'U', roles: [] }), logout: vi.fn() } },
          { provide: OrdenService, useValue: ordenService },
          { provide: DESCARGAR_ARCHIVO, useValue: descargar }
        ]
      }).compileComponents();
      fixture = TestBed.createComponent(Panel);
      el = fixture.nativeElement as HTMLElement;
      notifications = TestBed.inject(NotificationService);
      render();
    }

    function render(): void {
      fixture.componentRef.changeDetectorRef.markForCheck();
      fixture.detectChanges();
    }

    const tarjeta = (folio: string) =>
      Array.from(el.querySelectorAll('.orden-card')).find(c => c.textContent!.includes(folio))!;
    const botonPdf = (folio: string) =>
      tarjeta(folio).querySelector('button.btn-pdf') as HTMLButtonElement | null;

    it('el botón "📄 Exportar PDF" aparece solo en las tarjetas APROBADA', async () => {
      await setup([aprobada, ...otras]);
      expect(botonPdf('OC-2025-0011')?.textContent?.trim()).toBe(TEXTO);
      expect(botonPdf('OC-2025-0011')?.disabled).toBe(false);
      for (const o of otras) {
        expect(botonPdf(o.folio)).toBeNull();
        expect(tarjeta(o.folio).textContent).not.toContain(TEXTO);
      }
    });

    it('al hacer clic pide el PDF, lo descarga con su nombre y mientras tanto queda deshabilitado con "Generando..."', async () => {
      await setup([aprobada, aprobada2]);
      const respuesta = new Subject<{ blob: Blob; nombreArchivo: string }>();
      ordenService.descargarPdf.mockReturnValue(respuesta);

      botonPdf('OC-2025-0011')!.click();
      render();
      expect(ordenService.descargarPdf).toHaveBeenCalledTimes(1);
      expect(ordenService.descargarPdf).toHaveBeenCalledWith(11, 'OC-2025-0011.pdf');
      expect(botonPdf('OC-2025-0011')!.disabled).toBe(true);
      expect(botonPdf('OC-2025-0011')!.textContent?.trim()).toBe('Generando...');
      // solo se bloquea la orden que se está generando
      expect(botonPdf('OC-2025-0012')!.disabled).toBe(false);
      expect(botonPdf('OC-2025-0012')!.textContent?.trim()).toBe(TEXTO);
      expect(descargar).not.toHaveBeenCalled();

      const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
      respuesta.next({ blob, nombreArchivo: 'OC-2025-0011.pdf' });
      respuesta.complete();
      render();
      expect(descargar).toHaveBeenCalledTimes(1);
      expect(descargar).toHaveBeenCalledWith(blob, 'OC-2025-0011.pdf');
      expect(botonPdf('OC-2025-0011')!.disabled).toBe(false);
      expect(botonPdf('OC-2025-0011')!.textContent?.trim()).toBe(TEXTO);
      expect(notifications.notificaciones()).toEqual([]);
    });

    it('error (409) → toast "Error al exportar el PDF" con el mensaje del backend y el botón vuelve a habilitarse', async () => {
      vi.useFakeTimers();
      try {
        await setup([aprobada]);
        const err: ApiError = {
          timestamp: '2025-01-15T10:00:00Z', status: 409, error: 'Conflict',
          message: 'Solo se pueden exportar órdenes APROBADAS', path: '/api/ordenes/11/pdf', details: []
        };
        ordenService.descargarPdf.mockReturnValue(throwError(() => err));
        botonPdf('OC-2025-0011')!.click();
        render();
        expect(notifications.notificaciones()).toEqual([expect.objectContaining({
          tipo: 'error', titulo: 'Error al exportar el PDF', mensaje: 'Solo se pueden exportar órdenes APROBADAS', detalles: []
        })]);
        expect(descargar).not.toHaveBeenCalled();
        expect(botonPdf('OC-2025-0011')!.disabled).toBe(false);
        expect(botonPdf('OC-2025-0011')!.textContent?.trim()).toBe(TEXTO);
      } finally {
        vi.clearAllTimers();
        vi.useRealTimers();
      }
    });

    it('muestra "Aprobada por X el dd/MM/yyyy" cuando existen los datos de aprobación', async () => {
      await setup([aprobada, aprobada2]);
      expect(tarjeta('OC-2025-0011').querySelector('.aprobacion')?.textContent?.trim())
        .toBe('Aprobada por autorizador1 el 18/01/2025');
      expect(tarjeta('OC-2025-0012').querySelector('.aprobacion')).toBeNull();
    });
  });
}
