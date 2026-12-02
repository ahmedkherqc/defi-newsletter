'use strict';

/* Defi newsletter - front end. No framework, no build step. */

const AUTO_REFRESH_MS = 5 * 60 * 1000;
const INITIAL_VISIBLE = 9; // cards shown per section before "show more"

const I18N = {
  ar: {
    dir: 'rtl',
    langLabel: 'EN',
    tagline: 'أخبار الاختبار والتكنولوجيا والشركات الناشئة',
    searchPlaceholder: 'ابحث في كل الأخبار…',
    refresh: 'تحديث',
    retry: 'إعادة المحاولة',
    loadError: 'تعذّر تحميل الأخبار. اتأكد إن النت شغالة وجرب تاني.',
    noResults: 'مفيش نتايج للبحث ده.',
    footerNote: 'كل الأخبار من خلاصة RSS بتاعة كل مصدر. الروابط بتفتح في تاب جديد.',
    sourcesTitle: 'المصادر',
    all: 'الكل',
    egypt: 'مصر',
    world: 'العالم',
    updated: 'آخر تحديث',
    results: (n) => `${n} نتيجة`,
    readMore: 'اقرأ المزيد',
    quoteTeaser: 'جرعة تحفيز',
    quoteIdle: 'اقتباس اليوم',
    quoteHint: 'اضغط للاقتباس',
    quoteNext: 'اضغط للتالي',
    watchVideo: 'شغّل الفيديو',
    videoNote: 'ملخص اليوم',
    videoSearchTitle: 'ابحث عن ملخص أخبار اليوم',
    videoSearchNote: 'مفيش فيديو متظبط — اضغط تفتح يوتيوب',
    openYouTube: 'فتح على يوتيوب',
    archiveTitle: 'أرشيف الأيام',
    archiveHint: 'الأيام المعلّمة عندها نسخة محفوظة. اضغط على يوم تشوف عناوينه.',
    backToToday: 'رجوع لآخر الأخبار',
    archiveBanner: (d) => `أرشيف ${d} — للقراءة فقط`,
    prevMonth: 'الشهر السابق',
    nextMonth: 'الشهر التالي',
    showMore: (n) => `عرض المزيد (${n})`,
    showLess: 'عرض أقل',
    empty: 'مفيش أخبار جديدة في القسم ده دلوقتي.',
    fallbackNote:
      'تغطية البرنامج قليلة النهاردة، فمضاف معاها جولات تمويل الشركات الناشئة.',
    justNow: 'الآن',
    sections: {
      testing: 'أخبار الاختبار',
      tech: 'أخبار التكنولوجيا',
      sharktank: 'شارك تانك',
    },
    failed: (n) => `${n} مصدر مش راد`,
    allGood: 'كل المصادر شغالة',
  },
  en: {
    dir: 'ltr',
    langLabel: 'عربي',
    tagline: 'Testing, tech and startup news',
    searchPlaceholder: 'Search all news…',
    refresh: 'Refresh',
    retry: 'Try again',
    loadError: 'Could not load the news. Check your connection and try again.',
    noResults: 'Nothing matches that search.',
    footerNote: 'Every story comes from its source RSS feed. Links open in a new tab.',
    sourcesTitle: 'Sources',
    all: 'All',
    egypt: 'Egypt',
    world: 'World',
    updated: 'Updated',
    results: (n) => `${n} ${n === 1 ? 'result' : 'results'}`,
    readMore: 'Read more',
    quoteTeaser: 'A little push',
    quoteIdle: "Today's quote",
    quoteHint: 'Tap for a quote',
    quoteNext: 'Tap for the next one',
    watchVideo: 'Play the video',
    videoNote: "Today's roundup",
    videoSearchTitle: "Search YouTube for today's news",
    videoSearchNote: 'No video configured — tap to open YouTube',
    openYouTube: 'Open on YouTube',
    archiveTitle: 'Daily archive',
    archiveHint: 'Marked days have a saved snapshot. Tap a day to read its headlines.',
    backToToday: 'Back to the latest',
    archiveBanner: (d) => `Archive ${d} — read only`,
    prevMonth: 'Previous month',
    nextMonth: 'Next month',
    showMore: (n) => `Show ${n} more`,
    showLess: 'Show less',
    empty: 'No fresh items in this section right now.',
    fallbackNote: 'Show coverage is thin right now, so startup funding rounds are included.',
    justNow: 'just now',
    sections: {
      testing: 'Testing news',
      tech: 'Tech news',
      sharktank: 'Shark Tank',
    },
    failed: (n) => `${n} source${n === 1 ? '' : 's'} not responding`,
    allGood: 'All sources responding',
  },
};

