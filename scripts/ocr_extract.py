import argparse
import io
import json
import re
from dataclasses import dataclass
from pathlib import Path
from typing import Any, Literal

import fitz  # PyMuPDF
import pytesseract
from PIL import Image


Difficulty = Literal[1, 2, 3]


@dataclass(frozen=True)
class Choice:
    id: str
    text: str


@dataclass(frozen=True)
class Question:
    id: str
    source: str
    page: int
    stem: str
    choices: list[Choice]
    answer_id: str | None
    difficulty: Difficulty
    tags: list[str]


def _normalize_ocr(text: str) -> str:
    # Keep this conservative; we only fix common OCR artifacts.
    text = text.replace("\r", "")
    text = re.sub(r"[ \t]+", " ", text)
    text = re.sub(r"\n[ \t]+", "\n", text)
    # If OCR collapsed newlines, create synthetic breaks before obvious question starts.
    # This reduces "3 questions merged into 1" issues.
    text = re.sub(r"(?<!\n)\s{2,}(\d{1,3})[.)]\s+", r"\n\1. ", text)
    return text


def _difficulty_from_number(n: int) -> Difficulty:
    # Heuristic: early items tend to be simpler; adjust later in the UI after you review.
    if n <= 20:
        return 1
    if n <= 60:
        return 2
    return 3


def _extract_questions_from_text(
    raw: str, *, source: str, page: int, default_tag: str
) -> list[Question]:
    raw = _normalize_ocr(raw)

    # Split into question blocks by scanning for "1." "2)" etc.
    # With scanned PDFs, OCR sometimes drops line breaks; we allow starts anywhere,
    # but require the number to NOT be part of a larger number (e.g. 12.5).
    qstart_re = re.compile(r"(?<!\d)(\d{1,3})[.)]\s+")
    starts = list(qstart_re.finditer(raw))
    blocks: list[tuple[int, str]] = []
    for idx, m in enumerate(starts):
        n = int(m.group(1))
        start = m.start()
        end = starts[idx + 1].start() if idx + 1 < len(starts) else len(raw)
        blocks.append((n, raw[start:end].strip()))
    out: list[Question] = []

    # OCR is messy here; we accept variants like:
    # "A. ...", "A) ...", "A ...", "AL ..." (A + stray char), "Fk. ..." (E with noise), "©. ..." (C)
    # We try to recover the intended A–E label.
    choice_re = re.compile(r"^\s*([A-E])(?:[\.)]|\s)\s*(.+?)\s*$", re.IGNORECASE)
    choice_noisy_prefix_re = re.compile(r"^\s*[^A-Ea-e]{0,3}([A-Ea-e])(?:[\.)]|\s)\s*(.+?)\s*$")
    embedded_choice_re = re.compile(r"(?:(?<=\s)|^)([A-E])[\.)]\s*", re.IGNORECASE)

    for n, blk in blocks:
        blk = blk.strip()
        lines = [ln.strip() for ln in blk.split("\n") if ln.strip()]
        if not lines:
            continue

        # Remove the leading "<n>." from first line if present.
        first = re.sub(r"^\d+\.\s*", "", lines[0]).strip()
        rest = [first] + lines[1:]

        stem_lines: list[str] = []
        choices_raw: list[Choice] = []
        for ln in rest:
            cm = choice_re.match(ln) or choice_noisy_prefix_re.match(ln)
            if cm:
                choices_raw.append(Choice(id=cm.group(1).upper(), text=cm.group(2)))
                continue

            # If a line has multiple embedded choices (OCR sometimes merges them),
            # split it by detecting "A)." / "B)." markers.
            hits = list(embedded_choice_re.finditer(ln))
            if len(hits) >= 2:
                for idx, h in enumerate(hits):
                    start = h.end()
                    end = hits[idx + 1].start() if idx + 1 < len(hits) else len(ln)
                    label = h.group(1).upper()
                    text = ln[start:end].strip(" -–—:\t")
                    if text:
                        choices_raw.append(Choice(id=label, text=text))
                continue

            stem_lines.append(ln)

        # De-duplicate choices by letter (prevents A/B/B).
        choices_map: dict[str, str] = {}
        for c in choices_raw:
            cid = c.id.strip().upper()
            if cid not in {"A", "B", "C", "D", "E"}:
                continue
            txt = c.text.strip()
            if not txt:
                continue
            if cid not in choices_map:
                choices_map[cid] = txt
            else:
                # If OCR split one choice across lines, append instead of duplicating.
                if txt not in choices_map[cid]:
                    choices_map[cid] = (choices_map[cid] + " " + txt).strip()

        choices = [Choice(id=k, text=v) for k, v in sorted(choices_map.items())]

        if len(choices) < 2:
            continue

        stem = " ".join(stem_lines).strip()
        qid = f"{Path(source).stem}:p{page+1}:q{n}"
        out.append(
            Question(
                id=qid,
                source=source,
                page=page + 1,
                stem=stem,
                choices=choices,
                answer_id=None,  # PDFs likely don't include answer keys; fill later if present.
                difficulty=_difficulty_from_number(n),
                tags=[default_tag],
            )
        )

    return out


