/**
 * HorrorMedia Main Application Controller
 * Supports large review catalogs with pre-indexed manifest loading,
 * lazy full-text modal hydration, numbered pagination, year/tag/category
 * filtering, overflow navigation, and related review discovery.
 */
(function () {
  'use strict';

  const MAX_TOP_NAV_CATS = 5;
  const SIDEBAR_CAT_LIMIT = 8;

  const config = window.SITE_CONFIG || {
    siteName: 'HorrorMedia',
    siteAccentWord: 'Media',
    tagline: 'Horror Movie Reviews · Ratings · Features',
    footerTagline: 'Honest horror movie reviews, cult cinema spotlights, and late-night recommendations.',
    copyrightOwner: 'HorrorMedia',
    postsFolder: 'posts',
    defaultTheme: 'dark',
    postsPerPage: 9,
    defaultCategory: 'Reviews',
    socialLinks: []
  };

  const state = {
    allPosts: [],
    filteredPosts: [],
    activeCategory: 'all',
    activeTag: 'all',
    activeYear: 'all',
    searchQuery: '',
    sortBy: 'newest',
    viewMode: 'grid',
    currentPage: 1,
    sidebarCatsExpanded: false,
    activeModalSlug: null,
    activeModalIndex: -1,
    lastFocusedEl: null,
    toastTimer: null,
    searchDebounceTimer: null
  };

  const el = {
    html: document.documentElement,
    siteTitle: document.getElementById('siteTitle'),
    siteTagline: document.getElementById('siteTagline'),
    aboutSiteName: document.getElementById('aboutSiteName'),
    aboutSiteText: document.getElementById('aboutSiteText'),
    footerBrandName: document.getElementById('footerBrandName'),
    footerDescription: document.getElementById('footerDescription'),
    footerCategoryLinks: document.getElementById('footerCategoryLinks'),
    footerCopyright: document.getElementById('footerCopyright'),
    categoryNavList: document.getElementById('categoryNavList'),
    navMoreWrap: document.getElementById('navMoreWrap'),
    navMoreBtn: document.getElementById('navMoreBtn'),
    navMoreMenu: document.getElementById('navMoreMenu'),
    mobileCategoryNavList: document.getElementById('mobileCategoryNavList'),
    mobileMenuBtn: document.getElementById('mobileMenuBtn'),
    mobileDrawer: document.getElementById('mobileDrawer'),
    mobileDrawerBackdrop: document.getElementById('mobileDrawerBackdrop'),
    closeSidePanelBtn: document.getElementById('closeSidePanelBtn'),
    sidePanelBrandName: document.getElementById('sidePanelBrandName'),
    sidePanelThemeBtn: document.getElementById('sidePanelThemeBtn'),
    mobileSearchToggleBtn: document.getElementById('mobileSearchToggleBtn'),
    mobileSearchBar: document.getElementById('mobileSearchBar'),
    mobileSearchInput: document.getElementById('mobileSearchInput'),
    mobileClearSearchBtn: document.getElementById('mobileClearSearchBtn'),
    searchInput: document.getElementById('searchInput'),
    clearSearchBtn: document.getElementById('clearSearchBtn'),
    themeToggleBtn: document.getElementById('themeToggleBtn'),
    statusBanner: document.getElementById('statusBanner'),
    heroSection: document.getElementById('heroSection'),
    heroContainer: document.getElementById('heroContainer'),
    feedHeading: document.getElementById('feedHeading'),
    activeFilterBadge: document.getElementById('activeFilterBadge'),
    catalogSummary: document.getElementById('catalogSummary'),
    viewModeGridBtn: document.getElementById('viewModeGridBtn'),
    viewModeListBtn: document.getElementById('viewModeListBtn'),
    yearFilterSelect: document.getElementById('yearFilterSelect'),
    sortSelect: document.getElementById('sortSelect'),
    postsGrid: document.getElementById('postsGrid'),
    emptyState: document.getElementById('emptyState'),
    emptyStateTitle: document.getElementById('emptyStateTitle'),
    emptyStateText: document.getElementById('emptyStateText'),
    resetFiltersBtn: document.getElementById('resetFiltersBtn'),
    paginationBar: document.getElementById('paginationBar'),
    recentSidebarList: document.getElementById('recentSidebarList'),
    sidebarTags: document.getElementById('sidebarTags'),
    toggleSidebarTagsBtn: document.getElementById('toggleSidebarTagsBtn'),
    popularTagsWidget: document.getElementById('popularTagsWidget'),
    sidebarTagCloud: document.getElementById('sidebarTagCloud'),
    sidebarSocials: document.getElementById('sidebarSocials'),
    postModal: document.getElementById('postModal'),
    modalReadProgress: document.getElementById('modalReadProgress'),
    modalBody: document.getElementById('modalBody'),
    modalFigure: document.getElementById('modalFigure'),
    modalCategory: document.getElementById('modalCategory'),
    modalRatingPill: document.getElementById('modalRatingPill'),
    modalDate: document.getElementById('modalDate'),
    modalImage: document.getElementById('modalImage'),
    modalTitle: document.getElementById('modalTitle'),
    modalDescription: document.getElementById('modalDescription'),
    modalTagsRow: document.getElementById('modalTagsRow'),
    modalRelatedSection: document.getElementById('modalRelatedSection'),
    modalRelatedHeading: document.getElementById('modalRelatedHeading'),
    modalRelatedGrid: document.getElementById('modalRelatedGrid'),
    modalPosition: document.getElementById('modalPosition'),
    closeModalBtn: document.getElementById('closeModalBtn'),
    copyPostLinkBtn: document.getElementById('copyPostLinkBtn'),
    copyLinkText: document.getElementById('copyLinkText'),
    prevPostBtn: document.getElementById('prevPostBtn'),
    nextPostBtn: document.getElementById('nextPostBtn'),
    imageLightbox: document.getElementById('imageLightbox'),
    lightboxImage: document.getElementById('lightboxImage'),
    closeLightboxBtn: document.getElementById('closeLightboxBtn'),
    toastRegion: document.getElementById('toastRegion'),
    floatingTopBtn: document.getElementById('floatingTopBtn'),
    brandLink: document.getElementById('brandLink'),
    backToTopBtn: document.getElementById('backToTopBtn')
  };

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function escapeRegex(str) {
    return String(str || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  function highlightMatch(text, query) {
    const safeText = escapeHtml(text);
    const cleanQuery = String(query || '').trim();
    if (!cleanQuery) return safeText;
    const escapedQuery = escapeHtml(cleanQuery);
    const pattern = new RegExp(`(${escapeRegex(escapedQuery)})`, 'gi');
    return safeText.replace(pattern, '<mark class="search-highlight">$1</mark>');
  }

  /**
   * Builds a compact numbered pagination sequence with ellipses for large catalogs.
   */
  function buildPageRange(current, total) {
    if (total <= 7) {
      return Array.from({ length: total }, (_, i) => i + 1);
    }
    const pages = [1];
    const left = Math.max(2, current - 1);
    const right = Math.min(total - 1, current + 1);

    if (left > 2) pages.push('...');
    for (let p = left; p <= right; p += 1) {
      pages.push(p);
    }
    if (right < total - 1) pages.push('...');
    pages.push(total);
    return pages;
  }

  window.HorrorMediaUtils = { escapeHtml, highlightMatch, buildPageRange };

  function showToast(message) {
    if (!el.toastRegion) return;
    el.toastRegion.innerHTML = `<div class="toast">${escapeHtml(message)}</div>`;
    if (state.toastTimer) clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      el.toastRegion.innerHTML = '';
    }, 2400);
  }

  function attachImageHandlers(container) {
    if (!container) return;
    container.querySelectorAll('img.img-fade').forEach((img) => {
      if (img.complete && img.naturalWidth > 0) {
        img.classList.add('loaded');
      } else {
        img.addEventListener('load', () => img.classList.add('loaded'), { once: true });
      }
      img.addEventListener(
        'error',
        () => {
          img.classList.add('loaded');
          const parent = img.parentElement;
          if (parent && !parent.classList.contains('img-fallback-state')) {
            img.style.display = 'none';
            parent.classList.add('img-fallback-state');
            if (!parent.querySelector('.img-fallback-label')) {
              const label = document.createElement('span');
              label.className = 'img-fallback-label';
              label.textContent = 'Image unavailable';
              parent.appendChild(label);
            }
          }
        },
        { once: true }
      );
    });
  }

  function formatDisplayDate(dateStr) {
    if (!dateStr) return 'Editorial';
    const parsed = new Date(dateStr);
    if (Number.isNaN(parsed.getTime())) return dateStr;
    return parsed.toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric'
    });
  }

  function applyBranding() {
    const name = config.siteName || 'HorrorMedia';
    const accentWord = config.siteAccentWord || '';
    if (accentWord && name.endsWith(accentWord)) {
      const prefix = name.slice(0, -accentWord.length);
      el.siteTitle.innerHTML = `${escapeHtml(prefix)}<span class="brand-accent">${escapeHtml(accentWord)}</span>`;
    } else {
      el.siteTitle.textContent = name;
    }

    document.title = `${name} — ${config.tagline || 'Horror Movie Reviews'}`;
    if (config.tagline) el.siteTagline.textContent = config.tagline;
    el.aboutSiteName.textContent = name;
    if (config.aboutText) el.aboutSiteText.textContent = config.aboutText;
    if (el.sidePanelBrandName) el.sidePanelBrandName.textContent = name;
    el.footerBrandName.textContent = name;
    if (config.footerTagline) el.footerDescription.textContent = config.footerTagline;

    const year = new Date().getFullYear();
    const owner = config.copyrightOwner || name;
    el.footerCopyright.textContent = `© ${year} ${owner}. All rights reserved.`;

    if (Array.isArray(config.socialLinks) && config.socialLinks.length > 0) {
      el.sidebarSocials.classList.remove('hidden');
      el.sidebarSocials.innerHTML = config.socialLinks
        .map(
          (link) =>
            `<a class="social-pill" href="${escapeHtml(link.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(link.label)}</a>`
        )
        .join('');
    } else {
      el.sidebarSocials.classList.add('hidden');
    }
  }

  function initTheme() {
    const saved = localStorage.getItem('hm_theme');
    const theme = saved === 'light' || saved === 'dark' ? saved : config.defaultTheme || 'dark';
    el.html.setAttribute('data-theme', theme);
  }

  function toggleTheme() {
    const current = el.html.getAttribute('data-theme') === 'light' ? 'light' : 'dark';
    const next = current === 'dark' ? 'light' : 'dark';
    el.html.setAttribute('data-theme', next);
    localStorage.setItem('hm_theme', next);
    showToast(`${next === 'dark' ? 'Dark' : 'Light'} mode enabled`);
  }

  function applyViewMode(mode, persist = true) {
    const nextMode = mode === 'list' ? 'list' : 'grid';
    state.viewMode = nextMode;
    el.postsGrid.classList.toggle('list-view', nextMode === 'list');
    if (el.viewModeGridBtn && el.viewModeListBtn) {
      el.viewModeGridBtn.classList.toggle('active', nextMode === 'grid');
      el.viewModeListBtn.classList.toggle('active', nextMode === 'list');
      el.viewModeGridBtn.setAttribute('aria-pressed', String(nextMode === 'grid'));
      el.viewModeListBtn.setAttribute('aria-pressed', String(nextMode === 'list'));
    }
    if (persist) {
      localStorage.setItem('hm_view_mode', nextMode);
    }
  }

  function initViewMode() {
    const saved = localStorage.getItem('hm_view_mode');
    applyViewMode(saved === 'list' ? 'list' : 'grid', false);
  }

  function sortPosts(posts, sortBy) {
    const copy = [...posts];
    copy.sort((a, b) => {
      if (sortBy === 'newest') {
        if (b.timestamp !== a.timestamp) return b.timestamp - a.timestamp;
        return a.orderIndex - b.orderIndex;
      }
      if (sortBy === 'oldest') {
        if (a.timestamp !== b.timestamp) return a.timestamp - b.timestamp;
        return b.orderIndex - a.orderIndex;
      }
      if (sortBy === 'title-asc') {
        return a.title.localeCompare(b.title);
      }
      if (sortBy === 'title-desc') {
        return b.title.localeCompare(a.title);
      }
      return 0;
    });
    return copy;
  }

  function getCategories(posts) {
    const counts = new Map();
    for (const post of posts) {
      const cat = post.category || config.defaultCategory || 'Reviews';
      counts.set(cat, (counts.get(cat) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }

  function getPopularTags(posts) {
    const counts = new Map();
    for (const post of posts) {
      if (!Array.isArray(post.tags)) continue;
      for (const tag of post.tags) {
        counts.set(tag, (counts.get(tag) || 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }

  function populateYearFilter(posts) {
    if (!el.yearFilterSelect) return;
    const years = Array.from(
      new Set(posts.map((p) => p.year).filter(Boolean))
    ).sort((a, b) => b.localeCompare(a));

    if (years.length <= 1) {
      el.yearFilterSelect.classList.add('hidden');
      return;
    }

    el.yearFilterSelect.classList.remove('hidden');
    el.yearFilterSelect.innerHTML = [
      '<option value="all">All Years</option>',
      ...years.map((yr) => `<option value="${escapeHtml(yr)}">${escapeHtml(yr)}</option>`)
    ].join('');
    el.yearFilterSelect.value = state.activeYear;
  }

  function renderCategoryNav() {
    const categories = getCategories(state.allPosts);
    const items = [
      { key: 'all', label: 'All Reviews', count: state.allPosts.length },
      ...categories.map(([name, count]) => ({ key: name, label: name, count }))
    ];

    const primaryItems = items.slice(0, MAX_TOP_NAV_CATS + 1);
    const overflowItems = items.slice(MAX_TOP_NAV_CATS + 1);

    el.categoryNavList.innerHTML = primaryItems
      .map(
        (item) => `
        <li>
          <button
            class="nav-pill ${state.activeCategory === item.key ? 'active' : ''}"
            data-category="${escapeHtml(item.key)}"
            type="button"
          >${escapeHtml(item.label)}</button>
        </li>`
      )
      .join('');

    if (el.navMoreWrap && el.navMoreMenu) {
      if (overflowItems.length > 0) {
        el.navMoreWrap.classList.remove('hidden');
        const hasActiveOverflow = overflowItems.some((item) => item.key === state.activeCategory);
        el.navMoreBtn.classList.toggle('active', hasActiveOverflow);
        el.navMoreMenu.innerHTML = overflowItems
          .map(
            (item) => `
            <li role="none">
              <button
                class="nav-more-item ${state.activeCategory === item.key ? 'active' : ''}"
                data-category="${escapeHtml(item.key)}"
                role="menuitem"
                type="button"
              >
                <span>${escapeHtml(item.label)}</span>
                <span>${item.count}</span>
              </button>
            </li>`
          )
          .join('');
      } else {
        el.navMoreWrap.classList.add('hidden');
      }
    }

    el.mobileCategoryNavList.innerHTML = items
      .map(
        (item) => `
        <li>
          <button
            class="side-panel-item ${state.activeCategory === item.key ? 'active' : ''}"
            data-category="${escapeHtml(item.key)}"
            type="button"
          >
            <span>${escapeHtml(item.label)}</span>
            <span class="side-panel-count">${item.count}</span>
          </button>
        </li>`
      )
      .join('');

    const visibleSidebarItems = state.sidebarCatsExpanded ? items : items.slice(0, SIDEBAR_CAT_LIMIT + 1);
    el.sidebarTags.innerHTML = visibleSidebarItems
      .map(
        (item) => `
        <button
          class="tag-chip ${state.activeCategory === item.key ? 'active' : ''}"
          data-category="${escapeHtml(item.key)}"
          type="button"
        >${escapeHtml(item.label)} (${item.count})</button>`
      )
      .join('');

    if (el.toggleSidebarTagsBtn) {
      if (items.length > SIDEBAR_CAT_LIMIT + 1) {
        el.toggleSidebarTagsBtn.classList.remove('hidden');
        el.toggleSidebarTagsBtn.textContent = state.sidebarCatsExpanded
          ? 'Show fewer categories'
          : `Show all ${items.length - 1} categories`;
      } else {
        el.toggleSidebarTagsBtn.classList.add('hidden');
      }
    }

    // Popular tags widget
    const tags = getPopularTags(state.allPosts).slice(0, 14);
    if (el.popularTagsWidget && el.sidebarTagCloud) {
      if (tags.length > 0) {
        el.popularTagsWidget.classList.remove('hidden');
        el.sidebarTagCloud.innerHTML = tags
          .map(
            ([tag, count]) => `
            <button
              class="tag-chip ${state.activeTag === tag ? 'active' : ''}"
              data-tag="${escapeHtml(tag)}"
              type="button"
            >#${escapeHtml(tag)} (${count})</button>`
          )
          .join('');
      } else {
        el.popularTagsWidget.classList.add('hidden');
      }
    }

    el.footerCategoryLinks.innerHTML = items
      .slice(0, 6)
      .map(
        (item) => `
        <button
          class="footer-link"
          data-category="${escapeHtml(item.key)}"
          type="button"
        >${escapeHtml(item.label)}</button>`
      )
      .join('');
  }

  function renderSidebarRecent() {
    const newest = sortPosts(state.allPosts, 'newest').slice(0, 5);
    el.recentSidebarList.innerHTML = newest
      .map(
        (post, idx) => `
        <li class="recent-item" data-slug="${escapeHtml(post.slug)}" tabindex="0" role="button">
          <span class="recent-rank">0${idx + 1}</span>
          <div>
            <p class="recent-title">${escapeHtml(post.title)}</p>
            <span class="recent-date">${escapeHtml(formatDisplayDate(post.date))} · ${escapeHtml(post.category)}</span>
          </div>
        </li>`
      )
      .join('');
  }

  function renderHeroSection() {
    const showHero =
      state.activeCategory === 'all' &&
      state.activeTag === 'all' &&
      state.activeYear === 'all' &&
      !state.searchQuery.trim() &&
      state.currentPage === 1 &&
      state.allPosts.length > 0;

    if (!showHero) {
      el.heroSection.classList.add('hidden');
      return;
    }

    el.heroSection.classList.remove('hidden');
    const ordered = sortPosts(state.allPosts, 'newest');
    const featuredIdx = ordered.findIndex((p) => p.featured);
    const heroPost = featuredIdx >= 0 ? ordered[featuredIdx] : ordered[0];
    const highlights = ordered.filter((p) => p.slug !== heroPost.slug).slice(0, 3);

    const ratingBadgeHtml = heroPost.rating
      ? `<span class="rating-badge">&#9733; ${escapeHtml(heroPost.rating)}</span>`
      : '';

    const spotlightHtml = `
      <article class="hero-spotlight" data-slug="${escapeHtml(heroPost.slug)}" tabindex="0" role="button" aria-label="Open featured review: ${escapeHtml(heroPost.title)}">
        <div class="hero-media">
          <img class="img-fade" src="${escapeHtml(heroPost.imageUrl)}" alt="${escapeHtml(heroPost.title)}" loading="eager" />
          <div class="hero-media-overlay"></div>
          <div class="hero-badge-row">
            <span class="featured-pill">Featured</span>
            <span class="category-badge">${escapeHtml(heroPost.category)}</span>
            ${ratingBadgeHtml}
          </div>
        </div>
        <div class="hero-body">
          <h2 class="hero-title">${escapeHtml(heroPost.title)}</h2>
          <p class="hero-excerpt">${escapeHtml(heroPost.description || 'Click to read the full review.')}</p>
          <div class="hero-footer-meta">
            <span>${escapeHtml(formatDisplayDate(heroPost.date))} · ${escapeHtml(heroPost.readTime)}</span>
            <span class="read-more-inline">Read Review &rarr;</span>
          </div>
        </div>
      </article>`;

    const highlightsHtml =
      highlights.length > 0
        ? `<div class="hero-highlights-wrap">
            <div class="highlights-col-header">
              <span class="highlights-col-dot" aria-hidden="true"></span>
              <span>Latest Highlights</span>
            </div>
            <div class="hero-highlights">
              ${highlights
                .map(
                  (post) => `
                <article class="highlight-card" data-slug="${escapeHtml(post.slug)}" tabindex="0" role="button" aria-label="Open review: ${escapeHtml(post.title)}">
                  <div class="highlight-thumb">
                    <img class="img-fade" src="${escapeHtml(post.imageUrl)}" alt="${escapeHtml(post.title)}" loading="lazy" />
                  </div>
                  <div class="highlight-info">
                    <span class="highlight-cat">${escapeHtml(post.category)}${post.rating ? ` · ★ ${escapeHtml(post.rating)}` : ''}</span>
                    <h3 class="highlight-title">${escapeHtml(post.title)}</h3>
                    <span class="highlight-meta">${escapeHtml(formatDisplayDate(post.date))} · ${escapeHtml(post.readTime)}</span>
                  </div>
                </article>`
                )
                .join('')}
            </div>
          </div>`
        : '';

    el.heroContainer.innerHTML = spotlightHtml + highlightsHtml;
    el.heroContainer.style.gridTemplateColumns = highlights.length === 0 ? '1fr' : '';
    attachImageHandlers(el.heroContainer);
  }

  function renderPagination(totalItems, pageSize) {
    if (!el.paginationBar) return;
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalPages <= 1) {
      el.paginationBar.classList.add('hidden');
      el.paginationBar.innerHTML = '';
      return;
    }

    el.paginationBar.classList.remove('hidden');
    const pages = buildPageRange(state.currentPage, totalPages);

    const prevBtn = `<button class="page-btn" type="button" data-page="${state.currentPage - 1}" ${state.currentPage <= 1 ? 'disabled' : ''} aria-label="Previous page">&larr; Prev</button>`;
    const nextBtn = `<button class="page-btn" type="button" data-page="${state.currentPage + 1}" ${state.currentPage >= totalPages ? 'disabled' : ''} aria-label="Next page">Next &rarr;</button>`;

    const pageButtons = pages
      .map((item) => {
        if (item === '...') {
          return '<span class="page-ellipsis" aria-hidden="true">&hellip;</span>';
        }
        return `<button class="page-btn ${item === state.currentPage ? 'active' : ''}" type="button" data-page="${item}" aria-label="Page ${item}" ${item === state.currentPage ? 'aria-current="page"' : ''}>${item}</button>`;
      })
      .join('');

    el.paginationBar.innerHTML = prevBtn + pageButtons + nextBtn;
  }

  function syncUrlBrowseState() {
    if (!window.location.hash.startsWith('#post=')) {
      const params = new URLSearchParams();
      if (state.activeCategory !== 'all') params.set('cat', state.activeCategory);
      if (state.activeTag !== 'all') params.set('tag', state.activeTag);
      if (state.activeYear !== 'all') params.set('year', state.activeYear);
      if (state.currentPage > 1) params.set('page', String(state.currentPage));
      const encoded = params.toString();
      const targetHash = encoded ? `#${encoded}` : '';
      if (window.location.hash !== targetHash) {
        history.replaceState(null, '', targetHash || window.location.pathname + window.location.search);
      }
    }
  }

  function applyFiltersAndRender(updateHash = true) {
    const query = state.searchQuery.trim().toLowerCase();
    const pageSize = config.postsPerPage || 9;

    let matches = state.allPosts.filter((post) => {
      if (state.activeCategory !== 'all' && post.category !== state.activeCategory) return false;
      if (state.activeYear !== 'all' && post.year !== state.activeYear) return false;
      if (state.activeTag !== 'all') {
        const hasTag = Array.isArray(post.tags) && post.tags.includes(state.activeTag);
        if (!hasTag) return false;
      }
      if (!query) return true;
      const tagText = Array.isArray(post.tags) ? post.tags.join(' ').toLowerCase() : '';
      return (
        post.title.toLowerCase().includes(query) ||
        post.description.toLowerCase().includes(query) ||
        post.category.toLowerCase().includes(query) ||
        tagText.includes(query)
      );
    });

    matches = sortPosts(matches, state.sortBy);
    state.filteredPosts = matches;

    const totalPages = Math.max(1, Math.ceil(matches.length / pageSize));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;

    if (query) {
      el.feedHeading.textContent = 'Search Results';
    } else if (state.activeTag !== 'all') {
      el.feedHeading.textContent = `#${state.activeTag}`;
    } else if (state.activeCategory !== 'all') {
      el.feedHeading.textContent = state.activeCategory;
    } else {
      el.feedHeading.textContent = 'Latest Reviews';
    }

    const hasActiveFilter =
      Boolean(query) ||
      state.activeCategory !== 'all' ||
      state.activeTag !== 'all' ||
      state.activeYear !== 'all';

    if (hasActiveFilter) {
      el.activeFilterBadge.innerHTML = `${matches.length} ${matches.length === 1 ? 'review' : 'reviews'} · Clear &times;`;
      el.activeFilterBadge.classList.remove('hidden');
    } else {
      el.activeFilterBadge.classList.add('hidden');
    }

    renderHeroSection();
    renderCategoryNav();
    if (updateHash) syncUrlBrowseState();

    if (matches.length === 0) {
      el.postsGrid.innerHTML = '';
      el.emptyState.classList.remove('hidden');
      el.catalogSummary.classList.add('hidden');
      renderPagination(0, pageSize);

      if (state.allPosts.length === 0) {
        el.emptyStateTitle.textContent = 'No reviews published yet';
        el.emptyStateText.textContent = 'New horror movie reviews and film spotlights are coming soon.';
        el.resetFiltersBtn.classList.add('hidden');
      } else {
        el.emptyStateTitle.textContent = 'No matching reviews found';
        el.emptyStateText.textContent = 'Try clearing your search or selecting another filter.';
        el.resetFiltersBtn.classList.remove('hidden');
      }
      return;
    }

    el.emptyState.classList.add('hidden');
    const startIdx = (state.currentPage - 1) * pageSize;
    const endIdx = Math.min(startIdx + pageSize, matches.length);
    const slice = matches.slice(startIdx, endIdx);

    if (el.catalogSummary) {
      if (matches.length > pageSize || hasActiveFilter) {
        el.catalogSummary.textContent = `Showing ${startIdx + 1}–${endIdx} of ${matches.length} ${matches.length === 1 ? 'review' : 'reviews'}`;
        el.catalogSummary.classList.remove('hidden');
      } else {
        el.catalogSummary.classList.add('hidden');
      }
    }

    el.postsGrid.innerHTML = slice
      .map(
        (post) => `
        <article class="post-card" data-slug="${escapeHtml(post.slug)}" tabindex="0" role="button" aria-label="Open review: ${escapeHtml(post.title)}">
          <div class="card-media">
            <img class="img-fade" src="${escapeHtml(post.imageUrl)}" alt="${escapeHtml(post.title)}" loading="lazy" />
            <span class="category-badge">${escapeHtml(post.category)}</span>
            ${post.rating ? `<span class="rating-badge">&#9733; ${escapeHtml(post.rating)}</span>` : ''}
          </div>
          <div class="card-body">
            <h2 class="card-title">${highlightMatch(post.title, state.searchQuery)}</h2>
            <p class="card-excerpt">${highlightMatch(post.description || 'Click to read the full review.', state.searchQuery)}</p>
            <div class="card-footer">
              <span>${escapeHtml(formatDisplayDate(post.date))} · ${escapeHtml(post.readTime)}</span>
              <span class="read-more-inline">Read &rarr;</span>
            </div>
          </div>
        </article>`
      )
      .join('');

    attachImageHandlers(el.postsGrid);
    renderPagination(matches.length, pageSize);
  }

  function renderModalParagraphs(text) {
    const clean = String(text || '').trim();
    if (!clean) {
      return '<p>No description available for this review.</p>';
    }
    return clean
      .split(/\n{2,}/)
      .map((para) => `<p>${escapeHtml(para).replace(/\n/g, '<br />')}</p>`)
      .join('');
  }

  function renderModalTagsAndRelated(post) {
    if (el.modalTagsRow) {
      if (Array.isArray(post.tags) && post.tags.length > 0) {
        el.modalTagsRow.classList.remove('hidden');
        el.modalTagsRow.innerHTML = post.tags
          .map(
            (tag) =>
              `<button class="tag-pill-inline" type="button" data-modal-tag="${escapeHtml(tag)}">#${escapeHtml(tag)}</button>`
          )
          .join('');
      } else {
        el.modalTagsRow.classList.add('hidden');
        el.modalTagsRow.innerHTML = '';
      }
    }

    if (el.modalRelatedSection && el.modalRelatedGrid) {
      const sameCategory = state.allPosts.filter(
        (p) => p.slug !== post.slug && p.category === post.category
      );
      const others = state.allPosts.filter(
        (p) => p.slug !== post.slug && p.category !== post.category
      );
      const related = [...sameCategory, ...others].slice(0, 3);

      if (related.length > 0) {
        el.modalRelatedSection.classList.remove('hidden');
        el.modalRelatedHeading.textContent =
          sameCategory.length > 0 ? `More in ${post.category}` : 'More Horror Reviews';
        el.modalRelatedGrid.innerHTML = related
          .map(
            (rel) => `
            <article class="related-card" data-slug="${escapeHtml(rel.slug)}" tabindex="0" role="button">
              <img src="${escapeHtml(rel.imageUrl)}" alt="${escapeHtml(rel.title)}" loading="lazy" />
              <div class="related-card-body">
                <h4 class="related-card-title">${escapeHtml(rel.title)}</h4>
              </div>
            </article>`
          )
          .join('');
      } else {
        el.modalRelatedSection.classList.add('hidden');
        el.modalRelatedGrid.innerHTML = '';
      }
    }
  }

  async function openPostModal(slug, pushHash = true) {
    const list = state.filteredPosts.length > 0 ? state.filteredPosts : state.allPosts;
    let index = list.findIndex((p) => p.slug === slug);
    let activeList = list;

    if (index === -1) {
      index = state.allPosts.findIndex((p) => p.slug === slug);
      activeList = state.allPosts;
    }
    if (index === -1) return;

    const post = activeList[index];
    state.activeModalSlug = post.slug;
    state.activeModalIndex = index;
    state.lastFocusedEl = document.activeElement;

    el.modalCategory.textContent = post.category;
    if (el.modalRatingPill) {
      if (post.rating) {
        el.modalRatingPill.textContent = `★ ${post.rating}`;
        el.modalRatingPill.classList.remove('hidden');
      } else {
        el.modalRatingPill.classList.add('hidden');
      }
    }
    el.modalDate.textContent = `${formatDisplayDate(post.date)} · ${post.readTime}`;
    el.modalImage.src = post.imageUrl;
    el.modalImage.alt = post.title;
    el.modalTitle.textContent = post.title;

    if (post.fullTextLoaded) {
      el.modalDescription.innerHTML = renderModalParagraphs(post.description);
    } else {
      el.modalDescription.innerHTML = `${renderModalParagraphs(post.description)}<p class="modal-desc-loading">Loading full review…</p>`;
    }

    renderModalTagsAndRelated(post);
    el.modalPosition.textContent = `${index + 1} / ${activeList.length}`;
    el.prevPostBtn.disabled = index <= 0;
    el.nextPostBtn.disabled = index >= activeList.length - 1;
    el.copyLinkText.textContent = 'Share';

    el.postModal.classList.remove('hidden');
    document.body.classList.add('modal-open');
    if (el.modalBody) el.modalBody.scrollTop = 0;
    if (el.modalReadProgress) el.modalReadProgress.style.width = '0%';
    el.closeModalBtn.focus();

    if (pushHash) {
      const targetHash = `#post=${encodeURIComponent(post.slug)}`;
      if (window.location.hash !== targetHash) {
        history.pushState({ post: post.slug }, '', targetHash);
      }
    }

    // Lazily hydrate full .txt content when opening modal
    if (!post.fullTextLoaded && window.PostLoader && window.PostLoader.ensureFullDescription) {
      await window.PostLoader.ensureFullDescription(post, config);
      if (state.activeModalSlug === post.slug && !el.postModal.classList.contains('hidden')) {
        el.modalTitle.textContent = post.title;
        el.modalCategory.textContent = post.category;
        el.modalDate.textContent = `${formatDisplayDate(post.date)} · ${post.readTime}`;
        if (el.modalRatingPill && post.rating) {
          el.modalRatingPill.textContent = `★ ${post.rating}`;
          el.modalRatingPill.classList.remove('hidden');
        }
        el.modalDescription.innerHTML = renderModalParagraphs(post.description);
        renderModalTagsAndRelated(post);
      }
    }
  }

  function closePostModal(updateHash = true) {
    if (el.postModal.classList.contains('hidden')) return;
    el.postModal.classList.add('hidden');
    document.body.classList.remove('modal-open');
    state.activeModalIndex = -1;
    state.activeModalSlug = null;

    if (updateHash && window.location.hash.startsWith('#post=')) {
      syncUrlBrowseState();
    }

    if (state.lastFocusedEl && typeof state.lastFocusedEl.focus === 'function') {
      state.lastFocusedEl.focus();
    }
  }

  function stepModal(delta) {
    const list = state.filteredPosts.length > 0 ? state.filteredPosts : state.allPosts;
    const nextIdx = state.activeModalIndex + delta;
    if (nextIdx >= 0 && nextIdx < list.length) {
      openPostModal(list[nextIdx].slug, true);
    }
  }

  function parseUrlHashState() {
    const hash = window.location.hash;
    if (hash.startsWith('#post=')) {
      const slug = decodeURIComponent(hash.slice('#post='.length));
      if (slug) {
        openPostModal(slug, false);
        return;
      }
    } else {
      closePostModal(false);
    }

    if (hash.startsWith('#') && !hash.startsWith('#post=') && hash.length > 1) {
      const params = new URLSearchParams(hash.slice(1));
      const cat = params.get('cat');
      const tag = params.get('tag');
      const year = params.get('year');
      const page = parseInt(params.get('page') || '1', 10);
      if (cat) state.activeCategory = cat;
      if (tag) state.activeTag = tag;
      if (year) state.activeYear = year;
      if (!Number.isNaN(page) && page >= 1) state.currentPage = page;
    }
  }

  function resetAllFilters() {
    state.activeCategory = 'all';
    state.activeTag = 'all';
    state.activeYear = 'all';
    state.currentPage = 1;
    if (el.yearFilterSelect) el.yearFilterSelect.value = 'all';
    state.searchQuery = '';
    if (el.searchInput) el.searchInput.value = '';
    if (el.mobileSearchInput) el.mobileSearchInput.value = '';
    el.clearSearchBtn.classList.add('hidden');
    if (el.mobileClearSearchBtn) el.mobileClearSearchBtn.classList.add('hidden');
    applyFiltersAndRender();
  }

  function bindEvents() {
    el.themeToggleBtn.addEventListener('click', toggleTheme);

    const syncSearchValue = (value, immediate = false) => {
      if (el.searchInput.value !== value) el.searchInput.value = value;
      if (el.mobileSearchInput && el.mobileSearchInput.value !== value) {
        el.mobileSearchInput.value = value;
      }
      el.clearSearchBtn.classList.toggle('hidden', !value);
      if (el.mobileClearSearchBtn) {
        el.mobileClearSearchBtn.classList.toggle('hidden', !value);
      }

      if (state.searchDebounceTimer) clearTimeout(state.searchDebounceTimer);
      const apply = () => {
        state.searchQuery = value;
        state.currentPage = 1;
        applyFiltersAndRender();
      };

      if (immediate) {
        apply();
      } else {
        state.searchDebounceTimer = setTimeout(apply, 150);
      }
    };

    const closeMoreMenu = () => {
      if (el.navMoreMenu && !el.navMoreMenu.classList.contains('hidden')) {
        el.navMoreMenu.classList.add('hidden');
        el.navMoreBtn.setAttribute('aria-expanded', 'false');
      }
    };

    if (el.navMoreBtn && el.navMoreMenu) {
      el.navMoreBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        const isHidden = el.navMoreMenu.classList.toggle('hidden');
        el.navMoreBtn.setAttribute('aria-expanded', String(!isHidden));
      });
      document.addEventListener('click', (e) => {
        if (!el.navMoreWrap.contains(e.target)) {
          closeMoreMenu();
        }
      });
    }

    const openSidePanel = () => {
      el.mobileDrawer.classList.add('open');
      el.mobileDrawer.setAttribute('aria-hidden', 'false');
      el.mobileDrawerBackdrop.classList.remove('hidden');
      document.body.classList.add('drawer-open');
      el.mobileMenuBtn.setAttribute('aria-expanded', 'true');
      if (el.mobileSearchBar && !el.mobileSearchBar.classList.contains('hidden')) {
        el.mobileSearchBar.classList.add('hidden');
        el.mobileSearchToggleBtn.setAttribute('aria-expanded', 'false');
      }
      if (el.closeSidePanelBtn) el.closeSidePanelBtn.focus();
    };

    const closeSidePanel = () => {
      if (!el.mobileDrawer.classList.contains('open')) return;
      el.mobileDrawer.classList.remove('open');
      el.mobileDrawer.setAttribute('aria-hidden', 'true');
      el.mobileDrawerBackdrop.classList.add('hidden');
      document.body.classList.remove('drawer-open');
      el.mobileMenuBtn.setAttribute('aria-expanded', 'false');
    };

    el.mobileMenuBtn.addEventListener('click', () => {
      if (el.mobileDrawer.classList.contains('open')) {
        closeSidePanel();
      } else {
        openSidePanel();
      }
    });

    if (el.closeSidePanelBtn) el.closeSidePanelBtn.addEventListener('click', closeSidePanel);
    if (el.mobileDrawerBackdrop) el.mobileDrawerBackdrop.addEventListener('click', closeSidePanel);
    if (el.sidePanelThemeBtn) el.sidePanelThemeBtn.addEventListener('click', toggleTheme);

    let drawerTouchX = 0;
    el.mobileDrawer.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length === 1) drawerTouchX = e.touches[0].clientX;
      },
      { passive: true }
    );
    el.mobileDrawer.addEventListener(
      'touchend',
      (e) => {
        if (e.changedTouches.length === 1 && e.changedTouches[0].clientX - drawerTouchX < -50) {
          closeSidePanel();
        }
      },
      { passive: true }
    );

    if (el.mobileSearchToggleBtn && el.mobileSearchBar) {
      el.mobileSearchToggleBtn.addEventListener('click', () => {
        const isHidden = el.mobileSearchBar.classList.toggle('hidden');
        el.mobileSearchToggleBtn.setAttribute('aria-expanded', String(!isHidden));
        if (!isHidden) {
          closeSidePanel();
          el.mobileSearchInput.focus();
        }
      });
    }

    const handleCategoryClick = (e) => {
      const btn = e.target.closest('[data-category]');
      if (!btn) return;
      state.activeCategory = btn.getAttribute('data-category') || 'all';
      state.currentPage = 1;
      closeMoreMenu();
      closeSidePanel();
      applyFiltersAndRender();
      if (e.currentTarget === el.footerCategoryLinks) {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      }
    };

    el.categoryNavList.addEventListener('click', handleCategoryClick);
    if (el.navMoreMenu) el.navMoreMenu.addEventListener('click', handleCategoryClick);
    el.mobileCategoryNavList.addEventListener('click', handleCategoryClick);
    el.sidebarTags.addEventListener('click', handleCategoryClick);
    el.footerCategoryLinks.addEventListener('click', handleCategoryClick);

    if (el.sidebarTagCloud) {
      el.sidebarTagCloud.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-tag]');
        if (!btn) return;
        const clickedTag = btn.getAttribute('data-tag');
        state.activeTag = state.activeTag === clickedTag ? 'all' : clickedTag;
        state.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    if (el.toggleSidebarTagsBtn) {
      el.toggleSidebarTagsBtn.addEventListener('click', () => {
        state.sidebarCatsExpanded = !state.sidebarCatsExpanded;
        renderCategoryNav();
      });
    }

    if (el.yearFilterSelect) {
      el.yearFilterSelect.addEventListener('change', (e) => {
        state.activeYear = e.target.value || 'all';
        state.currentPage = 1;
        applyFiltersAndRender();
      });
    }

    el.searchInput.addEventListener('input', (e) => syncSearchValue(e.target.value, false));
    if (el.mobileSearchInput) {
      el.mobileSearchInput.addEventListener('input', (e) => syncSearchValue(e.target.value, false));
    }

    el.clearSearchBtn.addEventListener('click', () => {
      syncSearchValue('', true);
      el.searchInput.focus();
    });

    if (el.mobileClearSearchBtn) {
      el.mobileClearSearchBtn.addEventListener('click', () => {
        syncSearchValue('', true);
        el.mobileSearchInput.focus();
      });
    }

    if (el.viewModeGridBtn && el.viewModeListBtn) {
      el.viewModeGridBtn.addEventListener('click', () => applyViewMode('grid', true));
      el.viewModeListBtn.addEventListener('click', () => applyViewMode('list', true));
    }

    if (el.activeFilterBadge) {
      el.activeFilterBadge.addEventListener('click', resetAllFilters);
    }

    el.sortSelect.addEventListener('change', (e) => {
      state.sortBy = e.target.value;
      state.currentPage = 1;
      applyFiltersAndRender();
    });

    el.resetFiltersBtn.addEventListener('click', resetAllFilters);

    if (el.paginationBar) {
      el.paginationBar.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-page]');
        if (!btn || btn.disabled) return;
        const targetPage = parseInt(btn.getAttribute('data-page'), 10);
        if (Number.isNaN(targetPage) || targetPage === state.currentPage) return;
        state.currentPage = targetPage;
        applyFiltersAndRender();
        el.feedHeading.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }

    el.brandLink.addEventListener('click', (e) => {
      e.preventDefault();
      resetAllFilters();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    el.backToTopBtn.addEventListener('click', (e) => {
      e.preventDefault();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });

    if (el.floatingTopBtn) {
      el.floatingTopBtn.addEventListener('click', () => {
        window.scrollTo({ top: 0, behavior: 'smooth' });
      });
      window.addEventListener(
        'scroll',
        () => {
          el.floatingTopBtn.classList.toggle('hidden', window.scrollY < 420);
        },
        { passive: true }
      );
    }

    const handlePostActivate = (e) => {
      const card = e.target.closest('[data-slug]');
      if (!card) return;
      if (e.type === 'keydown' && e.key !== 'Enter' && e.key !== ' ') return;
      if (e.type === 'keydown') e.preventDefault();
      openPostModal(card.getAttribute('data-slug'));
    };

    [el.heroContainer, el.postsGrid, el.recentSidebarList, el.modalRelatedGrid].forEach((container) => {
      if (!container) return;
      container.addEventListener('click', handlePostActivate);
      container.addEventListener('keydown', handlePostActivate);
    });

    if (el.modalTagsRow) {
      el.modalTagsRow.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-modal-tag]');
        if (!btn) return;
        state.activeTag = btn.getAttribute('data-modal-tag') || 'all';
        state.currentPage = 1;
        closePostModal(false);
        applyFiltersAndRender();
      });
    }

    el.closeModalBtn.addEventListener('click', () => closePostModal(true));
    el.postModal.addEventListener('click', (e) => {
      if (e.target === el.postModal) closePostModal(true);
    });

    if (el.modalBody && el.modalReadProgress) {
      el.modalBody.addEventListener(
        'scroll',
        () => {
          const maxScroll = el.modalBody.scrollHeight - el.modalBody.clientHeight;
          const pct = maxScroll > 0 ? Math.min(100, Math.round((el.modalBody.scrollTop / maxScroll) * 100)) : 100;
          el.modalReadProgress.style.width = `${pct}%`;
        },
        { passive: true }
      );
    }

    const openImageLightbox = () => {
      if (!el.imageLightbox || !el.lightboxImage || !el.modalImage.src) return;
      el.lightboxImage.src = el.modalImage.src;
      el.lightboxImage.alt = el.modalImage.alt || '';
      el.imageLightbox.classList.remove('hidden');
      if (el.closeLightboxBtn) el.closeLightboxBtn.focus();
    };

    const closeImageLightbox = () => {
      if (!el.imageLightbox || el.imageLightbox.classList.contains('hidden')) return;
      el.imageLightbox.classList.add('hidden');
      if (el.closeModalBtn) el.closeModalBtn.focus();
    };

    if (el.modalFigure) el.modalFigure.addEventListener('click', openImageLightbox);
    if (el.imageLightbox) el.imageLightbox.addEventListener('click', closeImageLightbox);
    if (el.closeLightboxBtn) {
      el.closeLightboxBtn.addEventListener('click', (e) => {
        e.stopPropagation();
        closeImageLightbox();
      });
    }

    el.prevPostBtn.addEventListener('click', () => stepModal(-1));
    el.nextPostBtn.addEventListener('click', () => stepModal(1));

    el.copyPostLinkBtn.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(window.location.href);
        el.copyLinkText.textContent = 'Copied!';
        showToast('Link copied to clipboard');
        setTimeout(() => {
          el.copyLinkText.textContent = 'Share';
        }, 1800);
      } catch (_) {
        el.copyLinkText.textContent = 'Link Ready';
        showToast('Share URL is ready in your address bar');
      }
    });

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeMoreMenu();

      if (el.imageLightbox && !el.imageLightbox.classList.contains('hidden')) {
        if (e.key === 'Escape') closeImageLightbox();
        return;
      }
      if (e.key === 'Escape' && el.mobileDrawer.classList.contains('open')) {
        closeSidePanel();
        return;
      }
      if (!el.postModal.classList.contains('hidden')) {
        if (e.key === 'Escape') closePostModal(true);
        if (e.key === 'ArrowLeft') stepModal(-1);
        if (e.key === 'ArrowRight') stepModal(1);
        return;
      }
      if (
        e.key === '/' &&
        !e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        document.activeElement &&
        !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)
      ) {
        e.preventDefault();
        if (window.innerWidth <= 640 && el.mobileSearchToggleBtn && el.mobileSearchBar) {
          el.mobileSearchBar.classList.remove('hidden');
          el.mobileSearchToggleBtn.setAttribute('aria-expanded', 'true');
          if (el.mobileSearchInput) el.mobileSearchInput.focus();
        } else if (el.searchInput) {
          el.searchInput.focus();
        }
      }
    });

    let touchStartX = 0;
    let touchStartY = 0;
    el.postModal.addEventListener(
      'touchstart',
      (e) => {
        if (e.touches.length !== 1) return;
        touchStartX = e.touches[0].clientX;
        touchStartY = e.touches[0].clientY;
      },
      { passive: true }
    );
    el.postModal.addEventListener(
      'touchend',
      (e) => {
        if (el.postModal.classList.contains('hidden') || e.changedTouches.length !== 1) return;
        const dx = e.changedTouches[0].clientX - touchStartX;
        const dy = e.changedTouches[0].clientY - touchStartY;
        if (Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.4) {
          stepModal(dx < 0 ? 1 : -1);
        }
      },
      { passive: true }
    );

    window.addEventListener('hashchange', () => {
      parseUrlHashState();
      applyFiltersAndRender(false);
    });
  }

  async function init() {
    initTheme();
    initViewMode();
    applyBranding();
    bindEvents();

    try {
      const { source, posts } = await window.PostLoader.loadAllPosts(config);
      state.allPosts = posts;

      populateYearFilter(posts);
      renderSidebarRecent();
      parseUrlHashState();
      if (el.yearFilterSelect && state.activeYear !== 'all') {
        el.yearFilterSelect.value = state.activeYear;
      }
      applyFiltersAndRender(false);

      if (source !== 'manifest' && window.PostLoader.hydrateUnloadedInBackground) {
        window.PostLoader.hydrateUnloadedInBackground(posts, config, () => {
          populateYearFilter(posts);
          renderSidebarRecent();
          applyFiltersAndRender(false);
        });
      }
    } catch (err) {
      console.error('[HorrorMedia] Initialization error:', err);
      el.heroSection.classList.add('hidden');
      el.postsGrid.innerHTML = '';
      el.statusBanner.textContent = 'Unable to load reviews right now. Please refresh the page in a moment.';
      el.statusBanner.classList.remove('hidden');
    }
  }

  if (el.postsGrid) {
    init();
  }
})();
