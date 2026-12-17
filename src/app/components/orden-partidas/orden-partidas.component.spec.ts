import { TestBed, ComponentFixture } from '@angular/core/testing';
import { OrdenPartidasComponent } from './orden-partidas.component';

describe('OrdenPartidasComponent — ocultar/desplegar partidas', () => {
  let fixture: ComponentFixture<OrdenPartidasComponent>;
  let el: HTMLElement;

  const ordenMixta: any = {
    id: 1, folio: 'OC-2025-0001', tipo: 'MIXTA', proveedor: 'ACME', estatus: 'BORRADOR',
    fechaSolicitud: '2025-01-15', fechaRequerida: '2025-01-20',
    partidasMaterial: [{ descripcion: 'Tornillo', cantidad: 2, unidad: 'PZA', precioUnitario: 10.5, importe: 21 }],
    partidasHoras: [{ actividad: 'Instalación', persona: 'Juan', horas: 3, tarifaHora: 100 }]
  };

  async function setup(orden: any): Promise<void> {
    await TestBed.configureTestingModule({ imports: [OrdenPartidasComponent] }).compileComponents();
    fixture = TestBed.createComponent(OrdenPartidasComponent);
    fixture.componentRef.setInput('orden', orden);
    el = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  }

  // Zoneless: marca la vista antes de renderizar.
  function render(): void {
    fixture.componentRef.changeDetectorRef.markForCheck();
    fixture.detectChanges();
  }

  const boton = () => el.querySelector('button.toggle-detalle') as HTMLButtonElement | null;
  const lineas = () => Array.from(el.querySelectorAll('.orden-partidas .partida-linea'))
    .map(e => e.textContent!.replace(/\s+/g, ' ').trim());

  it('S13: estado inicial oculto con botón "Ver detalle ▾"', async () => {
    await setup(ordenMixta);
    expect(boton()?.textContent?.trim()).toBe('Ver detalle ▾');
    expect(boton()?.getAttribute('aria-expanded')).toBe('false');
    expect(lineas().length).toBe(0);
    expect(el.querySelector('.orden-subtotal')).toBeNull();
  });

  it('S13: al hacer click despliega partidas con importes y subtotal', async () => {
    await setup(ordenMixta);
    boton()!.click();
    render();
    expect(boton()?.textContent?.trim()).toBe('Ocultar detalle ▴');
    expect(boton()?.getAttribute('aria-expanded')).toBe('true');
    const l = lineas();
    expect(l.length).toBe(2);
    expect(l[0]).toContain('Tornillo');
    expect(l[0]).toContain('2 PZA');
    expect(l[0]).toContain('$10.50');
    expect(l[0]).toContain('$21.00');
    expect(l[1]).toContain('Instalación');
    expect(l[1]).toContain('Juan');
    expect(l[1]).toContain('3 h');
    expect(l[1]).toContain('$100.00');
    expect(l[1]).toContain('$300.00'); // calculado: sin importe del backend
    expect(el.querySelector('.orden-subtotal')?.textContent).toContain('$321.00');
  });

  it('S13: un segundo click vuelve a ocultar', async () => {
    await setup(ordenMixta);
    boton()!.click();
    render();
    boton()!.click();
    render();
    expect(boton()?.textContent?.trim()).toBe('Ver detalle ▾');
    expect(boton()?.getAttribute('aria-expanded')).toBe('false');
    expect(lineas().length).toBe(0);
    expect(el.querySelector('.orden-subtotal')).toBeNull();
  });

  it('S13: orden sin partidas no muestra botón ni detalle', async () => {
    await setup({ ...ordenMixta, partidasMaterial: [], partidasHoras: [] });
    expect(boton()).toBeNull();
    expect(el.querySelector('.orden-partidas')).toBeNull();
  });

  it('Signals: expandido es un signal y los derivados son computed que siguen al input', async () => {
    await setup(ordenMixta);
    const c = fixture.componentInstance;
    expect(c.expandido()).toBe(false);
    c.toggle();
    expect(c.expandido()).toBe(true);
    expect(c.materiales().length).toBe(1);
    expect(c.horas().length).toBe(1);
    expect(c.tienePartidas()).toBe(true);
    expect(c.subtotal()).toBe(321);

    fixture.componentRef.setInput('orden', { ...ordenMixta, partidasHoras: [] });
    expect(c.horas().length).toBe(0);
    expect(c.subtotal()).toBe(21);

    fixture.detectChanges(); // sin markForCheck: el signal marca la vista
    expect(lineas().length).toBe(1);
  });
});
