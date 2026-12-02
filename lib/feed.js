'use strict';

/**
 * Fetching and parsing RSS 2.0 / Atom with no dependencies.
 * The parser is deliberately forgiving: feeds in the wild carry stray entities,
 * unescaped ampersands and mixed date formats, and one broken item must never
 * take the whole source down.
 */

const DEFAULT_TIMEOUT_MS = 12000;
const USER_AGENT =
  'Mozilla/5.0 (compatible; NewsDesk/1.0; +local) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120 Safari/537.36';

const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  hellip: '…',
  mdash: '—',
  ndash: '–',
  lsquo: '‘',
  rsquo: '’',
  ldquo: '“',
  rdquo: '”',
  laquo: '«',
  raquo: '»',
  copy: '©',
  reg: '®',
  trade: '™',
  middot: '·',
  bull: '•',
  eacute: 'é',
};

function decodeEntities(input) {
  if (!input) return '';
  return String(input).replace(/&(#x?[0-9a-fA-F]+|[a-zA-Z][a-zA-Z0-9]*);/g, (match, body) => {
    if (body[0] === '#') {
      const isHex = body[1] === 'x' || body[1] === 'X';
      const code = parseInt(isHex ? body.slice(2) : body.slice(1), isHex ? 16 : 10);
      if (!Number.isFinite(code) || code <= 0 || code > 0x10ffff) return match;
      try {
        return String.fromCodePoint(code);
      } catch {
        return match;
      }
    }
    const named = NAMED_ENTITIES[body.toLowerCase()];
    return named === undefined ? match : named;
  });
}

function stripCdata(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1');
}

function stripHtml(value) {
  if (!value) return '';
  let out = stripCdata(String(value));

  // Feeds escape markup in layers: strip, decode, strip again, so &lt;p&gt;
  // never survives as a literal tag on the page.
  for (let pass = 0; pass < 3; pass += 1) {
    out = out.replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, ' ');
    out = out.replace(/<br\s*\/?>/gi, ' ');
    out = out.replace(/<\/(p|div|li|h[1-6])>/gi, ' ');
    out = out.replace(/<[^>]+>/g, ' ');
    out = decodeEntities(out);
  }
  return out.replace(/\s+/g, ' ').trim();
}

/** Hacker News puts "Article URL: ... Points: 42 # Comments: 12" in the summary. */
function hackerNewsSummary(raw) {
  const text = stripHtml(raw);
  const points = text.match(/Points:\s*(\d+)/i);
  const comments = text.match(/#\s*Comments:\s*(\d+)/i);
  if (!points && !comments) return '';
  const parts = [];
  if (points) parts.push(`${points[1]} points`);
  if (comments) parts.push(`${comments[1]} comments`);
  return parts.join(' · ');
}

/** Reads the inner text of the first matching tag inside a block. */
function tagText(block, names) {
  for (const name of names) {
    const escaped = name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`<${escaped}(?:\\s[^>]*)?>([\\s\\S]*?)</${escaped}>`, 'i');
    const match = block.match(re);
    if (match && match[1] && match[1].trim()) return stripCdata(match[1]).trim();
  }
  return '';
}

