"""Module 6 – Duplicate & Suspicious Claim Detection (explainable 0–100 risk score)."""
from __future__ import annotations

import math
import re
from collections import Counter
from datetime import datetime
from typing import Any, Dict, List, Optional


STOPWORDS = {"the", "a", "an", "of", "to", "in", "on", "for", "and", "or", "with", "at", "by", "my", "was", "were", "is", "had"}


def _tokens(text: str) -> List[str]:
    return [t for t in re.findall(r"[a-z0-9]+", (text or "").lower()) if len(t) > 2 and t not in STOPWORDS]


def _cosine_similarity(text_a: str, text_b: str) -> float:
    ta, tb = Counter(_tokens(text_a)), Counter(_tokens(text_b))
    if not ta or not tb:
        return 0.0
    common = set(ta.keys()) & set(tb.keys())
    num = sum(ta[k] * tb[k] for k in common)
    den = math.sqrt(sum(v * v for v in ta.values())) * math.sqrt(sum(v * v for v in tb.values()))
    return (num / den) if den > 0 else 0.0


def _parse_date(val: Optional[str]) -> Optional[datetime]:
    if not val:
        return None
    for fmt in ("%Y-%m-%d", "%d/%m/%Y", "%d-%m-%Y"):
        try:
            return datetime.strptime(val[:10], fmt)
        except ValueError:
            continue
    return None


def _default_baseline(claim_type: str) -> Dict[str, float]:
    baselines = {
        "MOTOR": {"mean": 32000.0, "std": 18000.0},
        "HEALTH": {"mean": 48000.0, "std": 28000.0},
        "HOME": {"mean": 65000.0, "std": 35000.0},
    }
    return baselines.get((claim_type or "").upper(), {"mean": 40000.0, "std": 22000.0})


