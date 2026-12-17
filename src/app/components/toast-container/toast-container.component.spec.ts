import { TestBed, ComponentFixture } from '@angular/core/testing';
import { ToastContainerComponent } from './toast-container.component';
import { NotificationService } from '../../services/notification.service';

describe('ToastContainerComponent (S21)', () => {
  let fixture: ComponentFixture<ToastContainerComponent>;
  let el: HTMLElement;
  let service: NotificationService;

  beforeEach(async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({ imports: [ToastContainerComponent] }).compileComponents();
    fixture = TestBed.createComponent(ToastContainerComponent);
    el = fixture.nativeElement as HTMLElement;
    service = TestBed.inject(NotificationService);
    fixture.detectChanges();
  });

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('renderiza título, mensaje y lista de detalles con role="alert" en errores', () => {
    service.error('Error al crear la orden', { mensaje: 'Datos inválidos', detalles: ['proveedor: es obligatorio', 'fecha: inválida'] });
    fixture.detectChanges();
    const toast = el.querySelector('.toast')!;
    expect(toast).not.toBeNull();
    expect(toast.classList).toContain('toast-error');
    expect(toast.getAttribute('role')).toBe('alert');
    expect(toast.getAttribute('aria-live')).toBe('assertive');
    expect(toast.querySelector('.toast-title')?.textContent?.trim()).toBe('Error al crear la orden');
    expect(toast.querySelector('.toast-message')?.textContent?.trim()).toBe('Datos inválidos');
    expect(Array.from(toast.querySelectorAll('.toast-details li')).map(li => li.textContent?.trim()))
      .toEqual(['proveedor: es obligatorio', 'fecha: inválida']);
  });

  it('sin mensaje ni detalles solo muestra el título; success usa role="status"', () => {
    service.success('Guardado');
    fixture.detectChanges();
    const toast = el.querySelector('.toast')!;
    expect(toast.classList).toContain('toast-success');
    expect(toast.getAttribute('role')).toBe('status');
    expect(toast.querySelector('.toast-message')).toBeNull();
    expect(toast.querySelector('.toast-details')).toBeNull();
  });

  it('el botón cerrar elimina el toast', () => {
    service.error('A');
    service.error('B');
    fixture.detectChanges();
    const cerrar = el.querySelector('.toast .toast-close') as HTMLButtonElement;
    expect(cerrar.getAttribute('aria-label')).toBe('Cerrar notificación');
    cerrar.click();
    fixture.detectChanges();
    expect(Array.from(el.querySelectorAll('.toast-title')).map(t => t.textContent?.trim())).toEqual(['B']);
  });

  it('desaparece solo tras el auto-dismiss', () => {
    service.error('A');
    fixture.detectChanges();
    vi.advanceTimersByTime(6000);
    fixture.detectChanges();
    expect(el.querySelectorAll('.toast').length).toBe(0);
  });
});
