"""
Multi-Provider Free LLM Router for HORIZON AI Copilot.
Supports OpenRouter (:free models), NVIDIA NIM (integrate.api.nvidia.com),
and Mistral AI (api.mistral.ai) with automatic fallback to the local
deterministic telemetry engine.
Reads keys safely from environment variables or C:\\Users\\Syad\\Downloads\\api.txt.
"""

from __future__ import annotations

import base64
import hashlib
import hmac
import json
import os
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx

DEFAULT_API_FILE = r"C:\Users\Syad\Downloads\api.txt"
VAULT_DIR = Path(__file__).resolve().parents[2] / ".vault"
VAULT_FILE = VAULT_DIR / "keys.enc"
MASTER_KEY_FILE = VAULT_DIR / ".master.key"

PROVIDER_CATALOG: List[Dict[str, str]] = [
    {"id": "auto", "provider": "auto", "model": "auto", "label": "Auto (Best Free LLM)"},
    {"id": "openrouter:nvidia/nemotron-3.5-lightning:free", "provider": "openrouter", "model": "nvidia/nemotron-3.5-lightning:free", "label": "OpenRouter · Nemotron 3.5 Lightning (Free)"},
    {"id": "openrouter:nvidia/nemotron-3-ultra-550b-a55b:free", "provider": "openrouter", "model": "nvidia/nemotron-3-ultra-550b-a55b:free", "label": "OpenRouter · Nemotron 3 Ultra 550B (Free)"},
    {"id": "openrouter:google/gemma-4-31b-it:free", "provider": "openrouter", "model": "google/gemma-4-31b-it:free", "label": "OpenRouter · Gemma 4 31B (Free)"},
    {"id": "openrouter:z-ai/glm-5.3:free", "provider": "openrouter", "model": "z-ai/glm-5.3:free", "label": "OpenRouter · GLM 5.3 (Free)"},
    {"id": "openrouter:openrouter/free", "provider": "openrouter", "model": "openrouter/free", "label": "OpenRouter · Auto Free Router"},
    {"id": "nvidia:nvidia/nemotron-3.5-lightning-30b-a3b", "provider": "nvidia", "model": "nvidia/nemotron-3.5-lightning-30b-a3b", "label": "NVIDIA NIM · Nemotron 3.5 Lightning 30B"},
    {"id": "nvidia:nvidia/nemotron-3-ultra-550b-a55b", "provider": "nvidia", "model": "nvidia/nemotron-3-ultra-550b-a55b", "label": "NVIDIA NIM · Nemotron 3 Ultra 550B"},
    {"id": "mistral:mistral-small-latest", "provider": "mistral", "model": "mistral-small-latest", "label": "Mistral AI · Mistral Small"},
    {"id": "mistral:open-mistral-nemo", "provider": "mistral", "model": "open-mistral-nemo", "label": "Mistral AI · Open Mistral Nemo"},
    {"id": "local", "provider": "local", "model": "deterministic", "label": "Local Telemetry Engine (Offline)"},
]


def _get_or_create_master_key() -> bytes:
    VAULT_DIR.mkdir(parents=True, exist_ok=True)
    if MASTER_KEY_FILE.exists():
        raw = MASTER_KEY_FILE.read_bytes()
        if len(raw) == 32:
            return raw
    key = os.urandom(32)
    MASTER_KEY_FILE.write_bytes(key)
    try:
        os.chmod(MASTER_KEY_FILE, 0o600)
    except Exception:
        pass
    return key


def _keystream(enc_key: bytes, nonce: bytes, length: int) -> bytes:
    out = bytearray()
    counter = 0
    while len(out) < length:
        block = hmac.new(enc_key, nonce + counter.to_bytes(4, "big"), hashlib.sha256).digest()
        out.extend(block)
        counter += 1
    return bytes(out[:length])


def _encrypt_vault(data: Dict[str, str]) -> None:
    master = _get_or_create_master_key()
    enc_key = hashlib.sha256(master + b":enc").digest()
    mac_key = hashlib.sha256(master + b":mac").digest()
    nonce = os.urandom(16)
    plaintext = json.dumps(data, separators=(",", ":")).encode("utf-8")
    stream = _keystream(enc_key, nonce, len(plaintext))
    ciphertext = bytes(a ^ b for a, b in zip(plaintext, stream))
    tag = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
    blob = base64.b64encode(nonce + tag + ciphertext)
    VAULT_FILE.write_bytes(blob)
    try:
        os.chmod(VAULT_FILE, 0o600)
    except Exception:
        pass


def _decrypt_vault() -> Dict[str, str]:
    if not VAULT_FILE.exists() or not MASTER_KEY_FILE.exists():
        return {}
    try:
        master = MASTER_KEY_FILE.read_bytes()
        if len(master) != 32:
            return {}
        enc_key = hashlib.sha256(master + b":enc").digest()
        mac_key = hashlib.sha256(master + b":mac").digest()
        raw = base64.b64decode(VAULT_FILE.read_bytes())
        if len(raw) < 48:
            return {}
        nonce, tag, ciphertext = raw[:16], raw[16:48], raw[48:]
        expected_tag = hmac.new(mac_key, nonce + ciphertext, hashlib.sha256).digest()
        if not hmac.compare_digest(tag, expected_tag):
            return {}
        stream = _keystream(enc_key, nonce, len(ciphertext))
        plaintext = bytes(a ^ b for a, b in zip(ciphertext, stream))
        parsed = json.loads(plaintext.decode("utf-8"))
        return {str(k): str(v) for k, v in parsed.items() if v}
    except Exception:
        return {}


