import { Component, inject, signal } from '@angular/core';
import { FormBuilder, FormGroup, Validators, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../services/auth.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './login.component.html',
  styleUrls: ['./login.component.css']
})
export class LoginComponent {
  private readonly fb = inject(FormBuilder);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);

  readonly isLoginMode = signal(true);
  readonly loading = signal(false);
  readonly error = signal('');
  readonly success = signal('');

  readonly loginForm: FormGroup = this.fb.group({
    usuario: ['', Validators.required],
    password: ['', Validators.required]
  });

  readonly registerForm: FormGroup = this.fb.group({
    usuario: ['', Validators.required],
    email: ['', [Validators.required, Validators.email]],
    password: ['', [Validators.required, Validators.minLength(6)]],
    rol: ['COMPRADOR', Validators.required]
  });

  toggleMode(): void {
    this.isLoginMode.update(v => !v);
    this.error.set('');
    this.success.set('');
  }

  onLogin(): void {
    if (this.loginForm.valid) {
      this.loading.set(true);
      this.error.set('');
      const { usuario, password } = this.loginForm.value;

      // No asumimos el rol, dejamos que el backend lo determine
      this.authService.login(usuario, password, '').subscribe({
        next: (user) => {
          this.success.set(`¡Bienvenido ${user.nombre}!`);
          setTimeout(() => {
            // Redirigir según el rol del usuario
            const rol = user.roles[0];
            if (rol === 'AUTORIZADOR') {
              this.router.navigate(['/panel-autorizador']);
            } else if (rol === 'COMPRADOR') {
              this.router.navigate(['/panel-comprador']);
            } else {
              this.router.navigate(['/panel-comprador']); // Por defecto
            }
          }, 1000);
        },
        error: (err) => {
          this.loading.set(false);
          this.error.set('Usuario o contraseña incorrectos');
          console.error(err);
        }
      });
    }
  }

  onRegister(): void {
    if (this.registerForm.valid) {
      this.loading.set(true);
      this.error.set('');
      const { usuario, email, password, rol } = this.registerForm.value;

      // El usuario se guarda en la base de datos del backend y luego inicia sesión
      this.authService.register(usuario, email, password, rol).subscribe({
        next: (user) => {
          this.success.set(`¡Registro exitoso! Bienvenido ${usuario}`);
          setTimeout(() => {
            const destino = user.roles[0] === 'AUTORIZADOR' ? '/panel-autorizador' : '/panel-comprador';
            this.router.navigate([destino]);
          }, 1000);
        },
        error: (err) => {
          this.loading.set(false);
          if (err?.etapa === 'login') {
            // El usuario ya quedó registrado; solo falló el inicio de sesión automático
            this.error.set('');
            this.success.set('Registro exitoso. Inicia sesión');
            this.isLoginMode.set(true);
            this.loginForm.patchValue({ usuario });
            return;
          }
          this.error.set(err?.status === 409
            ? 'El usuario ya existe. Elige otro nombre de usuario.'
            : 'Error en el registro. Intenta de nuevo.');
        }
      });
    }
  }
}
