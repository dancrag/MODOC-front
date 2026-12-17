import { fechaLocalISO } from './fechas';

describe('fechaLocalISO', () => {
  afterEach(() => vi.useRealTimers());

  it('usa la fecha local, no la UTC: 16/dic 23:59 local → "2026-12-16"', () => {
    const tarde = new Date(2026, 11, 16, 23, 59);
    expect(fechaLocalISO(tarde)).toBe('2026-12-16');
    // Con zona horaria al oeste de UTC (p. ej. America/Mexico_City, UTC-6),
    // toISOString ya está en el día 17: es el bug que se corrige.
    if (tarde.getTimezoneOffset() > 0) {
      expect(tarde.toISOString().split('T')[0]).toBe('2026-12-17');
    }
  });

  it('sin argumento usa la hora actual del sistema en zona local', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59));
    expect(fechaLocalISO()).toBe('2026-12-16');
  });

  it('rellena mes y día con ceros', () => {
    expect(fechaLocalISO(new Date(2026, 0, 5, 0, 0))).toBe('2026-01-05');
  });
});