/** ?lang=en (or ?lang=ar) wins, so a link can open in either language. */
function initialLang() {
  const fromUrl = new URLSearchParams(location.search).get('lang');
  if (fromUrl === 'en' || fromUrl === 'ar') {
    localStorage.setItem('defi-lang', fromUrl);
    return fromUrl;
  }
  return localStorage.getItem('defi-lang') === 'en' ? 'en' : 'ar';
}

const state = {
  lang: initialLang(),
  data: null,
  filters: { testing: 'all', tech: 'all', sharktank: 'all' },
  expanded: new Set(),
  quotes: [],
  quoteIndex: -1,
  archive: null,
  archiveData: null,
  calMonth: null,
  view: { mode: 'live', date: null },
  query: '',
  loading: false,
};

const el = {
  html: document.documentElement,
  sections: document.getElementById('sections'),
  loading: document.getElementById('loading'),
  errorBanner: document.getElementById('error-banner'),
  noResults: document.getElementById('no-results'),
  updatedAt: document.getElementById('updated-at'),
  searchSummary: document.getElementById('search-summary'),
  searchInput: document.getElementById('search-input'),
  searchClear: document.getElementById('search-clear'),
  langToggle: document.getElementById('lang-toggle'),
  refreshButton: document.getElementById('refresh-button'),
  retryButton: document.getElementById('retry-button'),
  sourcesPanel: document.getElementById('sources-panel'),
  sourcesList: document.getElementById('sources-list'),
  sourcesStatus: document.getElementById('sources-status'),
  quoteCard: document.getElementById('quote-card'),
  quoteText: document.getElementById('quote-text'),
  quoteBy: document.getElementById('quote-by'),
  quoteHint: document.getElementById('quote-hint'),
  videoFrame: document.getElementById('video-frame'),
  videoCaption: document.getElementById('video-caption'),
  videoLink: document.getElementById('video-link'),
  calMonth: document.getElementById('cal-month'),
  calWeekdays: document.getElementById('cal-weekdays'),
  calGrid: document.getElementById('cal-grid'),
  calPrev: document.getElementById('cal-prev'),
  calNext: document.getElementById('cal-next'),
  archiveBanner: document.getElementById('archive-banner'),
  archiveBannerText: document.getElementById('archive-banner-text'),
  archiveBack: document.getElementById('archive-back'),
  sectionTemplate: document.getElementById('section-template'),
  cardTemplate: document.getElementById('card-template'),
};

const t = () => I18N[state.lang];

/* ------------------------------------------------------------------ utils */

function num(value) {
  return new Intl.NumberFormat('ar-EG-u-nu-latn').format(value);
}

function relativeTime(iso, lang) {
  if (!iso) return '';
  const then = new Date(iso).getTime();
  if (Number.isNaN(then)) return '';
  const diffMin = Math.round((Date.now() - then) / 60000);

  if (diffMin < 1) return t().justNow;
  if (diffMin < 60) {
    const m = diffMin;
    if (lang === 'en') return `${m}m ago`;
    if (m === 1) return 'منذ دقيقة';
    if (m === 2) return 'منذ دقيقتين';
    return m <= 10 ? `منذ ${num(m)} دقائق` : `منذ ${num(m)} دقيقة`;
  }

  const hours = Math.round(diffMin / 60);
  if (hours < 24) {
    if (lang === 'en') return `${hours}h ago`;
    if (hours === 1) return 'منذ ساعة';
    if (hours === 2) return 'منذ ساعتين';
    return hours <= 10 ? `منذ ${num(hours)} ساعات` : `منذ ${num(hours)} ساعة`;
  }

  const days = Math.round(hours / 24);
  if (days < 30) {
    if (lang === 'en') return `${days}d ago`;
    if (days === 1) return 'منذ يوم';
    if (days === 2) return 'منذ يومين';
    return days <= 10 ? `منذ ${num(days)} أيام` : `منذ ${num(days)} يوم`;
  }

  return new Intl.DateTimeFormat(lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  }).format(new Date(iso));
}

