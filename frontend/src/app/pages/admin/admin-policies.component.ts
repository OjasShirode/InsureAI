import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { Policy, User } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-admin-policies',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Manage Insurance Policies</h1>
        <p class="page-sub">Create, update, and control Motor, Health, and Home policy records synced live to customers.</p>
      </div>
      <button class="btn btn-primary" (click)="openNew()">
        <app-icon name="plus-circle" [size]="15"></app-icon>
        <span>Add New Policy</span>
      </button>
    </div>

    <div class="card">
      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr><th>Policy No.</th><th>Plan Name</th><th>Type</th><th>Customer</th><th>Coverage Limit</th><th>Expiry</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            <tr *ngFor="let p of policies(); trackBy: trackPolicy">
              <td class="mono" style="font-weight:700; color:var(--navy)">{{ p.policyNumber }}</td>
              <td style="font-weight:600">{{ p.policyName }}</td>
              <td><span class="badge badge-blue">{{ p.policyType }}</span></td>
              <td>{{ p.customerName || '—' }}</td>
              <td class="num" style="font-weight:700">₹{{ p.coverageLimit | number:'1.0-0' }}</td>
              <td>{{ p.expiryDate }}</td>
              <td><app-status-pill [status]="p.status"></app-status-pill></td>
              <td>
                <div style="display:flex; gap:6px">
                  <button class="btn btn-outline btn-sm" (click)="openEdit(p)">
                    <app-icon name="edit" [size]="13"></app-icon>
                    <span>Edit</span>
                  </button>
                  <button class="btn btn-outline btn-sm" (click)="toggleStatus(p)">
                    {{ p.status === 'ACTIVE' ? 'Deactivate' : 'Activate' }}
                  </button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
    </div>

    <div class="modal-backdrop" *ngIf="showModal" (click)="showModal = false">
      <form class="modal-box" (click)="$event.stopPropagation()" (ngSubmit)="save()">
        <h3 style="margin-bottom:16px; font-size:18px">{{ editingId ? 'Edit Insurance Policy' : 'Add New Insurance Policy' }}</h3>
        <div class="grid-2">
          <div class="field"><label>Policy Number *</label><input class="input mono" name="pn" [(ngModel)]="form.policyNumber" [disabled]="!!editingId" required placeholder="POL-MTR-2026-9901"></div>
          <div class="field"><label>Policy Type *</label>
            <select class="select" name="pt" [(ngModel)]="form.policyType">
              <option value="MOTOR">Motor Insurance</option>
              <option value="HEALTH">Health Insurance</option>
              <option value="HOME">Home Insurance</option>
            </select>
          </div>
        </div>
        <div class="field"><label>Policy Name *</label><input class="input" name="name" [(ngModel)]="form.policyName" required placeholder="Comprehensive Motor Protect"></div>
        <div class="grid-2">
          <div class="field"><label>Assign Customer</label>
            <select class="select" name="cust" [(ngModel)]="form.customerId">
              <option value="">Select customer...</option>
              <option *ngFor="let u of customers()" [value]="u.id">{{ u.name }} ({{ u.email }})</option>
            </select>
          </div>
          <div class="field"><label>Coverage Limit (₹)</label><input class="input num" type="number" name="lim" [(ngModel)]="form.coverageLimit"></div>
        </div>
        <div class="grid-3">
          <div class="field"><label>Annual Premium (₹)</label><input class="input num" type="number" name="prem" [(ngModel)]="form.annualPremium"></div>
          <div class="field"><label>Start Date</label><input class="input" type="date" name="sd" [(ngModel)]="form.startDate"></div>
          <div class="field"><label>Expiry Date</label><input class="input" type="date" name="ed" [(ngModel)]="form.expiryDate"></div>
        </div>
        <div class="field"><label>Description</label><textarea class="textarea" name="desc" [(ngModel)]="form.description"></textarea></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:8px">
          <button type="button" class="btn btn-outline" (click)="showModal = false">Cancel</button>
          <button class="btn btn-primary">{{ editingId ? 'Update Policy' : 'Create Policy' }}</button>
        </div>
      </form>
    </div>
  `,
})
export class AdminPoliciesComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  policies = signal<Policy[]>([]);
  customers = signal<User[]>([]);
  showModal = false;
  editingId: string | null = null;
  form: any = {};

  trackPolicy(_: number, p: Policy) { return p.id; }

  ngOnInit() {
    this.load();
    this.api.getUsers('CUSTOMER').subscribe({ next: (u) => this.customers.set(u) });
  }

  load() { this.api.getPolicies().subscribe({ next: (list) => this.policies.set(list) }); }

  openNew() {
    const today = new Date().toISOString().slice(0, 10);
    const nextYear = new Date(Date.now() + 365 * 86400000).toISOString().slice(0, 10);
    this.editingId = null;
    this.form = {
      policyNumber: '', policyName: '', policyType: 'MOTOR', customerId: '',
      coverageLimit: 800000, annualPremium: 15000, deductible: 1000,
      startDate: today, expiryDate: nextYear, status: 'ACTIVE', description: '',
    };
    this.showModal = true;
  }

  openEdit(p: Policy) {
    this.editingId = p.id;
    this.form = { ...p };
    this.showModal = true;
  }

  save() {
    const req = this.editingId
      ? this.api.updatePolicy(this.editingId, this.form)
      : this.api.createPolicy(this.form);
    req.subscribe({
      next: () => {
        this.showModal = false;
        this.toast.success(this.editingId ? 'Policy updated.' : 'New policy created.');
        this.load();
      },
      error: (err) => this.toast.error(err?.error?.error || 'Failed to save policy.'),
    });
  }

  toggleStatus(p: Policy) {
    const next = p.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
    this.api.togglePolicyStatus(p.id, next).subscribe({
      next: () => { this.toast.info(`Policy ${p.policyNumber} set to ${next}.`); this.load(); },
    });
  }
}
