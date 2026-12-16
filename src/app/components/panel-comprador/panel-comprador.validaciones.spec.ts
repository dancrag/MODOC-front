import { TestBed, ComponentFixture } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { PanelCompradorComponent } from './panel-comprador.component';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';
import { fechaLocalISO } from '../../utils/validaciones';

describe('PanelCompradorComponent — validaciones del formulario', () => {
  let fixture: ComponentFixture<PanelCompradorComponent>;
  let component: PanelCompradorComponent;
  let el: HTMLElement;

  const authService = { getCurrentUser: vi.fn(), logout: vi.fn() };
  const ordenService = {
    getOrdenes: vi.fn(),
    createOrden: vi.fn(),
    actualizarOrden: vi.fn(),
    enviarOrden: vi.fn(),
    corregirOrden: vi.fn()
  };

  async function setup(): Promise<void> {
    authService.getCurrentUser.mockReset().mockReturnValue({ id: 'c1', nombre: 'Comprador', email: 'c@modoc.com', roles: ['COMPRADOR'] });
    ordenService.getOrdenes.mockReset().mockReturnValue(of([]));
    ordenService.createOrden.mockReset();
    ordenService.actualizarOrden.mockReset();
    await TestBed.configureTestingModule({
      imports: [PanelCompradorComponent],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: authService },
        { provide: OrdenService, useValue: ordenService }
      ]
    }).compileComponents();
    fixture = TestBed.createComponent(PanelCompradorComponent);
    component = fixture.componentInstance;
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  // Zoneless: los cambios programáticos no marcan la vista; se marca antes de renderizar.
  function render(): void {
    (component as any).cdr.markForCheck();
    fixture.detectChanges();
  }

  function openForm(): void {
    component.showForm = true;
    render();
  }

  function addMaterial(valores: Record<string, string> = {}): void {
    component.addPartidaMaterial();
    component.partidasMaterial.at(component.partidasMaterial.length - 1).patchValue({
      descripcion: 'Tornillo', cantidad: '2', unidad: 'PZA', precioUnitario: '10.50', ...valores
    });
  }

  function addHoras(valores: Record<string, string> = {}): void {
    component.addPartidaHoras();
    component.partidasHoras.at(component.partidasHoras.length - 1).patchValue({
      actividad: 'Instalación', persona: 'Juan', horas: '3', tarifaHora: '100', ...valores
    });
  }

  /** Marca como tocado el control y devuelve input y mensaje mostrado bajo el campo. */
  function tocar(path: (string | number)[]): void {
    component.ordenForm.get(path)!.markAsTouched();
  }

  function campo(nombre: string, indice = 0): { input: HTMLElement; mensaje: string | null; mensajeEl: HTMLElement | null } {
    const input = el.querySelectorAll<HTMLElement>(`[formControlName="${nombre}"]`)[indice];
    const mensajeEl = input.closest('.form-group')!.querySelector<HTMLElement>('.field-error');
    return { input, mensaje: mensajeEl?.textContent?.trim() ?? null, mensajeEl };
  }

  function mensajeMaterial(nombre: string, valor: string): string | null {
    addMaterial({ [nombre]: valor });
    tocar(['partidasMaterial', component.partidasMaterial.length - 1, nombre]);
    render();
    return campo(nombre, component.partidasMaterial.length - 1).mensaje;
  }

  function mensajeHoras(nombre: string, valor: string): string | null {
    addHoras({ [nombre]: valor });
    tocar(['partidasHoras', component.partidasHoras.length - 1, nombre]);
    render();
    return campo(nombre, component.partidasHoras.length - 1).mensaje;
  }

  function botonGuardar(): HTMLButtonElement {
    return el.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  }

  function diaRelativo(dias: number): string {
    const d = new Date();
    d.setDate(d.getDate() + dias);
    return fechaLocalISO(d);
  }

  afterEach(() => {
    vi.useRealTimers();
  });

  it('S19: no muestra mensajes antes de tocar los campos', async () => {
    await setup();
    openForm();
    component.addPartidaMaterial();
    component.addPartidaHoras();
    component.ordenForm.patchValue({ fechaSolicitud: diaRelativo(1) });
    render();
    expect(el.querySelectorAll('.field-error').length).toBe(0);
    expect(el.querySelectorAll('.input-invalid').length).toBe(0);
    expect(el.querySelector('.partidas-error')).toBeNull();
  });

  it('S19: campo obligatorio tocado y vacío → "Campo requerido" en rojo y accesible', async () => {
    await setup();
    openForm();
    tocar(['proveedor']);
    component.addPartidaMaterial();
    tocar(['partidasMaterial', 0, 'descripcion']);
    component.addPartidaHoras();
    tocar(['partidasHoras', 0, 'persona']);
    render();

    for (const nombre of ['proveedor', 'descripcion', 'persona']) {
      const { input, mensaje, mensajeEl } = campo(nombre);
      expect(mensaje).toBe('Campo requerido');
      expect(input.classList).toContain('input-invalid');
      expect(input.getAttribute('aria-invalid')).toBe('true');
      expect(mensajeEl!.getAttribute('role')).toBe('alert');
      expect(mensajeEl!.id).toBeTruthy();
      expect(input.getAttribute('aria-describedby')).toBe(mensajeEl!.id);
    }
    // Un campo válido no se marca
    tocar(['fechaSolicitud']);
    render();
    expect(campo('fechaSolicitud').mensaje).toBeNull();
    expect(campo('fechaSolicitud').input.classList).not.toContain('input-invalid');
  });

  it('S19: largo excedido → "Máximo N caracteres"', async () => {
    await setup();
    openForm();
    component.ordenForm.patchValue({ proveedor: 'a'.repeat(151), observaciones: 'b'.repeat(501) });
    tocar(['proveedor']);
    tocar(['observaciones']);
    render();
    expect(campo('proveedor').mensaje).toBe('Máximo 150 caracteres');
    expect(campo('observaciones').mensaje).toBe('Máximo 500 caracteres');
    expect(mensajeHoras('persona', 'c'.repeat(101))).toBe('Máximo 100 caracteres');
    expect(mensajeMaterial('descripcion', 'd'.repeat(201))).toBe('Máximo 200 caracteres');
  });

  it('S19: número inválido → "Ingresa un número válido" con decimales del campo', async () => {
    await setup();
    openForm();
    expect(mensajeMaterial('cantidad', 'abc')).toBe('Ingresa un número válido (hasta 3 decimales)');
    expect(mensajeMaterial('cantidad', '1.2345')).toBe('Ingresa un número válido (hasta 3 decimales)');
    expect(mensajeMaterial('precioUnitario', '1.234')).toBe('Ingresa un número válido (hasta 2 decimales)');
    expect(mensajeHoras('horas', 'x')).toBe('Ingresa un número válido (hasta 2 decimales)');
    expect(mensajeHoras('tarifaHora', '-5')).toBe('Ingresa un número válido (hasta 2 decimales)');
    expect(mensajeMaterial('cantidad', '1.125')).toBeNull();
  });

  it('S19: valor ≤ 0 → "Debe ser mayor a 0"', async () => {
    await setup();
    openForm();
    expect(mensajeMaterial('cantidad', '0')).toBe('Debe ser mayor a 0');
    expect(mensajeMaterial('precioUnitario', '0.00')).toBe('Debe ser mayor a 0');
    expect(mensajeHoras('horas', '0')).toBe('Debe ser mayor a 0');
    expect(mensajeHoras('tarifaHora', '0')).toBe('Debe ser mayor a 0');
    expect(mensajeMaterial('cantidad', '0.001')).toBeNull();
  });

  it('S19: horas > 160 → "No puede exceder 160 horas"', async () => {
    await setup();
    openForm();
    expect(mensajeHoras('horas', '160.01')).toBe('No puede exceder 160 horas');
    expect(mensajeHoras('horas', '160')).toBeNull();
  });

  it('S19: cantidad/precio/tarifa sobre el máximo → "Excede el máximo permitido"', async () => {
    await setup();
    openForm();
    expect(mensajeMaterial('cantidad', '1000000')).toBe('Excede el máximo permitido');
    expect(mensajeMaterial('cantidad', '999999.999')).toBeNull();
    expect(mensajeMaterial('precioUnitario', '1000000.00')).toBe('Excede el máximo permitido');
    expect(mensajeMaterial('precioUnitario', '999999.99')).toBeNull();
    expect(mensajeHoras('tarifaHora', '1000000')).toBe('Excede el máximo permitido');
    expect(mensajeHoras('tarifaHora', '999999.99')).toBeNull();
  });

  it('S19: fecha de solicitud futura → "La fecha de solicitud no puede ser futura"', async () => {
    await setup();
    openForm();
    component.ordenForm.patchValue({ fechaSolicitud: diaRelativo(1), fechaRequerida: diaRelativo(2) });
    tocar(['fechaSolicitud']);
    render();
    expect(campo('fechaSolicitud').mensaje).toBe('La fecha de solicitud no puede ser futura');
    expect(campo('fechaSolicitud').input.classList).toContain('input-invalid');

    component.ordenForm.patchValue({ fechaSolicitud: diaRelativo(0) });
    render();
    expect(campo('fechaSolicitud').mensaje).toBeNull();
  });

  it('S19: fecha requerida anterior a la de solicitud → mensaje bajo Fecha Requerida y se limpia al corregir', async () => {
    await setup();
    openForm();
    component.ordenForm.patchValue({ fechaSolicitud: diaRelativo(0), fechaRequerida: diaRelativo(-1) });
    render();
    expect(campo('fechaRequerida').mensaje).toBeNull(); // sin tocar

    tocar(['fechaSolicitud']); // basta con tocar cualquiera de las dos fechas
    render();
    expect(campo('fechaRequerida').mensaje).toBe('La fecha requerida no puede ser anterior a la fecha de solicitud');
    expect(campo('fechaRequerida').input.classList).toContain('input-invalid');
    expect(campo('fechaSolicitud').mensaje).toBeNull();

    // Corregir cambiando la fecha de solicitud también reevalúa
    component.ordenForm.patchValue({ fechaSolicitud: diaRelativo(-1) });
    render();
    expect(campo('fechaRequerida').mensaje).toBeNull();
    expect(campo('fechaRequerida').input.classList).not.toContain('input-invalid');

    component.ordenForm.patchValue({ fechaRequerida: diaRelativo(-2) });
    render();
    expect(campo('fechaRequerida').mensaje).toBe('La fecha requerida no puede ser anterior a la fecha de solicitud');
    component.ordenForm.patchValue({ fechaRequerida: diaRelativo(-1) });
    render();
    expect(campo('fechaRequerida').mensaje).toBeNull();
  });

  it('S19: sin partidas tras editar el formulario → "Agrega al menos una partida"', async () => {
    await setup();
    openForm();
    expect(el.querySelector('.partidas-error')).toBeNull();

    tocar(['proveedor']);
    render();
    const aviso = el.querySelector('.partidas-error');
    expect(aviso?.textContent?.trim()).toBe('Agrega al menos una partida');
    expect(aviso?.getAttribute('role')).toBe('alert');

    addMaterial();
    render();
    expect(el.querySelector('.partidas-error')).toBeNull();

    component.removePartidaMaterial(0);
    render();
    expect(el.querySelector('.partidas-error')?.textContent?.trim()).toBe('Agrega al menos una partida');
  });

  it('S19: al eliminar la última partida en un formulario sin tocar se muestra el aviso', async () => {
    await setup();
    openForm();
    component.addPartidaHoras();
    component.removePartidaHoras(0);
    render();
    expect(el.querySelector('.partidas-error')?.textContent?.trim()).toBe('Agrega al menos una partida');
  });

  it('S19: el blur real del input marca el campo y muestra el mensaje', async () => {
    await setup();
    openForm();
    const input = campo('proveedor').input;
    input.dispatchEvent(new Event('blur'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(campo('proveedor').mensaje).toBe('Campo requerido');
  });

  it('S19: el botón guardar permanece deshabilitado mientras el formulario es inválido', async () => {
    await setup();
    openForm();
    component.ordenForm.patchValue({ proveedor: 'ACME' });
    render();
    expect(botonGuardar().disabled).toBe(true); // sin partidas

    addMaterial({ cantidad: '0' });
    render();
    expect(botonGuardar().disabled).toBe(true); // cantidad ≤ 0

    component.partidasMaterial.at(0).patchValue({ cantidad: '2' });
    render();
    expect(botonGuardar().disabled).toBe(false);

    component.ordenForm.patchValue({ fechaRequerida: diaRelativo(-1) });
    render();
    expect(botonGuardar().disabled).toBe(true); // requerida < solicitud

    component.ordenForm.patchValue({ fechaRequerida: diaRelativo(0), fechaSolicitud: diaRelativo(1) });
    render();
    expect(botonGuardar().disabled).toBe(true); // solicitud futura
  });

  function error400(message?: string): HttpErrorResponse {
    const body: any = { status: 400, error: 'Bad Request' };
    if (message !== undefined) body.message = message;
    return new HttpErrorResponse({ status: 400, statusText: 'Bad Request', error: body });
  }

  function alerta(): string | null {
    return el.querySelector('.alert-error')?.textContent?.trim() ?? null;
  }

  it('S20: crear muestra el mensaje del backend en la alerta (400 con message)', async () => {
    await setup();
    openForm();
    ordenService.createOrden.mockReturnValue(throwError(() => error400('El proveedor es obligatorio')));
    component.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial();
    component.onCreateOrden();
    render();
    expect(alerta()).toBe('El proveedor es obligatorio');
  });

  it('S20: crear conserva el texto genérico si el backend no envía message', async () => {
    await setup();
    openForm();
    ordenService.createOrden.mockReturnValue(throwError(() => error400()));
    component.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial();
    component.onCreateOrden();
    render();
    expect(alerta()).toBe('Error al crear la orden. Intenta de nuevo.');
  });

  const ordenBorrador = (): any => ({
    id: 7, folio: 'OC-2025-0001', tipo: 'COMPRA', proveedor: 'ACME', estatus: 'BORRADOR',
    fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
    partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5 }],
    partidasHoras: []
  });

  it('S20: editar muestra el mensaje del backend en la alerta (400 con message)', async () => {
    await setup();
    ordenService.actualizarOrden.mockReturnValue(throwError(() => error400('Solo se pueden editar órdenes en BORRADOR')));
    component.onEditar(ordenBorrador());
    component.onGuardarEdicion();
    render();
    expect(alerta()).toBe('Solo se pueden editar órdenes en BORRADOR');
  });

  it('S20: editar conserva el texto genérico si el backend no envía message', async () => {
    await setup();
    ordenService.actualizarOrden.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0, error: null })));
    component.onEditar(ordenBorrador());
    component.onGuardarEdicion();
    render();
    expect(alerta()).toBe('Error al actualizar la orden. Intenta de nuevo.');
  });

  /** Fecha local cuyo día UTC es distinto (si la zona horaria tiene desfase). */
  function fechaLocalDistintaDeUTC(): Date {
    const offset = new Date(2026, 11, 16, 12, 0).getTimezoneOffset();
    // Al oeste de UTC (offset > 0) de noche ya es el día siguiente en UTC; al este, de madrugada aún es el día anterior.
    return offset >= 0 ? new Date(2026, 11, 16, 23, 30) : new Date(2026, 11, 16, 0, 30);
  }

  it('S21: fechaLocalISO usa el día local, no el de UTC', () => {
    const fecha = fechaLocalDistintaDeUTC();
    expect(fechaLocalISO(fecha)).toBe('2026-12-16');
    if (fecha.getTimezoneOffset() !== 0) {
      expect(fecha.toISOString().split('T')[0]).not.toBe('2026-12-16');
    }
    expect(fechaLocalISO(new Date(2026, 0, 5, 10, 0))).toBe('2026-01-05');
  });

  it('S21: las fechas por defecto (inicio, tras crear y al cancelar edición) son la fecha local', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(fechaLocalDistintaDeUTC());
    await setup();
    expect(component.ordenForm.value.fechaSolicitud).toBe('2026-12-16');
    expect(component.ordenForm.value.fechaRequerida).toBe('2026-12-16');

    ordenService.createOrden.mockReturnValue(of({ folio: 'OC-2026-0001', tipo: 'COMPRA' }));
    component.ordenForm.patchValue({ proveedor: 'ACME' });
    addMaterial();
    component.onCreateOrden();
    expect(ordenService.createOrden).toHaveBeenCalledWith(expect.objectContaining({ fechaSolicitud: '2026-12-16' }));
    expect(component.ordenForm.value.fechaSolicitud).toBe('2026-12-16');
    expect(component.ordenForm.value.fechaRequerida).toBe('2026-12-16');

    component.onEditar(ordenBorrador());
    expect(component.ordenForm.value.fechaSolicitud).toBe('2025-01-15');
    component.onCancelarEdicion();
    expect(component.ordenForm.value.fechaSolicitud).toBe('2026-12-16');
    expect(component.ordenForm.value.fechaRequerida).toBe('2026-12-16');

    component.onEditar({ ...ordenBorrador(), fechaSolicitud: undefined, fechaRequerida: undefined });
    expect(component.ordenForm.value.fechaSolicitud).toBe('2026-12-16');
    expect(component.ordenForm.value.fechaRequerida).toBe('2026-12-16');
  });
});
