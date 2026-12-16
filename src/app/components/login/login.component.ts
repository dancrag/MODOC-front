import { Component } from '@angular/core';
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
  loginForm: FormGroup;
  registerForm: FormGroup;
  isLoginMode = true;
  loading = false;
  error = '';
  success = '';

  constructor(
    private fb: FormBuilder,
    private authService: AuthService,
    private router: Router
  ) {
    this.loginForm = this.fb.group({
      usuario: ['', Validators.required],
      password: ['', Validators.required]
    });

    this.registerForm = this.fb.group({
      usuario: ['', Validators.required],
      email: ['', [Validators.required, Validators.email]],
      password: ['', [Validators.required, Validators.minLength(6)]],
      rol: ['COMPRADOR', Validators.required]
    });
  }

  toggleMode(): void {
    this.isLoginMode = !this.isLoginMode;
    this.error = '';
    this.success = '';
  }

  onLogin(): void {
    if (this.loginForm.valid) {
      this.loading = true;
      this.error = '';
      const { usuario, password } = this.loginForm.value;

      // No asumimos el rol, dejamos que el backend lo determine
      this.authService.login(usuario, password, '').subscribe({
        next: (user) => {
          this.success = `¡Bienvenido ${user.nombre}!`;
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
          this.loading = false;
          this.error = 'Usuario o contraseña incorrectos';
          console.error(err);
        }
      });
    }
  }

  onRegister(): void {
    if (this.registerForm.valid) {
      this.loading = true;
      this.error = '';
      const { usuario, email, password, rol } = this.registerForm.value;

      // Simulamos registro almacenando directamente en localStorage
      const user = {
        id: Math.random().toString(),
        nombre: usuario,
        email: email,
        roles: [rol]
      };

      localStorage.setItem('auth_user', JSON.stringify(user));
      localStorage.setItem('auth_token', `fake-jwt-${Date.now()}`);

      this.authService.login(usuario, password, rol).subscribe({
        next: () => {
          this.success = `¡Registro exitoso! Bienvenido ${usuario}`;
          setTimeout(() => {
            this.router.navigate(['/panel-comprador']);
          }, 1000);
        },
        error: () => {
          this.loading = false;
          this.error = 'Error en el registro. Intenta de nuevo.';
        }
      });
    }
  }
}
