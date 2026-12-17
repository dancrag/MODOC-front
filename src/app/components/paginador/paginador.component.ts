import { Component, computed, input, output } from '@angular/core';

/** Tamaños de página disponibles. */
export const TAMANOS_PAGINA = [5, 10, 20, 50] as const;

/** Paginador: Anterior/Siguiente, "Página X de Y", total de resultados y tamaño de página. */
@Component({
  selector: 'app-paginador',
  standalone: true,
  templateUrl: './paginador.component.html',
  styleUrls: ['./paginador.component.css']
})
export class PaginadorComponent {
  /** Página actual, 0-based (como el backend). */
  readonly page = input(0);
  readonly size = input(10);
  readonly totalElements = input(0);
  readonly totalPages = input(0);

  readonly pageChange = output<number>();
  readonly sizeChange = output<number>();

  readonly tamanos = TAMANOS_PAGINA;

  readonly paginaVisible = computed(() => this.page() + 1);
  readonly totalPaginasVisible = computed(() => Math.max(this.totalPages(), 1));
  readonly esPrimera = computed(() => this.page() <= 0);
  readonly esUltima = computed(() => this.page() >= this.totalPages() - 1);

  anterior(): void {
    if (!this.esPrimera()) this.pageChange.emit(this.page() - 1);
  }

  siguiente(): void {
    if (!this.esUltima()) this.pageChange.emit(this.page() + 1);
  }

  onSizeChange(valor: string): void {
    this.sizeChange.emit(Number(valor));
  }
}
