"""Module 4 – AI Document Intelligence (OCR + field extraction + claim verification)."""
from __future__ import annotations

import io
import os
import re
from datetime import datetime
from typing import Any, Dict, List, Optional, Tuple

try:
    from pypdf import PdfReader
except ImportError:  # pragma: no cover
    PdfReader = None

try:
    from PIL import Image
except ImportError:  # pragma: no cover
    Image = None

try:
    import pytesseract
except ImportError:  # pragma: no cover
    pytesseract = None


POLICY_REGEX = re.compile(r"\b(POL[-/][A-Z0-9]{2,6}[-/][A-Z0-9-]{3,16}|POL\d{5,12})\b", re.IGNORECASE)
INVOICE_REGEX = re.compile(
    r"(?:invoice|bill|receipt|report|claim)\s*(?:no\.?|number|#|:)\s*([A-Z0-9][A-Z0-9\-/]{2,20})",
    re.IGNORECASE,
)
TOTAL_AMOUNT_REGEX = re.compile(
    r"(?:grand\s*total|net\s*payable|total\s*amount|total\s*payable|invoice\s*total|final\s*bill|bill\s*amount|amount\s*payable|total)\s*[:=\-]?\s*(?:₹|Rs\.?|INR)?\s*([\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
ANY_AMOUNT_REGEX = re.compile(
    r"(?:₹|Rs\.?|INR)\s*([\d,]+(?:\.\d{1,2})?)",
    re.IGNORECASE,
)
DATE_PATTERNS = [
    (re.compile(r"\b(\d{4})-(\d{2})-(\d{2})\b"), "%Y-%m-%d"),
    (re.compile(r"\b(\d{2})/(\d{2})/(\d{4})\b"), "%d/%m/%Y"),
    (re.compile(r"\b(\d{2})-(\d{2})-(\d{4})\b"), "%d-%m-%Y"),
    (re.compile(r"\b(\d{1,2}\s+(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*\s+\d{4})\b", re.IGNORECASE), None),
]
NAME_PATTERNS = [
    re.compile(r"(?:patient\s*name|insured\s*name|customer\s*name|policy\s*holder|name)\s*[:\-]\s*([A-Za-z][A-Za-z .]{2,45})", re.IGNORECASE),
    re.compile(r"(?:hospital|garage|workshop|vendor|clinic|issued\s*by)\s*[:\-]\s*([A-Za-z0-9][A-Za-z0-9 &.,'-]{2,60})", re.IGNORECASE),
]


def _extract_text_from_bytes(content: bytes, filename: str, content_type: str = "") -> Tuple[str, str, List[str]]:
    ext = os.path.splitext(filename.lower())[1]
    warnings: List[str] = []

    if ext == ".pdf" or "pdf" in content_type.lower():
        if PdfReader is not None:
            try:
                reader = PdfReader(io.BytesIO(content))
                pages = [page.extract_text() or "" for page in reader.pages]
                text = "\n".join(pages).strip()
                if text:
                    return text, "pypdf-text-extraction", warnings
                warnings.append("PDF appears scanned (no embedded text layer); attempting OCR fallback.")
            except Exception as exc:
                warnings.append(f"PDF text extraction error: {exc}")
        # Fallback: extract printable ASCII/UTF-8 strings
        decoded = content.decode("utf-8", errors="ignore")
        cleaned = re.sub(r"[^\x20-\x7E\u20B9\n]", " ", decoded)
        cleaned = re.sub(r"\s{3,}", "\n", cleaned).strip()
        if len(cleaned) > 30:
            return cleaned, "pdf-fallback-parser", warnings
        return "", "pdf-no-text", warnings

    if ext in {".png", ".jpg", ".jpeg", ".webp", ".bmp", ".tiff"} or content_type.lower().startswith("image/"):
        if pytesseract is not None and Image is not None:
            try:
                img = Image.open(io.BytesIO(content))
                text = pytesseract.image_to_string(img).strip()
                if text:
                    return text, "tesseract-ocr", warnings
            except Exception as exc:
                warnings.append(f"Tesseract OCR unavailable or failed: {exc}")
        else:
            warnings.append(
                "Tesseract OCR binary/package is not installed in this environment. "
                "Image metadata was checked; upload a text-based PDF/TXT invoice or install Tesseract for full image OCR."
            )
        if Image is not None:
            try:
                img = Image.open(io.BytesIO(content))
                meta = f"[Image uploaded: {filename}, format={img.format}, size={img.size[0]}x{img.size[1]}]"
                return meta, "image-metadata-only", warnings
            except Exception:
                pass
        return f"[Image uploaded: {filename}, bytes={len(content)}]", "image-metadata-only", warnings

    # Text-like files (.txt, .csv, .md, .json)
    try:
        text = content.decode("utf-8")
    except UnicodeDecodeError:
        text = content.decode("latin-1", errors="ignore")
    return text.strip(), "plain-text-parser", warnings


def _parse_amount(raw: str) -> Optional[float]:
    try:
        val = float(raw.replace(",", "").strip())
        if val > 0:
            return round(val, 2)
    except ValueError:
        return None
    return None


def _parse_date(text: str) -> List[str]:
    found: List[str] = []
    for regex, fmt in DATE_PATTERNS:
        for match in regex.finditer(text):
            raw = match.group(0)
            try:
                if fmt:
                    dt = datetime.strptime(raw, fmt)
                else:
                    normalized = raw.replace(",", "")
                    dt = None
                    for candidate in ("%d %b %Y", "%d %B %Y"):
                        try:
                            dt = datetime.strptime(normalized, candidate)
                            break
                        except ValueError:
                            continue
                    if dt is None:
                        continue
                iso = dt.strftime("%Y-%m-%d")
                if iso not in found:
                    found.append(iso)
            except ValueError:
                continue
    return found


def _classify_document(text: str, filename: str) -> str:
    hay = (filename + " " + text).lower()
    if any(k in hay for k in ["hospital", "discharge", "patient", "diagnosis", "ward", "icu"]):
        if "bill" in hay or "invoice" in hay or "charges" in hay:
            return "HOSPITAL_BILL"
        return "MEDICAL_REPORT"
    if any(k in hay for k in ["repair", "garage", "workshop", "bumper", "parts", "labor", "labour", "chassis"]):
        return "REPAIR_INVOICE"
    if any(k in hay for k in ["fir", "police", "accident report", "incident report", "collision"]):
        return "ACCIDENT_REPORT"
    if any(k in hay for k in ["policy schedule", "insured declared value", "sum insured", "exclusions", "coverage limit"]):
        return "POLICY_DOCUMENT"
    if any(k in hay for k in ["contractor", "roof", "plumbing", "renovation", "estimate"]):
        return "REPAIR_ESTIMATE"
    if any(k in hay for k in ["invoice", "receipt", "bill"]):
        return "INVOICE"
    return "SUPPORTING_DOCUMENT"


def extract_fields(text: str, filename: str) -> Dict[str, Any]:
    policy_numbers = sorted(set(m.group(1).upper().replace("/", "-") for m in POLICY_REGEX.finditer(text)))
    invoice_match = INVOICE_REGEX.search(text)
    invoice_number = invoice_match.group(1).upper() if invoice_match else None

    total_amounts: List[float] = []
    for m in TOTAL_AMOUNT_REGEX.finditer(text):
        parsed = _parse_amount(m.group(1))
        if parsed is not None:
            total_amounts.append(parsed)

    currency_amounts: List[float] = []
    for m in ANY_AMOUNT_REGEX.finditer(text):
        parsed = _parse_amount(m.group(1))
        if parsed is not None:
            currency_amounts.append(parsed)

    primary_amount: Optional[float] = None
    if total_amounts:
        primary_amount = max(total_amounts)
    elif currency_amounts:
        primary_amount = max(currency_amounts)

    dates = _parse_date(text)

    person_name = None
    vendor_name = None
    m_person = NAME_PATTERNS[0].search(text)
    if m_person:
        person_name = m_person.group(1).strip().splitlines()[0].strip()
    m_vendor = NAME_PATTERNS[1].search(text)
    if m_vendor:
        vendor_name = m_vendor.group(1).strip().splitlines()[0].strip()

    all_amounts = sorted(set(total_amounts + currency_amounts), reverse=True)[:10]

    return {
        "documentType": _classify_document(text, filename),
        "policyNumbers": policy_numbers,
        "invoiceNumber": invoice_number,
        "detectedAmount": primary_amount,
        "allAmounts": all_amounts,
        "dates": dates,
        "detectedName": person_name,
        "vendorOrIssuer": vendor_name,
    }


def compare_with_claim(extracted: Dict[str, Any], claim_context: Dict[str, Any], text: str) -> Dict[str, Any]:
    inconsistencies: List[Dict[str, str]] = []
    missing_fields: List[str] = []

    claimed_amount = claim_context.get("claimAmount")
    detected_amount = extracted.get("detectedAmount")
    policy_number = (claim_context.get("policyNumber") or "").strip().upper()
    incident_date = (claim_context.get("incidentDate") or "").strip()

    if not text or len(text.strip()) < 20 or text.startswith("[Image uploaded:"):
        missing_fields.append("Readable document text (manual visual review required)")

    if detected_amount is None:
        missing_fields.append("Bill/Invoice total amount")
    elif claimed_amount is not None:
        try:
            c_amt = float(claimed_amount)
            diff = round(detected_amount - c_amt, 2)
            abs_diff = abs(diff)
            pct = (abs_diff / c_amt * 100.0) if c_amt > 0 else 100.0
            if abs_diff > 100 and pct > 1.0:
                direction = "higher" if diff > 0 else "lower"
                inconsistencies.append({
                    "field": "claimAmount",
                    "severity": "HIGH" if pct >= 15 else "MEDIUM",
                    "message": (
                        f"Submitted claim amount is ₹{c_amt:,.0f}, whereas the document shows "
                        f"₹{detected_amount:,.0f} (₹{abs_diff:,.0f} / {pct:.1f}% {direction}). "
                        "Employee verification requested."
                    ),
                })
        except (TypeError, ValueError):
            pass

    detected_policies = extracted.get("policyNumbers") or []
    if not detected_policies:
        missing_fields.append("Policy number on document")
    elif policy_number and policy_number not in detected_policies:
        inconsistencies.append({
            "field": "policyNumber",
            "severity": "HIGH",
            "message": (
                f"Policy number on claim ({policy_number}) does not match document "
                f"policy number(s): {', '.join(detected_policies)}."
            ),
        })

    detected_dates = extracted.get("dates") or []
    if not detected_dates:
        missing_fields.append("Document issue/service date")
    elif incident_date:
        try:
            inc_dt = datetime.strptime(incident_date[:10], "%Y-%m-%d")
            parsed_dates = [datetime.strptime(d, "%Y-%m-%d") for d in detected_dates]
            if all(d < inc_dt for d in parsed_dates):
                inconsistencies.append({
                    "field": "incidentDate",
                    "severity": "HIGH",
                    "message": (
                        f"Document date(s) ({', '.join(detected_dates)}) precede the reported "
                        f"incident date ({incident_date})."
                    ),
                })
            elif all((d - inc_dt).days > 60 for d in parsed_dates):
                inconsistencies.append({
                    "field": "incidentDate",
                    "severity": "MEDIUM",
                    "message": (
                        f"Document date(s) ({', '.join(detected_dates)}) are more than 60 days "
                        f"after the reported incident date ({incident_date})."
                    ),
                })
        except ValueError:
            pass

    status = "VERIFIED_MATCH"
    if inconsistencies:
        status = "MISMATCH_FLAGGED"
    elif missing_fields:
        status = "NEEDS_MANUAL_REVIEW"

    return {
        "verificationStatus": status,
        "inconsistencies": inconsistencies,
        "missingFields": missing_fields,
        "requiresEmployeeReview": bool(inconsistencies or missing_fields),
        "aiDecisionNote": (
            "AI never automatically rejects a claim. All flagged mismatches and missing fields "
            "are routed to an authorized insurance investigator for review."
        ),
    }


def analyze_document(
    content: bytes,
    filename: str,
    content_type: str = "",
    raw_text_override: Optional[str] = None,
    claim_context: Optional[Dict[str, Any]] = None,
) -> Dict[str, Any]:
    if raw_text_override and raw_text_override.strip():
        text = raw_text_override.strip()
        engine = "provided-text"
        warnings: List[str] = []
    else:
        text, engine, warnings = _extract_text_from_bytes(content, filename, content_type)

    extracted = extract_fields(text, filename)
    comparison = compare_with_claim(extracted, claim_context or {}, text)

    return {
        "filename": filename,
        "extractionEngine": engine,
        "warnings": warnings,
        "extractedTextPreview": text[:2500],
        "textLength": len(text),
        "extractedFields": extracted,
        "comparison": comparison,
    }
