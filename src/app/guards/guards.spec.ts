import { TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRouteSnapshot, provideRouter, Router } from '@angular/router';
import { AuthGuard } from './auth.guard';
import { RoleGuard } from './role.guard';
import { AuthService } from '../services/auth.service';

describe('Guards with the signal-based AuthService', () => {
  let navigate: ReturnType<typeof vi.spyOn>;

  function setup(user?: object, token = 't'): { auth: AuthGuard; role: RoleGuard; service: AuthService } {
    localStorage.clear();
    if (user) {
      localStorage.setItem('auth_token', token);
      localStorage.setItem('auth_user', JSON.stringify(user));
    }
    TestBed.configureTestingModule({
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()]
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    return { auth: TestBed.inject(AuthGuard), role: TestBed.inject(RoleGuard), service: TestBed.inject(AuthService) };
  }

  const route = (role?: string) => ({ data: role ? { role } : {} }) as unknown as ActivatedRouteSnapshot;
  const comprador = { id: 'c1', nombre: 'Comprador', email: 'c@modoc.com', roles: ['COMPRADOR'] };

  afterEach(() => localStorage.clear());

  it('without a session both guards deny and redirect to /login', () => {
    const { auth, role } = setup();
    expect(auth.canActivate()).toBe(false);
    expect(role.canActivate(route('COMPRADOR'))).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });

  it('with a session restored from storage RoleGuard checks the role', () => {
    const { auth, role } = setup(comprador);
    expect(auth.canActivate()).toBe(true);
    expect(role.canActivate(route('COMPRADOR'))).toBe(true);
    expect(role.canActivate(route())).toBe(true);
    expect(navigate).not.toHaveBeenCalled();
    expect(role.canActivate(route('AUTORIZADOR'))).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/unauthorized']);
  });

  it('after logout both guards deny again', () => {
    const { auth, role, service } = setup(comprador);
    service.logout();
    expect(auth.canActivate()).toBe(false);
    expect(role.canActivate(route('COMPRADOR'))).toBe(false);
    expect(navigate).toHaveBeenCalledWith(['/login']);
  });
});
