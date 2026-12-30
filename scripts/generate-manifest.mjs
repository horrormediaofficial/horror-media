#!/usr/bin/env node
/**
 * Pre-indexed manifest generator for HorrorMedia.
 * Scans posts/Image/ for (.png|.jpg|.jpeg) and posts/Description/ for (.txt),
 * pairs files sharing the same base filename, extracts metadata/excerpts,
 * and writes posts/manifest.json ordered newest-first.
 */
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const IMAGE_EXTS = new Set(['.png', '.jpg', '.jpeg']);
const IMAGE_SUBFOLDER = 'Image';
const DESCRIPTION_SUBFOLDER = 'Description';
const DEFAULT_CATEGORY = 'Reviews';

const postsDir = path.resolve(process.argv[2] || 'posts');
const imageDir = path.join(postsDir, IMAGE_SUBFOLDER);
const descriptionDir = path.join(postsDir, DESCRIPTION_SUBFOLDER);
const manifestPath = path.join(postsDir, 'manifest.json');

function formatTitleFromStem(stem) {
  return String(stem)
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

function makeExcerpt(bodyText, maxLen = 220) {
  const collapsed = String(bodyText || '').replace(/\s+/g, ' ').trim();
  if (collapsed.length <= maxLen) return collapsed;
  const sliced = collapsed.slice(0, maxLen);
  const lastSpace = sliced.lastIndexOf(' ');
  return `${(lastSpace > 80 ? sliced.slice(0, lastSpace) : sliced).trim()}…`;
}

function estimateReadTime(text) {
  const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
  const mins = Math.max(1, Math.round(words / 180));
  return `${mins} min read`;
}

function parseDescriptionFile(txtPath, fallbackTitle) {
  const raw = fs.readFileSync(txtPath, 'utf8').replace(/\r\n/g, '\n').trim();
  const meta = {
    title: fallbackTitle,
    category: DEFAULT_CATEGORY,
    date: null,
    featured: false,
    rating: null,
    tags: [],
    body: raw
  };

  if (!raw) return meta;

  const lines = raw.split('\n');
  const sepIndex = lines.findIndex((l) => l.trim() === '---');
  if (sepIndex > 0) {
    const headerLines = lines.slice(0, sepIndex).filter((l) => l.trim().length > 0);
    const headerPattern = /^(title|category|date|featured|rating|tags|author)\s*:\s*(.+)$/i;
    const allValid = headerLines.length > 0 && headerLines.every((l) => headerPattern.test(l.trim()));

    if (allValid) {
      for (const line of headerLines) {
        const match = line.trim().match(headerPattern);
        if (!match) continue;
        const key = match[1].toLowerCase();
        const val = match[2].trim();
        if (key === 'title' && val) meta.title = val;
        if (key === 'category' && val) meta.category = val;
        if (key === 'date' && val) {
          const parsed = Date.parse(val);
          if (!Number.isNaN(parsed)) meta.date = new Date(parsed).toISOString();
        }
        if (key === 'featured') meta.featured = /^(true|yes|1)$/i.test(val);
        if (key === 'rating' && val) meta.rating = val;
        if (key === 'tags' && val) {
          meta.tags = val
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean);
        }
      }
      meta.body = lines.slice(sepIndex + 1).join('\n').trim();
    }
  }

  return meta;
}

function getGitIsoDate(filePath) {
  try {
    const out = execFileSync(
      'git',
      ['log', '-1', '--format=%cI', '--', filePath],
      { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }
    ).trim();
    if (out) return out;
  } catch {
    // Untracked or outside git repo
  }
  return null;
}

function listFiles(dirPath) {
  if (!fs.existsSync(dirPath)) return [];
  return fs
    .readdirSync(dirPath, { withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) => entry.name);
}

function buildManifest() {
  fs.mkdirSync(imageDir, { recursive: true });
  fs.mkdirSync(descriptionDir, { recursive: true });

  const imagesByStem = new Map();
  for (const filename of listFiles(imageDir)) {
    const ext = path.extname(filename).toLowerCase();
    const stem = filename.slice(0, filename.length - ext.length);
    if (stem && IMAGE_EXTS.has(ext) && !imagesByStem.has(stem)) {
      imagesByStem.set(stem, filename);
    }
  }

  const textsByStem = new Map();
  for (const filename of listFiles(descriptionDir)) {
    const ext = path.extname(filename).toLowerCase();
    const stem = filename.slice(0, filename.length - ext.length);
    if (stem && ext === '.txt' && !textsByStem.has(stem)) {
      textsByStem.set(stem, filename);
    }
  }

  const posts = [];
  const warnings = [];

  for (const [stem, imgFile] of imagesByStem.entries()) {
    const txtFile = textsByStem.get(stem);
    if (!txtFile) {
      warnings.push(`Missing matching .txt in ${DESCRIPTION_SUBFOLDER}/ for "${imgFile}"`);
      continue;
    }

    const imgPath = path.join(imageDir, imgFile);
    const txtPath = path.join(descriptionDir, txtFile);
    const parsed = parseDescriptionFile(txtPath, formatTitleFromStem(stem));

    const gitDate = parsed.date ? null : getGitIsoDate(txtPath) || getGitIsoDate(imgPath);
    const mtimeDate = fs.statSync(txtPath).mtime.toISOString();
    const date = parsed.date || gitDate || mtimeDate;

    const entry = {
      slug: stem,
      image: `${IMAGE_SUBFOLDER}/${imgFile}`,
      text: `${DESCRIPTION_SUBFOLDER}/${txtFile}`,
      date,
      title: parsed.title,
      category: parsed.category,
      featured: parsed.featured,
      readTime: estimateReadTime(parsed.body),
      excerpt: makeExcerpt(parsed.body)
    };
    if (parsed.rating) entry.rating = parsed.rating;
    if (parsed.tags.length > 0) entry.tags = parsed.tags;

    posts.push(entry);
  }

  for (const [stem, txtFile] of textsByStem.entries()) {
    if (!imagesByStem.has(stem)) {
      warnings.push(`Missing matching image in ${IMAGE_SUBFOLDER}/ for "${txtFile}"`);
    }
  }

  posts.sort((a, b) => {
    const diff = Date.parse(b.date) - Date.parse(a.date);
    return diff !== 0 ? diff : a.slug.localeCompare(b.slug);
  });

  const payload = {
    generatedAt: new Date().toISOString(),
    count: posts.length,
    posts
  };

  fs.writeFileSync(manifestPath, JSON.stringify(payload, null, 2) + '\n', 'utf8');

  console.log(`Generated ${manifestPath} with ${posts.length} paired post(s).`);
  for (const warn of warnings) {
    console.warn(`Warning: ${warn}`);
  }
}

buildManifest();
