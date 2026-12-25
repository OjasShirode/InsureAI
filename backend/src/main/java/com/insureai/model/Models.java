package com.insureai.model;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

public class Models {

    public enum Role {
        CUSTOMER, EMPLOYEE, ADMIN
    }

    public enum PolicyType {
        MOTOR, HEALTH, HOME
    }

    public enum ClaimStatus {
        SUBMITTED,
        DOCUMENT_VERIFICATION,
        AI_RISK_ASSESSMENT,
        EMPLOYEE_INVESTIGATION,
        ADDITIONAL_DOCS_REQUESTED,
        APPROVED,
        REJECTED
    }

    public static class UserRecord {
        public String id;
        public String name;
        public String email;
        public String passwordHash;
        public String phone;
        public String address;
        public String role; // CUSTOMER, EMPLOYEE, ADMIN
        public String department;
        public String status = "ACTIVE";
        public String provider = "local"; // local or firebase
        public String createdAt;
        public String resetToken;
        public Long resetTokenExpiry;
    }

    public static class PolicyRecord {
        public String id;
        public String policyNumber;
        public String policyName;
        public String policyType; // MOTOR, HEALTH, HOME
        public String customerId; // null if catalog template
        public String customerName;
        public String startDate;
        public String expiryDate;
        public double coverageLimit;
        public double annualPremium;
        public double deductible;
        public String status; // ACTIVE, EXPIRED, INACTIVE
        public String description;
        public List<String> coverageDetails = new ArrayList<>();
        public List<String> exclusions = new ArrayList<>();
        public List<String> requiredDocuments = new ArrayList<>();
        public String createdAt;
    }

    public static class ClaimDocument {
        public String id;
        public String claimId;
        public String fileName;
        public String contentType;
        public long sizeBytes;
        public String storageProvider; // SUPABASE or LOCAL_FALLBACK
        public String storagePath;
        public String downloadUrl;
        public String documentCategory; // REPAIR_INVOICE, HOSPITAL_BILL, ACCIDENT_PHOTO, etc.
        public String uploadedAt;
        public String uploadedBy;
        public Map<String, Object> aiAnalysis = new HashMap<>();
    }

    public static class WorkflowEvent {
        public String status;
        public String note;
        public String actorName;
        public String actorRole;
        public String timestamp;
    }

    public static class ClaimRecord {
        public String id;
        public String claimId; // e.g., INS-1025
        public String customerId;
        public String customerName;
        public String customerEmail;
        public String policyId;
        public String policyNumber;
        public String policyName;
        public String claimType; // MOTOR, HEALTH, HOME
        public String incidentDate;
        public String incidentLocation;
        public double claimAmount;
        public String description;
        public String status; // ClaimStatus name
        public String assignedEmployeeId;
        public String assignedEmployeeName;
        public List<ClaimDocument> documents = new ArrayList<>();
        public Map<String, Object> riskAssessment = new HashMap<>();
        public int riskScore;
        public String riskLevel = "LOW";
        public String investigationRemarks;
        public String decisionReason;
        public String additionalDocsRequest;
        public String createdAt;
        public String updatedAt;
        public List<WorkflowEvent> timeline = new ArrayList<>();
    }

    public static class NotificationRecord {
        public String id;
        public String userId;
        public String title;
        public String message;
        public String type; // CLAIM_SUBMITTED, STATUS_UPDATE, DOC_REQUEST, DECISION, POLICY_EXPIRY
        public String relatedClaimId;
        public boolean read;
        public String createdAt;
    }
}
