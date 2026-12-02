'use strict';

/** Turning raw feed items into the one shape the UI and the API speak. */

const DEFAULT_MAX_AGE_DAYS = 90;
const PER_SOURCE_CAP = 5;
const SECTION_LIMIT = 40;

// Egypt in the headline or the summary means the item is Egypt news, whatever
// the outlet's home country is.
const EGYPT_PATTERNS = [
  /\begypt(?:'s|ian|ians)?\b/i,
  /\bcairo\b/i,
  /\balexandria\b/i,
  /\bgiza\b/i,
  /\bsuez\b/i,
  /\bnile\b/i,
  /\begp\b/i,
  /\bmasr\b/i,
  /مصر/,
  /القاهرة/,
  /المصري/,
  /الإسكندرية/,
  /الجيزة/,
  /بالجنيه/,
  /جنيه مصري/,
];

function mentionsEgypt(item) {
  const haystack = `${item.title} ${item.summary}`;
  return EGYPT_PATTERNS.some((pattern) => pattern.test(haystack));
}

/**
 * Keyword gates. A Google News query matches loosely, so a source can demand
 * that an item actually names the programme (requireAll: all groups must match,
 * a group is an OR) or carries a word at all (requireKeywords: OR).
 */
const ASCII_WORD = /^[a-z0-9 .&+-]+$/;

/**
 * Short keywords like "ai" or "app" must match whole words: plain substring
 * matching lets "rain", "chains" and "raise" through as AI stories.
 */
function hasWord(haystack, keyword) {
  const word = String(keyword).toLowerCase();
  if (!ASCII_WORD.test(word)) return haystack.includes(word);
  const escaped = word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(^|[^a-z0-9])${escaped}s?([^a-z0-9]|$)`, 'i').test(haystack);
}

function passesKeywords(source, item) {
  const haystack = `${item.title} ${item.summary}`.toLowerCase();

  const any = source.requireKeywords || [];
  if (any.length && !any.some((word) => hasWord(haystack, word))) return false;

  for (const group of source.requireAll || []) {
    if (!group.some((word) => hasWord(haystack, word))) return false;
  }
  return true;
}

function normalizeLink(link) {
  try {
    const url = new URL(link);
    // Strip tracking noise so the same story from two feeds collapses into one.
    const drop = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'ref', 'source'];
    drop.forEach((key) => url.searchParams.delete(key));
    const path = url.pathname.replace(/\/+$/, '');
    return `${url.hostname.replace(/^www\./, '')}${path}${url.search}`.toLowerCase();
  } catch {
    return String(link || '').trim().toLowerCase();
  }
}

function titleKey(title) {
  return String(title || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .slice(0, 90);
}

function isFresh(item, source, now) {
  if (!item.publishedAt) return true; // undated: keep, it sorts last
  const maxAgeDays = source.maxAgeDays || DEFAULT_MAX_AGE_DAYS;
  const ageMs = now - new Date(item.publishedAt).getTime();
  return ageMs <= maxAgeDays * 24 * 60 * 60 * 1000;
}

/**
 * @param {Array} results  per-source fetch results
 * @param {Object} options { now, fallbackThreshold }
 */
function buildSections(results, options = {}) {
  const now = options.now || Date.now();
  const blockedOutlets = (options.blockedOutlets || []).map((name) => String(name).toLowerCase());
  const fallbackThreshold = options.fallbackThreshold ?? 8;
  const sectionIds = ['testing', 'tech', 'sharktank'];

  const prepared = [];
  for (const result of results) {
    const source = result.source;
    for (const item of result.items) {
      if (!isFresh(item, source, now)) continue;
      // A card without a working link to the article is never rendered.
      if (!item.link || !/^https?:\/\//i.test(item.link)) continue;
      if (!passesKeywords(source, item)) continue;
      if (blockedOutlets.some((name) => String(item.outlet || '').toLowerCase().includes(name))) continue;
      const region = source.region === 'eg' || mentionsEgypt(item) ? 'eg' : 'world';
      prepared.push({
        id: `${source.id}:${normalizeLink(item.link)}`,
        title: item.title,
        link: item.link,
        summary: item.summary,
        publishedAt: item.publishedAt,
        outlet: item.outlet,
        sourceId: source.id,
        sourceName: source.name,
        section: source.section,
        group: source.group || null,
        region,
        lang: source.lang,
        fallback: Boolean(source.fallback),
        perSourceCap: source.perSourceCap || PER_SOURCE_CAP,
      });
    }
  }

  // Newest first, undated last.
  prepared.sort((a, b) => {
    const at = a.publishedAt ? new Date(a.publishedAt).getTime() : -Infinity;
    const bt = b.publishedAt ? new Date(b.publishedAt).getTime() : -Infinity;
    return bt - at;
  });

  const sections = [];
  for (const sectionId of sectionIds) {
    const inSection = prepared.filter((item) => item.section === sectionId);
    const primary = inSection.filter((item) => !item.fallback);
    const fallback = inSection.filter((item) => item.fallback);

    // Fallback sources only join in when the real ones cannot fill the section.
    const usedFallback = primary.length < fallbackThreshold;
    const pool = usedFallback ? [...primary, ...fallback] : primary;

    const seenLinks = new Set();
    const seenTitles = new Set();
    const perSource = new Map();
    const items = [];

    for (const item of pool) {
      const linkKey = normalizeLink(item.link);
      const tKey = titleKey(item.title);
      if (seenLinks.has(linkKey) || seenTitles.has(tKey)) continue;
      const count = perSource.get(item.sourceId) || 0;
      const cap = item.perSourceCap || PER_SOURCE_CAP;
      if (count >= cap) continue;

      seenLinks.add(linkKey);
      seenTitles.add(tKey);
      perSource.set(item.sourceId, count + 1);
      items.push(item);
      if (items.length >= SECTION_LIMIT) break;
    }

    sections.push({
      id: sectionId,
      items,
      usedFallback,
      counts: {
        total: items.length,
        eg: items.filter((item) => item.region === 'eg').length,
        world: items.filter((item) => item.region === 'world').length,
      },
    });
  }

  return sections;
}

module.exports = { buildSections, normalizeLink, titleKey, mentionsEgypt, DEFAULT_MAX_AGE_DAYS };
