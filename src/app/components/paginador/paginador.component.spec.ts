import { TestBed, ComponentFixture } from '@angular/core/testing';
import { PaginadorComponent } from './paginador.component';

describe('PaginadorComponent (S23)', () => {
  let fixture: ComponentFixture<PaginadorComponent>;
  let el: HTMLElement;
  let paginas: number[];
  let tamanos: number[];

  async function setup(page: number, totalPages: number, totalElements: number, size?: number): Promise<void> {
    await TestBed.configureTestingModule({ imports: [PaginadorComponent] }).compileComponents();
    fixture = TestBed.createComponent(PaginadorComponent);
    fixture.componentRef.setInput('page', page);
    fixture.componentRef.setInput('totalPages', totalPages);
    fixture.componentRef.setInput('totalElements', totalElements);
    if (size !== undefined) fixture.componentRef.setInput('size', size);
    el = fixture.nativeElement as HTMLElement;
    paginas = [];
    tamanos = [];
    fixture.componentInstance.pageChange.subscribe(p => paginas.push(p));
    fixture.componentInstance.sizeChange.subscribe(s => tamanos.push(s));
    fixture.detectChanges();
  }

  const boton = (texto: string) =>
    Array.from(el.querySelectorAll('button')).find(b => b.textContent!.trim() === texto) as HTMLButtonElement;
  const texto = (sel: string) => el.querySelector(sel)?.textContent?.replace(/\s+/g, ' ').trim();
  const selectTamano = () => el.querySelector('select#paginador-tamano') as HTMLSelectElement;

  it('muestra "Página X de Y" (1-based) y el total de resultados', async () => {
    await setup(1, 3, 25);
    expect(texto('.paginador-pagina')).toBe('Página 2 de 3');
    expect(texto('.paginador-total')).toBe('25 resultados');
  });

  it('primera página: Anterior deshabilitado, Siguiente habilitado y emite page+1', async () => {
    await setup(0, 3, 25);
    expect(boton('Anterior').disabled).toBe(true);
    expect(boton('Siguiente').disabled).toBe(false);
    boton('Siguiente').click();
    boton('Anterior').click();
    expect(paginas).toEqual([1]);
  });

  it('última página: Siguiente deshabilitado, Anterior emite page-1', async () => {
    await setup(2, 3, 25);
    expect(boton('Siguiente').disabled).toBe(true);
    expect(boton('Anterior').disabled).toBe(false);
    boton('Anterior').click();
    boton('Siguiente').click();
    expect(paginas).toEqual([1]);
  });

  it('sin resultados: "Página 1 de 1", "0 resultados" y ambos botones deshabilitados', async () => {
    await setup(0, 0, 0);
    expect(texto('.paginador-pagina')).toBe('Página 1 de 1');
    expect(texto('.paginador-total')).toBe('0 resultados');
    expect(boton('Anterior').disabled).toBe(true);
    expect(boton('Siguiente').disabled).toBe(true);
  });

  it('un solo resultado usa singular', async () => {
    await setup(0, 1, 1);
    expect(texto('.paginador-total')).toBe('1 resultado');
  });

  it('selector de tamaño accesible con 5/10/20/50, 10 por defecto, y emite el número elegido', async () => {
    await setup(0, 3, 25);
    expect(el.querySelector('label[for="paginador-tamano"]')?.textContent?.trim()).toBe('Tamaño de página');
    expect(Array.from(selectTamano().options).map(o => o.value)).toEqual(['5', '10', '20', '50']);
    expect(selectTamano().value).toBe('10');
    selectTamano().value = '20';
    selectTamano().dispatchEvent(new Event('change'));
    expect(tamanos).toEqual([20]);
  });

  it('refleja el tamaño recibido', async () => {
    await setup(0, 1, 3, 50);
    expect(selectTamano().value).toBe('50');
  });

  it('botones con nav accesible', async () => {
    await setup(0, 3, 25);
    expect(el.querySelector('nav')?.getAttribute('aria-label')).toBe('Paginación de órdenes');
  });
});
