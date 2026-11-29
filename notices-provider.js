'use strict';
const fs = require('node:fs');
const LIMIT = 1000000;
const REFRESH = 15 * 60 * 1000;
const FEEDS = Object.freeze([
  {id: 'cbc', source: 'CBC Saskatchewan', url: 'https://www.cbc.ca/webfeed/rss/rss-canada-saskatchewan', local: true},
  {id: 'ckom', source: 'CKOM', url: 'https://www.ckom.com/feed/', local: false},
  {id: 'ckom-obit', source: 'CKOM', url: 'https://www.ckom.com/category/obituaries/feed/', local: true, force: 'obituary'},
  {id: 'global', source: 'Global News Saskatoon', url: 'https://globalnews.ca/saskatoon/feed/', local: false},
  {id: 'city', source: 'City of Saskatoon', url: 'https://www.saskatoon.ca/news-releases/feed', local: true}
]);
const HOSTS = new Set(['www.cbc.ca', 'cbc.ca', 'www.ckom.com', 'ckom.com', 'globalnews.ca', 'www.globalnews.ca', 'www.saskatoon.ca', 'saskatoon.ca']);
function decode(value) {
  return value.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => {
    const x = n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : parseInt(n, 10);
    return Number.isFinite(x) && x >= 0 && x <= 0x10ffff && !(x >= 0xd800 && x <= 0xdfff) ? String.fromCodePoint(x) : ' ';
  }).replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#039;/g, "'").replace(/&amp;/g, '&');
}
function field(xml, name) {
  const lower = xml.toLowerCase();
  const tag = '<' + name.toLowerCase();
  const at = lower.indexOf(tag);
  if (at < 0) return '';
  const open = xml.indexOf('>', at);
  const close = lower.indexOf('</' + name.toLowerCase() + '>', open + 1);
  return open < 0 || close < 0 ? '' : xml.slice(open + 1, close);
}
function clean(value, max) {
  return decode(String(value || '')).replace(/<br\s*\/?\s*>/gi, ' ').replace(/<\/p>/gi, ' ').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}
