import { Injectable, computed, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError, map, switchMap } from 'rxjs/operators';
import { Avatar, User } from '../models';

/**
 * Error emitted by register() when the user was created but the automatic login failed.
 */
export interface RegisterLoginError {
  etapa: 'login';
  cause: unknown;
}

interface LoginResponse {
  token: string;
  usuario: string;
  email: string;
  rol: string;
  avatar?: Avatar;
}

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private readonly http = inject(HttpClient);

  /** Usuario en sesión como signal: fuente única del estado de autenticación. */
  private readonly currentUserState = signal<User | null>(null);
  readonly currentUser = this.currentUserState.asReadonly();
  /** Roles del usuario en sesión (vacío sin sesión). */
  readonly roles = computed(() => this.currentUserState()?.roles ?? []);

  private tokenKey = 'auth_token';
  private userKey = 'auth_user';
  private apiUrl = 'http://localhost:8080/auth';

  constructor() {
    this.loadFromStorage();
  }

  private loadFromStorage(): void {
    const token = localStorage.getItem(this.tokenKey);
    const userJson = localStorage.getItem(this.userKey);
    if (token && userJson) {
      try {
        const user = JSON.parse(userJson);
        this.currentUserState.set(user);
      } catch (e) {
        this.logout();
      }
    }
  }

  /**
   * Login con backend - genera JWT real
   */
  login(usuario: string, password: string, role: string): Observable<User> {
    return this.http.post<LoginResponse>(`${this.apiUrl}/login`, {
      usuario: usuario,
      password: password
    }).pipe(
      map(response => {
        const user: User = {
          id: response.usuario,
          nombre: response.usuario,
          email: response.email,
          roles: [response.rol],
          avatar: response.avatar
        };

        // Guardar token real generado por el backend
        localStorage.setItem(this.tokenKey, response.token);
        localStorage.setItem(this.userKey, JSON.stringify(user));

        this.currentUserState.set(user);
        return user;
      })
    );
  }

  /**
   * Registers the user in the backend (persisted in the database),
   * then logs in to obtain a real JWT.
   * If the registration succeeds but the login fails, the error is
   * wrapped as { etapa: 'login', cause } so callers can tell both cases apart.
   */
  register(usuario: string, email: string, password: string, rol: string): Observable<User> {
    return this.http.post(`${this.apiUrl}/register`, { usuario, email, password, rol }).pipe(
      switchMap(() => this.login(usuario, password, rol).pipe(
        catchError(cause => throwError((): RegisterLoginError => ({ etapa: 'login', cause })))
      ))
    );
  }

  logout(): void {
    localStorage.removeItem(this.tokenKey);
    localStorage.removeItem(this.userKey);
    this.currentUserState.set(null);
  }

  getToken(): string | null {
    return localStorage.getItem(this.tokenKey);
  }

  getCurrentUser(): User | null {
    return this.currentUserState();
  }

  hasRole(role: string): boolean {
    return this.roles().includes(role);
  }

  isAuthenticated(): boolean {
    return !!this.getToken();
  }

  /**
   * Actualiza el avatar del usuario autenticado
   */
  updateAvatar(avatar: Avatar): Observable<User> {
    return this.http.put<{ avatar: Avatar }>(`${this.apiUrl}/avatar`, { avatar }).pipe(
      map(response => {
        const currentUser = this.currentUserState();
        if (currentUser) {
          const updatedUser: User = { ...currentUser, avatar: response.avatar };
          localStorage.setItem(this.userKey, JSON.stringify(updatedUser));
          this.currentUserState.set(updatedUser);
          return updatedUser;
        }
        throw new Error('No hay usuario en sesión');
      })
    );
  }
}