function clockTime(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(new Date(iso));
}

function matchesQuery(item, query) {
  if (!query) return true;
  const haystack = `${item.title} ${item.summary} ${item.outlet}`.toLowerCase();
  return haystack.includes(query);
}

/* --------------------------------------------------------------- fetching */

async function load({ silent = false, force = false } = {}) {
  if (state.loading) return;
  state.loading = true;
  if (!silent && !state.data) el.loading.hidden = false;
  el.refreshButton.classList.add('spinning');

  try {
    const response = await fetch(`/api/news${force ? '?refresh=1' : ''}`, { cache: 'no-store' });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    state.data = await response.json();
    el.errorBanner.hidden = true;
  } catch (error) {
    if (!state.data) el.errorBanner.hidden = false;
    console.error('load failed', error);
  } finally {
    state.loading = false;
    el.loading.hidden = true;
    el.refreshButton.classList.remove('spinning');
    render();
  }
}

/* --------------------------------------------------------------- rendering */

function render() {
  if (!state.data) return;

  const labels = t();
  document.title = 'Defi newsletter';
  el.html.lang = state.lang;
  el.html.dir = labels.dir;
  el.langToggle.querySelector('.lang-current').textContent = labels.langLabel;
  el.searchInput.placeholder = labels.searchPlaceholder;

  applyStaticText();
  el.updatedAt.textContent = `${labels.updated} ${clockTime(state.data.generatedAt)}`;

  renderQuote();
  renderVideo();
  renderCalendar();
  renderArchiveBanner();
  renderSections();
  renderSources();
}

/* --------------------------------------------------------------- quote card */

async function loadQuotes() {
  try {
    const response = await fetch('/api/quotes');
    const data = await response.json();
    state.quotes = Array.isArray(data.quotes) ? data.quotes : [];
  } catch {
    state.quotes = [];
  }
  renderQuote();
}

function renderQuote() {
  const labels = t();
  const quote = state.quotes[state.quoteIndex];

  el.quoteCard.querySelector('.quote-eyebrow').textContent = labels.quoteTeaser;

  if (!quote) {
    el.quoteText.textContent = labels.quoteIdle;
    el.quoteBy.hidden = true;
    el.quoteBy.textContent = '';
    el.quoteHint.textContent = labels.quoteHint;
    return;
  }

  el.quoteText.textContent = quote[state.lang] || quote.ar;
  el.quoteBy.textContent = `- ${(quote.by && (quote.by[state.lang] || quote.by.ar)) || ''}`;
  el.quoteBy.hidden = false;
  el.quoteHint.textContent = labels.quoteNext;
}

el.quoteCard.addEventListener('click', () => {
  if (!state.quotes.length) return;
  state.quoteIndex = (state.quoteIndex + 1) % state.quotes.length;
  renderQuote();
});

/* --------------------------------------------------------------- video card */

function renderVideo() {
  const youtube = state.data && state.data.youtube;
  if (!youtube) return;

  const labels = t();
  const isVideo = youtube.mode === 'video' && youtube.videoId;
  const isPlaylist = youtube.mode === 'playlist' && youtube.playlistId;

  el.videoFrame.innerHTML = '';
  const facade = document.createElement('button');
  facade.type = 'button';
  facade.className = 'video-facade';
  facade.innerHTML =
    '<span class="play-badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg></span>' +
    '<span class="video-facade-title"></span><span class="video-facade-note"></span>';

  const title = facade.querySelector('.video-facade-title');
  const note = facade.querySelector('.video-facade-note');

  if (isVideo || isPlaylist) {
    title.textContent = youtube.title || labels.videoNote;
    note.textContent = labels.watchVideo;
  } else {
    title.textContent = labels.videoSearchTitle;
    note.textContent = labels.videoSearchNote;
  }

  facade.addEventListener('click', () => {
    if (!isVideo && !isPlaylist) {
      window.open(youtube.searchUrl, '_blank', 'noopener');
      return;
    }
    // The iframe is only created here, so the first paint stays light.
    const src = isVideo
      ? `https://www.youtube-nocookie.com/embed/${youtube.videoId}?autoplay=1&rel=0`
      : `https://www.youtube-nocookie.com/embed/videoseries?list=${youtube.playlistId}&autoplay=1&rel=0`;
    const iframe = document.createElement('iframe');
    iframe.src = src;
    iframe.title = youtube.title || 'YouTube';
    iframe.allow = 'accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share';
    iframe.allowFullscreen = true;
    el.videoFrame.innerHTML = '';
    el.videoFrame.appendChild(iframe);
  });

  el.videoFrame.appendChild(facade);
  el.videoCaption.textContent = youtube.title || labels.videoNote;

  if (isVideo) el.videoLink.href = `https://www.youtube.com/watch?v=${youtube.videoId}`;
  else if (isPlaylist) el.videoLink.href = `https://www.youtube.com/playlist?list=${youtube.playlistId}`;
  else el.videoLink.href = youtube.searchUrl;
}

