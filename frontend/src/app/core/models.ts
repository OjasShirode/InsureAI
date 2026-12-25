export interface User {
  id: string;
  name: string;
  email: string;
  phone?: string;
  address?: string;
  role: 'CUSTOMER' | 'EMPLOYEE' | 'ADMIN';
  department?: string;
  status: string;
  provider?: string;
  createdAt?: string;
}

export interface Policy {
  id: string;
  policyNumber: string;
  policyName: string;
  policyType: 'MOTOR' | 'HEALTH' | 'HOME';
  customerId?: string;
  customerName?: string;
  startDate: string;
  expiryDate: string;
  coverageLimit: number;
  annualPremium: number;
  deductible: number;
  status: 'ACTIVE' | 'EXPIRED' | 'INACTIVE';
  description: string;
  coverageDetails: string[];
  exclusions: string[];
  requiredDocuments: string[];
}

export interface ClaimDocument {
  id: string;
  claimId: string;
  fileName: string;
  contentType: string;
  sizeBytes: number;
  storageProvider: string;
  storagePath: string;
  downloadUrl: string;
  documentCategory: string;
  uploadedAt: string;
  uploadedBy: string;
  aiAnalysis?: any;
}

export interface WorkflowEvent {
  status: string;
  note: string;
  actorName: string;
  actorRole: string;
  timestamp: string;
}

export interface Claim {
  id: string;
  claimId: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  policyId: string;
  policyNumber: string;
  policyName: string;
  claimType: 'MOTOR' | 'HEALTH' | 'HOME';
  incidentDate: string;
  incidentLocation: string;
  claimAmount: number;
  description: string;
  status: string;
  assignedEmployeeId?: string;
  assignedEmployeeName?: string;
  documents: ClaimDocument[];
  riskAssessment?: any;
  riskScore: number;
  riskLevel: 'LOW' | 'MEDIUM' | 'HIGH';
  investigationRemarks?: string;
  decisionReason?: string;
  additionalDocsRequest?: string;
  createdAt: string;
  updatedAt: string;
  timeline: WorkflowEvent[];
}

export interface NotificationItem {
  id: string;
  userId: string;
  title: string;
  message: string;
  type: string;
  relatedClaimId?: string;
  read: boolean;
  createdAt: string;
}

export interface AssistantResponse {
  answer: string;
  grounded: boolean;
  mode: string;
  confidence: number;
  references: {
    sectionId: string;
    sectionTitle: string;
    policyType: string;
    policyTitle: string;
    excerpt: string;
    relevanceScore: number;
  }[];
}
