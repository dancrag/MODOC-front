import { signal } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PanelAutorizadorComponent } from './panel-autorizador.component';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';

describe('PanelAutorizadorComponent — detalle de partidas', () => {
  let fixture: ComponentFixture<PanelAutorizadorComponent>;
  let component: PanelAutorizadorComponent;
  let el: HTMLElement;

  const authService = { currentUser: signal<any>(null), logout: vi.fn() };
  const ordenService = { getOrdenes: vi.fn(), aprobarOrden: vi.fn(), rechazarOrden: vi.fn() };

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
    ordenService.getOrdenes.mockReset().mockReturnValue(of(ordenes));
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

  it('PRESERVE: solo lista órdenes ENVIADA', async () => {
    await setup([enviada, borrador]);
    render();
    const cards = Array.from(el.querySelectorAll('.orden-card'));
    expect(cards.length).toBe(1);
    expect(cards[0].textContent).toContain('OC-2025-0005');
    expect(el.textContent).not.toContain('OC-2025-0006');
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
    expect(component.ordenes().map(o => o.folio)).toEqual(['OC-2025-0005']);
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
});