/* ----------------------------------------------------------------- calendar */

const WEEK_START = { ar: 6, en: 0 }; // Saturday in Arabic, Sunday in English

function pad2(value) {
  return String(value).padStart(2, '0');
}

async function loadArchive() {
  try {
    const response = await fetch('/api/archive');
    state.archive = await response.json();
    if (!state.calMonth && state.archive.today) {
      const [year, month] = state.archive.today.split('-').map(Number);
      state.calMonth = { year, month: month - 1 };
    }
  } catch {
    state.archive = null;
  }
  renderCalendar();
}

function renderCalendar() {
  if (!state.archive || !state.calMonth) return;
  const labels = t();
  const start = WEEK_START[state.lang] ?? 6;
  const { year, month } = state.calMonth;
  const saved = new Set((state.archive.days || []).map((day) => day.date));

  el.calMonth.textContent = new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    month: 'long',
    year: 'numeric',
  }).format(new Date(year, month, 1));

  el.calPrev.setAttribute('aria-label', labels.prevMonth);
  el.calNext.setAttribute('aria-label', labels.nextMonth);

  const weekdayFormat = new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG' : 'en-GB', { weekday: 'short' });
  el.calWeekdays.innerHTML = '';
  for (let i = 0; i < 7; i += 1) {
    const weekday = (start + i) % 7;
    const span = document.createElement('span');
    span.textContent = weekdayFormat.format(new Date(2026, 0, 4 + weekday)); // 4 Jan 2026 is a Sunday
    el.calWeekdays.appendChild(span);
  }

  el.calGrid.innerHTML = '';
  const firstWeekday = new Date(year, month, 1).getDay();
  const offset = (firstWeekday - start + 7) % 7;
  const daysInMonth = new Date(year, month + 1, 0).getDate();

  for (let i = 0; i < offset; i += 1) {
    const blank = document.createElement('span');
    blank.className = 'cal-day is-empty';
    el.calGrid.appendChild(blank);
  }

  for (let day = 1; day <= daysInMonth; day += 1) {
    const key = `${year}-${pad2(month + 1)}-${pad2(day)}`;
    const cell = document.createElement('button');
    cell.type = 'button';
    cell.className = 'cal-day';
    cell.textContent = num(day);

    if (saved.has(key)) {
      cell.classList.add('has-archive');
      const dot = document.createElement('span');
      dot.className = 'cal-dot';
      cell.appendChild(dot);
      cell.addEventListener('click', () => openArchive(key));
      cell.title = key;
    } else {
      cell.disabled = true;
    }

    if (key === state.archive.today) cell.classList.add('is-today');
    if (state.view.mode === 'archive' && state.view.date === key) cell.classList.add('is-selected');

    el.calGrid.appendChild(cell);
  }
}

function shiftMonth(delta) {
  if (!state.calMonth) return;
  const next = new Date(state.calMonth.year, state.calMonth.month + delta, 1);
  state.calMonth = { year: next.getFullYear(), month: next.getMonth() };
  renderCalendar();
}

