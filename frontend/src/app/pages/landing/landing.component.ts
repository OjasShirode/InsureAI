import { Component, DestroyRef, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { interval, startWith, switchMap } from 'rxjs';
import { ApiService } from '../../core/api.service';
import { IconComponent } from '../../shared/icon.component';

@Component({
  selector: 'app-landing',
  standalone: true,
  imports: [CommonModule, RouterLink, IconComponent],
  template: `
    <div class="lp">
      <!-- Sticky Glass Navbar -->
      <header class="nav-wrap">
        <div class="nav">
          <a routerLink="/" class="brand">
            <img src="logo.png" alt="InsureAI logo" class="brand-logo-img">
            <span>InsureAI</span>
          </a>

          <nav class="nav-links">
            <a href="#workflow">Workflow</a>
            <a href="#capabilities">Capabilities</a>
            <a href="#portals">Portals</a>
            <a href="#modules">Modules</a>
          </nav>

          <div class="nav-actions">
            <a routerLink="/auth/login" class="btn btn-outline btn-sm">Sign in</a>
            <a routerLink="/auth/register" class="btn btn-primary btn-sm">
              <span>Get Started</span>
              <app-icon name="arrow-right" [size]="13"></app-icon>
            </a>
          </div>
        </div>
      </header>

      <!-- Hero Section -->
      <section class="hero-section">
        <div class="hero-grid-bg"></div>
        <div class="hero">
          <div class="hero-copy">
            <div class="eyebrow-pill">
              <span class="pulse-dot"></span>
              <span>Intelligent Insurance Claims Platform</span>
            </div>

            <h1>
              Verify insurance claims faster with
              <span class="grad-text">explainable AI</span>.
            </h1>

            <p class="hero-lead">
              A unified workspace connecting customers, investigators, and administrators with automated
              document verification, grounded policy answers, risk-pattern screening, and live claim updates.
            </p>

            <div class="hero-cta">
              <a routerLink="/auth/login" class="btn btn-navy btn-lg">
                <span>Sign In to Workspace</span>
                <app-icon name="arrow-right" [size]="16"></app-icon>
              </a>
              <a routerLink="/auth/register" class="btn btn-outline btn-lg">Create Customer Account</a>
            </div>

            <div class="hero-metrics">
              <div class="hm-item">
                <strong>3 Portals</strong>
                <span>Customer, Investigator, Admin</span>
              </div>
              <div class="hm-sep"></div>
              <div class="hm-item">
                <strong>5 Checks</strong>
                <span>Automated Risk Screening</span>
              </div>
              <div class="hm-sep"></div>
              <div class="hm-item">
                <strong>Real-Time</strong>
                <span>Instant Status Updates</span>
              </div>
            </div>
          </div>

          <!-- Real-Time Live Platform Status Panel (100% real backend counts) -->
          <div class="hero-showcase">
            <div class="glow-orb"></div>
            <div class="showcase-card">
              <div class="sc-head">
                <div>
                  <div class="sc-kicker">LIVE PLATFORM SNAPSHOT</div>
                  <div class="sc-title">Real-Time Operations</div>
                </div>
                <span class="live-tag" [class.off]="!summary()">
                  <span class="lt-dot"></span>
                  {{ summary() ? 'LIVE' : 'CONNECTING' }}
                </span>
              </div>

              <div class="live-grid">
                <div class="lg-tile">
                  <div class="lg-top"><app-icon name="file-text" [size]="15"></app-icon><span>Active Policies</span></div>
                  <div class="lg-val num">{{ summary()?.activePolicies ?? '—' }}</div>
                </div>
                <div class="lg-tile">
                  <div class="lg-top"><app-icon name="wallet" [size]="15"></app-icon><span>Claims Filed</span></div>
                  <div class="lg-val num">{{ summary()?.totalClaims ?? '—' }}</div>
                </div>
                <div class="lg-tile">
                  <div class="lg-top"><app-icon name="check-circle" [size]="15"></app-icon><span>Approved Claims</span></div>
                  <div class="lg-val num" style="color:var(--emerald)">{{ summary()?.approvedClaims ?? '—' }}</div>
                </div>
                <div class="lg-tile">
                  <div class="lg-top"><app-icon name="clock" [size]="15"></app-icon><span>In Review</span></div>
                  <div class="lg-val num" style="color:var(--amber)">{{ summary()?.pendingClaims ?? '—' }}</div>
                </div>
              </div>

              <div class="service-rows">
                <div class="srv-row">
                  <span>Active Investigators</span>
                  <strong class="num">{{ summary()?.investigators ?? '—' }}</strong>
                </div>
                <div class="srv-row">
                  <span>AI Policy Assistant</span>
                  <span class="badge" [ngClass]="summary()?.assistantOnline ? 'badge-green' : 'badge-amber'">
                    {{ summary()?.assistantOnline ? 'Online' : 'Standby' }}
                  </span>
                </div>
                <div class="srv-row">
                  <span>Indexed Policy Sections</span>
                  <strong class="num">{{ summary()?.policySections ?? '—' }}</strong>
                </div>
                <div class="srv-row">
                  <span>Live Connected Sessions</span>
                  <strong class="num">{{ summary()?.liveConnections ?? '—' }}</strong>
                </div>
              </div>

              <div class="sc-note">
                <app-icon name="shield" [size]="14"></app-icon>
                <span>Every figure reflects live system records with zero placeholder data.</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Coverage Strip -->
      <div class="cov-strip">
        <div class="container cov-inner">
          <span class="cov-label">Supported Insurance Lines</span>
          <div class="cov-items">
            <div class="cov-item"><app-icon name="car" [size]="16"></app-icon><span>Motor Insurance</span></div>
            <div class="cov-item"><app-icon name="heart" [size]="16"></app-icon><span>Health Insurance</span></div>
            <div class="cov-item"><app-icon name="home" [size]="16"></app-icon><span>Home Insurance</span></div>
          </div>
        </div>
      </div>

      <!-- 5-Step Real-Time Workflow -->
      <section id="workflow" class="container sec-pad">
        <div class="sec-head center">
          <div class="eyebrow">How InsureAI Works</div>
          <h2>From claim submission to decision in 5 connected steps</h2>
          <p>Every action updates the customer, assigned investigator, and administrator immediately.</p>
        </div>

        <div class="wf-grid">
          <div class="wf-card">
            <div class="wf-num">01</div>
            <div class="wf-ico blue"><app-icon name="plus-circle" [size]="18"></app-icon></div>
            <h3>Smart Submission</h3>
            <p>Policy validity, expiry, and coverage type are verified automatically before filing.</p>
          </div>
          <div class="wf-card">
            <div class="wf-num">02</div>
            <div class="wf-ico violet"><app-icon name="scan" [size]="18"></app-icon></div>
            <h3>Document Scanning</h3>
            <p>Invoices, bills, and reports are scanned to extract amounts, dates, and policy numbers.</p>
          </div>
          <div class="wf-card">
            <div class="wf-num">03</div>
            <div class="wf-ico amber"><app-icon name="activity" [size]="18"></app-icon></div>
            <h3>Risk Screening</h3>
            <p>5-point checks flag duplicates, similar descriptions, anomalies, and mismatches.</p>
          </div>
          <div class="wf-card">
            <div class="wf-num">04</div>
            <div class="wf-ico slate"><app-icon name="search" [size]="18"></app-icon></div>
            <h3>Human Review</h3>
            <p>Authorized investigators review evidence, request documents, and record decision reasons.</p>
          </div>
          <div class="wf-card">
            <div class="wf-num">05</div>
            <div class="wf-ico green"><app-icon name="zap" [size]="18"></app-icon></div>
            <h3>Instant Alerts</h3>
            <p>Connected customers receive real-time status updates, timelines, and decisions.</p>
          </div>
        </div>
      </section>

      <!-- Capabilities Bento Grid -->
      <section id="capabilities" class="bento-band">
        <div class="container sec-pad">
          <div class="sec-head">
            <div class="eyebrow">Core Capabilities</div>
            <h2>Engineered for accuracy, transparency, and trust</h2>
          </div>

          <div class="bento-grid">
            <div class="bento-card wide dark">
              <div class="b-badge"><app-icon name="zap" [size]="13"></app-icon><span>Real-Time Sync</span></div>
              <h3>Targeted Live Status Updates</h3>
              <p>Whenever an investigator updates remarks, requests extra documents, or records a decision, only the customer connected to that claim and authorized staff see the update immediately.</p>
              <div class="sse-flow">
                <div class="sse-node">Investigator Action</div>
                <div class="sse-arrow">&rarr;</div>
                <div class="sse-node active">Secure Live Delivery</div>
                <div class="sse-arrow">&rarr;</div>
                <div class="sse-node ok">Connected Customer View</div>
              </div>
            </div>

            <div class="bento-card">
              <div class="f-ico violet"><app-icon name="sparkles" [size]="18"></app-icon></div>
              <h3>Policy-Grounded Assistant</h3>
              <p>Answers customer questions using stored policy wording with exact section references, and avoids guessing when details are missing.</p>
            </div>

            <div class="bento-card">
              <div class="f-ico amber"><app-icon name="printer" [size]="18"></app-icon></div>
              <h3>Reports &amp; Exports</h3>
              <p>Download claim queues as CSV spreadsheets or print clean AI-assisted assessment reports directly from the review screen.</p>
            </div>

            <div class="bento-card wide light">
              <div class="split-mini">
                <div>
                  <div class="f-ico blue"><app-icon name="shield" [size]="18"></app-icon></div>
                  <h3>Human-in-the-Loop Decisions</h3>
                  <p>AI highlights inconsistencies and risk signals to support faster investigations—never to auto-reject a claim. Every final approval or rejection requires an authorized investigator and a documented reason.</p>
                </div>
                <div class="stack-badges">
                  <span class="st-chip">Role-Based Access</span>
                  <span class="st-chip">Encrypted Sessions</span>
                  <span class="st-chip">Audit Timelines</span>
                  <span class="st-chip">Document Vault</span>
                  <span class="st-chip">Mandatory Reasons</span>
                  <span class="st-chip">Real-Time Alerts</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <!-- Role Portals -->
      <section id="portals" class="container sec-pad">
        <div class="sec-head center">
          <div class="eyebrow">Dedicated Workspaces</div>
          <h2>Choose your portal to sign in</h2>
          <p>Separate role-protected experiences designed for every participant in the claims process.</p>
        </div>

        <div class="grid-3">
          <div class="portal-card green">
            <div class="pc-head-row">
              <div class="rc-icon green"><app-icon name="home" [size]="20"></app-icon></div>
              <span class="badge badge-green">Customer</span>
            </div>
            <h3>Policyholder Portal</h3>
            <ul class="pc-list">
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Inspect policies &amp; check validity</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Submit claims with instant document scan</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Track live status &amp; ask policy assistant</span></li>
            </ul>
            <div class="pc-cta">
              <a routerLink="/auth/login" [queryParams]="{ role: 'CUSTOMER' }">Sign in &rarr;</a>
              <a routerLink="/auth/register" [queryParams]="{ role: 'CUSTOMER' }" class="pc-sub-link">Create account</a>
            </div>
          </div>

          <div class="portal-card amber">
            <div class="pc-head-row">
              <div class="rc-icon amber"><app-icon name="search" [size]="20"></app-icon></div>
              <span class="badge badge-amber">Investigator</span>
            </div>
            <h3>Claims Investigator Portal</h3>
            <ul class="pc-list">
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Filter live claim queue by risk &amp; status</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Review extracted documents &amp; risk checks</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Request docs, approve/reject, print reports</span></li>
            </ul>
            <div class="pc-cta">
              <a routerLink="/auth/login" [queryParams]="{ role: 'EMPLOYEE' }">Sign in &rarr;</a>
              <a routerLink="/auth/register" [queryParams]="{ role: 'EMPLOYEE' }" class="pc-sub-link">Create account</a>
            </div>
          </div>

          <div class="portal-card violet">
            <div class="pc-head-row">
              <div class="rc-icon violet"><app-icon name="bar-chart" [size]="20"></app-icon></div>
              <span class="badge badge-violet">Administrator</span>
            </div>
            <h3>Operations Admin Portal</h3>
            <ul class="pc-list">
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Live analytics, trends &amp; workload metrics</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Create, update &amp; manage policy plans</span></li>
              <li><app-icon name="check-circle" [size]="14"></app-icon><span>Manage customer &amp; investigator accounts</span></li>
            </ul>
            <div class="pc-cta">
              <a routerLink="/auth/login" [queryParams]="{ role: 'ADMIN' }">Sign in &rarr;</a>
              <a routerLink="/auth/register" [queryParams]="{ role: 'ADMIN' }" class="pc-sub-link">Create account</a>
            </div>
          </div>
        </div>
      </section>

      <!-- 9 Modules Grid -->
      <section id="modules" class="mod-band">
        <div class="container sec-pad">
          <div class="sec-head">
            <div class="eyebrow">Platform Modules</div>
            <h2>All 9 modules working together seamlessly</h2>
          </div>

          <div class="grid-3">
            <div class="mod-item" *ngFor="let m of modules">
              <div class="mod-top">
                <div class="f-ico" [ngClass]="m.tone"><app-icon [name]="m.icon" [size]="17"></app-icon></div>
                <span class="mod-num">{{ m.code }}</span>
              </div>
              <h4>{{ m.title }}</h4>
              <p>{{ m.desc }}</p>
            </div>
          </div>
        </div>
      </section>

      <!-- Final CTA Banner -->
      <section class="container" style="padding: 56px 28px 68px">
        <div class="cta-banner">
          <div>
            <h2>Ready to manage claims in real time?</h2>
            <p>Create your customer account to access policies, submit verified claims, and receive instant updates.</p>
          </div>
          <div class="cta-btns">
            <a routerLink="/auth/register" class="btn btn-primary btn-lg">Create Customer Account</a>
            <a routerLink="/auth/login" class="btn btn-ghost btn-lg">Sign in</a>
          </div>
        </div>
      </section>

      <!-- Clean Brand Footer -->
      <footer class="footer">
        <div class="container foot-inner">
          <div class="foot-left">
            <div class="foot-brand">
              <img src="logo.png" alt="InsureAI logo" class="brand-logo-img sm">
              <strong>InsureAI</strong>
            </div>
            <p>Intelligent Insurance Claim Verification &amp; Fraud Risk Analysis System</p>
          </div>
          <div class="foot-right">
            <span class="foot-live-pill"><span class="lp-dot"></span>Intelligent Claims Platform</span>
          </div>
        </div>
      </footer>
    </div>
  `,
  styles: [`
    .lp { min-height: 100vh; background: #fff; color: var(--text); overflow-x: clip; }
    .container { max-width: 1200px; margin: 0 auto; padding: 0 28px; }
    .sec-pad { padding: 68px 28px; }

    .nav-wrap { position: sticky; top: 0; z-index: 60; background: rgba(255,255,255,0.84); backdrop-filter: blur(14px); border-bottom: 1px solid rgba(226,232,240,0.8); }
    .nav { max-width: 1200px; margin: 0 auto; padding: 13px 28px; display: flex; align-items: center; justify-content: space-between; gap: 20px; }
    .brand { display: flex; align-items: center; gap: 10px; font-family: var(--font-display); font-weight: 800; font-size: 19px; color: var(--navy); letter-spacing: -0.025em; }
    .brand-mark { width: 34px; height: 34px; border-radius: 10px; background: linear-gradient(135deg, #2563eb 0%, #1d4ed8 100%); display: flex; align-items: center; justify-content: center; box-shadow: 0 5px 14px rgba(37,99,235,0.32); }
    .brand-mark.sm { width: 26px; height: 26px; border-radius: 7px; box-shadow: none; }
    .nav-links { display: flex; gap: 26px; }
    .nav-links a { font-size: 13.5px; font-weight: 600; color: var(--text-secondary); }
    .nav-links a:hover { color: var(--navy); }
    .nav-actions { display: flex; gap: 9px; }

    .hero-section { position: relative; border-bottom: 1px solid var(--border); overflow: hidden; }
    .hero-grid-bg {
      position: absolute; inset: 0; pointer-events: none;
      background-image:
        radial-gradient(circle at 80% 24%, rgba(13,148,136,0.14) 0%, transparent 44%),
        radial-gradient(circle at 14% 78%, rgba(79,70,229,0.06) 0%, transparent 38%),
        radial-gradient(#bfd2ce 1px, transparent 1px);
      background-size: 100% 100%, 100% 100%, 26px 26px;
      mask-image: linear-gradient(180deg, rgba(0,0,0,0.8) 0%, rgba(0,0,0,0.18) 100%);
    }
    .hero { position: relative; max-width: 1200px; margin: 0 auto; padding: 66px 28px 78px; display: grid; grid-template-columns: 1.08fr 0.92fr; gap: 48px; align-items: center; }
    .hero-copy { animation: fadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .eyebrow-pill { display: inline-flex; align-items: center; gap: 8px; padding: 6px 14px; border-radius: 999px; background: #fff; border: 1px solid var(--border-strong); font-size: 12px; font-weight: 700; color: var(--navy); box-shadow: var(--shadow-xs); margin-bottom: 22px; }
    .pulse-dot { width: 7.5px; height: 7.5px; border-radius: 50%; background: var(--emerald); animation: livePulse 2s infinite; }
    .hero-copy h1 { font-size: 52px; font-weight: 800; line-height: 1.06; letter-spacing: -0.04em; color: var(--navy); margin-bottom: 18px; }
    .grad-text {
      background: linear-gradient(120deg, #0d9488 0%, #10b981 35%, #14b8a6 65%, #0f766e 100%);
      background-size: 220% auto;
      -webkit-background-clip: text; -webkit-text-fill-color: transparent; background-clip: text;
      animation: gradientShift 5s ease-in-out infinite;
    }
    @keyframes gradientShift {
      0%, 100% { background-position: 0% center; }
      50% { background-position: 100% center; }
    }
    .hero-lead { font-size: 16.5px; color: var(--text-secondary); line-height: 1.65; margin: 0 0 30px; max-width: 540px; }
    .hero-cta { display: flex; gap: 12px; flex-wrap: wrap; margin-bottom: 34px; }
    .btn-lg { padding: 12px 22px; font-size: 14.5px; border-radius: 10px; }

    .hero-metrics { display: flex; align-items: center; gap: 22px; flex-wrap: wrap; }
    .hm-item strong { display: block; font-family: var(--font-display); font-size: 17px; font-weight: 800; color: var(--navy); }
    .hm-item span { font-size: 12px; color: var(--text-muted); font-weight: 500; }
    .hm-sep { width: 1px; height: 30px; background: var(--border-strong); }

    /* Live Snapshot Card */
    .hero-showcase { position: relative; animation: fadeUp 0.65s 0.12s cubic-bezier(0.22, 1, 0.36, 1) both; }
    .glow-orb { position: absolute; inset: -22px; background: radial-gradient(circle, rgba(20,184,166,0.22) 0%, transparent 65%); z-index: 0; pointer-events: none; animation: floatSlow 6s ease-in-out infinite; }
    .showcase-card { position: relative; z-index: 1; background: #fff; border: 1px solid var(--border); border-radius: 22px; padding: 26px; box-shadow: 0 32px 74px rgba(11,25,28,0.13), 0 4px 12px rgba(11,25,28,0.05); transition: transform 0.28s ease; }
    .showcase-card:hover { transform: translateY(-4px); }
    .sc-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 10px; margin-bottom: 20px; }
    .sc-kicker { font-size: 10.5px; font-weight: 700; letter-spacing: 0.08em; color: var(--primary); }
    .sc-title { font-family: var(--font-display); font-size: 18px; font-weight: 800; color: var(--navy); margin-top: 2px; }
    .live-tag { display: inline-flex; align-items: center; gap: 6px; padding: 4px 10px; border-radius: 999px; font-size: 11px; font-weight: 800; letter-spacing: 0.05em; background: var(--emerald-soft); color: #047857; border: 1px solid #a7f3d0; }
    .live-tag.off { background: var(--amber-soft); color: #b45309; border-color: #fde68a; }
    .lt-dot { width: 6.5px; height: 6.5px; border-radius: 50%; background: var(--emerald); }
    .live-tag.off .lt-dot { background: var(--amber); }

    .live-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 16px; }
    .lg-top { display: flex; align-items: center; gap: 6px; font-size: 12px; font-weight: 600; color: var(--text-muted); margin-bottom: 6px; }
    .lg-val { font-family: var(--font-display); font-size: 28px; font-weight: 800; color: var(--navy); line-height: 1; }

    .service-rows { display: flex; flex-direction: column; gap: 8px; padding-top: 12px; border-top: 1px solid var(--border); }
    .srv-row { display: flex; justify-content: space-between; align-items: center; font-size: 13px; color: var(--text-secondary); padding: 4px 2px; }
    .srv-row strong { color: var(--navy); }
    .sc-note { display: flex; align-items: center; gap: 7px; margin-top: 16px; padding-top: 12px; border-top: 1px solid var(--border); font-size: 11.5px; color: var(--text-muted); }

    .cov-strip { background: #f8fafc; border-bottom: 1px solid var(--border); }
    .cov-inner { display: flex; align-items: center; justify-content: space-between; gap: 18px; padding: 18px 28px; flex-wrap: wrap; }
    .cov-label { font-size: 11.5px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; color: var(--text-muted); }
    .cov-items { display: flex; gap: 28px; flex-wrap: wrap; }

    .sec-head { margin-bottom: 34px; max-width: 680px; }
    .sec-head.center { margin-left: auto; margin-right: auto; text-align: center; }
    .eyebrow { font-size: 11px; font-weight: 800; text-transform: uppercase; letter-spacing: 0.09em; color: var(--primary); margin-bottom: 8px; }
    .sec-head h2 { font-size: 32px; font-weight: 800; color: var(--navy); line-height: 1.16; letter-spacing: -0.03em; }
    .sec-head p { margin: 10px 0 0; font-size: 15px; color: var(--text-secondary); }

    .wf-grid { display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
    .wf-card {
      background: #fff; border: 1px solid var(--border); border-radius: var(--radius); padding: 20px 18px;
      position: relative; animation: fadeUp 0.52s cubic-bezier(0.22, 1, 0.36, 1) both;
      transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease, border-color 0.2s ease;
    }
    .wf-card:nth-child(2) { animation-delay: 0.08s; }
    .wf-card:nth-child(3) { animation-delay: 0.16s; }
    .wf-card:nth-child(4) { animation-delay: 0.24s; }
    .wf-card:nth-child(5) { animation-delay: 0.32s; }
    .wf-card:hover { transform: translateY(-6px); box-shadow: var(--shadow); border-color: var(--primary); }
    .wf-card:hover .wf-ico { transform: scale(1.1) rotate(-4deg); }
    .wf-ico { transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1); }
    .wf-num { position: absolute; top: 14px; right: 16px; font-family: var(--font-display); font-size: 12px; font-weight: 800; color: #cbd5e1; }
    .wf-ico, .f-ico { width: 38px; height: 38px; border-radius: 10px; display: flex; align-items: center; justify-content: center; }
    .wf-ico { margin-bottom: 12px; }
    .wf-ico.blue, .f-ico.blue { background: #eff6ff; color: #2563eb; }
    .wf-ico.violet, .f-ico.violet { background: #f5f3ff; color: #6d28d9; }
    .wf-ico.amber, .f-ico.amber { background: #fffbeb; color: #d97706; }
    .wf-ico.green, .f-ico.green { background: #ecfdf5; color: #059669; }
    .wf-ico.slate, .f-ico.slate { background: #f1f5f9; color: #334155; }
    .f-ico.red { background: #fef2f2; color: #dc2626; }
    .wf-card h3 { font-size: 14.5px; color: var(--navy); margin-bottom: 6px; }
    .wf-card p { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; }

    .bento-band { background: #f4f6fb; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .bento-grid { display: grid; grid-template-columns: repeat(3, 1fr); gap: 18px; }
    .bento-card { background: #fff; border: 1px solid var(--border); border-radius: 18px; padding: 26px; display: flex; flex-direction: column; gap: 10px; box-shadow: var(--shadow-sm); animation: fadeUp 0.55s cubic-bezier(0.22, 1, 0.36, 1) both; transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.24s ease, border-color 0.2s ease; }
    .bento-card:hover { transform: translateY(-4px); box-shadow: var(--shadow); }
    .bento-card.dark:hover { box-shadow: var(--shadow-lg); }
    .cov-item { display: inline-flex; align-items: center; gap: 8px; font-size: 13.5px; font-weight: 700; color: var(--navy); }
    .cov-item:hover { transform: translateY(-2px); color: var(--primary); }
    .bento-card.wide { grid-column: span 2; }
    .bento-card h3 { font-size: 20px; color: var(--navy); }
    .bento-card p { margin: 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.6; }
    .bento-card.dark { background: radial-gradient(circle at 85% 20%, rgba(20,184,166,0.3) 0%, transparent 46%), linear-gradient(145deg, #0b191c 0%, #122d32 100%); color: #fff; border-color: rgba(255,255,255,0.08); }
    .bento-card.dark h3 { color: #fff; }
    .bento-card.dark p { color: #c8dcd9; max-width: 560px; }
    .b-badge { display: inline-flex; align-items: center; gap: 6px; width: fit-content; padding: 4px 10px; border-radius: 999px; background: rgba(20,184,166,0.2); border: 1px solid rgba(94,234,212,0.35); color: #99f6e4; font-size: 11px; font-weight: 700; }
    .sse-flow { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; margin-top: auto; padding-top: 16px; }
    .sse-node { padding: 9px 14px; border-radius: 10px; font-size: 12.5px; font-weight: 700; background: rgba(255,255,255,0.08); border: 1px solid rgba(255,255,255,0.14); color: #e2efec; transition: transform 0.2s ease; }
    .sse-node:hover { transform: translateY(-2px); }
    .sse-node.active { background: #0d9488; border-color: #5eead4; color: #fff; animation: nodeGlow 2.4s ease-in-out infinite; }
    .sse-node.ok { background: rgba(16,185,129,0.2); border-color: rgba(52,211,153,0.4); color: #6ee7b7; }
    .sse-arrow { color: #5eead4; font-weight: 700; animation: arrowNudge 1.6s ease-in-out infinite; }
    @keyframes nodeGlow { 0%, 100% { box-shadow: 0 0 0 0 rgba(94,234,212,0.35); } 50% { box-shadow: 0 0 18px 2px rgba(94,234,212,0.4); } }
    @keyframes arrowNudge { 0%, 100% { transform: translateX(0); opacity: 0.65; } 50% { transform: translateX(4px); opacity: 1; } }
    .lg-tile { padding: 14px 15px; background: var(--surface-muted); border: 1px solid var(--border); border-radius: 12px; transition: transform 0.2s ease, border-color 0.2s ease, box-shadow 0.2s ease; }
    .lg-tile:hover { transform: translateY(-3px); border-color: var(--primary); box-shadow: var(--shadow-sm); }
    .split-mini { display: grid; grid-template-columns: 1.2fr 1fr; gap: 24px; align-items: center; }
    .stack-badges { display: flex; flex-wrap: wrap; gap: 8px; }
    .st-chip { padding: 6px 12px; border-radius: 8px; background: var(--surface-muted); border: 1px solid var(--border-strong); font-size: 12px; font-weight: 700; color: var(--navy); }

    .portal-card {
      text-align: left; background: #fff; border: 1px solid var(--border); border-top: 4px solid var(--primary);
      border-radius: 16px; padding: 24px; display: flex; flex-direction: column; gap: 10px;
      box-shadow: var(--shadow-sm); transition: all 0.18s ease; color: inherit;
    }
    .portal-card.green { border-top-color: var(--emerald); }
    .portal-card.amber { border-top-color: var(--amber); }
    .portal-card.violet { border-top-color: var(--violet); }
    .portal-card:hover { transform: translateY(-4px); box-shadow: var(--shadow-lg); }
    .pc-head-row { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .rc-icon { width: 42px; height: 42px; border-radius: 11px; display: flex; align-items: center; justify-content: center; }
    .rc-icon.green { background: var(--emerald-soft); color: var(--emerald); }
    .rc-icon.amber { background: var(--amber-soft); color: var(--amber); }
    .rc-icon.violet { background: var(--violet-soft); color: var(--violet); }
    .portal-card h3 { font-size: 19px; color: var(--navy); }
    .pc-list { list-style: none; padding: 8px 0 6px; margin: 0; display: flex; flex-direction: column; gap: 8px; font-size: 13px; color: var(--text-secondary); }
    .pc-list li { display: flex; align-items: center; gap: 8px; }
    .pc-cta { margin-top: auto; padding-top: 12px; border-top: 1px solid var(--border); font-size: 13px; font-weight: 700; display: flex; justify-content: space-between; align-items: center; }
    .pc-cta a { color: var(--primary); }
    .pc-cta a.pc-sub-link { color: var(--text-secondary); font-weight: 600; font-size: 12.5px; }
    .pc-cta a.pc-sub-link:hover { color: var(--navy); }

    .mod-band { background: #f8fafc; border-top: 1px solid var(--border); border-bottom: 1px solid var(--border); }
    .mod-item { background: #fff; border: 1px solid var(--border); border-radius: 14px; padding: 20px; transition: transform 0.24s cubic-bezier(0.22, 1, 0.36, 1), border-color 0.2s ease, box-shadow 0.24s ease; }
    .mod-item:hover { transform: translateY(-4px); border-color: var(--primary); box-shadow: var(--shadow); }
    .mod-item:hover .f-ico { transform: scale(1.1); }
    .mod-item .f-ico { transition: transform 0.22s ease; }
    .foot-live-pill { display: inline-flex; align-items: center; gap: 7px; padding: 5px 12px; border-radius: 999px; background: rgba(20,184,166,0.14); border: 1px solid rgba(94,234,212,0.28); color: #99f6e4; font-size: 12px; font-weight: 600; }
    .lp-dot { width: 6.5px; height: 6.5px; border-radius: 50%; background: #2dd4bf; animation: livePulse 2s infinite; }
    .mod-top { display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px; }
    .mod-num { font-size: 11px; font-weight: 800; color: #94a3b8; letter-spacing: 0.06em; }
    .mod-item h4 { font-size: 15px; color: var(--navy); margin-bottom: 5px; }
    .mod-item p { margin: 0; font-size: 12.8px; color: var(--text-secondary); line-height: 1.5; }

    .cta-banner {
      background: radial-gradient(circle at 12% 20%, rgba(20,184,166,0.35) 0%, transparent 48%), linear-gradient(135deg, #0b191c 0%, #133237 100%);
      border-radius: 22px; padding: 42px 46px; color: #fff;
      display: flex; align-items: center; justify-content: space-between; gap: 24px; flex-wrap: wrap;
      box-shadow: var(--shadow-lg);
    }
    .cta-banner h2 { color: #fff; font-size: 28px; margin-bottom: 6px; }
    .cta-banner p { margin: 0; color: #cbd5e1; font-size: 14.5px; max-width: 520px; }
    .cta-btns { display: flex; gap: 12px; flex-wrap: wrap; }
    .btn-ghost { background: rgba(255,255,255,0.1); border: 1px solid rgba(255,255,255,0.28); color: #fff; }
    .btn-ghost:hover { background: rgba(255,255,255,0.18); }

    .footer { background: var(--navy); color: #94a3b8; padding: 30px 0; }
    .foot-inner { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 16px; }
    .foot-brand { display: flex; align-items: center; gap: 9px; color: #fff; font-family: var(--font-display); font-size: 16px; margin-bottom: 4px; }
    .foot-left p { margin: 0; font-size: 12.5px; }
    .foot-right { font-size: 12.5px; color: #cbd5e1; }

    @media (max-width: 1024px) {
      .wf-grid { grid-template-columns: repeat(2, 1fr); }
      .bento-grid { grid-template-columns: 1fr; }
      .bento-card.wide { grid-column: span 1; }
      .split-mini { grid-template-columns: 1fr; }
    }
    @media (max-width: 900px) {
      .hero { grid-template-columns: 1fr; padding-top: 38px; }
      .hero-copy h1 { font-size: 36px; }
      .nav-links { display: none; }
      .hm-sep { display: none; }
      .cta-banner { padding: 28px 24px; }
    }
  `],
})
export class LandingComponent implements OnInit {
  private api = inject(ApiService);
  private destroyRef = inject(DestroyRef);
  summary = signal<any>(null);

  modules = [
    { code: 'M01', icon: 'lock', tone: 'blue', title: 'Authentication & Access Control', desc: 'Secure customer registration, role-based portals, encrypted sessions, and password recovery.' },
    { code: 'M02', icon: 'file-text', tone: 'green', title: 'Policy Management', desc: 'Motor, Health & Home coverage, limits, exclusions, live validity verification, and updates.' },
    { code: 'M03', icon: 'plus-circle', tone: 'blue', title: 'Smart Claim Submission', desc: 'Validates active policy & coverage match, assigns investigators, and creates unique claim IDs.' },
    { code: 'M04', icon: 'scan', tone: 'violet', title: 'AI Document Intelligence', desc: 'Extracts policy numbers, amounts, dates, and issuers from documents and flags discrepancies.' },
    { code: 'M05', icon: 'sparkles', tone: 'violet', title: 'AI Policy Assistant', desc: 'Answers coverage and exclusion questions grounded in stored policy wording with citations.' },
    { code: 'M06', icon: 'alert-triangle', tone: 'red', title: 'Duplicate & Risk Screening', desc: '5-point checks producing a transparent 0–100 decision-support score with clear reasons.' },
    { code: 'M07', icon: 'search', tone: 'amber', title: 'Investigation Dashboard', desc: 'Side-by-side document review, extra doc requests, reassignment, CSV export, and printable reports.' },
    { code: 'M08', icon: 'bar-chart', tone: 'slate', title: 'Admin Analytics', desc: 'Real-time monthly trends, claim status distribution, risk breakdown, and investigator workload.' },
    { code: 'M09', icon: 'bell', tone: 'green', title: 'Real-Time Notifications', desc: 'Instant in-app alerts delivered directly to connected customers and investigators.' },
  ];

  ngOnInit() {
    interval(15000)
      .pipe(
        startWith(0),
        switchMap(() => this.api.getPublicSummary()),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (data) => this.summary.set(data),
        error: () => {},
      });
  }
}
