import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Bitacora, FiltrosBitacora, Pagina } from '../models';

@Injectable({
  providedIn: 'root'
})
export class BitacoraService {
  private apiUrl = 'http://localhost:8080/api/bitacora';

  constructor(private http: HttpClient) {}

  /**
   * S8: obtiene una página de la bitácora (page 0-based) filtrada en el backend.
   * Solo se envían los filtros con valor.
   */
  getBitacoraPaginada(filtros: FiltrosBitacora, page: number, size: number): Observable<Pagina<Bitacora>> {
    let params = new HttpParams().set('page', page).set('size', size);
    const folio = filtros.folio?.trim();
    if (folio) params = params.set('folio', folio);
    const email = filtros.email?.trim();
    if (email) params = params.set('email', email);
    if (filtros.operacion) params = params.set('operacion', filtros.operacion);
    if (filtros.fechaDesde) params = params.set('fechaDesde', filtros.fechaDesde);
    if (filtros.fechaHasta) params = params.set('fechaHasta', filtros.fechaHasta);
    return this.http.get<Pagina<Bitacora>>(this.apiUrl, { params });
  }
}
