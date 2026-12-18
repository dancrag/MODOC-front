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

/** S7: tipo de operación registrada en la bitácora. */
export enum TipoOperacion {
  CREACION = 'CREACION',
  ENVIO = 'ENVIO',
  APROBACION = 'APROBACION',
  RECHAZO = 'RECHAZO',
  CORRECCION = 'CORRECCION',
  ELIMINACION = 'ELIMINACION'
}

/** S7: registro de auditoría de una operación sobre una orden. */
export interface Bitacora {
  id: number;
  ordenId: number;
  folio: string;
  usuario: string;
  email: string;
  fechaActividad: string;
  operacion: TipoOperacion;
  estadoAnterior?: EstadusOrden;
  estadoNuevo: EstadusOrden;
  detalle?: string;
}

/** S8: filtros de la bitácora; las claves vacías no se envían. */
export interface FiltrosBitacora {
  folio?: string;
  email?: string;
  operacion?: TipoOperacion;
  fechaDesde?: string;
  fechaHasta?: string;
}

export enum Avatar {
  HOMBRE_BIGOTE = 'HOMBRE_BIGOTE',
  DINOSAURIO_LENTES = 'DINOSAURIO_LENTES',
  ROBOT = 'ROBOT',
  PINGUINO_TATUAJES = 'PINGUINO_TATUAJES'
}

export const AVATAR_IMAGES: Record<Avatar, string> = {
  [Avatar.HOMBRE_BIGOTE]: 'assets/avatars/hombre-bigote.svg',
  [Avatar.DINOSAURIO_LENTES]: 'assets/avatars/dinosaurio-lentes.svg',
  [Avatar.ROBOT]: 'assets/avatars/robot.svg',
  [Avatar.PINGUINO_TATUAJES]: 'assets/avatars/pinguino-tatuajes.svg'
};

export const AVATAR_LABELS: Record<Avatar, string> = {
  [Avatar.HOMBRE_BIGOTE]: 'Hombre con bigote',
  [Avatar.DINOSAURIO_LENTES]: 'Dinosaurio con lentes',
  [Avatar.ROBOT]: 'Robot',
  [Avatar.PINGUINO_TATUAJES]: 'Pingüino con tatuajes'
};

export interface User {
  id: string;
  nombre: string;
  email: string;
  roles: string[];
  avatar?: Avatar;
}

export type { ApiError } from './api-error';
