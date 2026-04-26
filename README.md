# Reviewer (Adaptive Quiz)

An offline-first, mobile-friendly reviewer website built from your PDFs (OCR) with:

- **Dashboard**
- **Adaptive Quiz** (difficulty increases/decreases based on performance)
- **Results**
- **Progress tracking** (saved in `localStorage`)

## Run locally

```bash
npm install
npm run dev
```

## Build

```bash
npm run build
npm run preview
```

## Deploy to GitHub Pages

This project uses hash routing + `base: './'` so it works on GitHub Pages.

1) Create a new GitHub repo (example: `reviewer`)

2) In this folder:

```bash
git init
git add .
git commit -m "Initial reviewer site"
git branch -M main
git remote add origin <YOUR_REPO_GIT_URL>
git push -u origin main
```

3) Deploy:

```bash
npm run deploy
```

That publishes `dist/` to a `gh-pages` branch.

## PDFs / Question bank

- Scanned PDFs live in `reviewer-pdf/`
- OCR output JSON lives in `src/data/*.questions.json`
- To OCR a new PDF:

```bash
python scripts/ocr_extract.py --input reviewer-pdf/<file>.pdf --out src/data/<file>.questions.json --tag <tag>
```

## Note about answer keys

Your PDFs don’t include an answer key in the OCR’d text, so the quiz runs in **self-check mode**:
- pick an option
- tap **I was correct** or **I was wrong**

If you provide an answer key later, we can attach `answerId` per question for automatic grading.