def ocr_pdf(
    pdf_path: Path,
    *,
    dpi: int,
    lang: str,
    tesseract_cmd: str | None,
    max_pages: int | None,
    tag: str,
    columns: int,
) -> list[Question]:
    if tesseract_cmd:
        pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

    doc = fitz.open(pdf_path)
    page_count = doc.page_count if max_pages is None else min(doc.page_count, max_pages)
    all_qs: list[Question] = []

    for i in range(page_count):
        page = doc[i]
        pix = page.get_pixmap(dpi=dpi)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        # Many questionnaires are 2-column; OCRing the whole page interleaves columns
        # and merges multiple questions/choices. We OCR left column then right column.
        # PSM 6: Assume a single uniform block of text.
        cfg = "--oem 1 --psm 6"
        if columns == 2:
            w, h = img.size
            gutter = int(w * 0.04)
            mid = w // 2
            left = img.crop((0, 0, min(w, mid + gutter), h))
            right = img.crop((max(0, mid - gutter), 0, w, h))
            text_left = pytesseract.image_to_string(left, lang=lang, config=cfg)
            text_right = pytesseract.image_to_string(right, lang=lang, config=cfg)
            text = f"{text_left}\n\n{text_right}"
        else:
            text = pytesseract.image_to_string(img, lang=lang, config=cfg)
        all_qs.extend(
            _extract_questions_from_text(text, source=pdf_path.name, page=i, default_tag=tag)
        )

    return all_qs


def question_to_json(q: Question) -> dict[str, Any]:
    return {
        "id": q.id,
        "source": q.source,
        "page": q.page,
        "stem": q.stem,
        "choices": [{"id": c.id, "text": c.text} for c in q.choices],
        "answerId": q.answer_id,
        "difficulty": q.difficulty,
        "tags": q.tags,
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, help="Path to PDF")
    ap.add_argument("--out", required=True, help="Output JSON file")
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--lang", default="eng")
    ap.add_argument("--tesseract-cmd", default=r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    ap.add_argument("--max-pages", type=int, default=None)
    ap.add_argument("--tag", default="chapter")
    ap.add_argument("--columns", type=int, default=2, choices=[1, 2], help="OCR layout columns")
    args = ap.parse_args()

    pdf_path = Path(args.input)
    questions = ocr_pdf(
        pdf_path,
        dpi=args.dpi,
        lang=args.lang,
        tesseract_cmd=args.tesseract_cmd,
        max_pages=args.max_pages,
        tag=args.tag,
        columns=args.columns,
    )
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps([question_to_json(q) for q in questions], ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Wrote {len(questions)} questions to {out_path}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
