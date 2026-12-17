import { TestBed } from '@angular/core/testing';
import { HTTP_INTERCEPTORS, HttpHeaders, provideHttpClient, withInterceptorsFromDi } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { OrdenService } from './orden.service';
import { ErrorInterceptor } from '../interceptors/error.interceptor';

const URL_PDF = 'http://localhost:8080/api/ordenes/12/pdf';

describe('OrdenService.descargarPdf (S27)', () => {
  let service: OrdenService;
  let http: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptorsFromDi()),
        { provide: HTTP_INTERCEPTORS, useClass: ErrorInterceptor, multi: true },
        provideHttpClientTesting()
      ]
    });
    service = TestBed.inject(OrdenService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => http.verify());

  it('pide GET /api/ordenes/{id}/pdf como blob y toma el nombre de Content-Disposition', () => {
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    let res: { blob: Blob; nombreArchivo: string } | undefined;
    service.descargarPdf(12, 'OC-2025-0012.pdf').subscribe(r => (res = r));
    const req = http.expectOne(URL_PDF);
    expect(req.request.method).toBe('GET');
    expect(req.request.responseType).toBe('blob');
    req.flush(blob, { headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="OC-2025-0099.pdf"' }) });
    expect(res?.blob).toBe(blob);
    expect(res?.nombreArchivo).toBe('OC-2025-0099.pdf');
  });

  it('sin Content-Disposition (CORS no la expone) usa el nombre de respaldo del llamador', () => {
    let res: { blob: Blob; nombreArchivo: string } | undefined;
    service.descargarPdf(12, 'OC-2025-0012.pdf').subscribe(r => (res = r));
    http.expectOne(URL_PDF).flush(new Blob(['x']));
    expect(res?.nombreArchivo).toBe('OC-2025-0012.pdf');
  });

  it('sin cabecera ni respaldo usa orden-<id>.pdf', () => {
    let res: { blob: Blob; nombreArchivo: string } | undefined;
    service.descargarPdf(12).subscribe(r => (res = r));
    http.expectOne(URL_PDF).flush(new Blob(['x']));
    expect(res?.nombreArchivo).toBe('orden-12.pdf');
  });

  it('409 con cuerpo JSON en Blob llega como ApiError con el message del backend', async () => {
    const cuerpo = {
      timestamp: '2025-01-15T10:00:00Z', status: 409, error: 'Conflict',
      message: 'Solo se pueden exportar órdenes APROBADAS', path: '/api/ordenes/12/pdf', details: []
    };
    const error = new Promise<unknown>(resolve => service.descargarPdf(12).subscribe({ error: resolve }));
    http.expectOne(URL_PDF).flush(new Blob([JSON.stringify(cuerpo)], { type: 'application/json' }), {
      status: 409, statusText: 'Conflict'
    });
    expect(await error).toEqual(cuerpo);
  });
});
