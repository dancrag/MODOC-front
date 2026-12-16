import { Injectable } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable } from 'rxjs';
import { Orden } from '../models';

@Injectable({
  providedIn: 'root'
})
export class OrdenService {
  private apiUrl = 'http://localhost:8080/api/ordenes';

  constructor(private http: HttpClient) {}

  /**
   * Obtiene todas las órdenes
   */
  getOrdenes(): Observable<Orden[]> {
    return this.http.get<Orden[]>(this.apiUrl);
  }

  /**
   * Obtiene órdenes filtradas por estatus
   */
  getOrdenesByEstatus(estatus: string): Observable<Orden[]> {
    return this.http.get<Orden[]>(`${this.apiUrl}?estatus=${estatus}`);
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
