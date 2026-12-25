import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { User } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-users',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Users &amp; Employees</h1>
        <p class="page-sub">Manage customer accounts, onboard insurance investigators, and control account access.</p>
      </div>
      <button class="btn btn-primary" (click)="showModal = true">
        <app-icon name="plus-circle" [size]="15"></app-icon>
        <span>Add Employee / User</span>
      </button>
    </div>

    <div class="card">
      <div class="tabs" style="margin-bottom:16px">
        <button class="tab-btn" [class.active]="roleFilter === 'ALL'" (click)="roleFilter = 'ALL'; load()">All</button>
        <button class="tab-btn" [class.active]="roleFilter === 'CUSTOMER'" (click)="roleFilter = 'CUSTOMER'; load()">Customers</button>
        <button class="tab-btn" [class.active]="roleFilter === 'EMPLOYEE'" (click)="roleFilter = 'EMPLOYEE'; load()">Employees</button>
        <button class="tab-btn" [class.active]="roleFilter === 'ADMIN'" (click)="roleFilter = 'ADMIN'; load()">Admins</button>
      </div>
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>User</th><th>Email</th><th>Role</th><th>Department</th><th>Access</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let u of users(); trackBy: trackUser">
              <td>
                <div style="display:flex; align-items:center; gap:10px">
                  <div class="u-av" [ngClass]="u.role.toLowerCase()">{{ initials(u.name) }}</div>
                  <strong style="color:var(--navy)">{{ u.name }}</strong>
                </div>
              </td>
              <td>{{ u.email }}</td>
              <td><span class="badge" [ngClass]="u.role === 'ADMIN' ? 'badge-violet' : (u.role === 'EMPLOYEE' ? 'badge-amber' : 'badge-blue')">{{ u.role }}</span></td>
              <td>{{ u.department || '—' }}</td>
              <td><span class="badge badge-slate">Verified</span></td>
              <td><app-status-pill [status]="u.status"></app-status-pill></td>
              <td>
                <button class="btn btn-outline btn-sm" (click)="toggle(u)">{{ u.status === 'ACTIVE' ? 'Deactivate' : 'Activate' }}</button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="modal-backdrop" *ngIf="showModal" (click)="showModal = false">
      <form class="modal-box" (click)="$event.stopPropagation()" (ngSubmit)="create()">
        <h3 style="margin-bottom:16px; font-size:18px">Add Employee or User</h3>
        <div class="field"><label>Full Name *</label><input class="input" name="name" [(ngModel)]="form.name" required></div>
        <div class="field"><label>Email *</label><input class="input" type="email" name="email" [(ngModel)]="form.email" required></div>
        <div class="grid-2">
          <div class="field"><label>Role</label>
            <select class="select" name="role" [(ngModel)]="form.role">
              <option value="EMPLOYEE">Employee / Investigator</option>
              <option value="CUSTOMER">Customer</option>
              <option value="ADMIN">Admin</option>
            </select>
          </div>
          <div class="field"><label>Department</label><input class="input" name="dept" [(ngModel)]="form.department" placeholder="Fraud & Claims"></div>
        </div>
        <div class="field"><label>Temporary Password</label><input class="input" name="pw" [(ngModel)]="form.password"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:8px">
          <button type="button" class="btn btn-outline" (click)="showModal = false">Cancel</button>
          <button class="btn btn-primary">Create User</button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .u-av { width: 32px; height: 32px; border-radius: 50%; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; color: #fff; background: var(--primary); }
    .u-av.admin { background: var(--violet); }
    .u-av.employee { background: var(--amber); }
  `],
})
export class AdminUsersComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  users = signal<User[]>([]);
  roleFilter = 'ALL';
  showModal = false;
  form = { name: '', email: '', role: 'EMPLOYEE', department: 'Claims Investigation', password: 'Password@123' };

  trackUser(_: number, u: User) { return u.id; }
  initials(name: string) { return (name || 'U').split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase(); }

  ngOnInit() { this.load(); }
  load() { this.api.getUsers(this.roleFilter).subscribe({ next: (list) => this.users.set(list) }); }

  create() {
    this.api.createUser(this.form).subscribe({
      next: () => {
        this.showModal = false;
        this.toast.success(`User ${this.form.name} created.`);
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.error || 'Failed to create user.'),
    });
  }

  toggle(u: User) {
    const next = u.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.api.updateUserStatus(u.id, next).subscribe({
      next: () => { this.toast.info(`${u.name} set to ${next}.`); this.load(); },
    });
  }
}
