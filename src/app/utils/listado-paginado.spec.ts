import { EnvironmentInjector, createEnvironmentInjector, runInInjectionContext } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { Pagina } from '../models';
import { ListadoPaginado, OpcionesListadoPaginado, crearListadoPaginado } from './listado-paginado';

interface Filtros {
  texto?: string;
}

const pagina = <T>(content: T[], page = 0, size = 10, totalElements = content.length): Pagina<T> => ({
  content, page, size, totalElements, totalPages: Math.ceil(totalElements / size)
});

describe('crearListadoPaginado (S5)', () => {
  let injector: EnvironmentInjector;

  beforeEach(() => {
    injector = createEnvironmentInjector([], TestBed.inject(EnvironmentInjector));
  });
  afterEach(() => {
    if (!injector.destroyed) injector.destroy();
  });

  function crear(
    cargar: (filtros: Filtros, page: number, size: number) => Observable<Pagina<string>>,
    opciones: Partial<OpcionesListadoPaginado<Filtros>> = {}
  ): ListadoPaginado<string, Filtros> {
    return runInInjectionContext(injector, () => crearListadoPaginado(cargar, { filtros: {}, ...opciones }));
  }

  it('exige un contexto de inyección', () => {
    expect(() => crearListadoPaginado(() => of(pagina<string>([])), { filtros: {} })).toThrow();
  });

  it('estado inicial: filtros dados, page 0, size 10 por defecto, sin página ni carga, y no pide nada hasta cargar()', () => {
    const cargar = vi.fn(() => of(pagina(['a'])));
    const listado = crear(cargar, { filtros: { texto: 'x' } });
    expect(listado.filtros()).toEqual({ texto: 'x' });
    expect(listado.page()).toBe(0);
    expect(listado.size()).toBe(10);
    expect(listado.pagina()).toBeNull();
    expect(listado.cargando()).toBe(false);
    expect(listado.items()).toEqual([]);
    expect(cargar).not.toHaveBeenCalled();
  });

  it('cargar() pide (filtros, page, size) vigentes y publica la página y sus items', () => {
    const cargar = vi.fn(() => of(pagina(['a', 'b'], 0, 20, 2)));
    const listado = crear(cargar, { filtros: { texto: 'x' }, size: 20 });
    listado.cargar();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(cargar).toHaveBeenCalledWith({ texto: 'x' }, 0, 20);
    expect(listado.pagina()).toEqual(pagina(['a', 'b'], 0, 20, 2));
    expect(listado.items()).toEqual(['a', 'b']);
    expect(listado.cargando()).toBe(false);
  });

  it('cargando es true mientras la petición está en curso', () => {
    const respuesta = new Subject<Pagina<string>>();
    const listado = crear(() => respuesta);
    listado.cargar();
    expect(listado.cargando()).toBe(true);
    respuesta.next(pagina(['a']));
    expect(listado.cargando()).toBe(false);
  });

  it('cambiarFiltros() fija los filtros y vuelve a la página 0', () => {
    const cargar = vi.fn((_f: Filtros, page: number, size: number) => of(pagina(['a'], page, size, 30)));
    const listado = crear(cargar);
    listado.cambiarPagina(2);
    listado.cambiarFiltros({ texto: 'acme' });
    expect(cargar).toHaveBeenLastCalledWith({ texto: 'acme' }, 0, 10);
    expect(listado.filtros()).toEqual({ texto: 'acme' });
    expect(listado.page()).toBe(0);
  });

  it('cambiarPagina() pide la página indicada con los filtros y tamaño vigentes', () => {
    const cargar = vi.fn((_f: Filtros, page: number, size: number) => of(pagina(['a'], page, size, 30)));
    const listado = crear(cargar, { filtros: { texto: 'x' } });
    listado.cambiarPagina(1);
    expect(cargar).toHaveBeenLastCalledWith({ texto: 'x' }, 1, 10);
    expect(listado.page()).toBe(1);
  });

  it('cambiarTamano() fija el tamaño y vuelve a la página 0', () => {
    const cargar = vi.fn((_f: Filtros, page: number, size: number) => of(pagina(['a'], page, size, 30)));
    const listado = crear(cargar, { filtros: { texto: 'x' } });
    listado.cambiarPagina(2);
    listado.cambiarTamano(20);
    expect(cargar).toHaveBeenLastCalledWith({ texto: 'x' }, 0, 20);
    expect(listado.size()).toBe(20);
    expect(listado.page()).toBe(0);
  });

  it('una carga nueva cancela la petición anterior en curso (su respuesta tardía se ignora)', () => {
    const primera = new Subject<Pagina<string>>();
    const segunda = new Subject<Pagina<string>>();
    const respuestas = [primera, segunda];
    const listado = crear(() => respuestas.shift()!);
    listado.cargar();
    listado.cambiarFiltros({ texto: 'nuevo' });
    expect(primera.observed).toBe(false);
    expect(segunda.observed).toBe(true);
    primera.next(pagina(['viejo']));
    expect(listado.items()).toEqual([]);
    segunda.next(pagina(['nuevo']));
    expect(listado.items()).toEqual(['nuevo']);
  });

  it('si la página llega vacía con page > 0 retrocede una página y vuelve a pedir', () => {
    const cargar = vi.fn((_f: Filtros, page: number, size: number) =>
      of(page >= 2 ? pagina<string>([], page, size, 20) : pagina(['a'], page, size, 20)));
    const listado = crear(cargar);
    listado.cambiarPagina(2);
    expect(cargar.mock.calls.map(c => c[1])).toEqual([2, 1]);
    expect(listado.page()).toBe(1);
    expect(listado.items()).toEqual(['a']);
    expect(listado.cargando()).toBe(false);
  });

  it('la página 0 vacía se publica tal cual (no retrocede)', () => {
    const cargar = vi.fn(() => of(pagina<string>([])));
    const listado = crear(cargar);
    listado.cargar();
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(listado.page()).toBe(0);
    expect(listado.pagina()).toEqual(pagina<string>([]));
  });

  it('con retrocederSiVacia: false publica la página vacía sin retroceder', () => {
    const cargar = vi.fn((_f: Filtros, page: number, size: number) => of(pagina<string>([], page, size, 20)));
    const listado = crear(cargar, { retrocederSiVacia: false });
    listado.cambiarPagina(2);
    expect(cargar).toHaveBeenCalledTimes(1);
    expect(listado.page()).toBe(2);
    expect(listado.pagina()).toEqual(pagina<string>([], 2, 10, 20));
  });

  it('error: llama onError con el error, deja la página en null y cargando en false', () => {
    const error = new Error('fallo');
    const onError = vi.fn();
    let falla = false;
    const listado = crear(() => (falla ? throwError(() => error) : of(pagina(['a']))), { onError });
    listado.cargar();
    expect(listado.items()).toEqual(['a']);
    falla = true;
    listado.cargar();
    expect(onError).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(error);
    expect(listado.pagina()).toBeNull();
    expect(listado.items()).toEqual([]);
    expect(listado.cargando()).toBe(false);
  });

  it('al destruir el contexto se cancela la petición en curso', () => {
    const respuesta = new Subject<Pagina<string>>();
    const listado = crear(() => respuesta);
    listado.cargar();
    expect(respuesta.observed).toBe(true);
    injector.destroy();
    expect(respuesta.observed).toBe(false);
  });
});
