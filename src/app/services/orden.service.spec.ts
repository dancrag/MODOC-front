import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrdenService } from './orden.service';
import { EstadusOrden, Pagina, Orden, TipoOrden } from '../models';

const URL = 'http://localhost:8080/api/ordenes';

describe('OrdenService.getOrdenesPaginadas (S22/S23)', () => {
  let service: OrdenService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(OrdenService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('envía page y size y omite filtros vacíos', () => {
    service.getOrdenesPaginadas({ proveedor: '', estatus: undefined, tipo: '' as any }, 0, 10).subscribe();
    const req = http.expectOne(r => r.url === URL);
    expect(req.request.method).toBe('GET');
    expect(req.request.params.keys().sort()).toEqual(['page', 'size']);
    expect(req.request.params.get('page')).toBe('0');
    expect(req.request.params.get('size')).toBe('10');
    expect(req.request.urlWithParams).toBe(`${URL}?page=0&size=10`);
    req.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
  });

  it('envía proveedor, estatus y tipo cuando tienen valor y devuelve la Pagina', () => {
    const pagina: Pagina<Orden> = {
      content: [{ folio: 'OC-2025-0001' } as Orden], page: 2, size: 20, totalElements: 41, totalPages: 3
    };
    let recibida: Pagina<Orden> | undefined;
    service
      .getOrdenesPaginadas({ proveedor: 'acme', estatus: EstadusOrden.ENVIADA, tipo: TipoOrden.COMPRA }, 2, 20)
      .subscribe(p => (recibida = p));
    const req = http.expectOne(r => r.url === URL);
    expect(req.request.urlWithParams).toBe(`${URL}?page=2&size=20&proveedor=acme&estatus=ENVIADA&tipo=COMPRA`);
    req.flush(pagina);
    expect(recibida).toEqual(pagina);
  });

  it('recorta espacios del proveedor y omite uno solo con espacios', () => {
    service.getOrdenesPaginadas({ proveedor: '   ' }, 1, 5).subscribe();
    const req = http.expectOne(r => r.url === URL);
    expect(req.request.urlWithParams).toBe(`${URL}?page=1&size=5`);
    req.flush({ content: [], page: 1, size: 5, totalElements: 0, totalPages: 0 });

    service.getOrdenesPaginadas({ proveedor: ' acme ' }, 0, 10).subscribe();
    const req2 = http.expectOne(r => r.url === URL);
    expect(req2.request.params.get('proveedor')).toBe('acme');
    req2.flush({ content: [], page: 0, size: 10, totalElements: 0, totalPages: 0 });
  });
});
