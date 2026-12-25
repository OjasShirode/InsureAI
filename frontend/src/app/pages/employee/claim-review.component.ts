import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { RealtimeService } from '../../core/realtime.service';
import { Claim, User } from '../../core/models';
import { RiskRingComponent, StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-claim-review',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RiskRingComponent, StatusPillComponent, IconComponent],
  template: `
    <div style="margin-bottom:14px" class="no-print">
      <a routerLink="/employee/dashboard" style="font-size:13px; font-weight:600">&larr; Back to Investigation Queue</a>
    </div>

    <div *ngIf="claim() as c">
      <div class="page-head">
        <div>
          <div style="display:flex; align-items:center; gap:10px; flex-wrap:wrap">
            <h1 class="page-title mono">{{ c.claimId }}</h1>
            <app-status-pill [status]="c.status"></app-status-pill>
            <app-status-pill [status]="c.riskLevel"></app-status-pill>
          </div>
          <p class="page-sub">{{ c.customerName }} &bull; {{ c.policyNumber }} ({{ c.claimType }}) &bull; Submitted {{ c.createdAt | date:'medium' }}</p>
        </div>
        <div class="no-print" style="display:flex; gap:8px; flex-wrap:wrap; align-items:center">
          <select class="select" style="width:190px; padding:6px 10px; font-size:12.5px" [(ngModel)]="assignToId" (ngModelChange)="reassign($event)">
            <option value="">Assign investigator...</option>
            <option *ngFor="let emp of investigators()" [value]="emp.id">{{ emp.name }} ({{ emp.role }})</option>
          </select>
          <button class="btn btn-outline btn-sm" (click)="reassess(c.claimId)"><app-icon name="refresh" [size]="14"></app-icon><span>Re-run AI Risk</span></button>
          <button class="btn btn-navy btn-sm" (click)="printReport()"><app-icon name="printer" [size]="14"></app-icon><span>Print AI Report</span></button>
        </div>
      </div>

      <div *ngIf="msg" class="alert alert-success" style="margin-bottom:16px">{{ msg }}</div>
      <div *ngIf="err" class="alert alert-error" style="margin-bottom:16px">{{ err }}</div>

      <div class="grid-2" style="grid-template-columns: 1.3fr 0.9fr; align-items:start">
        <div style="display:flex; flex-direction:column; gap:16px">
          <!-- Claim Summary -->
          <div class="card">
            <div class="card-title" style="margin-bottom:12px">Submitted Claim Record</div>
            <div class="kv-grid">
              <div><span>Claim Amount</span><strong class="num" style="font-size:18px">₹{{ c.claimAmount | number:'1.0-0' }}</strong></div>
              <div><span>Incident Date</span><strong>{{ c.incidentDate }}</strong></div>
              <div><span>Incident Location</span><strong>{{ c.incidentLocation }}</strong></div>
              <div><span>Policy</span><strong class="mono">{{ c.policyNumber }}</strong></div>
            </div>
            <div style="margin-top:12px">
              <div style="font-size:11.5px; color:var(--text-muted); font-weight:600">Incident Description</div>
              <p style="margin:4px 0 0; font-size:13.5px; color:var(--text)">{{ c.description }}</p>
            </div>
          </div>

          <!-- OCR Documents -->
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">Uploaded Documents &amp; AI OCR Comparison</div>
                <div class="card-subtitle">Module 4 – Side-by-side extraction vs submitted claim</div>
              </div>
              <span class="badge badge-violet">AI Feature 01</span>
            </div>

            <div *ngIf="!c.documents?.length" class="empty-state" style="padding:20px">No documents attached to this claim yet.</div>

            <div class="doc-block" *ngFor="let d of c.documents">
              <div style="display:flex; justify-content:space-between; align-items:center; gap:8px; margin-bottom:8px">
                <div>
                  <strong>{{ d.fileName }}</strong>
                  <div style="font-size:11.5px; color:var(--text-muted)">{{ d.documentCategory }} &bull; Encrypted Document Vault</div>
                </div>
                <app-status-pill [status]="d.aiAnalysis?.comparison?.verificationStatus || 'NEEDS_MANUAL_REVIEW'"></app-status-pill>
              </div>
              <div class="kv-grid" style="background:#fff">
                <div><span>OCR Detected Amount</span><strong class="num">{{ d.aiAnalysis?.extractedFields?.detectedAmount ? ('₹' + (d.aiAnalysis.extractedFields.detectedAmount | number:'1.0-0')) : '—' }}</strong></div>
                <div><span>OCR Policy Number</span><strong class="mono">{{ d.aiAnalysis?.extractedFields?.policyNumbers?.[0] || '—' }}</strong></div>
                <div><span>OCR Invoice No.</span><strong class="mono">{{ d.aiAnalysis?.extractedFields?.invoiceNumber || '—' }}</strong></div>
                <div><span>Issuer / Vendor</span><strong>{{ d.aiAnalysis?.extractedFields?.vendorOrIssuer || '—' }}</strong></div>
              </div>
              <div *ngFor="let inc of d.aiAnalysis?.comparison?.inconsistencies || []" class="alert alert-warn" style="margin-top:8px">
                <span><strong>Mismatch:</strong> {{ inc.message }}</span>
              </div>
              <a *ngIf="d.downloadUrl" [href]="api.documentDownloadUrl(d.downloadUrl, auth.token())" target="_blank" class="btn btn-outline btn-sm" style="margin-top:10px">View Original File</a>
            </div>
          </div>

          <!-- Investigation Decision Panel -->
          <div class="card">
            <div class="card-title" style="margin-bottom:4px">Investigator Decision &amp; Workflow Controls</div>
            <div class="card-subtitle" style="margin-bottom:14px">Only authorized employees can make final decisions. A reason is mandatory for Approve / Reject.</div>

            <div class="field">
              <label>Investigation Remarks</label>
              <textarea class="textarea" [(ngModel)]="remarks" placeholder="Notes from garage/hospital verification or surveyor call..."></textarea>
            </div>
            <div class="field">
              <label>Request Additional Documents (optional message to customer)</label>
              <input class="input" [(ngModel)]="docRequest" placeholder="e.g., Please upload signed final hospital bill and discharge summary.">
            </div>
            <div class="field">
              <label>Final Decision Reason (required for Approve / Reject) *</label>
              <textarea class="textarea" [(ngModel)]="decisionReason" placeholder="Explain clearly why this claim is approved or rejected..."></textarea>
            </div>

            <div style="display:flex; flex-wrap:wrap; gap:10px">
              <button class="btn btn-outline" (click)="decide('EMPLOYEE_INVESTIGATION')">Save Remarks</button>
              <button class="btn btn-amber" (click)="decide('ADDITIONAL_DOCS_REQUESTED')">Request Additional Docs</button>
              <button class="btn btn-success" (click)="decide('APPROVED')">Approve Claim</button>
              <button class="btn btn-danger" (click)="decide('REJECTED')">Reject Claim</button>
            </div>
          </div>
        </div>

        <!-- Right column: AI Risk Assessment -->
        <div style="display:flex; flex-direction:column; gap:16px">
          <div class="card">
            <div class="card-header">
              <div>
                <div class="card-title">AI Risk Assessment</div>
                <div class="card-subtitle">Duplicate &amp; Suspicious Claim Detection</div>
              </div>
              <span class="badge badge-violet">AI Feature 03</span>
            </div>

            <div style="display:flex; align-items:center; gap:18px; padding-bottom:14px; border-bottom:1px solid var(--border)">
              <app-risk-ring [score]="c.riskScore" [size]="110"></app-risk-ring>
              <div>
                <app-status-pill [status]="c.riskLevel"></app-status-pill>
                <div style="font-size:13px; color:var(--text-secondary); margin-top:8px">
                  {{ c.riskAssessment?.recommendedAction || 'Manual employee review recommended.' }}
                </div>
              </div>
            </div>

            <div style="margin-top:14px">
              <div style="font-size:12px; font-weight:700; color:var(--navy); margin-bottom:6px">Reasons Identified</div>
              <ul class="reason-list">
                <li *ngFor="let r of c.riskAssessment?.reasons || []">{{ r }}</li>
              </ul>
            </div>

            <div *ngIf="c.riskAssessment?.checks?.length" style="margin-top:14px">
              <div style="font-size:12px; font-weight:700; color:var(--navy); margin-bottom:6px">5-Point Detection Breakdown</div>
              <div class="check-row" *ngFor="let ch of c.riskAssessment.checks">
                <div style="display:flex; justify-content:space-between; align-items:center">
                  <strong>{{ ch.check }}</strong>
                  <span style="display:flex; align-items:center; gap:6px">
                    <span class="num" style="font-size:11.5px; color:var(--text-muted)">+{{ ch.points }} pts</span>
                    <app-status-pill [status]="ch.status"></app-status-pill>
                  </span>
                </div>
                <div style="font-size:12px; color:var(--text-secondary); margin-top:3px">{{ ch.detail }}</div>
              </div>
            </div>

            <p class="disclaimer" style="margin-top:12px">
              {{ c.riskAssessment?.disclaimer || 'Illustrative score only. The risk score is a decision-support signal, not proof of fraud.' }}
            </p>
          </div>

          <div class="card">
            <div class="card-title" style="margin-bottom:10px">Audit Timeline</div>
            <div class="tl-row" *ngFor="let ev of c.timeline">
              <div class="tl-s">{{ ev.status.replace('_', ' ') }}</div>
              <div class="tl-n">{{ ev.note }}</div>
              <div class="tl-m">{{ ev.actorName }} ({{ ev.actorRole }}) &bull; {{ ev.timestamp | date:'short' }}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .kv-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 12px; background: var(--surface-muted); border-radius: 9px; font-size: 13px; }
    .kv-grid span { display: block; font-size: 11px; color: var(--text-muted); font-weight: 600; }
    .kv-grid strong { color: var(--navy); }
    .doc-block { padding: 14px; border: 1px solid var(--border); background: var(--surface-muted); border-radius: 10px; margin-bottom: 10px; }
    .reason-list { margin: 0; padding-left: 18px; font-size: 13px; color: var(--text-secondary); }
    .reason-list li { margin-bottom: 4px; }
    .check-row { padding: 9px 11px; border: 1px solid var(--border); border-radius: 8px; margin-bottom: 7px; font-size: 12.5px; }
    .tl-row { padding: 8px 0; border-bottom: 1px solid var(--border); }
    .tl-row:last-child { border-bottom: none; }
    .tl-s { font-size: 11.5px; font-weight: 700; color: var(--primary); }
    .tl-n { font-size: 12.5px; color: var(--text); }
    .tl-m { font-size: 11px; color: var(--text-muted); }
  `],
})
export class ClaimReviewComponent implements OnInit {
  api = inject(ApiService);
  auth = inject(AuthService);
  private toast = inject(ToastService);
  private realtime = inject(RealtimeService);
  private destroyRef = inject(DestroyRef);
  private route = inject(ActivatedRoute);

