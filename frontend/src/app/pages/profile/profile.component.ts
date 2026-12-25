import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { RealtimeService } from '../../core/realtime.service';
import { ToastService } from '../../core/toast.service';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Account &amp; Security</h1>
        <p class="page-sub">Manage your personal details and review the live status of your InsureAI services.</p>
      </div>
    </div>

    <div class="grid-2" style="align-items:start">
      <form class="card" (ngSubmit)="save()">
        <div class="profile-hero">
          <div class="p-av">{{ initials() }}</div>
          <div>
            <div style="font-family:var(--font-display); font-size:18px; font-weight:800; color:var(--navy)">{{ auth.currentUser()?.name }}</div>
            <div style="font-size:12.5px; color:var(--text-muted)">{{ auth.currentUser()?.email }} &bull; <strong style="color:var(--primary)">{{ auth.currentUser()?.role }}</strong></div>
          </div>
        </div>

        <div class="field"><label>Full Name</label><input class="input" name="name" [(ngModel)]="name" required></div>
        <div class="grid-2">
          <div class="field"><label>Email</label><input class="input" [value]="auth.currentUser()?.email" disabled></div>
          <div class="field"><label>Role</label><input class="input" [value]="auth.currentUser()?.role" disabled></div>
        </div>
        <div class="field"><label>Phone</label><input class="input" name="phone" [(ngModel)]="phone"></div>
        <div class="field"><label>Address</label><input class="input" name="address" [(ngModel)]="address"></div>
        <button class="btn btn-primary">
          <app-icon name="check-circle" [size]="15"></app-icon>
          <span>Save Changes</span>
        </button>
      </form>

      <div class="card">
        <div class="card-header">
          <div>
            <div class="card-title">Security &amp; Service Status</div>
            <div class="card-subtitle">Live availability across your claims workspace</div>
          </div>
          <app-status-pill status="ACTIVE"></app-status-pill>
        </div>

        <div class="status-list">
          <div class="s-item">
            <div class="s-lead"><app-icon name="shield" [size]="16"></app-icon><span>Account Protection</span></div>
            <span class="badge badge-green">Encrypted</span>
          </div>
          <div class="s-item">
            <div class="s-lead"><app-icon name="zap" [size]="16"></app-icon><span>Real-Time Updates</span></div>
            <span class="badge" [ngClass]="realtime.connected() ? 'badge-green' : 'badge-amber'">{{ realtime.connected() ? 'Connected' : 'Reconnecting' }}</span>
          </div>
          <div class="s-item">
            <div class="s-lead"><app-icon name="cloud" [size]="16"></app-icon><span>Document Vault</span></div>
            <span class="badge badge-green">Available</span>
          </div>
          <div class="s-item">
            <div class="s-lead"><app-icon name="scan" [size]="16"></app-icon><span>Document Verification Service</span></div>
            <span class="badge" [ngClass]="assistantOnline() ? 'badge-green' : 'badge-amber'">{{ assistantOnline() ? 'Online' : 'Standby' }}</span>
          </div>
          <div class="s-item">
            <div class="s-lead"><app-icon name="sparkles" [size]="16"></app-icon><span>AI Policy Assistant</span></div>
            <span class="badge" [ngClass]="assistantOnline() ? 'badge-green' : 'badge-amber'">{{ assistantOnline() ? 'Online' : 'Standby' }}</span>
          </div>
          <div class="s-item" *ngIf="policySections() > 0">
            <div class="s-lead"><app-icon name="file-text" [size]="16"></app-icon><span>Indexed Policy Clauses</span></div>
            <strong class="num">{{ policySections() }}</strong>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .profile-hero { display: flex; align-items: center; gap: 14px; padding-bottom: 18px; margin-bottom: 18px; border-bottom: 1px solid var(--border); }
    .p-av {
      width: 52px; height: 52px; border-radius: 50%;
      background: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
      color: #fff; font-weight: 800; font-size: 17px; display: flex; align-items: center; justify-content: center;
    }
    .status-list { display: flex; flex-direction: column; gap: 10px; }
    .s-item { display: flex; justify-content: space-between; align-items: center; padding: 12px 14px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; font-size: 13px; }
    .s-lead { display: flex; align-items: center; gap: 9px; font-weight: 600; color: var(--navy); }
  `],
})
export class ProfileComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  realtime = inject(RealtimeService);
  auth = inject(AuthService);

  name = '';
  phone = '';
  address = '';
  assistantOnline = signal(false);
  policySections = signal(0);

  initials() { return (this.auth.currentUser()?.name || 'U').split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase(); }

  ngOnInit() {
    this.api.getProfile().subscribe({
      next: (u) => { this.name = u.name; this.phone = u.phone || ''; this.address = u.address || ''; },
    });
    this.api.getPublicSummary().subscribe({
      next: (s) => {
        this.assistantOnline.set(!!s?.assistantOnline);
        this.policySections.set(Number(s?.policySections || 0));
      },
      error: () => {},
    });
  }

  save() {
    this.api.updateProfile({ name: this.name, phone: this.phone, address: this.address }).subscribe({
      next: (u) => { this.auth.updateStoredUser(u); this.toast.success('Profile updated.'); },
      error: () => this.toast.error('Failed to update profile.'),
    });
  }
}
