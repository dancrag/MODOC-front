import { descargarArchivo, nombreArchivoDesdeContentDisposition } from './descarga';

describe('descargarArchivo (S27)', () => {
  const originalCreate = URL.createObjectURL;
  const originalRevoke = URL.revokeObjectURL;

  afterEach(() => {
    URL.createObjectURL = originalCreate;
    URL.revokeObjectURL = originalRevoke;
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('crea un object URL, hace clic en un <a download> temporal y luego libera el URL', () => {
    vi.useFakeTimers();
    const blob = new Blob(['%PDF-1.4'], { type: 'application/pdf' });
    URL.createObjectURL = vi.fn(() => 'blob:http://localhost/abc');
    URL.revokeObjectURL = vi.fn();
    let clicado: HTMLAnchorElement | undefined;
    let enDocumento = false;
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
      clicado = this;
      enDocumento = document.body.contains(this);
    });

    descargarArchivo(blob, 'OC-2025-0001.pdf');

    expect(URL.createObjectURL).toHaveBeenCalledWith(blob);
    expect(clicado?.download).toBe('OC-2025-0001.pdf');
    expect(clicado?.href).toBe('blob:http://localhost/abc');
    expect(enDocumento).toBe(true);
    expect(document.body.contains(clicado!)).toBe(false); // el <a> temporal se retira
    vi.runAllTimers();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:http://localhost/abc');
  });
});

describe('nombreArchivoDesdeContentDisposition (S27)', () => {
  it('extrae el filename entre comillas', () => {
    expect(nombreArchivoDesdeContentDisposition('attachment; filename="OC-2025-0001.pdf"')).toBe('OC-2025-0001.pdf');
  });

  it('acepta filename sin comillas y filename* (RFC 5987)', () => {
    expect(nombreArchivoDesdeContentDisposition('attachment; filename=OC-2025-0002.pdf')).toBe('OC-2025-0002.pdf');
    expect(nombreArchivoDesdeContentDisposition("attachment; filename*=UTF-8''OC-2025-0003.pdf")).toBe('OC-2025-0003.pdf');
  });

  it('devuelve null si no hay cabecera o no trae filename', () => {
    expect(nombreArchivoDesdeContentDisposition(null)).toBeNull();
    expect(nombreArchivoDesdeContentDisposition('attachment')).toBeNull();
    expect(nombreArchivoDesdeContentDisposition('attachment; filename=""')).toBeNull();
  });
});
