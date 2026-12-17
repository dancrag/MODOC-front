/**
 * S19/S20: formato estándar de error del backend.
 * El interceptor global normaliza cualquier HttpErrorResponse a esta forma.
 */
export interface ApiError {
  timestamp: string;
  status: number;
  error: string;
  message: string;
  path: string;
  details: string[];
}
