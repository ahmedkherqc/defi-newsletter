'use strict';

/**
 * Every source the app reads. This is the only file you edit to add, remove or
 * swap a source. Each URL below was checked and returned real items; feeds that
 * are dead or behind a bot wall were dropped rather than shipped.
 *
 * Fields
 *   id              stable slug, used in the API payload and error messages
 *   name            { en, ar } display name shown on each card
 *   url             RSS 2.0 or Atom feed URL (must return items, not HTML)
 *   section         'testing' | 'tech' | 'sharktank'
 *   group           optional sub-group inside a section
 *   region          default region of the outlet: 'eg' (Egypt) or 'world'
 *   lang            main language of the outlet: 'en' | 'ar'
 *   fallback        true = only used when the section is too thin without it
 *   maxAgeDays      drop items older than this (default 90)
 *   perSourceCap    most items one source may contribute to a section (default 5)
 *   hideSummary     true = the feed's description adds nothing, show the title only
 *   requireKeywords item must contain at least one of these to appear
 *   throttle        sources sharing a throttle group are fetched one at a time
 *                   with a gap, so a provider does not rate-limit us
 *
 * Region is re-checked per item afterwards: an item from a 'world' source that
 * names Egypt in its title or summary is moved to 'eg' (see lib/normalize.js).
 */

// 'show'    = Shark Tank the programme and the companies that pitched on it (default)
// 'funding' = startup funding rounds instead
// 'both'    = both, side by side
const SHARK_TANK_SCOPE = 'show';

// A section with fewer items than this pulls in its fallback sources.
const FALLBACK_THRESHOLD = 8;

// Outlets to ignore completely, whatever source they arrive through.
const BLOCKED_OUTLETS = ['goal.com'];

