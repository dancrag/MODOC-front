import { Component, signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { Subject, throwError } from 'rxjs';
import { OrdenCardComponent } from './orden-card.component';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { DESCARGAR_ARCHIVO } from '../../utils/descarga';
import { ApiError } from '../../models/api-error';

const base: any = {
  tipo: 'COMPRA', proveedor: 'ACME', fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
  partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10, importe: 20 }],
  partidasHoras: [], subtotal: 1000, iva: 160, total: 1160
};
const aprobada: any = {
  ...base, id: 11, folio: 'OC-2025-0011', estatus: 'APROBADA',
  fechaAprobacion: '2025-01-18T09:30:00', usuarioAprobacion: 'autorizador1'
};
const aprobada2: any = { ...base, id: 12, folio: 'OC-2025-0012', estatus: 'APROBADA' };
const borrador: any = { ...base, id: 20, folio: 'OC-2025-0020', estatus: 'BORRADOR' };

const TEXTO = '📄 Exportar PDF';

@Component({
  standalone: true,
  imports: [OrdenCardComponent],
  template: `
    @for (orden of ordenes(); track orden.id) {
      <app-orden-card [orden]="orden">
        <div class="orden-actions proyectada">Acciones de {{ orden.folio }}</div>
      </app-orden-card>
    }
  `
})
class HostComponent {
  readonly ordenes = signal<any[]>([]);
}

describe('OrdenCardComponent', () => {
  let fixture: ComponentFixture<HostComponent>;
  let el: HTMLElement;
  let notifications: NotificationService;
  const descargar = vi.fn();
  const ordenService = { descargarPdf: vi.fn() };

  async function setup(ordenes: any[]): Promise<void> {
    descargar.mockReset();
    ordenService.descargarPdf.mockReset();
    await TestBed.configureTestingModule({
      imports: [HostComponent],
      providers: [
        { provide: OrdenService, useValue: ordenService },
        { provide: DESCARGAR_ARCHIVO, useValue: descargar }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.componentInstance.ordenes.set(ordenes);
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
  const textos = (root: Element, sel: string) =>
    Array.from(root.querySelectorAll(sel)).map(n =>
      Array.from(n.children).map(c => c.textContent!.trim()).join(' '));

  it('renderiza encabezado (folio, proveedor), badge de estatus, los 4 detalles y las partidas', async () => {
    await setup([borrador]);
    const card = tarjeta('OC-2025-0020');
    expect(card.tagName.toLowerCase()).toBe('app-orden-card');
    expect(card.querySelector('.orden-header h3')?.textContent?.trim()).toBe('OC-2025-0020');
    expect(card.querySelector('.orden-header .text-muted')?.textContent?.trim()).toBe('ACME');
    const badge = card.querySelector('.orden-header .orden-status')!;
    expect(badge.textContent?.trim()).toBe('BORRADOR');
    expect(badge.classList.contains('status-borrador')).toBe(true);
    expect(textos(card, '.orden-details .detail')).toEqual([
      'Tipo: COMPRA',
      'Solicitud: 15/01/2025',
      'Requerida: 20/01/2025',
      'Total: $1,160.00'
    ]);
    expect(card.querySelector('.orden-details .detail .amount')?.textContent?.trim()).toBe('$1,160.00');
    expect(card.querySelector('app-orden-partidas')).toBeTruthy();
  });

  it('"Aprobada por X el dd/MM/yyyy" solo en APROBADA con datos de aprobación', async () => {
    await setup([aprobada, aprobada2, { ...borrador, usuarioAprobacion: 'x', fechaAprobacion: '2025-01-18' }]);
    expect(tarjeta('OC-2025-0011').querySelector('.aprobacion')?.textContent?.trim())
      .toBe('Aprobada por autorizador1 el 18/01/2025');
    expect(tarjeta('OC-2025-0012').querySelector('.aprobacion')).toBeNull();
    expect(tarjeta('OC-2025-0020').querySelector('.aprobacion')).toBeNull();
  });

  it('el botón "📄 Exportar PDF" aparece solo en APROBADA', async () => {
    await setup([aprobada, borrador]);
    expect(botonPdf('OC-2025-0011')?.textContent?.trim()).toBe(TEXTO);
    expect(botonPdf('OC-2025-0011')?.disabled).toBe(false);
    expect(botonPdf('OC-2025-0011')?.closest('.orden-actions')).toBeTruthy();
    expect(botonPdf('OC-2025-0020')).toBeNull();
    expect(tarjeta('OC-2025-0020').textContent).not.toContain(TEXTO);
  });

  it('exportar descarga el blob con su nombre y deshabilita solo ese botón mientras genera', async () => {
    await setup([aprobada, aprobada2]);
    const respuesta = new Subject<{ blob: Blob; nombreArchivo: string }>();
    ordenService.descargarPdf.mockReturnValue(respuesta);

    botonPdf('OC-2025-0011')!.click();
    render();
    expect(ordenService.descargarPdf).toHaveBeenCalledTimes(1);
    expect(ordenService.descargarPdf).toHaveBeenCalledWith(11, 'OC-2025-0011.pdf');
    expect(botonPdf('OC-2025-0011')!.disabled).toBe(true);
    expect(botonPdf('OC-2025-0011')!.textContent?.trim()).toBe('Generando...');
    expect(botonPdf('OC-2025-0012')!.disabled).toBe(false);
    expect(botonPdf('OC-2025-0012')!.textContent?.trim()).toBe(TEXTO);

    // un segundo clic mientras genera no repite la petición
    botonPdf('OC-2025-0011')!.click();
    render();
    expect(ordenService.descargarPdf).toHaveBeenCalledTimes(1);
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

  it('error al exportar → toast "Error al exportar el PDF" con el mensaje del backend y el botón se rehabilita', async () => {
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

  it('proyecta el contenido del rol al final de la tarjeta, después de las partidas y del bloque APROBADA', async () => {
    await setup([aprobada]);
    const card = tarjeta('OC-2025-0011');
    const proyectada = card.querySelector('.proyectada')!;
    expect(proyectada.textContent?.trim()).toBe('Acciones de OC-2025-0011');
    const hijos = Array.from(card.children).map(c => c.className.split(' ')[0] || c.tagName.toLowerCase());
    expect(hijos).toEqual(['orden-header', 'orden-details', 'app-orden-partidas', 'aprobacion', 'orden-actions', 'orden-actions']);
    expect(card.lastElementChild).toBe(proyectada);
  });
});