async function openArchive(date) {
  try {
    const response = await fetch(`/api/archive/${date}`);
    if (!response.ok) return;
    state.archiveData = await response.json();
    state.view = { mode: 'archive', date };
    render();
    const target = document.getElementById('archive-banner');
    if (target) target.scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch {
    // leave the live view untouched
  }
}

function closeArchive() {
  state.view = { mode: 'live', date: null };
  state.archiveData = null;
  render();
}

function renderArchiveBanner() {
  if (state.view.mode !== 'archive' || !state.archiveData) {
    el.archiveBanner.hidden = true;
    return;
  }
  const formatted = new Intl.DateTimeFormat(state.lang === 'ar' ? 'ar-EG-u-nu-latn' : 'en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${state.view.date}T12:00:00`));
  el.archiveBannerText.textContent = t().archiveBanner(formatted);
  el.archiveBanner.hidden = false;
}

el.calPrev.addEventListener('click', () => shiftMonth(-1));
el.calNext.addEventListener('click', () => shiftMonth(1));
el.archiveBack.addEventListener('click', closeArchive);

/** Every element marked with data-i18n follows the language toggle. */
function applyStaticText() {
  const labels = t();
  for (const node of document.querySelectorAll('[data-i18n]')) {
    const value = labels[node.dataset.i18n];
    if (typeof value === 'string') node.textContent = value;
  }
  for (const node of document.querySelectorAll('[data-i18n-placeholder]')) {
    const value = labels[node.dataset.i18nPlaceholder];
    if (typeof value === 'string') node.placeholder = value;
  }
  for (const node of document.querySelectorAll('[data-i18n-aria]')) {
    const value = labels[node.dataset.i18nAria];
    if (typeof value === 'string') node.setAttribute('aria-label', value);
  }
}

function renderSections() {
  const labels = t();
  const query = state.query.trim().toLowerCase();
  el.sections.innerHTML = '';

  let visibleTotal = 0;

  const sections =
    state.view.mode === 'archive' && state.archiveData ? state.archiveData.sections || [] : state.data.sections;

  for (const section of sections) {
    const filter = state.filters[section.id] || 'all';
    const base = section.items;
    const byRegion = filter === 'all' ? base : base.filter((item) => item.region === filter);
    const items = byRegion.filter((item) => matchesQuery(item, query));
    const counts = {
      all: base.filter((item) => matchesQuery(item, query)).length,
      eg: base.filter((item) => item.region === 'eg' && matchesQuery(item, query)).length,
      world: base.filter((item) => item.region === 'world' && matchesQuery(item, query)).length,
    };

    visibleTotal += items.length;
    if (query && items.length === 0) continue;

    const node = el.sectionTemplate.content.firstElementChild.cloneNode(true);
    const title = node.querySelector('.section-title');
    title.textContent = labels.sections[section.id] || section.id;

    const countBadge = document.createElement('span');
    countBadge.className = 'section-count';
    countBadge.textContent = num(items.length);
    title.appendChild(countBadge);

    // Region chips, one set per section.
    const chips = node.querySelector('.chips');
    const chipDefs = [
      ['all', labels.all, counts.all],
      ['eg', labels.egypt, counts.eg],
      ['world', labels.world, counts.world],
    ];
    for (const [value, label, count] of chipDefs) {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'chip';
      chip.setAttribute('aria-pressed', String(filter === value));
      chip.dataset.section = section.id;
      chip.dataset.value = value;
      chip.innerHTML = `${label}<span class="chip-count">${num(count)}</span>`;
      chip.addEventListener('click', () => {
        state.filters[section.id] = value;
        renderSections();
      });
      chips.appendChild(chip);
    }

    if (section.usedFallback) {
      const note = node.querySelector('.section-note');
      note.textContent = labels.fallbackNote;
      note.hidden = false;
    }

    const grid = node.querySelector('.grid');
    const expanded = state.expanded.has(section.id);
    const visible = expanded ? items : items.slice(0, INITIAL_VISIBLE);
    for (const item of visible) grid.appendChild(renderCard(item));

    if (items.length > INITIAL_VISIBLE) {
      const more = document.createElement('button');
      more.type = 'button';
      more.className = 'more-button';
      const hiddenCount = items.length - INITIAL_VISIBLE;
      more.textContent = expanded ? labels.showLess : labels.showMore(num(hiddenCount));
      more.addEventListener('click', () => {
        if (state.expanded.has(section.id)) state.expanded.delete(section.id);
        else state.expanded.add(section.id);
        renderSections();
      });
      node.appendChild(more);
    }

    if (!items.length) {
      const empty = node.querySelector('.section-empty');
      empty.textContent = labels.empty;
      empty.hidden = false;
    }

    el.sections.appendChild(node);
  }

  el.noResults.hidden = !(query && visibleTotal === 0);

  if (query) {
    el.searchSummary.textContent = labels.results(visibleTotal);
    el.searchSummary.hidden = false;
  } else {
    el.searchSummary.hidden = true;
  }
}

function renderCard(item) {
  const labels = t();
  const node = el.cardTemplate.content.firstElementChild.cloneNode(true);

  node.querySelector('.card-title').dir = 'auto';
  const summaryEl = node.querySelector('.card-summary');
  if (summaryEl) summaryEl.dir = 'auto';

  const sourceBadge = node.querySelector('.badge.source');
  const sourceName = item.sourceName && item.sourceName[state.lang];
  sourceBadge.textContent = sourceName || item.outlet || item.sourceId;
  sourceBadge.title = sourceBadge.textContent;

  const regionBadge = node.querySelector('.badge.region');
  const isEgypt = item.region === 'eg';
  regionBadge.textContent = isEgypt ? labels.egypt : labels.world;
  regionBadge.classList.toggle('is-eg', isEgypt);

  const link = node.querySelector('.card-title a');
  link.href = item.link;
  link.textContent = item.title;
  link.title = item.title;

  // Every card carries its own explicit link to the original article.
  const readMore = node.querySelector('.read-more');
  readMore.href = item.link;
  readMore.setAttribute('aria-label', `${labels.readMore}: ${item.title}`);
  node.querySelector('.read-more-label').textContent = labels.readMore;

  const summary = node.querySelector('.card-summary');
  if (item.summary) {
    summary.textContent = item.summary;
  } else {
    summary.remove();
  }

  node.querySelector('.time').textContent = relativeTime(item.publishedAt, state.lang);
  const outlet = node.querySelector('.outlet');
  outlet.textContent = item.outlet || '';
  outlet.title = item.outlet || '';

  return node;
}

function renderSources() {
  const labels = t();
  const sources = state.data.sources || [];
  const failed = sources.filter((source) => !source.ok);
  el.sourcesPanel.hidden = false;
  el.sourcesStatus.textContent = failed.length ? labels.failed(failed.length) : labels.allGood;
  el.sourcesList.innerHTML = '';

  for (const source of sources) {
    const li = document.createElement('li');
    const dot = document.createElement('span');
    dot.className = `dot${source.ok ? '' : source.stale ? ' stale' : ' bad'}`;
    const name = document.createElement('span');
    name.className = 'src-name';
    name.dir = 'auto';
    name.textContent = (source.name && source.name[state.lang]) || source.id;
    li.append(dot, name);
    if (!source.ok) {
      const err = document.createElement('span');
      err.className = 'src-err';
      err.textContent = source.stale ? `${source.error} (stale)` : source.error;
      li.append(err);
    }
    el.sourcesList.appendChild(li);
  }
}

/* ------------------------------------------------------------------ events */

let searchTimer = null;
el.searchInput.addEventListener('input', () => {
  clearTimeout(searchTimer);
  const value = el.searchInput.value;
  el.searchClear.hidden = !value;
  searchTimer = setTimeout(() => {
    state.query = value;
    renderSections();
  }, 120);
});

el.searchClear.addEventListener('click', () => {
  el.searchInput.value = '';
  el.searchClear.hidden = true;
  state.query = '';
  renderSections();
  el.searchInput.focus();
});

el.langToggle.addEventListener('click', () => {
  state.lang = state.lang === 'ar' ? 'en' : 'ar';
  localStorage.setItem('defi-lang', state.lang);
  render();
});

el.refreshButton.addEventListener('click', () => load({ silent: true, force: true }));
el.retryButton.addEventListener('click', () => load({ force: true }));

document.addEventListener('keydown', (event) => {
  if (event.key === '/' && document.activeElement !== el.searchInput) {
    event.preventDefault();
    el.searchInput.focus();
  }
});

/* -------------------------------------------------------------------- boot */

render();
loadQuotes();
loadArchive();
load();
setInterval(() => load({ silent: true }), AUTO_REFRESH_MS);
