import { Component, computed, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Orden, PartidaHoras, PartidaMaterial } from '../../models';
import {
  extraerPartidas,
  importeListadoHoras,
  importeListadoMaterial,
  subtotalListado
} from '../../utils/importes';

/** Detalle de partidas de una orden con botón ocultar/desplegar (inicial oculto). */
@Component({
  selector: 'app-orden-partidas',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './orden-partidas.component.html',
  styleUrls: ['./orden-partidas.component.css']
})
export class OrdenPartidasComponent {
  readonly orden = input.required<Orden>();

  readonly expandido = signal(false);

  private readonly partidas = computed(() => extraerPartidas(this.orden()));
  readonly materiales = computed<PartidaMaterial[]>(() => this.partidas().materiales);
  readonly horas = computed<PartidaHoras[]>(() => this.partidas().horas);
  readonly tienePartidas = computed(() => this.materiales().length + this.horas().length > 0);
  readonly subtotal = computed(() => subtotalListado(this.orden()));

  toggle(): void {
    this.expandido.update(v => !v);
  }

  importeMaterial(p: PartidaMaterial): number {
    return importeListadoMaterial(p);
  }

  importeHoras(p: PartidaHoras): number {
    return importeListadoHoras(p);
  }
}
