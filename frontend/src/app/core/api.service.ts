import { Injectable } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../environments/environment';
import { AssistantResponse, Claim, NotificationItem, Policy, User } from './models';

@Injectable({ providedIn: 'root' })
export class ApiService {
  private base = environment.apiUrl;

  constructor(private http: HttpClient) {}

  getHealth(): Observable<any> {
    return this.http.get(`${this.base}/health`);
  }
  getPublicSummary(): Observable<any> {
    return this.http.get(`${this.base}/public/summary`);
  }

  // Profile
  getProfile(): Observable<User> {
    return this.http.get<User>(`${this.base}/profile`);
  }
  updateProfile(payload: { name: string; phone: string; address: string }): Observable<User> {
    return this.http.put<User>(`${this.base}/profile`, payload);
  }

  // Policies
  getPolicies(type?: string, status?: string): Observable<Policy[]> {
    let params = new HttpParams();
    if (type && type !== 'ALL') params = params.set('type', type);
    if (status && status !== 'ALL') params = params.set('status', status);
    return this.http.get<Policy[]>(`${this.base}/policies`, { params });
  }
  validatePolicy(policyNumber: string): Observable<any> {
    return this.http.get(`${this.base}/policies/validate/${encodeURIComponent(policyNumber)}`);
  }
  createPolicy(payload: Partial<Policy>): Observable<Policy> {
    return this.http.post<Policy>(`${this.base}/admin/policies`, payload);
  }
  updatePolicy(id: string, payload: Partial<Policy>): Observable<Policy> {
    return this.http.put<Policy>(`${this.base}/admin/policies/${id}`, payload);
  }
  togglePolicyStatus(id: string, status: string): Observable<Policy> {
    return this.http.patch<Policy>(`${this.base}/admin/policies/${id}/status`, { status });
  }

  // Claims
  getClaims(filters?: { status?: string; riskLevel?: string; search?: string }): Observable<Claim[]> {
    let params = new HttpParams();
    if (filters?.status && filters.status !== 'ALL') params = params.set('status', filters.status);
    if (filters?.riskLevel && filters.riskLevel !== 'ALL') params = params.set('riskLevel', filters.riskLevel);
    if (filters?.search) params = params.set('search', filters.search);
    return this.http.get<Claim[]>(`${this.base}/claims`, { params });
  }
  getClaim(claimId: string): Observable<Claim> {
    return this.http.get<Claim>(`${this.base}/claims/${encodeURIComponent(claimId)}`);
  }
  submitClaim(payload: {
    policyNumber: string;
    claimType: string;
    incidentDate: string;
    incidentLocation: string;
    claimAmount: number;
    description: string;
  }): Observable<Claim> {
    return this.http.post<Claim>(`${this.base}/claims`, payload);
  }
  uploadClaimDocument(claimId: string, file: File, category = 'SUPPORTING_DOCUMENT'): Observable<{ document: any; claim: Claim }> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('category', category);
    return this.http.post<{ document: any; claim: Claim }>(`${this.base}/claims/${encodeURIComponent(claimId)}/documents`, fd);
  }
  reviewClaim(claimId: string, payload: { status: string; remarks?: string; decisionReason?: string; additionalDocsRequest?: string }): Observable<Claim> {
    return this.http.patch<Claim>(`${this.base}/employee/claims/${encodeURIComponent(claimId)}/review`, payload);
  }
  reassessRisk(claimId: string): Observable<Claim> {
    return this.http.post<Claim>(`${this.base}/employee/claims/${encodeURIComponent(claimId)}/reassess`, {});
  }
  getInvestigators(): Observable<User[]> {
    return this.http.get<User[]>(`${this.base}/employee/investigators`);
  }
  assignClaim(claimId: string, employeeId: string): Observable<Claim> {
    return this.http.patch<Claim>(`${this.base}/employee/claims/${encodeURIComponent(claimId)}/assign`, { employeeId });
  }
  exportClaimsCsv(): Observable<Blob> {
    return this.http.get(`${this.base}/employee/claims/export`, { responseType: 'blob' });
  }

  // AI
  askAssistant(question: string, policyType = 'ALL', policyNumber = ''): Observable<AssistantResponse> {
    return this.http.post<AssistantResponse>(`${this.base}/ai/assistant/ask`, { question, policyType, policyNumber });
  }
  indexPolicySection(payload: {
    policyType: string;
    sectionId: string;
    sectionTitle: string;
    content: string;
    keywords?: string[];
  }): Observable<any> {
    return this.http.post(`${this.base}/ai/policy/index`, payload);
  }
  previewDocument(file: File, policyNumber: string, claimAmount: number, incidentDate: string): Observable<any> {
    const fd = new FormData();
    fd.append('file', file);
    fd.append('policyNumber', policyNumber || '');
    fd.append('claimAmount', String(claimAmount || 0));
    fd.append('incidentDate', incidentDate || '');
    return this.http.post(`${this.base}/ai/document/preview`, fd);
  }

  // Admin
  getAnalytics(): Observable<any> {
    return this.http.get(`${this.base}/admin/analytics`);
  }
  getUsers(role?: string): Observable<User[]> {
    let params = new HttpParams();
    if (role && role !== 'ALL') params = params.set('role', role);
    return this.http.get<User[]>(`${this.base}/admin/users`, { params });
  }
  createUser(payload: any): Observable<User> {
    return this.http.post<User>(`${this.base}/admin/users`, payload);
  }
  updateUserStatus(id: string, status: string): Observable<User> {
    return this.http.patch<User>(`${this.base}/admin/users/${id}/status`, { status });
  }

  // Notifications
  getNotifications(): Observable<NotificationItem[]> {
    return this.http.get<NotificationItem[]>(`${this.base}/notifications`);
  }
  markNotificationRead(id: string): Observable<any> {
    return this.http.patch(`${this.base}/notifications/${id}/read`, {});
  }
  markAllNotificationsRead(): Observable<any> {
    return this.http.post(`${this.base}/notifications/read-all`, {});
  }

  documentDownloadUrl(relativePath: string, token: string | null): string {
    if (!relativePath) return '';
    const origin = environment.apiUrl.replace(/\/api$/, '');
    return `${origin}${relativePath}${token ? '?token=' + encodeURIComponent(token) : ''}`;
  }
}
