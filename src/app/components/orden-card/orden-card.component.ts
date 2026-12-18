import { Component, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { OrdenService } from '../../services/orden.service';
import { NotificationService } from '../../services/notification.service';
import { Orden } from '../../models';
import { OrdenPartidasComponent } from '../orden-partidas/orden-partidas.component';
import { DESCARGAR_ARCHIVO } from '../../utils/descarga';

/**
 * Tarjeta de una orden común a los paneles: encabezado, estatus, detalles,
 * partidas, datos de aprobación y exportación a PDF (solo APROBADA).
 * Las acciones propias de cada rol se proyectan al final con <ng-content>.
 */
@Component({
  selector: 'app-orden-card',
  standalone: true,
  imports: [CommonModule, OrdenPartidasComponent],
  templateUrl: './orden-card.component.html',
  styleUrls: ['./orden-card.component.css'],
  host: { class: 'orden-card' }
})
export class OrdenCardComponent {
  private readonly ordenService = inject(OrdenService);
  private readonly notifications = inject(NotificationService);
  private readonly descargarArchivo = inject(DESCARGAR_ARCHIVO);

  readonly orden = input.required<Orden>();

  /** S27: true mientras se genera el PDF de esta orden (bloquea solo su botón). */
  readonly exportandoPdf = signal(false);

  /** S27: descarga el PDF de una orden APROBADA con el nombre que envía el backend. */
  onExportarPdf(): void {
    const orden = this.orden();
    const id = orden.id;
    if (id == null || this.exportandoPdf()) return;
    this.exportandoPdf.set(true);
    this.ordenService.descargarPdf(id, `${orden.folio}.pdf`).subscribe({
      next: ({ blob, nombreArchivo }) => {
        this.exportandoPdf.set(false);
        this.descargarArchivo(blob, nombreArchivo);
      },
      error: (err) => {
        this.exportandoPdf.set(false);
        this.notifications.errorHttp('Error al exportar el PDF', err);
      }
    });
  }
}
