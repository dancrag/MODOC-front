import { HttpErrorResponse } from '@angular/common/http';
import { ApiError } from '../models/api-error';

export const MENSAJE_SIN_CONEXION = 'No se pudo conectar con el servidor';

/** Textos propios por status cuando el backend no envía el formato estándar (S20). */
const POR_STATUS: Record<number, { error: string; message: string }> = {
  0: { error: 'Error de conexión', message: MENSAJE_SIN_CONEXION },
  400: { error: 'Bad Request', message: 'La solicitud no es válida' },
  401: { error: 'Unauthorized', message: 'No autenticado o sesión expirada' },
  403: { error: 'Forbidden', message: 'No tienes permiso para realizar esta acción' },
  404: { error: 'Not Found', message: 'Recurso no encontrado' },
  405: { error: 'Method Not Allowed', message: 'Método no permitido' },
  409: { error: 'Conflict', message: 'Conflicto con el estado actual del recurso' },
  500: { error: 'Internal Server Error', message: 'Error interno del servidor' }
};

const GENERICO = { error: 'Error', message: 'Ocurrió un error inesperado' };

function texto(v: unknown): string | undefined {
  return typeof v === 'string' && v.trim() !== '' ? v : undefined;
}

/** Devuelve el cuerpo como objeto si es JSON (u objeto ya parseado); si no, null. */
function cuerpoJson(body: unknown): Record<string, unknown> | null {
  if (body && typeof body === 'object' && !(body instanceof ProgressEvent) && !(body instanceof Blob)) {
    return body as Record<string, unknown>;
  }
  if (typeof body === 'string') {
    try {
      const parsed = JSON.parse(body);
      return parsed && typeof parsed === 'object' ? parsed : null;
    } catch {
      return null;
    }
  }
  return null;
}

function rutaDe(url: string | null): string {
  if (!url) return '';
  try {
    return new URL(url, 'http://localhost').pathname;
  } catch {
    return url;
  }
}

/**
 * S20: normaliza cualquier HttpErrorResponse al formato estándar del backend (S19).
 * Si el backend no respondió (red/timeout, status 0) o el cuerpo no cumple el contrato,
 * se completa con textos propios según el status.
 */
export function normalizarErrorHttp(err: HttpErrorResponse): ApiError {
  const status = typeof err.status === 'number' ? err.status : 0;
  const porDefecto = POR_STATUS[status] ?? (status >= 500 ? POR_STATUS[500] : GENERICO);
  const body = status === 0 ? null : cuerpoJson(err.error);
  const statusText = texto(err.statusText);

  const details = Array.isArray(body?.['details'])
    ? (body!['details'] as unknown[]).filter((d): d is string => typeof d === 'string')
    : [];

  return {
    timestamp: texto(body?.['timestamp']) ?? new Date().toISOString(),
    status,
    error: texto(body?.['error']) ?? (status !== 0 && statusText && statusText !== 'Unknown Error' ? statusText : porDefecto.error),
    message: texto(body?.['message']) ?? porDefecto.message,
    path: texto(body?.['path']) ?? rutaDe(err.url),
    details
  };
}

function leerTextoBlob(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') return blob.text();
  return new Promise((resolve, reject) => {
    const lector = new FileReader();
    lector.onload = () => resolve(String(lector.result ?? ''));
    lector.onerror = () => reject(lector.error);
    lector.readAsText(blob);
  });
}

/**
 * S27: en peticiones con responseType 'blob' el cuerpo de error llega como Blob.
 * Se lee su texto y se normaliza igual que un cuerpo JSON/texto (S20).
 */
export async function normalizarErrorHttpBlob(err: HttpErrorResponse): Promise<ApiError> {
  if (!(err.error instanceof Blob)) return normalizarErrorHttp(err);
  try {
    const texto = await leerTextoBlob(err.error);
    return normalizarErrorHttp(new HttpErrorResponse({
      error: texto,
      headers: err.headers,
      status: err.status,
      statusText: err.statusText,
      url: err.url ?? undefined
    }));
  } catch {
    return normalizarErrorHttp(err);
  }
}

export function isApiError(value: unknown): value is ApiError {
  if (!value || typeof value !== 'object') return false;
  const v = value as Record<string, unknown>;
  return typeof v['status'] === 'number' && typeof v['message'] === 'string' && Array.isArray(v['details']);
}
