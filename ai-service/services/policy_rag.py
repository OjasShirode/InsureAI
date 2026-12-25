"""Module 5 – AI-Powered Policy Assistant (RAG retrieval + optional LLM synthesis)."""
from __future__ import annotations

import json
import math
import os
import re
from collections import Counter
from typing import Any, Dict, List, Optional

import requests

KB_PATH = os.path.join(os.path.dirname(os.path.dirname(__file__)), "policy_kb.json")
STOPWORDS = {
    "a", "an", "the", "is", "are", "was", "were", "what", "which", "who", "whom",
    "this", "that", "these", "those", "my", "your", "our", "for", "of", "to", "in",
    "on", "at", "by", "with", "about", "as", "it", "be", "or", "and", "do", "does",
    "did", "can", "could", "would", "should", "have", "has", "had", "me", "i", "tell",
    "please", "explain", "policy", "insurance",
}


def _tokenize(text: str) -> List[str]:
    tokens = re.findall(r"[a-z0-9]+", text.lower())
    return [t for t in tokens if len(t) > 1 and t not in STOPWORDS]


class PolicyRagEngine:
    def __init__(self, kb_path: str = KB_PATH) -> None:
        self.kb_path = kb_path
        self.chunks: List[Dict[str, Any]] = []
        self._load_default_kb()

    def _load_default_kb(self) -> None:
        if not os.path.exists(self.kb_path):
            return
        with open(self.kb_path, "r", encoding="utf-8") as fh:
            policies = json.load(fh)
        for policy in policies:
            for section in policy.get("sections", []):
                self.add_chunk(
                    policy_type=policy["policyType"],
                    policy_code=policy.get("policyCode", ""),
                    policy_title=policy.get("title", ""),
                    section_id=section["sectionId"],
                    section_title=section["title"],
                    content=section["content"],
                    keywords=section.get("keywords", []),
                )

    def add_chunk(
        self,
        policy_type: str,
        policy_code: str,
        policy_title: str,
        section_id: str,
        section_title: str,
        content: str,
        keywords: Optional[List[str]] = None,
    ) -> None:
        kw_text = " ".join(keywords or [])
        tokens = _tokenize(f"{section_title} {section_title} {kw_text} {kw_text} {content}")
        self.chunks.append({
            "policyType": policy_type.upper(),
            "policyCode": policy_code,
            "policyTitle": policy_title,
            "sectionId": section_id,
            "sectionTitle": section_title,
            "content": content,
            "tokens": tokens,
            "tokenCounts": Counter(tokens),
        })

    def retrieve(self, question: str, policy_type: Optional[str] = None, top_k: int = 3) -> List[Dict[str, Any]]:
        candidates = self.chunks
        if policy_type and policy_type.upper() != "ALL":
            filtered = [c for c in candidates if c["policyType"] == policy_type.upper()]
            if filtered:
                candidates = filtered

        q_tokens = _tokenize(question)
        if not q_tokens or not candidates:
            return []

        n_docs = len(candidates)
        df: Counter[str] = Counter()
        for c in candidates:
            for t in set(c["tokens"]):
                df[t] += 1

        q_lower = question.lower()
        scored: List[Dict[str, Any]] = []
        for c in candidates:
            score = 0.0
            for t in q_tokens:
                tf = c["tokenCounts"].get(t, 0)
                if tf > 0:
                    idf = math.log((n_docs + 1) / (df[t] + 1)) + 1.0
                    score += (1 + math.log(tf)) * idf
            # Bonus for phrase hits in title/content
            title_lower = c["sectionTitle"].lower()
            for t in q_tokens:
                if t in title_lower:
                    score += 1.4
            if "exclusion" in q_lower and "exclusion" in title_lower:
                score += 2.5
            if "document" in q_lower and "document" in title_lower:
                score += 2.5
            if "limit" in q_lower and ("limit" in title_lower or "overview" in title_lower):
                score += 2.0
            if "cover" in q_lower and "coverage" in title_lower:
                score += 1.2
            if "accident" in q_lower and "accident" in c["content"].lower():
                score += 2.0

            if score > 0:
                scored.append({"chunk": c, "score": round(score, 3)})

        scored.sort(key=lambda x: x["score"], reverse=True)
        return scored[:top_k]

    def _call_optional_llm(self, question: str, references: List[Dict[str, Any]]) -> Optional[str]:
        gemini_key = os.getenv("GEMINI_API_KEY", "").strip()
        openai_key = os.getenv("OPENAI_API_KEY", "").strip()
        if not gemini_key and not openai_key:
            return None

        context_blocks = [
            f"[{r['sectionId']} – {r['sectionTitle']} ({r['policyType']})]\n{r['excerpt']}"
            for r in references
        ]
        system_prompt = (
            "You are InsureAI Policy Assistant. Answer the customer's question ONLY using the "
            "provided policy sections. Always cite section IDs (e.g., MTR-2.1). If the answer is "
            "not present in the sections, explicitly state that the information is not found in "
            "the stored policy documents. Do not invent terms or limits."
        )
        user_prompt = f"Policy Sections:\n\n{'\n\n'.join(context_blocks)}\n\nQuestion: {question}"

        if gemini_key:
            try:
                url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key={gemini_key}"
                resp = requests.post(
                    url,
                    json={
                        "system_instruction": {"parts": [{"text": system_prompt}]},
                        "contents": [{"parts": [{"text": user_prompt}]}],
                        "generationConfig": {"temperature": 0.1},
                    },
                    timeout=15,
                )
                if resp.ok:
                    data = resp.json()
                    return data["candidates"][0]["content"]["parts"][0]["text"].strip()
            except Exception:
                pass

        if openai_key:
            try:
                resp = requests.post(
                    "https://api.openai.com/v1/chat/completions",
                    headers={"Authorization": f"Bearer {openai_key}"},
                    json={
                        "model": os.getenv("OPENAI_MODEL", "gpt-4o-mini"),
                        "temperature": 0.1,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": user_prompt},
                        ],
                    },
                    timeout=15,
                )
                if resp.ok:
                    return resp.json()["choices"][0]["message"]["content"].strip()
            except Exception:
                pass

        return None

    def answer(self, question: str, policy_type: Optional[str] = None, policy_context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        # If user provides a live policy record (limit, expiry, exclusions), prepend a live snippet
        extra_note = ""
        if policy_context:
            pnum = policy_context.get("policyNumber")
            plim = policy_context.get("coverageLimit")
            pexp = policy_context.get("expiryDate")
            if pnum and plim:
                extra_note = (
                    f"Based on your active policy record **{pnum}**, your configured coverage limit "
                    f"is **₹{float(plim):,.0f}**"
                    + (f" and expiry date is **{pexp}**." if pexp else ".")
                    + "\n\n"
                )

        hits = self.retrieve(question, policy_type=policy_type, top_k=3)
        q_tokens = _tokenize(question)
        generic = {"covered", "cover", "claim", "claims", "limit", "document", "documents", "required", "exclusion", "exclusions", "damage", "motor", "health", "home", "vehicle", "car"}
        domain_q_tokens = [t for t in q_tokens if t not in generic]
        top_tokens = set(hits[0]["chunk"]["tokens"]) if hits else set()
        if hits:
            top_tokens.add(hits[0]["chunk"]["policyType"].lower())
        domain_hits = sum(1 for t in domain_q_tokens if t in top_tokens)
        low_domain_overlap = bool(domain_q_tokens) and (domain_hits / len(domain_q_tokens) < 0.45)

        if not hits or hits[0]["score"] < 1.35 or low_domain_overlap:
            return {
                "answer": (
                    extra_note
                    + "I could not find this specific information in the stored policy documents. "
                    "To avoid giving inaccurate advice, please contact your InsureAI investigator "
                    "or upload the full policy schedule PDF for review."
                ),
                "grounded": False,
                "mode": "rag-extractive-guardrail",
                "confidence": 0.15,
                "references": [],
            }

        refs = [
            {
                "sectionId": h["chunk"]["sectionId"],
                "sectionTitle": h["chunk"]["sectionTitle"],
                "policyType": h["chunk"]["policyType"],
                "policyTitle": h["chunk"]["policyTitle"],
                "excerpt": h["chunk"]["content"],
                "relevanceScore": h["score"],
            }
            for h in hits
        ]

        llm_answer = self._call_optional_llm(question, refs)
        if llm_answer:
            return {
                "answer": extra_note + llm_answer,
                "grounded": True,
                "mode": "llm-rag",
                "confidence": min(0.97, round(0.55 + hits[0]["score"] / 15.0, 2)),
                "references": refs,
            }

        # Deterministic, strictly grounded extractive synthesis
        top_ref = refs[0]
        parts = [f"According to **{top_ref['sectionId']} – {top_ref['sectionTitle']}** ({top_ref['policyTitle']}):"]
        parts.append(top_ref["excerpt"])
        if len(refs) > 1 and refs[1]["relevanceScore"] >= max(2.0, top_ref["relevanceScore"] * 0.55):
            r2 = refs[1]
            parts.append(f"\nRelated section — **{r2['sectionId']} – {r2['sectionTitle']}**:\n{r2['excerpt']}")
        parts.append("\n*Note: Answer strictly retrieved from stored policy documents; please verify endorsements on your individual policy schedule.*")

        return {
            "answer": extra_note + "\n\n".join(parts),
            "grounded": True,
            "mode": "rag-extractive",
            "confidence": min(0.93, round(0.45 + top_ref["relevanceScore"] / 12.0, 2)),
            "references": refs,
        }


rag_engine = PolicyRagEngine()