def _parse_api_file(api_file: str) -> Dict[str, str]:
    parsed: Dict[str, str] = {}
    if not os.path.exists(api_file):
        return parsed
    try:
        with open(api_file, "r", encoding="utf-8") as f:
            for raw in f:
                line = raw.strip()
                if not line or line.startswith("#"):
                    continue
                val = line.split("=", 1)[1].strip() if "=" in line else line
                if val.startswith("nvapi-") and "nvidia" not in parsed:
                    parsed["nvidia"] = val
                elif val.startswith("sk-or-") and "openrouter" not in parsed:
                    parsed["openrouter"] = val
                elif val.startswith("mstrl_") and "mistral" not in parsed:
                    parsed["mistral"] = val
                elif ":" in line:
                    lbl, k_val = line.split(":", 1)
                    lbl_l = lbl.strip().lower()
                    k_val = k_val.strip()
                    if "nvidia" in lbl_l and "nvidia" not in parsed:
                        parsed["nvidia"] = k_val
                    elif "openrouter" in lbl_l and "openrouter" not in parsed:
                        parsed["openrouter"] = k_val
                    elif "mistral" in lbl_l and "mistral" not in parsed:
                        parsed["mistral"] = k_val
    except Exception:
        pass
    return parsed


def load_api_keys() -> Dict[str, str]:
    """
    Loads API keys from env vars first, then from the server-side encrypted vault
    (.vault/keys.enc). If the vault does not exist yet, encrypts keys from
    DEWS_API_FILE into the vault. Never logs or returns raw key values.
    """
    keys: Dict[str, str] = {
        "openrouter": os.environ.get("OPENROUTER_API_KEY", "").strip(),
        "nvidia": os.environ.get("NVIDIA_API_KEY", "").strip(),
        "mistral": os.environ.get("MISTRAL_API_KEY", "").strip(),
    }

    vault_keys = _decrypt_vault()
    if not vault_keys:
        api_file = os.environ.get("DEWS_API_FILE", DEFAULT_API_FILE)
        parsed = _parse_api_file(api_file)
        if parsed:
            _encrypt_vault(parsed)
            vault_keys = parsed

    for prov in ("openrouter", "nvidia", "mistral"):
        if not keys[prov] and vault_keys.get(prov):
            keys[prov] = vault_keys[prov]

    return {k: v for k, v in keys.items() if v}


async def _call_openai_compat(
    endpoint: str,
    api_key: str,
    model: str,
    system_prompt: str,
    user_prompt: str,
    extra_headers: Optional[Dict[str, str]] = None,
) -> str:
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }
    if extra_headers:
        headers.update(extra_headers)

    payload = {
        "model": model,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt},
        ],
        "temperature": 0.25,
        "max_tokens": 1800,
    }
    async with httpx.AsyncClient(timeout=45.0) as client:
        resp = await client.post(endpoint, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()
        content = (data["choices"][0]["message"].get("content") or "").strip()
        if not content:
            raise ValueError("LLM returned empty content")
        return content


async def generate_with_free_llm(
    user_query: str,
    grounded_context: str,
    model_choice: str = "auto",
) -> Tuple[Optional[str], Optional[str]]:
    """
    Attempts to answer using the requested free LLM provider (or auto-fallback chain:
    OpenRouter -> NVIDIA NIM -> Mistral AI). Returns (answer_text, used_model_label)
    or (None, None) if all external LLMs fail or are unconfigured.
    """
    if model_choice == "local":
        return None, None

    keys = load_api_keys()
    if not keys:
        return None, None

    system_prompt = (
        "You are the HORIZON Global Climate, Drought, Water & Livestock Intelligence AI Copilot. "
        "Answer in clear, concise, actionable English. Use ONLY the verified live telemetry and guidance "
        "provided in the context below—never invent numbers or dates. Format key numbers with `backticks` "
        "and section headers with **bold**.\n\n"
        f"LIVE TELEMETRY CONTEXT:\n{grounded_context}"
    )

    candidates: List[Tuple[str, str]] = []
    if model_choice != "auto" and ":" in model_choice:
        prov, mod = model_choice.split(":", 1)
        candidates.append((prov, mod))
    else:
        if "openrouter" in keys:
            candidates.append(("openrouter", "openrouter/free"))
            candidates.append(("openrouter", "nvidia/nemotron-3.5-lightning:free"))
        if "nvidia" in keys:
            candidates.append(("nvidia", "nvidia/nemotron-3.5-lightning-30b-a3b"))
        if "mistral" in keys:
            candidates.append(("mistral", "mistral-small-latest"))

    for prov, mod in candidates:
        key = keys.get(prov)
        if not key:
            continue
        try:
            if prov == "openrouter":
                txt = await _call_openai_compat(
                    "https://openrouter.ai/api/v1/chat/completions",
                    key,
                    mod,
                    system_prompt,
                    user_query,
                    {"HTTP-Referer": "https://horizon-climate.vercel.app", "X-Title": "HORIZON"},
                )
                return txt, f"OpenRouter ({mod})"
            if prov == "nvidia":
                txt = await _call_openai_compat(
                    "https://integrate.api.nvidia.com/v1/chat/completions",
                    key,
                    mod,
                    system_prompt,
                    user_query,
                )
                return txt, f"NVIDIA NIM ({mod})"
            if prov == "mistral":
                txt = await _call_openai_compat(
                    "https://api.mistral.ai/v1/chat/completions",
                    key,
                    mod,
                    system_prompt,
                    user_query,
                )
                return txt, f"Mistral AI ({mod})"
        except Exception:
            continue

    return None, None