function noticeLinkAllowed(url) {
  let parsed;
  try { parsed = new URL(String(url || '')); } catch { return false; }
  return parsed.protocol === 'https:' && HOSTS.has(parsed.hostname) && !parsed.username && !parsed.password;
}
function kindOf(text) {
  if (/\bobituar|\bin memoriam\b|passed away|funeral service|celebration of life/i.test(text)) return 'obituary';
  if (/\b(killed|dies|died|death)\b/i.test(text)) return 'obituary';
  if (/\b(festival|concert|ceremony|open house|council|road report|closure|detour|event)\b/i.test(text)) return 'event';
  return 'news';
}
function selectItems(rows) {
  const seen = new Set();
  const unique = rows.filter(item => {
    if (!item || seen.has(item.link)) return false;
    seen.add(item.link);
    return true;
  }).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const take = (kind, count) => unique.filter(item => item.kind === kind).slice(0, count);
  const chosen = [...take('obituary', 8), ...take('event', 8)];
  const used = new Set(chosen.map(item => item.link));
  for (const item of unique) {
    if (chosen.length >= 24) break;
    if (used.has(item.link)) continue;
    chosen.push(item);
  }
  return chosen.sort((a, b) => (b.date || '').localeCompare(a.date || ''));
}
function parseFeed(xml, feed) {
  const text = Buffer.isBuffer(xml) ? xml.toString('utf8') : String(xml ?? '');
  if (text.length > LIMIT || !/<rss\b|<feed\b/i.test(text)) throw new Error(feed.source + ' was not a public RSS feed.');
  const rows = [];
  for (const match of text.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const raw = match[1];
    const title = clean(field(raw, 'title'), 180);
    const link = clean(field(raw, 'link'), 400);
    const summary = clean(field(raw, 'description'), 280);
    const dateRaw = clean(field(raw, 'pubDate') || field(raw, 'dc:date'), 80);
    const blob = title + ' ' + summary;
    if (!title || !noticeLinkAllowed(link)) continue;
    if (!feed.local && !/\b(saskatoon|saskatchewan|sask\.|regina|yxe)\b/i.test(blob)) continue;
    const parsed = Date.parse(dateRaw);
    rows.push({
      title,
      summary,
      link,
      source: feed.source,
      kind: feed.force || kindOf(blob),
      date: Number.isFinite(parsed) ? new Date(parsed).toISOString() : ''
    });
  }
  return rows;
}
class NoticesProvider {
  constructor({fetcher = globalThis.fetch, refreshMs = REFRESH, cacheFile = ''} = {}) {
    this.fetcher = fetcher;
    this.refreshMs = refreshMs;
    this.cacheFile = cacheFile;
    this.items = [];
    this.error = '';
    this.updated = '';
    this.fetchedAt = 0;
    this.pending = null;
    this.timer = null;
    this.loadCache();
  }
  loadCache() {
    if (!this.cacheFile) return;
    try {
      const saved = JSON.parse(fs.readFileSync(this.cacheFile, 'utf8'));
      if (!saved || !Array.isArray(saved.items)) return;
      this.items = saved.items.filter(item => item && typeof item.title === 'string' && noticeLinkAllowed(item.link)).slice(0, 24);
      this.updated = typeof saved.updated === 'string' ? saved.updated : '';
      this.fetchedAt = Number(saved.fetchedAt) || 0;
    } catch { /* a missing cache just means the first paint waits for RSS */ }
  }
  saveCache() {
    if (!this.cacheFile) return;
    fs.promises.mkdir(require('node:path').dirname(this.cacheFile), {recursive: true}).then(() => fs.promises.writeFile(this.cacheFile, JSON.stringify({updated: this.updated, fetchedAt: this.fetchedAt, items: this.items}))).catch(() => {});
  }
  start() {
    if (this.timer) return;
    this.refresh().catch(() => {});
    this.timer = setInterval(() => this.refresh().catch(() => {}), this.refreshMs);
    this.timer.unref?.();
  }
  stop() {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }
  snapshot() {
    const status = this.items.length ? (this.error ? 'stale' : 'current') : (this.pending ? 'loading' : 'unavailable');
    return {status, items: this.items, updated: this.updated, error: this.error};
  }
  touch() {
    if (!this.timer) this.start();
    else if (Date.now() - this.fetchedAt > this.refreshMs) this.refresh().catch(() => {});
    return this.snapshot();
  }
  refresh() {
    if (this.pending) return this.pending;
    this.pending = (async () => {
      const batches = await Promise.all(FEEDS.map(feed => this.pull(feed)));
      const failures = batches.filter(batch => batch.error);
      const rows = batches.flatMap(batch => batch.items);
      if (!rows.length && failures.length) {
        this.error = failures[0].error;
        return this.snapshot();
      }
      this.items = selectItems(rows);
      this.error = failures.length ? failures[0].error : '';
      this.updated = this.items[0]?.date || new Date().toISOString();
      this.fetchedAt = Date.now();
      this.saveCache();
      return this.snapshot();
    })().finally(() => { this.pending = null; });
    return this.pending;
  }
  async pull(feed) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    timer.unref?.();
    try {
      const response = await this.fetcher(feed.url, {headers: {Accept: 'application/rss+xml, application/xml;q=0.9, text/xml;q=0.8', 'User-Agent': 'Saskanuisance/1.8 (public RSS reader)'}, redirect: 'error', signal: controller.signal});
      if (!response.ok) throw new Error(feed.source + ' returned HTTP ' + response.status + '.');
      const xml = await response.text();
      return {items: parseFeed(xml, feed), error: ''};
    } catch (error) {
      return {items: [], error: error?.name === 'AbortError' ? feed.source + ' timed out.' : error?.message || feed.source + ' unavailable.'};
    } finally { clearTimeout(timer); }
  }
}
module.exports = {NoticesProvider, FEEDS, parseFeed, selectItems, noticeLinkAllowed, kindOf};
