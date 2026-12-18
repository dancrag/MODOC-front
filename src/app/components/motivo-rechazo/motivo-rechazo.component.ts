import { Component, input } from '@angular/core';

/**
 * S6: bloque de solo lectura con el motivo de un rechazo.
 * El host es el propio `.motivo-rechazo` (clases/atributos extra se ponen en el host).
 */
@Component({
  selector: 'app-motivo-rechazo',
  standalone: true,
  host: { class: 'motivo-rechazo' },
  template: `<p class="motivo-label">📋 Motivo del Rechazo:</p>
<p class="motivo-texto">{{ motivo() }}</p>`,
  styleUrls: ['./motivo-rechazo.component.css']
})
export class MotivoRechazoComponent {
  readonly motivo = input.required<string>();
}
