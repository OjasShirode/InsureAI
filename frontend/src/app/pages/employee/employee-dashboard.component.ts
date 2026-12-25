import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { RealtimeService } from '../../core/realtime.service';
import { Claim } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-employee-dashboard',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Investigation Queue</h1>
        <p class="page-sub">Review submitted claims, OCR document comparisons, and AI fraud risk assessments.</p>
      </div>
      <button class="btn btn-outline btn-sm" (click)="downloadCsv()"><app-icon name="download" [size]="15"></app-icon><span>Export CSV Report</span></button>
    </div>

    <div class="grid-4" style="margin-bottom:20px">
      <div class="kpi-card">
        <div class="kpi-top"><span>Total Claims</span><span class="kpi-icon" style="background:var(--primary-soft);color:var(--primary)"><app-icon name="file-text" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ claims().length }}</div>
        <div class="kpi-meta">Across Motor, Health &amp; Home</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>Needs Investigation</span><span class="kpi-icon" style="background:var(--amber-soft);color:var(--amber)"><app-icon name="clock" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ openCount() }}</div>
        <div class="kpi-meta">Pending final decision</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>High Risk Flagged</span><span class="kpi-icon" style="background:var(--red-soft);color:var(--red)"><app-icon name="alert-triangle" [size]="17"></app-icon></span></div>
        <div class="kpi-value" style="color:var(--red)">{{ highRiskCount() }}</div>
        <div class="kpi-meta">Score &ge; 65/100</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-top"><span>Medium Risk</span><span class="kpi-icon" style="background:var(--violet-soft);color:var(--violet)"><app-icon name="activity" [size]="17"></app-icon></span></div>
        <div class="kpi-value">{{ medRiskCount() }}</div>
        <div class="kpi-meta">Score 35–64/100</div>
      </div>
    </div>

    <div class="card">
      <div class="filter-bar">
        <input class="input" style="max-width:260px" placeholder="Search claim ID, policy, customer..." [(ngModel)]="search" (ngModelChange)="load()">
        <select class="select" style="max-width:210px" [(ngModel)]="statusFilter" (ngModelChange)="load()">
          <option value="ALL">All Statuses</option>
          <option value="SUBMITTED">Submitted</option>
          <option value="EMPLOYEE_INVESTIGATION">Employee Investigation</option>
          <option value="ADDITIONAL_DOCS_REQUESTED">Additional Docs Requested</option>
          <option value="APPROVED">Approved</option>
          <option value="REJECTED">Rejected</option>
        </select>
        <select class="select" style="max-width:170px" [(ngModel)]="riskFilter" (ngModelChange)="load()">
          <option value="ALL">All Risk Levels</option>
          <option value="HIGH">High Risk</option>
          <option value="MEDIUM">Medium Risk</option>
          <option value="LOW">Low Risk</option>
        </select>
      </div>

      <div class="table-wrap">
        <table class="data-table">
          <thead>
            <tr>
              <th>Claim ID</th>
              <th>Customer</th>
              <th>Policy &amp; Type</th>
              <th>Amount</th>
              <th>Risk Score</th>
              <th>Status</th>
              <th>Assignee</th>
              <th>Action</th>
            </tr>
          </thead>
          <tbody>
            <tr *ngFor="let c of claims()">
              <td class="mono" style="font-weight:700">{{ c.claimId }}</td>
              <td>
                <div style="font-weight:600">{{ c.customerName }}</div>
                <div style="font-size:11.5px; color:var(--text-muted)">{{ c.incidentDate }}</div>
              </td>
              <td>
                <div class="mono" style="font-size:12px">{{ c.policyNumber }}</div>
                <span class="badge badge-slate">{{ c.claimType }}</span>
              </td>
              <td class="num" style="font-weight:700">₹{{ c.claimAmount | number:'1.0-0' }}</td>
              <td>
                <div style="display:flex; align-items:center; gap:7px">
                  <strong class="num">{{ c.riskScore }}/100</strong>
                  <app-status-pill [status]="c.riskLevel"></app-status-pill>
                </div>
              </td>
              <td><app-status-pill [status]="c.status"></app-status-pill></td>
              <td>{{ c.assignedEmployeeName || 'Unassigned' }}</td>
              <td>
                <a [routerLink]="['/employee/claims', c.claimId]" class="btn btn-primary btn-sm">Investigate</a>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div *ngIf="claims().length === 0" class="empty-state">
        <div style="font-weight:700; color:var(--navy); margin-bottom:4px">No claims in queue yet</div>
        <div style="font-size:12.5px">Waiting for real customer submissions — new claims appear here automatically in real time.</div>
      </div>
    </div>
  `,
  styles: [`
    .filter-bar { display: flex; gap: 10px; flex-wrap: wrap; margin-bottom: 16px; }
  `],
})
export class EmployeeDashboardComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private realtime = inject(RealtimeService);
  private destroyRef = inject(DestroyRef);
  claims = signal<Claim[]>([]);
  search = '';
  statusFilter = 'ALL';
  riskFilter = 'ALL';

  openCount() { return this.claims().filter((c) => c.status !== 'APPROVED' && c.status !== 'REJECTED').length; }
  highRiskCount() { return this.claims().filter((c) => c.riskLevel === 'HIGH').length; }
  medRiskCount() { return this.claims().filter((c) => c.riskLevel === 'MEDIUM').length; }

  ngOnInit() {
    this.load();
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'claim') {
        this.load();
      }
    });
  }

  load() {
    this.api.getClaims({ status: this.statusFilter, riskLevel: this.riskFilter, search: this.search }).subscribe({
      next: (list) => this.claims.set(list),
    });
  }

  downloadCsv() {
    this.api.exportClaimsCsv().subscribe({
      next: (blob) => {
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = 'insureai-claims-report.csv';
        a.click();
        URL.revokeObjectURL(url);
        this.toast.success('Claims CSV report exported.');
      },
      error: () => this.toast.error('Failed to export CSV report.'),
    });
  }
}
