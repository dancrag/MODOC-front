import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map } from 'rxjs';
import { FiltrosOrden, Orden, Pagina } from '../models';
import { nombreArchivoDesdeContentDisposition } from '../utils/descarga';

@Injectable({
  providedIn: 'root'
})
export class OrdenService {
  private apiUrl = 'http://localhost:8080/api/ordenes';

  constructor(private http: HttpClient) {}

  /**
   * Obtiene una página de órdenes (page 0-based) filtrada en el backend.
   * Solo se envían los filtros con valor.
   */
  getOrdenesPaginadas(filtros: FiltrosOrden, page: number, size: number): Observable<Pagina<Orden>> {
    let params = new HttpParams().set('page', page).set('size', size);
    const proveedor = filtros.proveedor?.trim();
    if (proveedor) params = params.set('proveedor', proveedor);
    if (filtros.estatus) params = params.set('estatus', filtros.estatus);
    if (filtros.tipo) params = params.set('tipo', filtros.tipo);
    return this.http.get<Pagina<Orden>>(this.apiUrl, { params });
  }

  /**
   * S27: descarga el PDF de una orden APROBADA (GET /api/ordenes/{id}/pdf).
   * El nombre sale de Content-Disposition; si el navegador no la expone (CORS)
   * se usa nombreRespaldo y, en último caso, orden-<id>.pdf.
   */
  descargarPdf(id: number, nombreRespaldo?: string): Observable<{ blob: Blob; nombreArchivo: string }> {
    return this.http
      .get(`${this.apiUrl}/${id}/pdf`, { responseType: 'blob', observe: 'response' })
      .pipe(
        map(res => ({
          blob: res.body ?? new Blob([], { type: 'application/pdf' }),
          nombreArchivo:
            nombreArchivoDesdeContentDisposition(res.headers.get('Content-Disposition')) ??
            nombreRespaldo ??
            `orden-${id}.pdf`
        }))
      );
  }

  /**
   * Obtiene una orden por ID
   */
  getOrdenById(id: number): Observable<Orden> {
    return this.http.get<Orden>(`${this.apiUrl}/${id}`);
  }

  /**
   * Crea una nueva orden
   */
  createOrden(orden: Orden): Observable<Orden> {
    return this.http.post<Orden>(this.apiUrl, orden);
  }

  /**
   * Actualiza una orden existente
   */
  updateOrden(id: number, orden: Orden): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}`, orden);
  }

  /**
   * Actualiza una orden en BORRADOR (PUT /api/ordenes/{id})
   */
  actualizarOrden(id: number, orden: Orden): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}`, orden);
  }

  /**
   * Elimina una orden
   */
  deleteOrden(id: number): Observable<void> {
    return this.http.delete<void>(`${this.apiUrl}/${id}`);
  }

  /**
   * Envía una orden (transición BORRADOR -> ENVIADA)
   */
  enviarOrden(id: number): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}/enviar`, {});
  }

  /**
   * Aprueba una orden (transición ENVIADA -> APROBADA)
   */
  aprobarOrden(id: number): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}/aprobar`, {});
  }

  /**
   * Rechaza una orden con motivo (transición ENVIADA -> RECHAZADA)
   */
  rechazarOrden(id: number, motivo: string): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}/rechazar`, { motivo });
  }

  /**
   * Corrige una orden rechazada (transición RECHAZADA -> BORRADOR)
   */
  corregirOrden(id: number, orden: Orden): Observable<Orden> {
    return this.http.put<Orden>(`${this.apiUrl}/${id}/corregir`, orden);
  }
}
