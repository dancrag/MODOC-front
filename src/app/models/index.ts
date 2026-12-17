export enum EstadusOrden {
  BORRADOR = 'BORRADOR',
  ENVIADA = 'ENVIADA',
  RECHAZADA = 'RECHAZADA',
  APROBADA = 'APROBADA'
}

export enum TipoOrden {
  COMPRA = 'COMPRA',
  SERVICIO = 'SERVICIO',
  MIXTA = 'MIXTA'
}

export enum Unidad {
  PZA = 'PZA',
  KG = 'KG',
  LT = 'LT',
  M = 'M',
  CAJA = 'CAJA'
}

export interface PartidaMaterial {
  id?: number;
  descripcion: string;
  cantidad: number;
  unidad: Unidad;
  precioUnitario: number;
  importe?: number;
}

export interface PartidaHoras {
  id?: number;
  actividad: string;
  persona: string;
  horas: number;
  tarifaHora: number;
  importe?: number;
}

export interface Orden {
  id?: number;
  folio: string;
  tipo: TipoOrden;
  proveedor: string;
  fechaSolicitud: Date;
  fechaRequerida: Date;
  observaciones?: string;
  estatus: EstadusOrden;
  partidas: (PartidaMaterial | PartidaHoras)[];
  partidasMaterial?: PartidaMaterial[];
  partidasHoras?: PartidaHoras[];
  subtotal?: number;
  iva?: number;
  total?: number;
  motivoRechazo?: string;
  /** S26: datos de aprobación (opcionales; las aprobadas antes no los tienen). */
  fechaAprobacion?: string;
  usuarioAprobacion?: string;
}

/** Página de resultados del backend (page es 0-based). */
export interface Pagina<T> {
  content: T[];
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
}

/** Filtros del listado de órdenes; las claves vacías no se envían. */
export interface FiltrosOrden {
  proveedor?: string;
  estatus?: EstadusOrden;
  tipo?: TipoOrden;
}

export interface User {
  id: string;
  nombre: string;
  email: string;
  roles: string[];
}

export type { ApiError } from './api-error';
