"""InsureAI Python AI Microservice (FastAPI).

Provides:
- Module 4: Document Intelligence (OCR + field extraction + claim comparison)
- Module 5: AI Policy Assistant (RAG + citations + optional LLM API)
- Module 6: Duplicate & Suspicious Claim Detection (explainable 0–100 risk score)
"""
from __future__ import annotations

import json
import os
from typing import Any, Dict, List, Optional

from fastapi import FastAPI, File, Form, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

from services.document_ai import analyze_document
from services.fraud_risk import score_claim_risk
from services.policy_rag import rag_engine

app = FastAPI(title="InsureAI Python AI Service", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TextDocumentRequest(BaseModel):
    filename: str = "invoice.txt"
    text: str
    claimContext: Dict[str, Any] = Field(default_factory=dict)


class PolicyQuestionRequest(BaseModel):
    question: str
    policyType: Optional[str] = "ALL"
    policyContext: Optional[Dict[str, Any]] = None


class PolicyIndexRequest(BaseModel):
    policyType: str
    policyCode: str = ""
    policyTitle: str
    sectionId: str
    sectionTitle: str
    content: str
    keywords: List[str] = Field(default_factory=list)


class RiskAssessmentRequest(BaseModel):
    claim: Dict[str, Any]
    existingClaims: List[Dict[str, Any]] = Field(default_factory=list)
    ocrFindings: Optional[Dict[str, Any]] = None


@app.get("/health")
def health() -> Dict[str, Any]:
    llm_mode = "extractive-rag"
    if os.getenv("GEMINI_API_KEY"):
        llm_mode = "gemini-llm-rag"
    elif os.getenv("OPENAI_API_KEY"):
        llm_mode = "openai-llm-rag"
    return {
        "status": "UP",
        "service": "insureai-python-ai",
        "indexedSections": len(rag_engine.chunks),
        "policyAssistantMode": llm_mode,
    }


@app.post("/ai/document/analyze")
async def document_analyze(
    file: UploadFile = File(...),
    claimContextJson: str = Form("{}"),
    textOverride: str = Form(""),
) -> Dict[str, Any]:
    raw = await file.read()
    try:
        ctx = json.loads(claimContextJson) if claimContextJson else {}
    except json.JSONDecodeError:
        ctx = {}
    return analyze_document(
        content=raw,
        filename=file.filename or "document.bin",
        content_type=file.content_type or "",
        raw_text_override=textOverride or None,
        claim_context=ctx,
    )


@app.post("/ai/document/analyze-text")
def document_analyze_text(payload: TextDocumentRequest) -> Dict[str, Any]:
    return analyze_document(
        content=payload.text.encode("utf-8"),
        filename=payload.filename,
        content_type="text/plain",
        raw_text_override=payload.text,
        claim_context=payload.claimContext,
    )


@app.post("/ai/policy/ask")
def policy_ask(payload: PolicyQuestionRequest) -> Dict[str, Any]:
    return rag_engine.answer(
        question=payload.question,
        policy_type=payload.policyType,
        policy_context=payload.policyContext,
    )


@app.post("/ai/policy/index")
def policy_index(payload: PolicyIndexRequest) -> Dict[str, Any]:
    rag_engine.add_chunk(
        policy_type=payload.policyType,
        policy_code=payload.policyCode,
        policy_title=payload.policyTitle,
        section_id=payload.sectionId,
        section_title=payload.sectionTitle,
        content=payload.content,
        keywords=payload.keywords,
    )
    return {"status": "INDEXED", "indexedSections": len(rag_engine.chunks)}


@app.post("/ai/risk/score")
def risk_score(payload: RiskAssessmentRequest) -> Dict[str, Any]:
    return score_claim_risk(
        claim=payload.claim,
        existing_claims=payload.existingClaims,
        ocr_findings=payload.ocrFindings,
    )