  claim = signal<Claim | null>(null);
  investigators = signal<User[]>([]);
  assignToId = '';
  remarks = '';
  docRequest = '';
  decisionReason = '';
  msg = '';
  err = '';

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('claimId') || '';
    this.api.getInvestigators().subscribe({ next: (list) => this.investigators.set(list) });
    this.loadClaim(id);
    this.realtime.events$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((ev) => {
      if (ev.eventType === 'claim' && (!ev.data?.claimId || ev.data.claimId.toUpperCase() === id.toUpperCase())) {
        this.loadClaim(id);
      }
    });
  }

  private loadClaim(id: string) {
    this.api.getClaim(id).subscribe({
      next: (c) => {
        this.claim.set(c);
        this.assignToId = c.assignedEmployeeId || '';
        this.remarks = c.investigationRemarks || '';
        this.docRequest = c.additionalDocsRequest || '';
        this.decisionReason = c.decisionReason || '';
      },
      error: () => (this.err = 'Unable to load claim record.'),
    });
  }

  reassign(employeeId: string) {
    const c = this.claim();
    if (!c || !employeeId || employeeId === c.assignedEmployeeId) return;
    this.api.assignClaim(c.claimId, employeeId).subscribe({
      next: (updated) => {
        this.claim.set(updated);
        this.toast.success(`Claim reassigned to ${updated.assignedEmployeeName}.`);
      },
      error: () => this.toast.error('Failed to reassign claim.'),
    });
  }

  printReport() {
    window.print();
  }

  reassess(claimId: string) {
    this.api.reassessRisk(claimId).subscribe({
      next: (c) => {
        this.claim.set(c);
        this.msg = 'AI risk assessment refreshed.';
        this.toast.success(`Risk refreshed: ${c.riskScore}/100 (${c.riskLevel}).`);
      },
    });
  }

  decide(status: string) {
    const c = this.claim();
    if (!c) return;
    this.err = '';
    this.msg = '';
    if ((status === 'APPROVED' || status === 'REJECTED') && !this.decisionReason.trim()) {
      this.err = 'Please provide a mandatory decision reason before approving or rejecting.';
      this.toast.warn('Decision reason is required.');
      return;
    }
    this.api.reviewClaim(c.claimId, {
      status,
      remarks: this.remarks,
      decisionReason: this.decisionReason,
      additionalDocsRequest: this.docRequest,
    }).subscribe({
      next: (updated) => {
        this.claim.set(updated);
        this.msg = `Claim updated to ${status.replace(/_/g, ' ')} and customer notified.`;
        this.toast.success(`Claim ${updated.claimId} marked ${status.replace(/_/g, ' ')}.`);
      },
      error: (e) => {
        this.err = e?.error?.error || 'Failed to save review.';
        this.toast.error(this.err);
      },
    });
  }
}
