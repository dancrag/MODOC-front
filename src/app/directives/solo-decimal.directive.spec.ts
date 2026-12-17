import { Component } from '@angular/core';
import { TestBed, ComponentFixture } from '@angular/core/testing';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { SoloDecimalDirective } from './solo-decimal.directive';

@Component({
  imports: [ReactiveFormsModule, SoloDecimalDirective],
  template: `<input type="text" inputmode="decimal" appSoloDecimal [formControl]="ctrl" />`
})
class HostComponent {
  ctrl = new FormControl('');
}

describe('SoloDecimalDirective (appSoloDecimal)', () => {
  let fixture: ComponentFixture<HostComponent>;
  let input: HTMLInputElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [HostComponent] }).compileComponents();
    fixture = TestBed.createComponent(HostComponent);
    fixture.detectChanges();
    input = fixture.nativeElement.querySelector('input');
  });

  function escribir(valor: string, inputType = 'insertText'): void {
    input.value = valor;
    input.dispatchEvent(new InputEvent('input', { inputType }));
  }

  it('elimina letras al escribir: "12a.5b" → "12.5" (input y control)', () => {
    escribir('12a.5b');
    expect(input.value).toBe('12.5');
    expect(fixture.componentInstance.ctrl.value).toBe('12.5');
  });

  it('conserva solo el primer punto: "1.2.3" → "1.23"', () => {
    escribir('1.2.3');
    expect(input.value).toBe('1.23');
    expect(fixture.componentInstance.ctrl.value).toBe('1.23');
  });

  it('al pegar "abc" queda vacío', () => {
    escribir('abc', 'insertFromPaste');
    expect(input.value).toBe('');
    expect(fixture.componentInstance.ctrl.value).toBe('');
  });

  it('descarta signos y exponentes: "-1e5" → "15"', () => {
    escribir('-1e5');
    expect(input.value).toBe('15');
    expect(fixture.componentInstance.ctrl.value).toBe('15');
  });

  it('un valor válido no se altera y no limita decimales', () => {
    escribir('10.12345');
    expect(input.value).toBe('10.12345');
    expect(fixture.componentInstance.ctrl.value).toBe('10.12345');
  });

  it('mantiene el cursor en su posición relativa tras quitar caracteres', () => {
    input.value = '12a3';
    input.setSelectionRange(3, 3); // justo después de la "a"
    input.dispatchEvent(new InputEvent('input', { inputType: 'insertText' }));
    expect(input.value).toBe('123');
    expect(input.selectionStart).toBe(2);
  });
});
