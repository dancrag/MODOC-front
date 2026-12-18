import { TestBed, ComponentFixture } from '@angular/core/testing';
import { of } from 'rxjs';
import { BitacoraComponent } from './bitacora.component';
import { BitacoraService } from '../../services/bitacora.service';

describe('BitacoraComponent (S6)', () => {
  let fixture: ComponentFixture<BitacoraComponent>;
  let el: HTMLElement;
  const bitacoraService = { getBitacoraPaginada: vi.fn() };
  const resolverBitacora = vi.fn();

  beforeEach(async () => {
    bitacoraService.getBitacoraPaginada.mockReset().mockReturnValue(of({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 }));
    resolverBitacora.mockReset();
    await TestBed.configureTestingModule({
      imports: [BitacoraComponent],
      providers: [{ provide: BitacoraService, useFactory: () => { resolverBitacora(); return bitacoraService; } }]
    }).compileComponents();
    fixture = TestBed.createComponent(BitacoraComponent);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  it('inactivo por defecto: no renderiza la sección ni resuelve el servicio', () => {
    expect(el.querySelector('.bitacora-section')).toBeNull();
    expect(resolverBitacora).not.toHaveBeenCalled();
    expect(bitacoraService.getBitacoraPaginada).not.toHaveBeenCalled();
  });

  it('abrir() carga solo la primera vez; activo muestra la sección', () => {
    fixture.componentInstance.abrir();
    fixture.componentInstance.abrir();
    fixture.componentRef.setInput('activo', true);
    fixture.detectChanges();
    expect(bitacoraService.getBitacoraPaginada).toHaveBeenCalledTimes(1);
    expect(bitacoraService.getBitacoraPaginada).toHaveBeenCalledWith({}, 0, 10);
    expect(el.querySelector('.bitacora-section h2')?.textContent?.trim()).toBe('Bitácora de Operaciones');
  });
});
