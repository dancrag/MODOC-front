import { Injectable } from '@angular/core';
import {
  HttpErrorResponse,
  HttpEvent,
  HttpHandler,
  HttpInterceptor,
  HttpRequest
} from '@angular/common/http';
import { Observable, catchError, throwError } from 'rxjs';
import { normalizarErrorHttp } from '../utils/api-error';

/**
 * S20: interceptor global. Todo HttpErrorResponse se re-lanza como ApiError
 * ({timestamp, status, error, message, path, details}).
 */
@Injectable()
export class ErrorInterceptor implements HttpInterceptor {
  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    return next.handle(request).pipe(
      catchError((err: unknown) =>
        throwError(() => (err instanceof HttpErrorResponse ? normalizarErrorHttp(err) : err))
      )
    );
  }
}
