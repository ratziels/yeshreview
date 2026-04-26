import argparse
import io
import json
import re
from pathlib import Path

import fitz  # PyMuPDF
import pytesseract
from PIL import Image


def ocr_pdf_text(pdf_path: Path, *, dpi: int, lang: str, tesseract_cmd: str, max_pages: int | None):
    pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
    doc = fitz.open(pdf_path)
    page_count = doc.page_count if max_pages is None else min(doc.page_count, max_pages)
    parts: list[str] = []
    for i in range(page_count):
        pix = doc[i].get_pixmap(dpi=dpi)
        img = Image.open(io.BytesIO(pix.tobytes("png")))
        parts.append(pytesseract.image_to_string(img, lang=lang))
    return "\n".join(parts).replace("\r", "")


def parse_answers(text: str) -> dict[int, str]:
    """
    Expected patterns (OCR tolerant):
      '1. The correct answer is C.'
      '12. The correct answer is B'
    """
    out: dict[int, str] = {}
    # Normalize common OCR weirdness
    text = re.sub(r"[ \t]+", " ", text)
    # Capture: <num>. ... correct answer is <A-E>
    pat = re.compile(r"\b(\d+)\.\s+The correct answer is\s+([A-E])\b", re.IGNORECASE)
    for m in pat.finditer(text):
        out[int(m.group(1))] = m.group(2).upper()
    return out


def build_id_map(answers: dict[int, str], *, prefix: str) -> dict[str, str]:
    """
    Our question IDs include page, but answer keys are numbered globally.
    We map by question number to the earliest matching ID pattern.
    For now, assume qN exists as `...:qN` somewhere in that chapter's OCR output.
    The website merges answerId from this JSON by exact question id,
    so we'll match all `:qN` occurrences later during a normalization pass.
    """
    # Placeholder: caller will expand numbers to actual IDs using the question bank.
    return {f"{prefix}:q{n}": letter for n, letter in sorted(answers.items())}


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--input", required=True, help="Path to answers PDF")
    ap.add_argument("--out", required=True, help="Output JSON mapping file")
    ap.add_argument("--dpi", type=int, default=250)
    ap.add_argument("--lang", default="eng")
    ap.add_argument("--tesseract-cmd", default=r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    ap.add_argument("--max-pages", type=int, default=None)
    ap.add_argument("--prefix", required=True, help="Question bank prefix, e.g. Chapter3_Questionnaires")
    args = ap.parse_args()

    pdf_path = Path(args.input)
    text = ocr_pdf_text(
        pdf_path,
        dpi=args.dpi,
        lang=args.lang,
        tesseract_cmd=args.tesseract_cmd,
        max_pages=args.max_pages,
    )
    answers = parse_answers(text)
    out_path = Path(args.out)
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(build_id_map(answers, prefix=args.prefix), indent=2), encoding="utf-8")
    print(f"Extracted {len(answers)} answers from {pdf_path.name}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

