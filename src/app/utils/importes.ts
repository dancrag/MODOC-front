import { Orden, PartidaHoras, PartidaMaterial, TipoOrden } from '../models';

export const IVA_TASA = 0.16;

export interface Totales {
  subtotal: number;
  iva: number;
  total: number;
}

/** Subtotal (o suma de importes), IVA 16% y total. */
export function calcularTotales(subtotalOImportes: number | number[]): Totales {
  const subtotal = Array.isArray(subtotalOImportes)
    ? subtotalOImportes.reduce((s, i) => s + i, 0)
    : subtotalOImportes;
  const iva = subtotal * IVA_TASA;
  return { subtotal, iva, total: subtotal + iva };
}

/** Solo material → COMPRA; solo horas → SERVICIO; ambas → MIXTA; ninguna → null. */
export function tipoOrdenDesdePartidas(nMaterial: number, nHoras: number): TipoOrden | null {
  if (nMaterial > 0 && nHoras > 0) return TipoOrden.MIXTA;
  if (nHoras > 0) return TipoOrden.SERVICIO;
  if (nMaterial > 0) return TipoOrden.COMPRA;
  return null;
}

/**
 * Importe de una partida: a × b. Valores vacíos o inválidos cuentan como 0.
 * Fuente única para el formulario (lo que se envía al guardar) y el listado.
 */
export function calcularImporte(a: unknown, b: unknown): number {
  if (a === '' || a == null || b === '' || b == null) return 0;
  const resultado = Number(a) * Number(b);
  return Number.isFinite(resultado) ? resultado : 0;
}

/**
 * Obtiene partidas de material y horas, ya sea de los arreglos separados
 * (partidasMaterial/partidasHoras) o del arreglo combinado `partidas`.
 */
export function extraerPartidas(orden: Orden): { materiales: any[]; horas: any[] } {
  const o = orden as any;
  if (Array.isArray(o.partidasMaterial) || Array.isArray(o.partidasHoras)) {
    return { materiales: o.partidasMaterial ?? [], horas: o.partidasHoras ?? [] };
  }
  const partidas: any[] = Array.isArray(o.partidas) ? o.partidas : [];
  return {
    materiales: partidas.filter(p => 'descripcion' in p),
    horas: partidas.filter(p => 'actividad' in p)
  };
}

/** Importe de partida del listado: usa el del backend si existe, si no lo calcula. */
export function importeListadoMaterial(p: PartidaMaterial): number {
  return p.importe ?? calcularImporte(p.precioUnitario, p.cantidad);
}

export function importeListadoHoras(p: PartidaHoras): number {
  return p.importe ?? calcularImporte(p.tarifaHora, p.horas);
}

/** Subtotal de una orden del listado: el del backend si existe, si no la suma de importes. */
export function subtotalListado(orden: Orden): number {
  if (orden.subtotal != null) return orden.subtotal;
  const { materiales, horas } = extraerPartidas(orden);
  return materiales.reduce((s, p) => s + importeListadoMaterial(p), 0)
    + horas.reduce((s, p) => s + importeListadoHoras(p), 0);
}