const allSources = [
  // ---------------------------------------------------------------- testing
  {
    id: 'testguild',
    name: { en: 'Test Guild', ar: 'تست جيلد' },
    url: 'https://testguild.com/feed/',
    section: 'testing',
    region: 'world',
    lang: 'en',
  },
  {
    id: 'google-testing-blog',
    name: { en: 'Google Testing Blog', ar: 'مدونة جوجل للاختبار' },
    url: 'https://testing.googleblog.com/feeds/posts/default?max-results=15',
    section: 'testing',
    region: 'world',
    lang: 'en',
    maxAgeDays: 365,
  },
  {
    id: 'applitools',
    name: { en: 'Applitools Blog', ar: 'مدونة أبليتولز' },
    url: 'https://applitools.com/blog/feed/',
    section: 'testing',
    region: 'world',
    lang: 'en',
    maxAgeDays: 180,
  },
  {
    id: 'browserstack',
    name: { en: 'BrowserStack Blog', ar: 'مدونة براوزرستاك' },
    url: 'https://www.browserstack.com/blog/feed/',
    section: 'testing',
    region: 'world',
    lang: 'en',
    maxAgeDays: 180,
  },
  {
    id: 'cypress-blog',
    name: { en: 'Cypress Blog', ar: 'مدونة سايبريس' },
    url: 'https://www.cypress.io/blog/rss.xml',
    section: 'testing',
    region: 'world',
    lang: 'en',
    maxAgeDays: 180,
    perSourceCap: 3,
  },
  {
    id: 'katalon-blog',
    name: { en: 'Katalon Blog', ar: 'مدونة كاتالون' },
    url: 'https://katalon.com/resources-center/blog/rss.xml',
    section: 'testing',
    region: 'world',
    lang: 'en',
    maxAgeDays: 120,
    perSourceCap: 3,
  },
  {
    id: 'devto-testing',
    name: { en: 'DEV Community (testing)', ar: 'مجتمع DEV (اختبار)' },
    url: 'https://dev.to/feed/tag/testing',
    section: 'testing',
    region: 'world',
    lang: 'en',
    perSourceCap: 3,
  },
  {
    id: 'devto-qa',
    name: { en: 'DEV Community (QA)', ar: 'مجتمع DEV (QA)' },
    url: 'https://dev.to/feed/tag/qa',
    section: 'testing',
    region: 'world',
    lang: 'en',
    perSourceCap: 2,
  },
  {
    id: 'medium-testing',
    name: { en: 'Medium (software testing)', ar: 'ميديوم (اختبار البرمجيات)' },
    url: 'https://medium.com/feed/tag/software-testing',
    section: 'testing',
    region: 'world',
    lang: 'en',
    perSourceCap: 3,
  },
  {
    id: 'lobsters-testing',
    name: { en: 'Lobsters (testing)', ar: 'لوبسترز (اختبار)' },
    url: 'https://lobste.rs/t/testing.rss',
    section: 'testing',
    region: 'world',
    lang: 'en',
    perSourceCap: 2,
  },

  // ------------------------------------------------------------------- tech
  {
    id: 'techcrunch',
    name: { en: 'TechCrunch', ar: 'تك كرانش' },
    url: 'https://techcrunch.com/feed/',
    section: 'tech',
    region: 'world',
    lang: 'en',
  },
  {
    id: 'the-verge',
    name: { en: 'The Verge', ar: 'ذا فيرج' },
    url: 'https://www.theverge.com/rss/index.xml',
    section: 'tech',
    region: 'world',
    lang: 'en',
  },
  {
    id: 'ars-technica',
    name: { en: 'Ars Technica', ar: 'آرس تكنيكا' },
    url: 'https://feeds.arstechnica.com/arstechnica/index',
    section: 'tech',
    region: 'world',
    lang: 'en',
  },
  {
    id: 'hacker-news',
    name: { en: 'Hacker News', ar: 'هاكر نيوز' },
    url: 'https://hnrss.org/frontpage',
    section: 'tech',
    region: 'world',
    lang: 'en',
    maxAgeDays: 14,
    perSourceCap: 4,
  },
  {
    id: 'gnews-egypt-tech',
    name: { en: 'Google News: Egypt tech', ar: 'جوجل نيوز: تكنولوجيا مصر' },
    url: 'https://news.google.com/rss/search?q=(Egypt+OR+Egyptian)+(technology+OR+tech+OR+startup+OR+AI+OR+fintech)+when:60d&hl=en-US&gl=US&ceid=US:en',
    section: 'tech',
    region: 'eg',
    lang: 'en',
    throttle: 'gnews',
    maxAgeDays: 45,
    hideSummary: true,
    requireAll: [
      ['egypt', 'مصر', 'cairo', 'القاهرة'],
      ['tech', 'technology', 'startup', 'ai', 'fintech', 'digital', 'software', 'internet', 'telecom', 'cyber', 'تكنولوجيا', 'رقمي', 'تطبيق', 'ذكاء'],
    ],
  },
  {
    id: 'egyptian-streets',
    name: { en: 'Egyptian Streets', ar: 'إيجيبشن ستريتس' },
    url: 'https://egyptianstreets.com/feed/',
    section: 'tech',
    region: 'eg',
    lang: 'en',
    maxAgeDays: 120,
    requireKeywords: ['tech', 'technology', 'startup', 'digital', 'software', 'ai', 'fintech', 'internet', 'telecom', 'cyber', 'data center', 'تكنولوجيا', 'رقمي', 'تطبيق', 'ذكاء اصطناعي'],
  },
  {
    id: 'daily-news-egypt',
    name: { en: 'Daily News Egypt', ar: 'ديلي نيوز إيجيبت' },
    url: 'https://www.dailynewsegypt.com/feed/',
    section: 'tech',
    region: 'eg',
    lang: 'en',
    maxAgeDays: 120,
    requireKeywords: ['tech', 'technology', 'startup', 'digital', 'software', 'ai', 'fintech', 'internet', 'telecom', 'cyber', 'data center', 'تكنولوجيا', 'رقمي', 'تطبيق', 'ذكاء اصطناعي'],
  },

  // -------------------------------------------------------------- shark tank
  // "شارك تانك" is Shark Tank Egypt: the programme and the companies that
  // pitched on it, Egypt first and then the Gulf. The funding-round sources
  // further down are fallback only, used when show coverage is too thin.
  {
    id: 'gnews-shark-tank-egypt-ar',
    name: { en: 'Google News: Shark Tank Egypt (AR)', ar: 'جوجل نيوز: شارك تانك مصر' },
    url: 'https://news.google.com/rss/search?q=%22%D8%B4%D8%A7%D8%B1%D9%83+%D8%AA%D8%A7%D9%86%D9%83%22+%D9%85%D8%B5%D8%B1+when:365d&hl=ar&gl=EG&ceid=EG:ar',
    section: 'sharktank',
    group: 'show',
    region: 'eg',
    lang: 'ar',
    throttle: 'gnews',
    maxAgeDays: 365,
    hideSummary: true,
  },
  {
    id: 'gnews-shark-tank-egypt',
    name: { en: 'Google News: Shark Tank Egypt', ar: 'جوجل نيوز: شارك تانك إيجيبت' },
    url: 'https://news.google.com/rss/search?q=%22Shark+Tank+Egypt%22+when:365d&hl=en-US&gl=US&ceid=US:en',
    section: 'sharktank',
    group: 'show',
    region: 'eg',
    lang: 'en',
    throttle: 'gnews',
    maxAgeDays: 365,
    hideSummary: true,
    requireAll: [
      ['shark tank', 'شارك تانك', 'shark', 'sharks'],
      ['egypt', 'مصر', 'cairo', 'القاهرة'],
    ],
  },
  {
    id: 'gnews-shark-tank-gulf',
    name: { en: 'Google News: Shark Tank Gulf', ar: 'جوجل نيوز: شارك تانك الخليج' },
    url: 'https://news.google.com/rss/search?q=%22Shark+Tank%22+(Saudi+OR+UAE+OR+Dubai+OR+Arabia)+when:365d&hl=en-US&gl=US&ceid=US:en',
    section: 'sharktank',
    group: 'show',
    region: 'world',
    lang: 'en',
    throttle: 'gnews',
    maxAgeDays: 365,
    hideSummary: true,
    requireAll: [
      ['shark tank', 'شارك تانك', 'shark', 'sharks'],
      ['saudi', 'uae', 'dubai', 'arabia', 'gulf', 'السعودية', 'الإمارات', 'دبي'],
    ],
  },
  {
    id: 'gnews-funding-egypt',
    name: { en: 'Google News: Egypt funding rounds', ar: 'جوجل نيوز: جولات تمويل مصر' },
    url: 'https://news.google.com/rss/search?q=Egypt+startup+(funding+OR+%22seed+round%22+OR+raises)+when:90d&hl=en-US&gl=US&ceid=US:en',
    section: 'sharktank',
    group: 'funding',
    fallback: true,
    region: 'eg',
    lang: 'en',
    throttle: 'gnews',
    maxAgeDays: 120,
    hideSummary: true,
    requireKeywords: ['funding', 'raises', 'raised', 'seed', 'series', 'investment', 'invests', 'valuation'],
  },
  {
    id: 'gnews-funding-mena',
    name: { en: 'Google News: MENA startup funding', ar: 'جوجل نيوز: تمويل الشركات الناشئة' },
    url: 'https://news.google.com/rss/search?q=MENA+startup+(funding+OR+%22seed+round%22+OR+%22Series+A%22)+when:90d&hl=en-US&gl=US&ceid=US:en',
    section: 'sharktank',
    group: 'funding',
    fallback: true,
    region: 'world',
    lang: 'en',
    throttle: 'gnews',
    maxAgeDays: 120,
    hideSummary: true,
    requireKeywords: ['funding', 'raises', 'raised', 'seed', 'series', 'investment', 'invests', 'valuation'],
  },
  {
    id: 'wamda',
    name: { en: 'Wamda', ar: 'ومضة' },
    url: 'https://www.wamda.com/feed',
    section: 'sharktank',
    group: 'funding',
    fallback: true,
    region: 'world',
    lang: 'en',
    maxAgeDays: 120,
  },
];

/** Sources to fetch: fallback ones are fetched too, then used only if needed. */
function activeSources() {
  if (SHARK_TANK_SCOPE === 'both') return allSources;
  if (SHARK_TANK_SCOPE === 'show') {
    return allSources.filter((s) => s.section !== 'sharktank' || s.group === 'show' || s.fallback);
  }
  return allSources.filter((s) => s.section !== 'sharktank' || s.group === 'funding');
}

module.exports = { allSources, activeSources, SHARK_TANK_SCOPE, FALLBACK_THRESHOLD, BLOCKED_OUTLETS };
