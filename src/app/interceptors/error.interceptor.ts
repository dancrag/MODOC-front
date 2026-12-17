import { Injectable } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest
} from '@angular/common/http';
import { Observable, catchError, from, mergeMap, throwError } from 'rxjs';
import { normalizarErrorHttp, normalizarErrorHttpBlob } from '../utils/api-error';

/**
 * S20: interceptor global. Todo HttpErrorResponse se re-lanza como ApiError
 * ({timestamp, status, error, message, path, details}).
 * Si el cuerpo de error es un Blob (responseType 'blob', p. ej. el PDF de S27)
 * se lee su texto de forma asíncrona antes de normalizar.
 */
@Injectable()
export class ErrorInterceptor implements HttpInterceptor {
  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((err: unknown) => {
        if (err instanceof HttpErrorResponse && err.error instanceof Blob) {
          return from(normalizarErrorHttpBlob(err)).pipe(mergeMap(apiError => throwError(() => apiError)));
        }
        return throwError(() => (err instanceof HttpErrorResponse ? normalizarErrorHttp(err) : err));
      })
    );
  }
}
