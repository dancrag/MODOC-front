import { Component, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { NotificationService } from '../../services/notification.service';
import { Avatar, AVATAR_IMAGES, AVATAR_LABELS } from '../../models';

/**
 * Layout común de los paneles: sidebar con perfil, avatar y cierre de sesión,
 * header con botón de menú y modal de selección de avatar.
 * El contenido de cada panel se proyecta con <ng-content>.
 */
@Component({
  selector: 'app-panel-layout',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './panel-layout.component.html',
  styleUrls: ['./panel-layout.component.css']
})
export class PanelLayoutComponent {
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly notifications = inject(NotificationService);

  readonly titulo = input.required<string>();
  readonly subtitulo = input.required<string>();

  readonly currentUser = this.authService.currentUser;

  readonly sidebarOpen = signal(false);

  readonly showAvatarSelector = signal(false);
  readonly savingAvatar = signal(false);
  readonly availableAvatars = Object.values(Avatar).map(value => ({
    value,
    image: AVATAR_IMAGES[value],
    label: AVATAR_LABELS[value]
  }));

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }

  toggleSidebar(): void {
    this.sidebarOpen.update(v => !v);
  }

  getAvatarImage(avatar: Avatar): string {
    return AVATAR_IMAGES[avatar];
  }

  openAvatarSelector(): void {
    this.showAvatarSelector.set(true);
  }

  closeAvatarSelector(): void {
    this.showAvatarSelector.set(false);
  }

  selectAvatar(avatar: Avatar): void {
    this.savingAvatar.set(true);
    this.authService.updateAvatar(avatar).subscribe({
      next: () => {
        this.savingAvatar.set(false);
        this.closeAvatarSelector();
        this.notifications.success('✓ Avatar actualizado');
      },
      error: (err) => {
        this.savingAvatar.set(false);
        this.notifications.errorHttp('Error al actualizar el avatar', err);
      }
    });
  }
}
