import { TestBed, ComponentFixture } from '@angular/core/testing';
import { MotivoRechazoComponent } from './motivo-rechazo.component';

describe('MotivoRechazoComponent (S6)', () => {
  let fixture: ComponentFixture<MotivoRechazoComponent>;
  let el: HTMLElement;

  async function setup(motivo: string): Promise<void> {
    await TestBed.configureTestingModule({ imports: [MotivoRechazoComponent] }).compileComponents();
    fixture = TestBed.createComponent(MotivoRechazoComponent);
    fixture.componentRef.setInput('motivo', motivo);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  it('el host es .motivo-rechazo con la etiqueta "📋 Motivo del Rechazo:" y el texto del motivo', async () => {
    await setup('Precio muy alto');
    expect(el.classList.contains('motivo-rechazo')).toBe(true);
    const parrafos = Array.from(el.querySelectorAll(':scope > p'));
    expect(parrafos.map(p => p.className)).toEqual(['motivo-label', 'motivo-texto']);
    expect(parrafos[0].textContent?.trim()).toBe('📋 Motivo del Rechazo:');
    expect(parrafos[1].textContent?.trim()).toBe('Precio muy alto');
  });

  it('actualiza el texto cuando cambia el input motivo', async () => {
    await setup('Caro');
    fixture.componentRef.setInput('motivo', 'Falta cotización');
    fixture.detectChanges();
    expect(el.querySelector('.motivo-texto')?.textContent?.trim()).toBe('Falta cotización');
  });
});
