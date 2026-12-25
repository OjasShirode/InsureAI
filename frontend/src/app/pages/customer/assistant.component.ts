import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ApiService } from '../../core/api.service';
import { AuthService } from '../../core/auth.service';
import { ToastService } from '../../core/toast.service';
import { AssistantResponse, Policy } from '../../core/models';
import { IconComponent } from '../../shared/icon.component';

interface ChatMsg {
  sender: 'user' | 'ai';
  text: string;
  meta?: AssistantResponse;
}

@Component({
  selector: 'app-assistant',
  standalone: true,
  imports: [CommonModule, FormsModule, IconComponent],
  template: `
    <div class="page-head">
      <div>
        <h1 class="page-title">AI Policy Assistant</h1>
        <p class="page-sub">Grounded RAG answers from stored policy documents with exact section citations.</p>
      </div>
      <div style="display:flex; gap:9px; flex-wrap:wrap; align-items:center">
        <select class="select" style="width:180px" [(ngModel)]="policyType">
          <option value="ALL">All Policy Types</option>
          <option value="MOTOR">Motor Insurance</option>
          <option value="HEALTH">Health Insurance</option>
          <option value="HOME">Home Insurance</option>
        </select>
        <select class="select" style="width:205px" [(ngModel)]="policyNumber">
          <option value="">General policy wording</option>
          <option *ngFor="let p of policies()" [value]="p.policyNumber">{{ p.policyNumber }} ({{ p.policyType }})</option>
        </select>
        <button *ngIf="canIndex()" class="btn btn-navy btn-sm" (click)="showIndexModal = true">
          <app-icon name="plus-circle" [size]="14"></app-icon>
          <span>Index Clause</span>
        </button>
      </div>
    </div>

    <div class="card chat-shell">
      <div class="prompts-bar">
        <span class="p-lbl"><app-icon name="sparkles" [size]="13"></app-icon> Try asking:</span>
        <button class="prompt-chip" *ngFor="let q of quickQuestions" (click)="ask(q)">{{ q }}</button>
      </div>

      <div class="messages">
        <div *ngFor="let m of messages()" class="msg-row" [class.user]="m.sender === 'user'">
          <div class="msg-avatar ai" *ngIf="m.sender === 'ai'">
            <app-icon name="sparkles" [size]="15"></app-icon>
          </div>
          <div class="bubble" [class.user]="m.sender === 'user'">
            <div class="msg-text">{{ m.text }}</div>
            <div *ngIf="m.meta" class="meta-bar">
              <span class="badge" [ngClass]="m.meta.grounded ? 'badge-green' : 'badge-amber'">
                {{ m.meta.grounded ? 'Verified Policy Source' : 'Not Found in Policy' }}
              </span>
              <span class="meta-conf num">{{ (m.meta.confidence * 100) | number:'1.0-0' }}% match</span>
            </div>
            <div *ngIf="m.meta?.references?.length" class="refs">
              <div class="ref-chip" *ngFor="let r of m.meta!.references">
                <app-icon name="file-text" [size]="12"></app-icon>
                <strong class="mono">{{ r.sectionId }}</strong>
                <span>{{ r.sectionTitle }}</span>
              </div>
            </div>
          </div>
        </div>
        <div *ngIf="loading" class="msg-row">
          <div class="msg-avatar ai"><app-icon name="sparkles" [size]="15"></app-icon></div>
          <div class="bubble typing">Searching indexed policy sections...</div>
        </div>
      </div>

      <form class="chat-input" (ngSubmit)="ask(question)">
        <input class="input" name="question" [(ngModel)]="question"
          placeholder="Ask about coverage limits, accidental damage, exclusions, waiting periods, or documents...">
        <button class="btn btn-primary" [disabled]="loading || !question.trim()">
          <app-icon name="send" [size]="15"></app-icon>
          <span>Ask AI</span>
        </button>
      </form>
    </div>

    <!-- Live RAG Clause Indexer Modal -->
    <div class="modal-backdrop" *ngIf="showIndexModal" (click)="showIndexModal = false">
      <form class="modal-box" (click)="$event.stopPropagation()" (ngSubmit)="indexClause()">
        <div style="display:flex; align-items:center; gap:10px; margin-bottom:6px">
          <div class="idx-ico"><app-icon name="database" [size]="18"></app-icon></div>
          <div>
            <h3>Index Policy Clause into RAG</h3>
            <div class="card-subtitle">Newly indexed clauses become immediately searchable by the AI assistant.</div>
          </div>
        </div>
        <div class="grid-2" style="margin-top:16px">
          <div class="field"><label>Policy Type</label>
            <select class="select" name="ipt" [(ngModel)]="idx.policyType">
              <option value="MOTOR">MOTOR</option>
              <option value="HEALTH">HEALTH</option>
              <option value="HOME">HOME</option>
            </select>
          </div>
          <div class="field"><label>Section ID *</label><input class="input mono" name="isid" [(ngModel)]="idx.sectionId" required placeholder="MTR-6.1"></div>
        </div>
        <div class="field"><label>Section Title *</label><input class="input" name="ititle" [(ngModel)]="idx.sectionTitle" required placeholder="Zero-Depreciation Add-on"></div>
        <div class="field"><label>Clause Content *</label><textarea class="textarea" name="icontent" [(ngModel)]="idx.content" required placeholder="Describe coverage rules, limits, or exclusions..."></textarea></div>
        <div class="field"><label>Keywords (comma-separated)</label><input class="input" name="ikw" [(ngModel)]="idx.keywords" placeholder="zero dep, bumper, plastic, waiver"></div>
        <div style="display:flex; justify-content:flex-end; gap:10px; padding-top:8px">
          <button type="button" class="btn btn-outline" (click)="showIndexModal = false">Cancel</button>
          <button class="btn btn-primary">Index Clause</button>
        </div>
      </form>
    </div>
  `,
  styles: [`
    .chat-shell { display: flex; flex-direction: column; height: calc(100vh - 205px); min-height: 540px; padding: 0; overflow: hidden; }
    .prompts-bar {
      display: flex; flex-wrap: wrap; align-items: center; gap: 7px;
      padding: 14px 20px; background: var(--surface-muted); border-bottom: 1px solid var(--border);
    }
    .p-lbl { display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px; font-weight: 700; color: var(--text-muted); margin-right: 4px; }
    .prompt-chip {
      background: #fff; border: 1px solid var(--border-strong); color: var(--navy);
      padding: 5.5px 11px; border-radius: 999px; font-size: 12px; font-weight: 500; cursor: pointer;
      transition: all 0.14s ease;
    }
    .prompt-chip:hover { background: var(--primary-soft); border-color: var(--primary); color: var(--primary-hover); }
    .messages { flex: 1; overflow-y: auto; padding: 22px 24px; display: flex; flex-direction: column; gap: 16px; }
    .msg-row { display: flex; align-items: flex-start; gap: 10px; }
    .msg-row.user { justify-content: flex-end; }
    .msg-avatar.ai {
      width: 32px; height: 32px; border-radius: 10px; flex-shrink: 0;
      background: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
      color: #fff; display: flex; align-items: center; justify-content: center;
      box-shadow: 0 3px 8px rgba(13,148,136,0.28);
    }
    .bubble {
      max-width: 78%; padding: 13px 16px; border-radius: 14px; background: var(--surface-muted);
      border: 1px solid var(--border); font-size: 13.5px; line-height: 1.58; white-space: pre-line; color: var(--text);
    }
    .bubble.user {
      background: linear-gradient(135deg, #14b8a6 0%, #0f766e 100%);
      color: #fff; border-color: transparent; border-bottom-right-radius: 4px;
    }
    .bubble.typing { color: var(--text-muted); font-style: italic; }
    .meta-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 11px; padding-top: 9px; border-top: 1px solid var(--border); }
    .meta-conf { font-size: 11px; color: var(--text-muted); font-weight: 600; margin-left: auto; }
    .refs { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 9px; }
    .ref-chip {
      display: inline-flex; align-items: center; gap: 5px; font-size: 11.5px;
      background: #fff; border: 1px solid var(--border-strong); padding: 4px 9px; border-radius: 7px; color: var(--navy);
    }
    .chat-input { display: flex; gap: 10px; padding: 16px 20px; border-top: 1px solid var(--border); background: #fff; }
    .idx-ico { width: 40px; height: 40px; border-radius: 10px; background: var(--primary-soft); color: var(--primary); display: flex; align-items: center; justify-content: center; }
  `],
})
export class AssistantComponent implements OnInit {
  private api = inject(ApiService);
  private auth = inject(AuthService);
  private toast = inject(ToastService);

