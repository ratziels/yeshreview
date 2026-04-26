import argparse
import io
import json
import re
from pathlib import Path

import fitz  # PyMuPDF
import pytesseract
from PIL import Image


def ocr_pdf_text(pdf_path: Path, *, dpi: int, lang: str, tesseract_cmd: str):
    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
    doc = fitz.open(pdf_path)
    parts: list[str] = []
    for i in range(doc.page_count):
        pix = doc[i].get_pixmap(dpi=dpi)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        parts.append(pytesseract.image_to_string(img, lang=lang))
    return "\n".join(parts).replace("\r", "")


def parse_answers(text: str) -> dict[int, str]:
    text = re.sub(r"[ \t]+", " ", text)
    # Support both numbered and unnumbered keys. Some PDFs omit the leading "1."
    # and repeat blocks like: "The correct answer is C."
    pat_numbered = re.compile(r"\b(\d+)\.\s+The correct answer is\s+([A-E])\b", re.IGNORECASE)
    pat_unnumbered = re.compile(r"\bThe correct answer is\s+([A-E])\b", re.IGNORECASE)
    numbered: dict[int, str] = {}
    for m in pat_numbered.finditer(text):
        numbered[int(m.group(1))] = m.group(2).upper()

    # Always collect sequential too (OCR often drops the leading "1." on some pages).
    sequential: dict[int, str] = {}
    i = 1
    for m in pat_unnumbered.finditer(text):
        sequential[i] = m.group(1).upper()
        i += 1

    # Heuristic:
    # - if we only got a handful of numbered hits but lots of sequential hits,
    #   prefer sequential (it's usually complete).
    if len(sequential) >= 10 and len(numbered) < max(5, int(len(sequential) * 0.5)):
        return sequential

    return numbered or sequential


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--questions-json", required=True, help="Path to chapterX.questions.json")
    ap.add_argument("--answers-pdf", required=True, help="Path to chapterX answers PDF")
    ap.add_argument("--out", required=True, help="Output JSON mapping (questionId -> answerId)")
    ap.add_argument("--dpi", type=int, default=300)
    ap.add_argument("--lang", default="eng")
    ap.add_argument("--tesseract-cmd", default=r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    args = ap.parse_args()

    questions_path = Path(args.questions_json)
    questions = json.loads(questions_path.read_text(encoding="utf-8"))

    text = ocr_pdf_text(Path(args.answers_pdf), dpi=args.dpi, lang=args.lang, tesseract_cmd=args.tesseract_cmd)
    answers = parse_answers(text)

    # Map by sequential order within the OCR'd question bank:
    # question #1 in the answer key corresponds to questions[0], etc.
    out: dict[str, str] = {}
    missing = 0
    for i, q in enumerate(questions, start=1):
        letter = answers.get(i)
        if not letter:
            missing += 1
            continue
        out[q["id"]] = letter

    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(out, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Attached {len(out)} answers. Missing for {missing} questions. Total questions={len(questions)}.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

