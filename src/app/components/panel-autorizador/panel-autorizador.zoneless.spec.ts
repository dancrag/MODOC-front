import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { PanelAutorizadorComponent } from './panel-autorizador.component';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';

// Zoneless: an async HTTP reply must update the view by itself, without manual detectChanges.
describe('PanelAutorizadorComponent — async replies render without markForCheck', () => {
  it('shows the approval alert when the backend answers later', async () => {
    const respuesta = new Subject<any>();
    const enviada: any = {
      id: 7, folio: 'OC-7', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'ENVIADA',
      fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20', partidasMaterial: [], partidasHoras: [], total: 10
    };
    await TestBed.configureTestingModule({
      imports: [PanelAutorizadorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { currentUser: signal({ nombre: 'A', roles: ['AUTORIZADOR'] }), logout: vi.fn() } },
        { provide: OrdenService, useValue: { getOrdenesPaginadas: () => of({ content: [enviada], page: 0, size: 10, totalElements: 1, totalPages: 1 }), aprobarOrden: () => respuesta, rechazarOrden: vi.fn() } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PanelAutorizadorComponent);
    fixture.autoDetectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;

    fixture.componentInstance.onAprobar(enviada);
    respuesta.next({ ...enviada, estatus: 'APROBADA' });
    respuesta.complete();
    await fixture.whenStable();
    expect(el.querySelector('.alert-success')?.textContent?.trim()).toBe('✓ Orden OC-7 aprobada exitosamente.');
    expect((el.querySelector('.orden-actions button') as HTMLButtonElement).disabled).toBe(false);
  });
});
