import { Component, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../services/auth.service';
import { OrdenService } from '../../services/orden.service';

@Component({
  selector: 'app-panel-autorizador',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './panel-autorizador.component.html',
  styleUrls: ['./panel-autorizador.component.css']
})
export class PanelAutorizadorComponent implements OnInit {
  currentUser: any;

  constructor(
    private authService: AuthService,
    private ordenService: OrdenService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.currentUser = this.authService.getCurrentUser();
  }

  onLogout(): void {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
