# HorrorMedia

A responsive, editorial-style publication inspired by [coveredgeekly.com](https://coveredgeekly.com/), designed for **GitHub Pages**.

Upload matching images into `posts/Image/` and `.txt` descriptions into `posts/Description/` using the same base filename, and the site pairs and displays them dynamically.

---

## Folder Structure

```text
posts/
├── Image/          # .png, .jpg, or .jpeg photos
├── Description/    # matching .txt descriptions
└── manifest.json   # auto-updated on push via GitHub Actions
```

---

## How to Add New Posts

1. Prepare an image (`.png`, `.jpg`, or `.jpeg`) and a `.txt` description with the **exact same base filename**:
   - `posts/Image/scream-7-breakdown.jpg`
   - `posts/Description/scream-7-breakdown.txt`
2. Upload both files to their respective subfolders on GitHub (or via `git push`).
3. Wait ~15 seconds for the **Update Posts Manifest** GitHub Action to refresh `posts/manifest.json`.

### Plain Text vs Optional Metadata Headers

A plain `.txt` file works with zero special formatting—its title is generated from the filename (`scream-7-breakdown` → `Scream 7 Breakdown`).

To customize the title, category pill, date, rating, tags, or pin a post to the Hero Spotlight, optionally add header lines before `---`:

```text
Title: Scream 7 — Spoiler-Free Review
Category: Reviews
Date: 2026-12-15
Featured: true
Rating: 4/5
Tags: Slasher, Sequel
---
Write your full multi-paragraph review here.
```

---

## Deploying to GitHub Pages

1. Push this repository to GitHub.
2. Go to **Settings → Pages** and select **Deploy from a branch** (`main`, `/ (root)`).
3. Go to **Settings → Actions → General → Workflow permissions** and enable **Read and write permissions** so the manifest workflow can automatically update `posts/manifest.json` on uploads.

---

## Local Development

Generate `posts/manifest.json` locally (Node.js 18+):

```bash
node scripts/generate-manifest.mjs
```

Preview locally:

```bash
python -m http.server 8080
```

Then open `http://localhost:8080`.
