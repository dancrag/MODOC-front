import { TestBed } from '@angular/core/testing';
import { HttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { appConfig } from '../app.config';
import { NotificationService } from '../services/notification.service';
import { ToastContainerComponent } from '../components/toast-container/toast-container.component';

// Contrato S19-S21: cuerpos con el formato real del backend, pasados por el interceptor
// configurado en appConfig y mostrados como toast con el texto propio de la acción.
const URL = 'http://localhost:8080/api/ordenes';

const cuerpo = (status: number, error: string, message: string, path: string, details: string[] = []) =>
  ({ timestamp: '2025-01-15T10:00:00.123Z', status, error, message, path, details });

const casos = [
  cuerpo(400, 'Bad Request', 'Los datos enviados no son válidos', '/api/ordenes', ['Proveedor es obligatorio', 'Tipo de orden es obligatorio']),
  cuerpo(401, 'Unauthorized', 'Se requiere autenticación: token ausente o inválido', '/api/ordenes'),
  cuerpo(404, 'Not Found', 'Orden no encontrada', '/api/ordenes/999999'),
  cuerpo(409, 'Conflict', 'El nombre de usuario ya existe', '/auth/register'),
  cuerpo(500, 'Internal Server Error', 'Error interno del servidor', '/api/ordenes')
];

describe('Contrato de errores back → front (S19-S21)', () => {
  let http: HttpClient;
  let ctrl: HttpTestingController;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ToastContainerComponent],
      providers: [...appConfig.providers, provideHttpClientTesting()]
    }).compileComponents();
    http = TestBed.inject(HttpClient);
    ctrl = TestBed.inject(HttpTestingController);
  });

  afterEach(() => ctrl.verify());

  for (const body of casos) {
    for (const comoTexto of [false, true]) {
      it(`${body.status} (${comoTexto ? 'texto' : 'JSON'}) llega intacto y se muestra como toast`, async () => {
        let err: any;
        http.get(URL).subscribe({ error: e => (err = e) });
        ctrl.expectOne(URL).flush(comoTexto ? JSON.stringify(body) : body, { status: body.status, statusText: body.error });
        expect(err).toEqual(body);

        const fixture = TestBed.createComponent(ToastContainerComponent);
        TestBed.inject(NotificationService).errorHttp('Error al cargar las órdenes', err);
        fixture.detectChanges();
        await fixture.whenStable();
        const el = fixture.nativeElement as HTMLElement;
        const toast = el.querySelector('.toast')!;
        expect(toast.getAttribute('role')).toBe('alert');
        expect(toast.querySelector('.toast-title')?.textContent?.trim()).toBe('Error al cargar las órdenes');
        expect(toast.querySelector('.toast-message')?.textContent?.trim()).toBe(body.message);
        expect(Array.from(toast.querySelectorAll('.toast-details li')).map(li => li.textContent?.trim())).toEqual(body.details);
      });
    }
  }
});
