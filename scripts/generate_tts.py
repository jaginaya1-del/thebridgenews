#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
더 브릿지 — 본문 듣기용 AI 음성(MP3) 사전 생성 도구
=====================================================
Google Cloud Text-to-Speech 의 Chirp 3: HD 한국어 음성으로 기사 하나를
여성(Aoede) / 남성(Charon) 두 가지 MP3로 만들어 `audio/` 폴더에 저장하고,
Firebase 기사 노드에 재생 경로를 연결합니다.

    python3 scripts/generate_tts.py sample-tts-hl-1
    python3 scripts/generate_tts.py sample-tts-hl-1 sample-tts-hl-2
    python3 scripts/generate_tts.py sample-tts-hl-1 --only f --no-patch

- 읽을 글: 제목 + 부제 + 본문 (형광펜 `==...==`, `##`·`##`·`>`·`-` 같은 표기 제거)
- Cloud TTS 1회 요청 제한(5,000 bytes)을 넘지 않도록 문단(필요하면 문장) 단위로
  나누어 합성한 뒤 MP3를 이어 붙입니다.
- API 키는 환경변수 GOOGLE_TTS_API_KEY 에서만 읽으며, 화면·파일·기사 데이터 어디에도
  남기지 않습니다.
"""
from __future__ import annotations

import argparse
import base64
import json
import os
import re
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.parse
import urllib.request

# ---------------------------------------------------------------- 설정
# 더 브릿지 전용 Firebase 프로젝트 (thebridge-news) — 루트 바로 아래에 /articles, /meta 등
DB_BASE = "https://thebridge-news-default-rtdb.asia-southeast1.firebasedatabase.app"
DB_ROOT = ""
TTS_URL = "https://texttospeech.googleapis.com/v1/text:synthesize"

VOICES = {
    "f": {"name": "ko-KR-Chirp3-HD-Aoede", "label": "여성 · Aoede", "field": "audioFemaleUrl"},
    "m": {"name": "ko-KR-Chirp3-HD-Charon", "label": "남성 · Charon", "field": "audioMaleUrl"},
}
LANG = "ko-KR"
ENCODING = "MP3"

# 5,000 bytes 제한에 여유를 두고 문단 단위로 끊습니다 (한글 1자 ≈ 3 bytes).
MAX_BYTES = 4000
# 한 문단이 이보다 길면 문장 단위로 더 쪼갭니다.
MAX_PARA_CHARS = 900

REPO = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AUDIO_DIR = os.path.join(REPO, "audio")


# ---------------------------------------------------------------- 기사 읽기
def db_url(path: str) -> str:
    return DB_BASE + DB_ROOT + path + ".json"


def fetch_article(article_id: str) -> dict:
    url = db_url("/articles/" + urllib.parse.quote(article_id, safe=""))
    with urllib.request.urlopen(url, timeout=30) as r:
        data = json.load(r)
    if not data:
        raise SystemExit("기사를 찾지 못했습니다: " + article_id)
    return data


def patch_article(article_id: str, patch: dict) -> None:
    url = db_url("/articles/" + urllib.parse.quote(article_id, safe=""))
    req = urllib.request.Request(
        url,
        data=json.dumps(patch, ensure_ascii=False).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="PATCH",
    )
    with urllib.request.urlopen(req, timeout=30) as r:
        json.load(r)


# ---------------------------------------------------------------- 읽을 글 뽑기
def clean_line(line: str) -> str:
    t = line.strip()
    t = re.sub(r"^#{2,3}\s+", "", t)     # ## 소제목 / ### 소제목
    t = re.sub(r"^>\s?", "", t)           # > 인용
    t = re.sub(r"^[-*]\s+", "", t)        # - 목록
    t = t.replace("==", "")               # ==형광펜== 은 소리 내어 읽지 않습니다
    t = re.sub(r"[ \t]+", " ", t)
    return t.strip()


def read_text(article: dict) -> list[str]:
    """제목·부제·본문을 '문단 목록'으로 돌려줍니다 (읽기 순서 그대로)."""
    out: list[str] = []
    for key in ("title", "subtitle"):
        v = clean_line(str(article.get(key) or ""))
        if v:
            out.append(v)
    body = str(article.get("body") or "").replace("\r\n", "\n")
    for raw in body.split("\n"):
        v = clean_line(raw)
        if v:
            out.append(v)
    return out


def _sentences(para: str) -> list[str]:
    parts = re.split(r"(?<=[.!?。！？])\s+", para)
    return [p for p in parts if p.strip()]


def _hard_split(text: str, max_bytes: int) -> list[str]:
    """문장으로도 안 나뉘는 긴 덩어리를 바이트 기준으로 안전하게 자릅니다."""
    out, cur = [], ""
    for word in text.split(" "):
        cand = (cur + " " + word).strip()
        if len(cand.encode("utf-8")) > max_bytes and cur:
            out.append(cur)
            cur = word
        else:
            cur = cand
    if cur:
        out.append(cur)
    # 한 단어가 통째로 너무 길면 글자 단위로
    final = []
    for chunk in out:
        while len(chunk.encode("utf-8")) > max_bytes:
            cut = len(chunk)
            while len(chunk[:cut].encode("utf-8")) > max_bytes:
                cut -= 1
            final.append(chunk[:cut])
            chunk = chunk[cut:]
        if chunk:
            final.append(chunk)
    return final


def split_chunks(paragraphs: list[str], max_bytes: int = MAX_BYTES) -> list[str]:
    """문단을 넘지 않게 묶어 요청 하나가 5,000 bytes를 넘지 않도록 나눕니다."""
    units: list[str] = []
    for p in paragraphs:
        if len(p.encode("utf-8")) <= max_bytes and len(p) <= MAX_PARA_CHARS:
            units.append(p)
            continue
        buf = ""
        for s in _sentences(p):
            if len(s.encode("utf-8")) > max_bytes:
                if buf:
                    units.append(buf)
                    buf = ""
                units.extend(_hard_split(s, max_bytes))
                continue
            cand = (buf + " " + s).strip()
            if len(cand.encode("utf-8")) > max_bytes or len(cand) > MAX_PARA_CHARS:
                if buf:
                    units.append(buf)
                buf = s
            else:
                buf = cand
        if buf:
            units.append(buf)

    chunks: list[str] = []
    cur = ""
    for u in units:
        cand = (cur + "\n" + u) if cur else u
        if len(cand.encode("utf-8")) > max_bytes and cur:
            chunks.append(cur)
            cur = u
        else:
            cur = cand
    if cur:
        chunks.append(cur)
    return chunks


# ---------------------------------------------------------------- 합성
def api_key() -> str:
    key = (os.environ.get("GOOGLE_TTS_API_KEY") or "").strip()
    if not key:
        raise SystemExit("환경변수 GOOGLE_TTS_API_KEY 가 없습니다. (vault의 named secret을 쓰세요)")
    return key


def synthesize(text: str, voice_name: str, key: str, tries: int = 4) -> bytes:
    body = {
        "input": {"text": text},
        "voice": {"languageCode": LANG, "name": voice_name},
        "audioConfig": {"audioEncoding": ENCODING},
    }
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    last = None
    for n in range(tries):
        req = urllib.request.Request(
            TTS_URL,
            data=payload,
            headers={"Content-Type": "application/json", "X-Goog-Api-Key": key},
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as r:
                data = json.load(r)
            return base64.b64decode(data["audioContent"])
        except urllib.error.HTTPError as e:
            detail = e.read().decode("utf-8", "replace")[:400]
            last = "HTTP %s %s" % (e.code, detail)
            if e.code in (429, 500, 502, 503, 504):
                time.sleep(1.5 * (n + 1))
                continue
            raise SystemExit("음성 합성 실패: " + last)
        except (urllib.error.URLError, TimeoutError) as e:
            last = str(e)
            time.sleep(1.5 * (n + 1))
    raise SystemExit("음성 합성 실패(재시도 초과): " + str(last))


# ---------------------------------------------------------------- MP3 이어 붙이기
def _strip_id3(mp3: bytes) -> bytes:
    if mp3[:3] == b"ID3" and len(mp3) > 10:
        size = ((mp3[6] & 0x7F) << 21) | ((mp3[7] & 0x7F) << 14) | ((mp3[8] & 0x7F) << 7) | (mp3[9] & 0x7F)
        mp3 = mp3[10 + size:]
    if mp3[-128:-125] == b"TAG":
        mp3 = mp3[:-128]
    return mp3


def _has_ffmpeg() -> bool:
    try:
        subprocess.run(["ffmpeg", "-version"], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, check=True)
        return True
    except Exception:
        return False


def join_mp3(parts: list[bytes], out_path: str) -> None:
    os.makedirs(os.path.dirname(out_path), exist_ok=True)
    if len(parts) == 1:
        with open(out_path, "wb") as f:
            f.write(_strip_id3(parts[0]))
        return
    if _has_ffmpeg():
        with tempfile.TemporaryDirectory() as td:
            listing = []
            for i, p in enumerate(parts):
                name = os.path.join(td, "part%03d.mp3" % i)
                with open(name, "wb") as f:
                    f.write(p)
                listing.append("file '%s'" % name)
            list_path = os.path.join(td, "list.txt")
            with open(list_path, "w", encoding="utf-8") as f:
                f.write("\n".join(listing) + "\n")
            cmd = ["ffmpeg", "-y", "-loglevel", "error", "-f", "concat", "-safe", "0",
                   "-i", list_path, "-c", "copy", out_path]
            r = subprocess.run(cmd, capture_output=True)
            if r.returncode == 0 and os.path.getsize(out_path) > 0:
                return
            sys.stderr.write("[warn] ffmpeg concat 실패, 바이트 이어 붙이기로 대체합니다\n")
    # 폴백: MP3 프레임은 스스로 완결되므로 ID3 머리만 떼고 이어 붙여도 재생됩니다.
    with open(out_path, "wb") as f:
        for p in parts:
            f.write(_strip_id3(p))


def duration_of(path: str) -> float:
    try:
        r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration",
                            "-of", "default=nw=1:nk=1", path], capture_output=True, text=True)
        return float(r.stdout.strip())
    except Exception:
        return 0.0


# ---------------------------------------------------------------- 본체
def build(article_id: str, suffixes: list[str], patch: bool) -> None:
    key = api_key()
    article = fetch_article(article_id)
    paragraphs = read_text(article)
    if not paragraphs:
        raise SystemExit("읽을 본문이 없습니다: " + article_id)
    chunks = split_chunks(paragraphs)
    chars = sum(len(c) for c in chunks)
    print("[%s] %s" % (article_id, article.get("title", "")))
    print("  문단 %d개 → 요청 %d개 · %d자" % (len(paragraphs), len(chunks), chars))

    os.makedirs(AUDIO_DIR, exist_ok=True)
    patch_data: dict = {}

    for suf in suffixes:
        voice = VOICES[suf]
        parts = []
        for i, chunk in enumerate(chunks):
            parts.append(synthesize(chunk, voice["name"], key))
            sys.stdout.write("\r  %s 합성 %d/%d" % (voice["label"], i + 1, len(chunks)))
            sys.stdout.flush()
        out_name = "%s-%s.mp3" % (article_id, suf)
        out_path = os.path.join(AUDIO_DIR, out_name)
        join_mp3(parts, out_path)
        secs = duration_of(out_path)
        size = os.path.getsize(out_path)
        print("\r  %s → audio/%s (%.1f초 · %.1fKB)" % (voice["label"], out_name, secs, size / 1024.0))
        patch_data[voice["field"]] = "audio/" + out_name

    if patch:
        patch_data["audioUpdatedAt"] = int(time.time() * 1000)
        patch_article(article_id, patch_data)
        print("  Firebase 연결: " + ", ".join("%s=%s" % (k, v) for k, v in patch_data.items()
                                              if k.startswith("audio") and k != "audioUpdatedAt"))
    else:
        print("  (--no-patch) Firebase에는 연결하지 않았습니다: " + json.dumps(patch_data, ensure_ascii=False))


def main() -> None:
    ap = argparse.ArgumentParser(description="더 브릿지 본문 듣기 AI 음성(MP3) 생성")
    ap.add_argument("articles", nargs="+", help="기사 id (예: sample-tts-hl-1)")
    ap.add_argument("--only", choices=["f", "m", "both"], default="both", help="만들 목소리 (기본 both)")
    ap.add_argument("--no-patch", action="store_true", help="Firebase 기사 노드에 경로를 연결하지 않음")
    ap.add_argument("--show-text", action="store_true", help="합성할 글만 보여 주고 끝냄")
    a = ap.parse_args()

    suffixes = ["f", "m"] if a.only == "both" else [a.only]
    for article_id in a.articles:
        if a.show_text:
            art = fetch_article(article_id)
            for c in split_chunks(read_text(art)):
                print("--- %d bytes\n%s" % (len(c.encode("utf-8")), c))
            continue
        build(article_id, suffixes, patch=not a.no_patch)


if __name__ == "__main__":
    main()
