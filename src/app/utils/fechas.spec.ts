import { fechaLocalISO, toDateInput } from './fechas';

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

describe('toDateInput', () => {
  afterEach(() => vi.useRealTimers());

  it('un string del backend se usa tal cual (sin conversión de zona)', () => {
    expect(toDateInput('2026-01-15')).toBe('2026-01-15');
  });

  it('un string ISO con hora conserva solo la parte de fecha', () => {
    expect(toDateInput('2026-01-15T23:30:00Z')).toBe('2026-01-15');
  });

  it('un Date usa el día local: 16/dic 23:59 local → "2026-12-16"', () => {
    expect(toDateInput(new Date(2026, 11, 16, 23, 59))).toBe('2026-12-16');
  });

  it('ausente → hoy en zona local', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(2026, 11, 16, 23, 59));
    expect(toDateInput(undefined)).toBe('2026-12-16');
  });
});