def score_claim_risk(
    claim: Dict[str, Any],
    existing_claims: List[Dict[str, Any]],
    ocr_findings: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    score = 0
    reasons: List[str] = []
    checks: List[Dict[str, Any]] = []

    claim_id = str(claim.get("claimId") or "")
    policy_no = str(claim.get("policyNumber") or "").upper().strip()
    customer_id = str(claim.get("customerId") or "")
    claim_type = str(claim.get("claimType") or "").upper().strip()
    amount = float(claim.get("claimAmount") or 0.0)
    desc = str(claim.get("description") or "")
    location = str(claim.get("incidentLocation") or "")
    inc_date = _parse_date(claim.get("incidentDate"))
    coverage_limit = float(claim.get("coverageLimit") or 0.0)

    peers = [c for c in existing_claims if str(c.get("claimId") or "") != claim_id]

    # 1. Duplicate claims check (up to 35 pts)
    dup_hit = None
    for p in peers:
        same_policy = str(p.get("policyNumber") or "").upper().strip() == policy_no and bool(policy_no)
        p_date = _parse_date(p.get("incidentDate"))
        same_date = inc_date and p_date and abs((inc_date - p_date).days) <= 1
        p_amt = float(p.get("claimAmount") or 0.0)
        close_amt = amount > 0 and p_amt > 0 and abs(amount - p_amt) / max(amount, p_amt) <= 0.08
        if same_policy and same_date and close_amt:
            dup_hit = p
            break
    if dup_hit:
        score += 35
        msg = f"Possible duplicate of claim {dup_hit.get('claimId')} (same policy, incident date within 1 day, similar amount)."
        reasons.append(msg)
        checks.append({"check": "Duplicate claims", "status": "FLAGGED", "points": 35, "detail": msg})
    else:
        checks.append({"check": "Duplicate claims", "status": "CLEAR", "points": 0, "detail": "No exact duplicate record found."})

    # 2. Similar incidents check (up to 25 pts)
    best_sim = 0.0
    best_peer = None
    combined_curr = f"{desc} {location}"
    for p in peers:
        combined_peer = f"{p.get('description', '')} {p.get('incidentLocation', '')}"
        sim = _cosine_similarity(combined_curr, combined_peer)
        if sim > best_sim:
            best_sim = sim
            best_peer = p
    if best_peer and best_sim >= 0.72:
        pts = 25
        score += pts
        msg = f"High incident description similarity ({int(best_sim * 100)}%) found with claim {best_peer.get('claimId')}."
        reasons.append(msg)
        checks.append({"check": "Similar incidents", "status": "FLAGGED", "points": pts, "detail": msg})
    elif best_peer and best_sim >= 0.48:
        pts = 15
        score += pts
        msg = f"Moderate incident description similarity ({int(best_sim * 100)}%) found with claim {best_peer.get('claimId')}."
        reasons.append(msg)
        checks.append({"check": "Similar incidents", "status": "WARNING", "points": pts, "detail": msg})
    else:
        checks.append({"check": "Similar incidents", "status": "CLEAR", "points": 0, "detail": f"Max similarity {int(best_sim * 100)}% (within normal range)."})

    # 3. Unusual amount check (up to 20 pts)
    same_type_amounts = [
        float(p.get("claimAmount") or 0.0)
        for p in peers
        if str(p.get("claimType") or "").upper() == claim_type and float(p.get("claimAmount") or 0.0) > 0
    ]
    base = _default_baseline(claim_type)
    if len(same_type_amounts) >= 4:
        mean = sum(same_type_amounts) / len(same_type_amounts)
        var = sum((x - mean) ** 2 for x in same_type_amounts) / len(same_type_amounts)
        std = max(math.sqrt(var), base["std"] * 0.5)
    else:
        mean, std = base["mean"], base["std"]

    z_score = (amount - mean) / std if std > 0 else 0.0
    near_limit = coverage_limit > 0 and amount >= coverage_limit * 0.9
    if z_score >= 2.2 or (coverage_limit > 0 and amount > coverage_limit):
        pts = 20
        score += pts
        if coverage_limit > 0 and amount > coverage_limit:
            msg = f"Claimed amount (₹{amount:,.0f}) exceeds policy coverage limit (₹{coverage_limit:,.0f})."
        else:
            msg = f"Claimed amount (₹{amount:,.0f}) is unusually high compared to historical {claim_type.title()} average (₹{mean:,.0f})."
        reasons.append(msg)
        checks.append({"check": "Unusual amounts", "status": "FLAGGED", "points": pts, "detail": msg})
    elif z_score >= 1.3 or near_limit:
        pts = 10
        score += pts
        msg = f"Claimed amount (₹{amount:,.0f}) is noticeably above historical {claim_type.title()} baseline (₹{mean:,.0f}) or near coverage limit."
        reasons.append(msg)
        checks.append({"check": "Unusual amounts", "status": "WARNING", "points": pts, "detail": msg})
    else:
        checks.append({"check": "Unusual amounts", "status": "CLEAR", "points": 0, "detail": f"Amount ₹{amount:,.0f} aligns with {claim_type.title()} baseline (₹{mean:,.0f})."})

    # 4. Document mismatch check (up to 28 pts)
    doc_pts = 0
    doc_msgs: List[str] = []
    if ocr_findings:
        inconsistencies = ocr_findings.get("inconsistencies") or []
        for inc in inconsistencies:
            sev = str(inc.get("severity") or "MEDIUM").upper()
            doc_pts += 18 if sev == "HIGH" else 12
            doc_msgs.append(inc.get("message") or "Document mismatch detected.")
        missing = ocr_findings.get("missingFields") or []
        if missing and not inconsistencies:
            doc_pts += 6
            doc_msgs.append(f"Additional document verification required (missing: {', '.join(missing[:2])}).")
    doc_pts = min(doc_pts, 28)
    if doc_pts > 0:
        score += doc_pts
        reasons.extend(doc_msgs)
        checks.append({"check": "Document mismatch", "status": "FLAGGED" if doc_pts >= 12 else "WARNING", "points": doc_pts, "detail": " ".join(doc_msgs)})
    else:
        checks.append({"check": "Document mismatch", "status": "CLEAR", "points": 0, "detail": "No OCR amount/date/policy inconsistencies detected."})

    # 5. Multiple submissions check (up to 15 pts)
    recent_same_customer = 0
    for p in peers:
        same_owner = (customer_id and str(p.get("customerId") or "") == customer_id) or (
            policy_no and str(p.get("policyNumber") or "").upper() == policy_no
        )
        if not same_owner:
            continue
        p_date = _parse_date(p.get("incidentDate"))
        if inc_date and p_date and abs((inc_date - p_date).days) <= 30:
            recent_same_customer += 1
        elif not p_date:
            recent_same_customer += 1

    if recent_same_customer >= 2:
        pts = 15
        score += pts
        msg = f"{recent_same_customer + 1} claims submitted on this policy/account within a 30-day window."
        reasons.append(msg)
        checks.append({"check": "Multiple submissions", "status": "FLAGGED", "points": pts, "detail": msg})
    elif recent_same_customer == 1:
        pts = 8
        score += pts
        msg = "Another claim was submitted on this policy/account within 30 days."
        reasons.append(msg)
        checks.append({"check": "Multiple submissions", "status": "WARNING", "points": pts, "detail": msg})
    else:
        checks.append({"check": "Multiple submissions", "status": "CLEAR", "points": 0, "detail": "No repeated submissions within 30 days."})

    final_score = max(0, min(100, int(round(score))))
    if final_score >= 65:
        level = "HIGH"
        recommendation = "Assign senior investigator for manual document verification and field/vendor confirmation."
    elif final_score >= 35:
        level = "MEDIUM"
        recommendation = "Additional document verification required before approval decision."
    else:
        level = "LOW"
        recommendation = "Standard employee review queue; no significant anomalies detected."

    if not reasons:
        reasons.append("No suspicious patterns detected across duplicate, similarity, amount, or document checks.")

    return {
        "claimId": claim_id,
        "riskScore": final_score,
        "riskLevel": level,
        "checks": checks,
        "reasons": reasons,
        "recommendedAction": recommendation,
        "disclaimer": "Illustrative score only. The risk score is a decision-support signal, not proof of fraud.",
    }