/** Atom links live in attributes, RSS links in the tag body. */
function extractLink(block) {
  const atomAlternate = block.match(
    /<link\b[^>]*\brel=["']alternate["'][^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i
  );
  if (atomAlternate) return decodeEntities(atomAlternate[1]).trim();

  const atomHref = block.match(/<link\b[^>]*\bhref=["']([^"']+)["'][^>]*\/?>/i);
  const rssLink = tagText(block, ['link']);

  if (rssLink && /^https?:\/\//i.test(rssLink)) return decodeEntities(rssLink).trim();
  if (atomHref) return decodeEntities(atomHref[1]).trim();
  if (rssLink) return decodeEntities(rssLink).trim();
  return '';
}

function extractDate(block) {
  const raw = tagText(block, ['pubDate', 'published', 'updated', 'dc:date', 'date', 'created']);
  if (!raw) return null;
  const cleaned = decodeEntities(raw).trim();
  const parsed = new Date(cleaned);
  if (!Number.isNaN(parsed.getTime())) return parsed.toISOString();
  // Fallback for "2026-12-01 09:00:00" style stamps, which some feeds emit.
  const withT = cleaned.replace(' ', 'T');
  const second = new Date(withT);
  return Number.isNaN(second.getTime()) ? null : second.toISOString();
}

function extractSourceName(block) {
  const match = block.match(/<source\b[^>]*>([\s\S]*?)<\/source>/i);
  if (!match) return '';
  return stripHtml(match[1]);
}

/** Google News titles arrive as "Headline - Outlet"; the outlet is shown separately. */
function cleanTitle(rawTitle, outlet) {
  let title = stripHtml(rawTitle);
  if (outlet) {
    const suffix = ` - ${outlet}`;
    if (title.endsWith(suffix)) title = title.slice(0, -suffix.length).trim();
    const enDashSuffix = ` – ${outlet}`;
    if (title.endsWith(enDashSuffix)) title = title.slice(0, -enDashSuffix.length).trim();
  }
  return title;
}

function parseFeed(xml, source) {
  const items = [];
  const blocks = [
    ...(xml.match(/<item\b[^>]*>[\s\S]*?<\/item>/gi) || []),
    ...(xml.match(/<entry\b[^>]*>[\s\S]*?<\/entry>/gi) || []),
  ];

  for (const block of blocks) {
    const outlet = extractSourceName(block);
    const title = cleanTitle(tagText(block, ['title']), outlet);
    const link = extractLink(block);
    if (!title || !link) continue;

    const summaryRaw =
      tagText(block, ['description', 'summary', 'content:encoded', 'content']) ||
      tagText(block, ['media:description']);
    let summary = source.id === 'hacker-news' ? hackerNewsSummary(summaryRaw) : stripHtml(summaryRaw);
    if (source.hideSummary) summary = '';
    // A summary that only repeats the headline adds nothing.
    if (summary && title && summary.slice(0, 40).toLowerCase() === title.slice(0, 40).toLowerCase()) {
      summary = '';
    }
    if (summary.length < 20) summary = ''; // "Comments" and other filler
    if (summary.length > 320) {
      const cut = summary.slice(0, 320);
      const lastSpace = cut.lastIndexOf(' ');
      summary = `${(lastSpace > 200 ? cut.slice(0, lastSpace) : cut).trim()}…`;
    }

    items.push({
      title,
      link,
      summary,
      publishedAt: extractDate(block),
      outlet: outlet || (source.name && source.name.en) || source.id,
      sourceId: source.id,
      sourceName: source.name,
      section: source.section,
      group: source.group || null,
      region: source.region,
      lang: source.lang,
      feedTitle: stripHtml(tagText(xml, ['title'])).slice(0, 120),
    });
  }

  return items;
}

async function fetchFeed(source, options = {}) {
  const timeoutMs = options.timeoutMs || DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(source.url, {
      signal: controller.signal,
      redirect: 'follow',
      headers: {
        'user-agent': USER_AGENT,
        accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8',
        'accept-language': 'en,ar;q=0.8',
      },
    });
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const xml = await response.text();
    if (!/<(item|entry)\b/i.test(xml)) {
      throw new Error('response is not a feed (no items)');
    }
    const items = parseFeed(xml, source);
    if (!items.length) throw new Error('feed returned no readable items');
    return { source, items, ok: true };
  } catch (error) {
    const message =
      error && error.name === 'AbortError'
        ? `timed out after ${Math.round(timeoutMs / 1000)}s`
        : (error && error.message) || 'unknown error';
    return { source, items: [], ok: false, error: message };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = { fetchFeed, parseFeed, stripHtml, decodeEntities, cleanTitle };
