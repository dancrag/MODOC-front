import { Directive, ElementRef, inject } from '@angular/core';
import { NgControl } from '@angular/forms';

/**
 * Deja solo dígitos y un único punto decimal. Si hay varios puntos se
 * conserva el primero y se descartan los siguientes ("1.2.3" → "1.23").
 * No limita la cantidad de decimales: eso lo validan los patterns del form.
 */
export function sanitizarDecimal(valor: string): string {
  let resultado = '';
  let tienePunto = false;
  for (const c of valor) {
    if (c >= '0' && c <= '9') {
      resultado += c;
    } else if (c === '.' && !tienePunto) {
      resultado += c;
      tienePunto = true;
    }
  }
  return resultado;
}

/**
 * Impide escribir o pegar caracteres no numéricos en un input de texto.
 * Sanea el valor en cada evento `input` (tecleo y pegado), lo escribe en el
 * elemento y en el control de formulario enlazado, y conserva el cursor.
 *
 * Uso: `<input type="text" inputmode="decimal" appSoloDecimal formControlName="..." />`
 */
@Directive({
  selector: 'input[appSoloDecimal]',
  host: { '(input)': 'onInput()' }
})
export class SoloDecimalDirective {
  private readonly el = inject<ElementRef<HTMLInputElement>>(ElementRef);
  private readonly ngControl = inject(NgControl, { optional: true, self: true });

  onInput(): void {
    const input = this.el.nativeElement;
    const original = input.value;
    const saneado = sanitizarDecimal(original);
    if (saneado === original) return;

    // Posición del cursor: se descuentan los caracteres eliminados antes de él.
    const cursor = input.selectionStart;
    const nuevoCursor = cursor == null ? null : sanitizarDecimal(original.slice(0, cursor)).length;

    input.value = saneado;
    this.ngControl?.control?.setValue(saneado);

    if (nuevoCursor != null) {
      try {
        input.setSelectionRange(nuevoCursor, nuevoCursor);
      } catch {
        // Algunos tipos de input no soportan selección; se ignora.
      }
    }
  }
}
