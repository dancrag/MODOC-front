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
}

export interface User {
  id: string;
  nombre: string;
  email: string;
  roles: string[];
}

export type { ApiError } from './api-error';