  policies = signal<Policy[]>([]);
  policyType = 'ALL';
  policyNumber = '';
  question = '';
  loading = false;
  showIndexModal = false;
  idx = { policyType: 'MOTOR', sectionId: '', sectionTitle: '', content: '', keywords: '' };

  quickQuestions = [
    'What does my policy cover?',
    'Is accidental damage covered?',
    'What documents are required for a motor insurance claim?',
    'What are the exclusions for health insurance?',
    'What is my coverage limit?',
  ];

  messages = signal<ChatMsg[]>([
    {
      sender: 'ai',
      text: 'Hello! I am the InsureAI Policy Assistant. Ask any question about Motor, Health, or Home coverage, exclusions, waiting periods, or required claim documents. Every answer cites the exact policy section.',
    },
  ]);

  canIndex(): boolean {
    const r = this.auth.currentUser()?.role;
    return r === 'EMPLOYEE' || r === 'ADMIN';
  }

  indexClause() {
    const kw = this.idx.keywords.split(',').map((s) => s.trim()).filter(Boolean);
    this.api.indexPolicySection({
      policyType: this.idx.policyType,
      sectionId: this.idx.sectionId,
      sectionTitle: this.idx.sectionTitle,
      content: this.idx.content,
      keywords: kw,
    }).subscribe({
      next: (res) => {
        this.showIndexModal = false;
        this.toast.success(`Indexed ${this.idx.sectionId} (${res.indexedSections} total sections live).`);
        this.idx = { policyType: 'MOTOR', sectionId: '', sectionTitle: '', content: '', keywords: '' };
      },
      error: (err) => this.toast.error(err?.error?.error || 'Failed to index clause.'),
    });
  }

  ngOnInit() {
    this.api.getPolicies().subscribe({ next: (list) => this.policies.set(list) });
  }

  ask(q: string) {
    const trimmed = (q || '').trim();
    if (!trimmed) return;
    this.question = '';
    this.messages.update((arr) => [...arr, { sender: 'user', text: trimmed }]);
    this.loading = true;
    this.api.askAssistant(trimmed, this.policyType, this.policyNumber).subscribe({
      next: (res) => {
        this.loading = false;
        this.messages.update((arr) => [...arr, { sender: 'ai', text: res.answer.replace(/\*\*/g, ''), meta: res }]);
      },
      error: () => {
        this.loading = false;
        this.messages.update((arr) => [...arr, { sender: 'ai', text: 'Unable to reach AI Policy Assistant right now.' }]);
      },
    });
  }
}
