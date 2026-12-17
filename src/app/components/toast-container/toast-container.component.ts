import { Component, inject } from '@angular/core';
import { NotificationService } from '../../services/notification.service';

/** S21: contenedor global de toasts; se renderiza una sola vez en el root de la app. */
@Component({
  selector: 'app-toast-container',
  standalone: true,
  templateUrl: './toast-container.component.html',
  styleUrls: ['./toast-container.component.css']
})
export class ToastContainerComponent {
  private readonly notificationService = inject(NotificationService);
  readonly notificaciones = this.notificationService.notificaciones;

  cerrar(id: number): void {
    this.notificationService.dismiss(id);
  }
}
