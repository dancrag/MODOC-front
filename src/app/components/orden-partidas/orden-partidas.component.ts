import { Component, Input } from '@angular/core';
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
  @Input() orden!: Orden;

  expandido = false;

  toggle(): void {
    this.expandido = !this.expandido;
  }

  get materiales(): PartidaMaterial[] {
    return this.orden ? extraerPartidas(this.orden).materiales : [];
  }

  get horas(): PartidaHoras[] {
    return this.orden ? extraerPartidas(this.orden).horas : [];
  }

  get tienePartidas(): boolean {
    return this.materiales.length + this.horas.length > 0;
  }

  get subtotal(): number {
    return subtotalListado(this.orden);
  }

  importeMaterial(p: PartidaMaterial): number {
    return importeListadoMaterial(p);
  }

  importeHoras(p: PartidaHoras): number {
    return importeListadoHoras(p);
  }
}
