/**
 * Dynamic Post Discovery, Pre-Indexed Manifest & Lazy Hydration Loader
 *
 * Pairs images inside posts/Image/ (.png, .jpg, .jpeg) with matching
 * .txt descriptions inside posts/Description/:
 *   1. posts/manifest.json (pre-indexed metadata -> single request startup)
 *   2. GitHub Contents API (auto-detected on *.github.io or config.github)
 *   3. Local HTTP directory listing fallback
 */
(function (global) {
  'use strict';

  const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg']);
  const CACHE_TTL_MS = 5 * 60 * 1000;
  const DEFAULT_CONCURRENCY = 6;

  function splitFilename(filename) {
    const cleanName = decodeURIComponent(String(filename).split('/').pop().split('?')[0]);
    const lastDot = cleanName.lastIndexOf('.');
    if (lastDot <= 0) {
      return { stem: cleanName, ext: '', raw: cleanName };
    }
    return {
      stem: cleanName.slice(0, lastDot),
      ext: cleanName.slice(lastDot + 1).toLowerCase(),
      raw: cleanName
    };
  }

  function formatTitleFromStem(stem) {
    return String(stem)
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/\b\w/g, (ch) => ch.toUpperCase());
  }

  function encodeAssetPath(baseFolder, relativePath) {
    const segments = [
      ...String(baseFolder).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean),
      ...String(relativePath).replace(/^\/+|\/+$/g, '').split('/').filter(Boolean)
    ];
    return segments.map((seg) => encodeURIComponent(seg)).join('/');
  }

  function estimateReadTime(text) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean).length;
    const mins = Math.max(1, Math.round(words / 180));
    return `${mins} min read`;
  }

  /**
   * Bounded concurrency helper to avoid firing hundreds of simultaneous fetches.
   */
  async function runWithConcurrency(items, limit, worker) {
    const results = new Array(items.length);
    const maxWorkers = Math.max(1, Math.min(limit || DEFAULT_CONCURRENCY, items.length || 1));
    let cursor = 0;

    async function next() {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx], idx);
      }
    }

    await Promise.all(Array.from({ length: maxWorkers }, () => next()));
    return results;
  }

  /**
   * Parses a .txt file. Supports plain text as well as optional metadata headers
   * separated by a `---` line at the top of the file.
   */
  function parsePostText(rawText, fallbackTitle, defaultCategory) {
    const normalized = String(rawText || '').replace(/\r\n/g, '\n').trim();
    const metadata = {
      title: fallbackTitle,
      category: defaultCategory || 'Reviews',
      date: null,
      featured: false,
      rating: null,
      tags: []
    };

    if (!normalized) {
      return { ...metadata, description: '' };
    }

    const lines = normalized.split('\n');
    const sepIndex = lines.findIndex((line) => line.trim() === '---');

    if (sepIndex > 0) {
      const headerLines = lines.slice(0, sepIndex).filter((l) => l.trim().length > 0);
      const headerPattern = /^(title|category|date|featured|rating|tags|author)\s*:\s*(.+)$/i;
      const allValidHeaders = headerLines.length > 0 && headerLines.every((l) => headerPattern.test(l.trim()));

      if (allValidHeaders) {
        for (const line of headerLines) {
          const match = line.trim().match(headerPattern);
          if (!match) continue;
          const key = match[1].toLowerCase();
          const val = match[2].trim();
          if (key === 'title' && val) metadata.title = val;
          if (key === 'category' && val) metadata.category = val;
          if (key === 'date' && val) metadata.date = val;
          if (key === 'featured') metadata.featured = /^(true|yes|1)$/i.test(val);
          if (key === 'rating' && val) metadata.rating = val;
          if (key === 'tags' && val) {
            metadata.tags = val
              .split(',')
              .map((t) => t.trim())
              .filter(Boolean);
          }
        }
        const body = lines.slice(sepIndex + 1).join('\n').trim();
        return { ...metadata, description: body };
      }
    }

    return { ...metadata, description: normalized };
  }

  function pairSubfolderFiles(imageEntries, textEntries, imageSubfolder = 'Image', descriptionSubfolder = 'Description') {
    const imagesByStem = new Map();
    const textsByStem = new Map();

    for (const entry of imageEntries) {
      const filename = typeof entry === 'string' ? entry : entry.name;
      if (!filename || filename.startsWith('.')) continue;
      const { stem, ext, raw } = splitFilename(filename);
      if (stem && IMAGE_EXTENSIONS.has(ext) && !imagesByStem.has(stem)) {
        imagesByStem.set(stem, { raw, date: entry.date || null });
      }
    }

    for (const entry of textEntries) {
      const filename = typeof entry === 'string' ? entry : entry.name;
      if (!filename || filename.startsWith('.')) continue;
      const { stem, ext, raw } = splitFilename(filename);
      if (stem && ext === 'txt' && !textsByStem.has(stem)) {
        textsByStem.set(stem, { raw, date: entry.date || null });
      }
    }

    const paired = [];
    for (const [stem, img] of imagesByStem.entries()) {
      const txt = textsByStem.get(stem);
      if (txt) {
        paired.push({
          slug: stem,
          imageFile: `${imageSubfolder}/${img.raw}`,
          textFile: `${descriptionSubfolder}/${txt.raw}`,
          date: txt.date || img.date || null
        });
      } else {
        console.warn(`[HorrorMedia] Skipped "${stem}": missing matching .txt in ${descriptionSubfolder}/`);
      }
    }

    for (const stem of textsByStem.keys()) {
      if (!imagesByStem.has(stem)) {
        console.warn(`[HorrorMedia] Skipped "${stem}": missing matching image in ${imageSubfolder}/`);
      }
    }

    return paired;
  }

  function detectGitHubRepo(config) {
    const cfgOwner = config.github && config.github.owner ? config.github.owner.trim() : '';
    const cfgRepo = config.github && config.github.repo ? config.github.repo.trim() : '';
    const cfgBranch = config.github && config.github.branch ? config.github.branch.trim() : '';

    if (cfgOwner && cfgRepo) {
      return { owner: cfgOwner, repo: cfgRepo, branch: cfgBranch };
    }

    const host = global.location.hostname.toLowerCase();
    if (host.endsWith('.github.io')) {
      const owner = host.slice(0, -'.github.io'.length);
      const pathSegments = global.location.pathname.split('/').filter(Boolean);
      const repo = pathSegments.length > 0 ? pathSegments[0] : `${owner}.github.io`;
      return { owner, repo, branch: cfgBranch };
    }

    return null;
  }

  async function discoverFromManifest(folder) {
    const url = encodeAssetPath(folder, 'manifest.json');
    const response = await fetch(url, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Manifest HTTP ${response.status}`);
    }
    const data = await response.json();
    const list = Array.isArray(data) ? data : data.posts;
    if (!Array.isArray(list)) {
      throw new Error('Invalid manifest format');
    }

    return list
      .filter((item) => item && item.image && item.text)
      .map((item, idx) => ({
        slug: item.slug || splitFilename(item.image).stem,
        imageFile: item.image,
        textFile: item.text,
        date: item.date || null,
        title: item.title || null,
        category: item.category || null,
        featured: Boolean(item.featured),
        readTime: item.readTime || null,
        excerpt: typeof item.excerpt === 'string' ? item.excerpt : null,
        rating: item.rating || null,
        tags: Array.isArray(item.tags) ? item.tags : [],
        orderHint: idx
      }));
  }

  async function fetchGitHubDir(owner, repo, dirPath, branch) {
    const branchQuery = branch ? `?ref=${encodeURIComponent(branch)}` : '';
    const apiUrl = `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${dirPath}${branchQuery}`;
    const response = await fetch(apiUrl, {
      headers: { Accept: 'application/vnd.github.v3+json' }
    });
    if (!response.ok) {
      throw new Error(`GitHub API HTTP ${response.status} for ${dirPath}`);
    }
    const items = await response.json();
    if (!Array.isArray(items)) {
      throw new Error(`Unexpected GitHub API response for ${dirPath}`);
    }
    return items.filter((item) => item.type === 'file').map((item) => ({ name: item.name, date: null }));
  }

  async function discoverFromGitHubApi(config) {
    const repoInfo = detectGitHubRepo(config);
    if (!repoInfo) {
      throw new Error('GitHub repository could not be auto-detected');
    }

    const folder = (config.postsFolder || 'posts').replace(/^\/+|\/+$/g, '');
    const imgSub = config.imageSubfolder || 'Image';
    const descSub = config.descriptionSubfolder || 'Description';
    const cacheKey = `hm_gh_cache_v2_${repoInfo.owner}_${repoInfo.repo}_${folder}`;

    try {
      const cachedRaw = sessionStorage.getItem(cacheKey);
      if (cachedRaw) {
        const cached = JSON.parse(cachedRaw);
        if (Date.now() - cached.ts < CACHE_TTL_MS && Array.isArray(cached.pairs)) {
          return cached.pairs;
        }
      }
    } catch (_) {
      // Ignore storage errors
    }

    const [imageEntries, textEntries] = await Promise.all([
      fetchGitHubDir(repoInfo.owner, repoInfo.repo, `${folder}/${imgSub}`, repoInfo.branch),
      fetchGitHubDir(repoInfo.owner, repoInfo.repo, `${folder}/${descSub}`, repoInfo.branch)
    ]);

    const pairs = pairSubfolderFiles(imageEntries, textEntries, imgSub, descSub);

    try {
      sessionStorage.setItem(cacheKey, JSON.stringify({ ts: Date.now(), pairs }));
    } catch (_) {
      // Ignore quota errors
    }

    return pairs;
  }

  async function fetchLocalDirFilenames(dirUrl) {
    const response = await fetch(dirUrl, { cache: 'no-cache' });
    if (!response.ok) {
      throw new Error(`Directory listing HTTP ${response.status}`);
    }
    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html')) {
      throw new Error('Directory response is not HTML');
    }
    const html = await response.text();
    const doc = new DOMParser().parseFromString(html, 'text/html');
    return Array.from(doc.querySelectorAll('a[href]'))
      .map((a) => a.getAttribute('href') || '')
      .filter((href) => href && !href.startsWith('?') && !href.startsWith('../') && !href.endsWith('/'))
      .map((href) => splitFilename(href).raw);
  }

  async function discoverFromLocalDirectory(config) {
    const folder = (config.postsFolder || 'posts').replace(/^\/+|\/+$/g, '');
    const imgSub = config.imageSubfolder || 'Image';
    const descSub = config.descriptionSubfolder || 'Description';

    const [imageFiles, textFiles] = await Promise.all([
      fetchLocalDirFilenames(`${encodeAssetPath(folder, imgSub)}/`),
      fetchLocalDirFilenames(`${encodeAssetPath(folder, descSub)}/`)
    ]);

    const pairs = pairSubfolderFiles(imageFiles, textFiles, imgSub, descSub);
    if (pairs.length === 0) {
      throw new Error('No paired posts found in local Image/ and Description/ folders');
    }
    return pairs;
  }

  async function discoverPostPairs(config) {
    const mode = config.discoveryMode || 'auto';
    const errors = [];

    if (mode === 'github-api') {
      try {
        return { source: 'github-api', pairs: await discoverFromGitHubApi(config) };
      } catch (err) {
        errors.push(err.message);
      }
      try {
        return { source: 'manifest', pairs: await discoverFromManifest(config.postsFolder) };
      } catch (err) {
        errors.push(err.message);
      }
    } else if (mode === 'manifest') {
      return { source: 'manifest', pairs: await discoverFromManifest(config.postsFolder) };
    } else {
      try {
        return { source: 'manifest', pairs: await discoverFromManifest(config.postsFolder) };
      } catch (err) {
        errors.push(`manifest: ${err.message}`);
      }
      try {
        return { source: 'github-api', pairs: await discoverFromGitHubApi(config) };
      } catch (err) {
        errors.push(`github-api: ${err.message}`);
      }
      try {
        return { source: 'local-dir', pairs: await discoverFromLocalDirectory(config) };
      } catch (err) {
        errors.push(`local-dir: ${err.message}`);
      }
    }

    throw new Error(`Could not discover posts (${errors.join(' | ')})`);
  }

  function buildPostRecord(pair, idx, config) {
    const textUrl = encodeAssetPath(config.postsFolder, pair.textFile);
    const imageUrl = encodeAssetPath(config.postsFolder, pair.imageFile);
    const fallbackTitle = formatTitleFromStem(pair.slug);
    const dateVal = pair.date || null;
    const timestamp = dateVal ? Date.parse(dateVal) : NaN;
    const year = !Number.isNaN(timestamp) ? String(new Date(timestamp).getFullYear()) : null;
    const preIndexed = Boolean(pair.title && pair.excerpt !== null);

    return {
      slug: pair.slug,
      title: pair.title || fallbackTitle,
      category: pair.category || config.defaultCategory || 'Reviews',
      description: pair.excerpt || '',
      excerpt: pair.excerpt || '',
      readTime: pair.readTime || '1 min read',
      featured: Boolean(pair.featured),
      rating: pair.rating || null,
      tags: Array.isArray(pair.tags) ? pair.tags : [],
      date: dateVal,
      year,
      timestamp: Number.isNaN(timestamp) ? 0 : timestamp,
      orderIndex: typeof pair.orderHint === 'number' ? pair.orderHint : idx,
      imageUrl,
      textUrl,
      imageFile: pair.imageFile,
      textFile: pair.textFile,
      fullTextLoaded: false,
      preIndexed,
      _pendingFetch: null
    };
  }

  async function ensureFullDescription(post, config) {
    if (!post || post.fullTextLoaded) return post;
    if (post._pendingFetch) return post._pendingFetch;

    const fallbackTitle = formatTitleFromStem(post.slug);
    const defaultCategory = (config && config.defaultCategory) || 'Reviews';

    post._pendingFetch = (async () => {
      try {
        const res = await fetch(post.textUrl, { cache: 'no-cache' });
        if (res.ok) {
          const rawText = await res.text();
          const parsed = parsePostText(rawText, fallbackTitle, defaultCategory);
          post.title = parsed.title;
          post.category = parsed.category;
          post.description = parsed.description;
          post.readTime = estimateReadTime(parsed.description);
          post.featured = parsed.featured;
          post.rating = parsed.rating || post.rating;
          if (parsed.tags && parsed.tags.length > 0) post.tags = parsed.tags;
          if (parsed.date) {
            post.date = parsed.date;
            const ts = Date.parse(parsed.date);
            if (!Number.isNaN(ts)) {
              post.timestamp = ts;
              post.year = String(new Date(ts).getFullYear());
            }
          }
        }
      } catch (err) {
        console.warn(`[HorrorMedia] Failed to fetch ${post.textUrl}:`, err);
      } finally {
        post.fullTextLoaded = true;
        post._pendingFetch = null;
      }
      return post;
    })();

    return post._pendingFetch;
  }

  async function loadAllPosts(config) {
    const { source, pairs } = await discoverPostPairs(config);
    const posts = pairs.map((pair, idx) => buildPostRecord(pair, idx, config));

    // Only fetch .txt files up-front if the source lacks pre-indexed metadata
    const unindexed = posts.filter((p) => !p.preIndexed);
    if (unindexed.length > 0) {
      const initialLimit = Math.min(unindexed.length, (config.postsPerPage || 9) + 4);
      await runWithConcurrency(unindexed.slice(0, initialLimit), DEFAULT_CONCURRENCY, (p) =>
        ensureFullDescription(p, config)
      );
    }

    return { source, posts };
  }

  async function hydrateUnloadedInBackground(posts, config, onBatchDone) {
    const remaining = posts.filter((p) => !p.fullTextLoaded && !p.preIndexed);
    if (remaining.length === 0) return;

    await runWithConcurrency(remaining, DEFAULT_CONCURRENCY, async (p) => {
      await ensureFullDescription(p, config);
    });
    if (typeof onBatchDone === 'function') {
      onBatchDone();
    }
  }

  global.PostLoader = {
    loadAllPosts,
    ensureFullDescription,
    hydrateUnloadedInBackground,
    runWithConcurrency,
    parsePostText,
    pairSubfolderFiles,
    formatTitleFromStem,
    encodeAssetPath
  };
})(window);
