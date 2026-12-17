import { TestBed, ComponentFixture } from '@angular/core/testing';
import { FiltrosOrdenesComponent } from './filtros-ordenes.component';
import { EstadusOrden, FiltrosOrden, TipoOrden } from '../../models';

describe('FiltrosOrdenesComponent (S23)', () => {
  let fixture: ComponentFixture<FiltrosOrdenesComponent>;
  let el: HTMLElement;
  let emitidos: FiltrosOrden[];

  async function setup(filtros?: FiltrosOrden): Promise<void> {
    await TestBed.configureTestingModule({ imports: [FiltrosOrdenesComponent] }).compileComponents();
    fixture = TestBed.createComponent(FiltrosOrdenesComponent);
    if (filtros) fixture.componentRef.setInput('filtros', filtros);
    el = fixture.nativeElement as HTMLElement;
    emitidos = [];
    fixture.componentInstance.filtrosChange.subscribe(f => emitidos.push(f));
    fixture.detectChanges();
  }

  const proveedor = () => el.querySelector('input#filtro-proveedor') as HTMLInputElement;
  const estatus = () => el.querySelector('select#filtro-estatus') as HTMLSelectElement;
  const tipo = () => el.querySelector('select#filtro-tipo') as HTMLSelectElement;
  const opciones = (s: HTMLSelectElement) => Array.from(s.options).map(o => o.textContent!.trim());
  const etiqueta = (id: string) => el.querySelector(`label[for="${id}"]`)?.textContent?.trim();

  function escribir(valor: string): void {
    proveedor().value = valor;
    proveedor().dispatchEvent(new Event('input'));
  }
  function elegir(s: HTMLSelectElement, valor: string): void {
    s.value = valor;
    s.dispatchEvent(new Event('change'));
  }

  afterEach(() => {
    vi.clearAllTimers();
    vi.useRealTimers();
  });

  it('tiene etiquetas accesibles y las opciones "Todos" + cada estado/tipo', async () => {
    await setup();
    expect(etiqueta('filtro-proveedor')).toBe('Proveedor');
    expect(etiqueta('filtro-estatus')).toBe('Estado');
    expect(etiqueta('filtro-tipo')).toBe('Tipo');
    expect(opciones(estatus())).toEqual(['Todos', ...Object.values(EstadusOrden)]);
    expect(opciones(tipo())).toEqual(['Todos', ...Object.values(TipoOrden)]);
    expect(estatus().value).toBe('');
    expect(tipo().value).toBe('');
  });

  it('refleja los filtros iniciales (estatus ENVIADA)', async () => {
    await setup({ estatus: EstadusOrden.ENVIADA });
    expect(estatus().value).toBe('ENVIADA');
    expect(tipo().value).toBe('');
    expect(emitidos).toEqual([]);
  });

  it('proveedor: emite una sola vez tras ~300 ms sin escribir', async () => {
    vi.useFakeTimers();
    await setup();
    escribir('ac');
    vi.advanceTimersByTime(200);
    escribir('acme');
    vi.advanceTimersByTime(299);
    expect(emitidos).toEqual([]);
    vi.advanceTimersByTime(1);
    expect(emitidos).toEqual([{ proveedor: 'acme' }]);
  });

  it('estado y tipo emiten de inmediato con los demás filtros; "Todos" quita la clave', async () => {
    vi.useFakeTimers();
    await setup({ estatus: EstadusOrden.ENVIADA });
    elegir(tipo(), 'COMPRA');
    expect(emitidos).toEqual([{ estatus: 'ENVIADA', tipo: 'COMPRA' }]);
    elegir(estatus(), '');
    expect(emitidos[1]).toEqual({ tipo: 'COMPRA' });
  });

  it('un cambio de select durante el debounce emite una vez con el proveedor escrito', async () => {
    vi.useFakeTimers();
    await setup();
    escribir('acme');
    elegir(estatus(), 'RECHAZADA');
    vi.advanceTimersByTime(1000);
    expect(emitidos).toEqual([{ proveedor: 'acme', estatus: 'RECHAZADA' }]);
  });

  it('borrar el proveedor emite sin la clave proveedor', async () => {
    vi.useFakeTimers();
    await setup({ proveedor: 'acme' });
    expect(proveedor().value).toBe('acme');
    escribir('  ');
    vi.advanceTimersByTime(300);
    expect(emitidos).toEqual([{}]);
  });
});
