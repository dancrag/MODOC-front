import { IVA_TASA, calcularTotales, tipoOrdenDesdePartidas } from './importes';
import { TipoOrden } from '../models';

describe('calcularTotales', () => {
  it('IVA_TASA es 0.16', () => {
    expect(IVA_TASA).toBe(0.16);
  });

  it('desde un subtotal: iva = 16% y total = subtotal + iva', () => {
    expect(calcularTotales(100)).toEqual({ subtotal: 100, iva: 16, total: 116 });
  });

  it('desde una lista de importes: suma el subtotal (misma aritmética que el formulario)', () => {
    const t = calcularTotales([21, 300]);
    expect(t.subtotal).toBe(321);
    expect(t.iva).toBe(321 * 0.16);
    expect(t.total).toBe(321 + 321 * 0.16);
  });

  it('sin importes o subtotal 0 → todo 0', () => {
    expect(calcularTotales([])).toEqual({ subtotal: 0, iva: 0, total: 0 });
    expect(calcularTotales(0)).toEqual({ subtotal: 0, iva: 0, total: 0 });
  });
});

describe('tipoOrdenDesdePartidas', () => {
  it('solo material → COMPRA', () => {
    expect(tipoOrdenDesdePartidas(2, 0)).toBe(TipoOrden.COMPRA);
  });

  it('solo horas → SERVICIO', () => {
    expect(tipoOrdenDesdePartidas(0, 1)).toBe(TipoOrden.SERVICIO);
  });

  it('ambas → MIXTA', () => {
    expect(tipoOrdenDesdePartidas(1, 3)).toBe(TipoOrden.MIXTA);
  });

  it('ninguna → null', () => {
    expect(tipoOrdenDesdePartidas(0, 0)).toBeNull();
  });
});
