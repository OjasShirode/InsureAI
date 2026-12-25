import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ApiService } from '../../core/api.service';
import { ToastService } from '../../core/toast.service';
import { Policy } from '../../core/models';
import { StatusPillComponent } from '../../shared/badges.component';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-submit-claim',
  standalone: true,
  imports: [CommonModule, FormsModule, StatusPillComponent, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">Smart Claim Submission</h1>
        <p class="page-sub">Submit a real claim with supporting documents for instant AI OCR extraction and policy verification.</p>
      </div>
    </div>

    <!-- 3-Step Visual Progress Strip -->
    <div class="steps-bar">
      <div class="sb-item" [class.done]="!!policyNumber">
        <span class="sb-num">1</span>
        <div><strong>Policy &amp; Incident</strong><small>Validate coverage &amp; amount</small></div>
      </div>
      <div class="sb-line"></div>
      <div class="sb-item" [class.done]="!!selectedFile">
        <span class="sb-num">2</span>
        <div><strong>Supporting Documents</strong><small>Invoice, bill, or report (PDF/TXT)</small></div>
      </div>
      <div class="sb-line"></div>
      <div class="sb-item" [class.done]="!!ocrPreview()">
        <span class="sb-num">3</span>
        <div><strong>AI OCR &amp; Submit</strong><small>Mismatch check before filing</small></div>
      </div>
    </div>

    <div *ngIf="error" class="alert alert-error" style="margin-bottom:16px">
      <app-icon name="x-circle" [size]="16"></app-icon>
      <span>{{ error }}</span>
    </div>

    <div class="grid-2" style="grid-template-columns: 1.25fr 0.9fr; align-items:start">
      <form class="card" (ngSubmit)="submit()">
        <div class="card-header">
          <div>
            <div class="card-title">Claim Details</div>
            <div class="card-subtitle">Policy validity and coverage type are validated automatically</div>
          </div>
          <span class="badge badge-blue">Live Submission</span>
        </div>

        <div class="field">
          <label>Select Active Policy *</label>
          <select class="select" name="policyNumber" [(ngModel)]="policyNumber" (ngModelChange)="onPolicyChange()" required>
            <option value="">-- Choose an active policy --</option>
            <option *ngFor="let p of activePolicies()" [value]="p.policyNumber">
              {{ p.policyNumber }} &mdash; {{ p.policyName }} ({{ p.policyType }}, Limit ₹{{ p.coverageLimit | number:'1.0-0' }})
            </option>
          </select>
        </div>

        <div *ngIf="selectedPolicy() as sp" class="alert alert-info" style="margin-bottom:16px">
          <app-icon name="check-circle" [size]="16"></app-icon>
          <span><strong>Active Policy Verified:</strong> Valid until {{ sp.expiryDate }} &bull; Limit <strong class="num">₹{{ sp.coverageLimit | number:'1.0-0' }}</strong></span>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Claim Type *</label>
            <select class="select" name="claimType" [(ngModel)]="claimType" required>
              <option value="MOTOR">Motor Insurance</option>
              <option value="HEALTH">Health Insurance</option>
              <option value="HOME">Home Insurance</option>
            </select>
          </div>
          <div class="field">
            <label>Incident Date *</label>
            <input class="input" type="date" name="incidentDate" [(ngModel)]="incidentDate" required>
          </div>
        </div>

        <div class="grid-2">
          <div class="field">
            <label>Claim Amount (₹) *</label>
            <input class="input num" type="number" min="1" name="claimAmount" [(ngModel)]="claimAmount" required placeholder="Enter claimed amount">
          </div>
          <div class="field">
            <label>Incident Location *</label>
            <input class="input" name="incidentLocation" [(ngModel)]="incidentLocation" required placeholder="Enter city or exact location">
          </div>
        </div>

        <div class="field">
          <label>Incident Description *</label>
          <textarea class="textarea" name="description" [(ngModel)]="description" required
            placeholder="Describe what happened, damage sustained, or medical event details..."></textarea>
        </div>

        <div class="field">
          <label>Supporting Document (PDF or TXT document)</label>
          <div class="dropzone" [class.has-file]="!!selectedFile" (click)="fileInput.click()">
            <input #fileInput type="file" hidden accept=".pdf,.txt" (change)="onFileSelected($event)">
            <div class="dz-ico"><app-icon [name]="selectedFile ? 'check-circle' : 'upload'" [size]="22"></app-icon></div>
            <div *ngIf="!selectedFile">
              <strong style="color:var(--navy)">Click to attach invoice, hospital bill, or report</strong>
              <div class="dz-sub">Accepted formats: PDF, TXT &bull; Scanned automatically for field verification</div>
            </div>
            <div *ngIf="selectedFile">
              <strong style="color:var(--navy)">{{ selectedFile.name }}</strong>
              <div class="dz-sub" style="color:var(--emerald)">{{ (selectedFile.size / 1024) | number:'1.1-1' }} KB &bull; Ready for document verification</div>
            </div>
          </div>
          <div class="dz-actions" *ngIf="selectedFile">
            <select class="select" style="max-width:220px" name="docCategory" [(ngModel)]="docCategory">
              <option value="REPAIR_INVOICE">Repair Invoice</option>
              <option value="HOSPITAL_BILL">Hospital Bill</option>
              <option value="MEDICAL_REPORT">Medical Report</option>
              <option value="ACCIDENT_REPORT">Accident Report</option>
              <option value="POLICY_DOCUMENT">Policy Document</option>
            </select>
            <button type="button" class="btn btn-outline btn-sm" (click)="runPreview()" [disabled]="previewing">
              <app-icon name="scan" [size]="14"></app-icon>
              <span>{{ previewing ? 'Scanning...' : 'Run AI OCR Preview' }}</span>
            </button>
          </div>
        </div>

        <button class="btn btn-primary" style="width:100%; margin-top:6px; padding:11px" [disabled]="submitting">
          <app-icon name="send" [size]="15"></app-icon>
          <span>{{ submitting ? 'Submitting & running AI checks...' : 'Submit Claim & Notify Investigator' }}</span>
        </button>
      </form>

      <!-- Live AI Document Intelligence Panel -->
      <div class="card ai-panel">
        <div class="card-header">
          <div>
            <div class="card-title">AI Document Intelligence</div>
            <div class="card-subtitle">Real-time OCR extraction &amp; variance check</div>
          </div>
          <span class="badge badge-violet">AI Feature 01</span>
        </div>

        <div *ngIf="!ocrPreview()" class="empty-state" style="padding:32px 14px">
          <div class="ai-empty-ico"><app-icon name="scan" [size]="24"></app-icon></div>
          <div style="font-weight:700; color:var(--navy); margin-top:10px">No document scanned yet</div>
          <p style="font-size:12.5px; margin:6px 0 0; color:var(--text-muted)">
            Attach an invoice, hospital bill, or report on the left and click <strong>Run AI OCR Preview</strong> to verify extracted details before submitting.
          </p>
        </div>

        <div *ngIf="ocrPreview() as p">
          <div class="ocr-head">
            <span class="ocr-eng">Document Scanner: <strong style="color:var(--navy)">Completed</strong></span>
            <app-status-pill [status]="p.comparison?.verificationStatus"></app-status-pill>
          </div>

          <div class="extract-grid">
            <div><span>Document Type</span><strong>{{ p.extractedFields?.documentType }}</strong></div>
            <div><span>Detected Amount</span><strong class="num" style="font-size:15px">{{ p.extractedFields?.detectedAmount ? ('₹' + (p.extractedFields.detectedAmount | number:'1.0-0')) : 'Not detected' }}</strong></div>
            <div><span>Policy Number</span><strong class="mono">{{ p.extractedFields?.policyNumbers?.[0] || 'Not detected' }}</strong></div>
            <div><span>Detected Date</span><strong>{{ p.extractedFields?.dates?.[0] || 'Not detected' }}</strong></div>
            <div><span>Issuer / Vendor</span><strong>{{ p.extractedFields?.vendorOrIssuer || '—' }}</strong></div>
            <div><span>Name</span><strong>{{ p.extractedFields?.detectedName || '—' }}</strong></div>
          </div>

          <div *ngIf="p.comparison?.inconsistencies?.length" style="margin-top:14px">
            <div class="alert alert-warn" *ngFor="let inc of p.comparison.inconsistencies" style="margin-bottom:8px">
              <app-icon name="alert-triangle" [size]="16"></app-icon>
              <div><strong>Flagged:</strong> {{ inc.message }}</div>
            </div>
          </div>

          <div *ngIf="p.comparison?.missingFields?.length" class="alert alert-info" style="margin-top:10px">
            <app-icon name="file-text" [size]="15"></app-icon>
            <div><strong>Missing Info:</strong> {{ p.comparison.missingFields.join(', ') }}</div>
          </div>

          <p class="disclaimer" style="margin-top:12px">{{ p.comparison?.aiDecisionNote }}</p>
        </div>

        <div *ngIf="selectedPolicy() as sp" class="checklist-box">
          <div class="cl-title">Required Documents Checklist</div>
          <div class="tag-row">
            <span class="badge badge-slate" *ngFor="let d of sp.requiredDocuments">{{ d }}</span>
          </div>
        </div>
      </div>
    </div>
  `,
  styles: [`
    .steps-bar {
      display: flex; align-items: center; gap: 14px; background: #fff;
      border: 1px solid var(--border); border-radius: var(--radius); padding: 14px 22px;
      margin-bottom: 20px; box-shadow: var(--shadow-xs);
    }
    .sb-item { display: flex; align-items: center; gap: 11px; opacity: 0.55; transition: opacity 0.2s; }
    .sb-item.done { opacity: 1; }
    .sb-num {
      width: 28px; height: 28px; border-radius: 50%; background: var(--surface-subtle);
      color: var(--text-secondary); font-weight: 800; font-size: 12px;
      display: flex; align-items: center; justify-content: center; border: 1px solid var(--border-strong);
    }
    .sb-item.done .sb-num { background: var(--primary); color: #fff; border-color: var(--primary); }
    .sb-item strong { display: block; font-size: 12.5px; color: var(--navy); line-height: 1.2; }
    .sb-item small { font-size: 11px; color: var(--text-muted); }
    .sb-line { flex: 1; height: 1px; background: var(--border); min-width: 20px; }

    .dropzone {
      border: 1.5px dashed var(--border-strong); border-radius: 12px; padding: 22px;
      text-align: center; cursor: pointer; background: var(--surface-muted); transition: all 0.16s ease;
    }
    .dropzone:hover { border-color: var(--primary); background: var(--primary-soft); }
    .dropzone.has-file { border-style: solid; border-color: #6ee7b7; background: var(--emerald-soft); }
    .dz-ico { width: 44px; height: 44px; border-radius: 12px; background: #fff; color: var(--primary); display: inline-flex; align-items: center; justify-content: center; box-shadow: var(--shadow-xs); margin-bottom: 8px; }
    .dropzone.has-file .dz-ico { color: var(--emerald); }
    .dz-sub { font-size: 12px; color: var(--text-muted); margin-top: 3px; }
    .dz-actions { display: flex; gap: 8px; margin-top: 10px; flex-wrap: wrap; }

    .ai-panel { position: sticky; top: 84px; }
    .ai-empty-ico { width: 52px; height: 52px; border-radius: 14px; background: var(--violet-soft); color: var(--violet); display: inline-flex; align-items: center; justify-content: center; }
    .ocr-head { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .ocr-eng { font-size: 12px; color: var(--text-muted); }
    .extract-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; padding: 14px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 10px; font-size: 12.5px; }
    .extract-grid span { display: block; font-size: 11px; color: var(--text-muted); font-weight: 600; }
    .extract-grid strong { color: var(--navy); }
    .checklist-box { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--border); }
    .cl-title { font-size: 12px; font-weight: 700; color: var(--navy); margin-bottom: 8px; }
    @media (max-width: 720px) { .steps-bar { flex-direction: column; align-items: flex-start; } .sb-line { display: none; } }
  `],
})
export class SubmitClaimComponent implements OnInit {
  private api = inject(ApiService);
  private toast = inject(ToastService);
  private router = inject(Router);
  private route = inject(ActivatedRoute);

  policies = signal<Policy[]>([]);
  policyNumber = '';
  claimType = 'MOTOR';
  incidentDate = new Date().toISOString().slice(0, 10);
  incidentLocation = '';
  claimAmount: number | null = null;
  description = '';
  docCategory = 'REPAIR_INVOICE';
  selectedFile: File | null = null;
  ocrPreview = signal<any>(null);
  previewing = false;
  submitting = false;
  error = '';

  activePolicies = computed(() => this.policies().filter((p) => p.status === 'ACTIVE'));
  selectedPolicy() { return this.policies().find((p) => p.policyNumber === this.policyNumber) || null; }

  ngOnInit() {
    this.api.getPolicies().subscribe({
      next: (list) => {
        this.policies.set(list);
        const qp = this.route.snapshot.queryParamMap.get('policy');
        if (qp) { this.policyNumber = qp; this.onPolicyChange(); }
      },
    });
  }

  onPolicyChange() {
    const p = this.selectedPolicy();
    if (p) this.claimType = p.policyType;
  }

  onFileSelected(ev: Event) {
    const input = ev.target as HTMLInputElement;
    if (input.files && input.files.length > 0) {
      const f = input.files[0];
      const lower = f.name.toLowerCase();
      if (!lower.endsWith('.pdf') && !lower.endsWith('.txt')) {
        this.error = 'Only PDF and TXT documents are accepted. Image uploads are disabled.';
        this.selectedFile = null;
        input.value = '';
        return;
      }
      this.error = '';
      this.selectedFile = f;
      this.ocrPreview.set(null);
    }
  }

  runPreview() {
    if (!this.selectedFile) return;
    this.previewing = true;
    this.api.previewDocument(this.selectedFile, this.policyNumber, Number(this.claimAmount || 0), this.incidentDate).subscribe({
      next: (res) => {
        this.previewing = false;
        this.ocrPreview.set(res);
        const st = res?.comparison?.verificationStatus;
        if (st === 'MISMATCH_FLAGGED') this.toast.warn('Document scan detected a difference against your claim details.');
        else this.toast.success('Document scanned successfully.');
      },
      error: (err) => { this.previewing = false; this.error = err?.error?.error || 'Document scan failed.'; },
    });
  }

  submit() {
    this.error = '';
    this.submitting = true;
    this.api.submitClaim({
      policyNumber: this.policyNumber,
      claimType: this.claimType,
      incidentDate: this.incidentDate,
      incidentLocation: this.incidentLocation,
      claimAmount: Number(this.claimAmount),
      description: this.description,
    }).subscribe({
      next: (claim) => {
        if (this.selectedFile) {
          this.api.uploadClaimDocument(claim.claimId, this.selectedFile, this.docCategory).subscribe({
            next: () => {
              this.submitting = false;
              this.toast.success(`Claim ${claim.claimId} submitted with OCR scan.`);
              this.router.navigate(['/customer/claims']);
            },
            error: () => { this.submitting = false; this.router.navigate(['/customer/claims']); },
          });
        } else {
          this.submitting = false;
          this.toast.success(`Claim ${claim.claimId} submitted successfully.`);
          this.router.navigate(['/customer/claims']);
        }
      },
      error: (err) => { this.submitting = false; this.error = err?.error?.error || 'Failed to submit claim.'; },
    });
  }
}
