import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FiltrosOrdenesComponent } from './filtros-ordenes.component';
import { FiltrosOrden } from '../../models';

// Igual que en los paneles: el filtro emitido vuelve a entrar como input.
@Component({
  standalone: true,
  imports: [FiltrosOrdenesComponent],
  template: `<app-filtros-ordenes [filtros]="f()" (filtrosChange)="on($event)"></app-filtros-ordenes>`
})
class Host {
  readonly f = signal<FiltrosOrden>({});
  emitted: FiltrosOrden[] = [];
  on(v: FiltrosOrden): void {
    this.emitted.push(v);
    this.f.set(v);
  }
}

describe('FiltrosOrdenes ida y vuelta con el panel (S23)', () => {
  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('una pausa después de un espacio no borra el espacio', async () => {
    vi.useFakeTimers();
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fx = TestBed.createComponent(Host);
    fx.detectChanges();
    const input = fx.nativeElement.querySelector('input#filtro-proveedor') as HTMLInputElement;
    const type = (v: string) => {
      input.value = v;
      input.dispatchEvent(new Event('input'));
      fx.detectChanges();
    };
    type('Grupo ');
    vi.advanceTimersByTime(300);
    fx.detectChanges();
    expect(input.value).toBe('Grupo ');
    expect(fx.componentInstance.emitted.at(-1)).toEqual({ proveedor: 'Grupo' });

    type(input.value + 'ACME');
    vi.advanceTimersByTime(300);
    fx.detectChanges();
    expect(input.value).toBe('Grupo ACME');
    expect(fx.componentInstance.emitted.at(-1)).toEqual({ proveedor: 'Grupo ACME' });
  });

  it('si el panel cambia el proveedor a otro valor, el campo lo refleja', async () => {
    await TestBed.configureTestingModule({ imports: [Host] }).compileComponents();
    const fx = TestBed.createComponent(Host);
    fx.detectChanges();
    fx.componentInstance.f.set({ proveedor: 'Beta' });
    fx.detectChanges();
    const input = fx.nativeElement.querySelector('input#filtro-proveedor') as HTMLInputElement;
    expect(input.value).toBe('Beta');
  });
});
