/** The viewer's time zone (from the browser), e.g. "America/Los_Angeles". */
export function viewerTimeZone() {
  try { return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'; } catch { return 'UTC'; }
}

/** Friendly time zone name, e.g. "Pacific Time" (falls back to the zone ID). */
export function timeZoneName(timeZone, when = new Date()) {
  for (const style of ['longGeneric', 'long']) {
    try {
      const part = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: style })
        .formatToParts(when).find(item => item.type === 'timeZoneName');
      if (part?.value) return part.value;
    } catch {}
  }
  return timeZone;
}

/** Report dates are the viewer's own local days ("today" is today where they are). */
export function dateRange(days, now = new Date(), timeZone = 'UTC') {
  if (![1, 7, 30].includes(days)) throw new Error('Choose a supported date range.');
  const end = new Intl.DateTimeFormat('en-CA', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const start = new Date(end + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start_date: start.toISOString().slice(0, 10), end_date: end };
}

export function validateReport(data, request, environment = 'test') {
  if (!['test', 'production'].includes(environment) || !data || data.environment !== environment ||
      data.timezone !== (request.timezone ?? 'UTC') ||
      data.start_date !== request.start_date || data.end_date !== request.end_date ||
      data.platform !== request.platform || !Array.isArray(data.rows) ||
      data.rows.length > 200 || typeof data.fetched_at !== 'string' ||
      Number.isNaN(Date.parse(data.fetched_at))) throw new Error('Unreadable report.');
  // Older deployed responses can omit scope during the backend-first rollout.
  const scope = data.scope === undefined && environment === 'test' ? { type: 'all' } : data.scope;
  if (!scope || !['all', 'sponsor'].includes(scope.type) ||
      (scope.type === 'sponsor' && (typeof scope.name !== 'string' ||
       !scope.name.trim() || scope.name.length > 160))) throw new Error('Unreadable report scope.');
  const headingScope = scope.type === 'sponsor' ? { type: 'sponsor', name: scope.name.trim() } : { type: 'all' };
  const seen = new Set();
  const rows = data.rows.map(row => {
    for (const key of ['campaign_id', 'creative_id', 'campaign_name', 'creative_name']) {
      if (typeof row[key] !== 'string' || !row[key].trim()) throw new Error('Unreadable report.');
    }
    if (!['ios', 'android'].includes(row.platform) ||
        (request.platform !== 'all' && row.platform !== request.platform)) throw new Error('Unreadable report.');
    const key = JSON.stringify([row.campaign_id, row.creative_id, row.platform]);
    if (seen.has(key)) throw new Error('Repeated summary in report.');
    seen.add(key);
    // Safety-information taps and video starts are newer; older reports leave them out (counted as 0).
    const safetyClicks = row.safety_clicks ?? 0;
    const videoStarts = row.video_starts ?? 0;
    for (const value of [row.displays, row.clicks, row.continues, safetyClicks, videoStarts]) {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error('Unreadable report.');
    }
    return { campaign_id: row.campaign_id, creative_id: row.creative_id,
      campaign_name: row.campaign_name, creative_name: row.creative_name,
      platform: row.platform, displays: row.displays, clicks: row.clicks, continues: row.continues,
      safety_clicks: safetyClicks, video_starts: videoStarts };
  });
  // Breakdowns come back only when the request asks for them (campaign, creative and exam filters).
  if (!('campaign' in request)) return { ...data, rows, scope: headingScope };
  const filters = data.filters;
  if (!filters || BREAKDOWN_FILTERS.some(key => filters[key] !== request[key])) throw new Error('Unreadable report.');
  return { ...data, rows, scope: headingScope,
    breakdowns: validateBreakdowns(data.breakdowns, request, headingScope.type === 'sponsor') };
}

// ── Breakdowns: exam, module, day, hour, weekday, and delivered vs. booked share ──
const BREAKDOWN_FILTERS = ['campaign', 'creative', 'exam'];
const COUNT_KEYS = ['displays', 'clicks', 'continues', 'safety_clicks'];
// Newer count: older reports leave it out, so it's optional (treated as 0)
const OPTIONAL_COUNT_KEYS = ['video_starts'];
export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Campaign, creative and exam filters to send with a report request. */
export function breakdownRequest(creative = 'all', campaign = 'all', exam = 'all') {
  if (creative !== 'all') {
    // A creative option holds [campaign ID, creative ID] (see creativeKey).
    const [campaignId, creativeId] = JSON.parse(creative);
    return { campaign: campaignId, creative: creativeId, exam };
  }
  return { campaign, creative: 'all', exam };
}

const isText = value => typeof value === 'string' && value.trim() !== '' && value.length <= 200;
const isCount = value => value === null || (Number.isSafeInteger(value) && value >= 0);
const isRate = (value, max = 100) => value === null ||
  (typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= max);

function counts(row) {
  if (!row || typeof row !== 'object') throw new Error('Unreadable breakdown.');
  for (const key of COUNT_KEYS) if (!isCount(row[key])) throw new Error('Unreadable breakdown.');
  for (const key of OPTIONAL_COUNT_KEYS) if (key in row && !isCount(row[key])) throw new Error('Unreadable breakdown.');
  // A click is counted when it happens, so near midnight (or the top of an hour) a click can land in
  // the next period from its display; rates can then briefly pass 100%.
  if (!isRate(row.click_rate, 10000) || !isRate(row.continue_rate, 10000) || !Array.isArray(row.hidden) ||
      !row.hidden.every(key => COUNT_KEYS.includes(key) || OPTIONAL_COUNT_KEYS.includes(key))) throw new Error('Unreadable breakdown.');
  return { displays: row.displays, clicks: row.clicks, continues: row.continues,
    safety_clicks: row.safety_clicks, video_starts: 'video_starts' in row ? row.video_starts : 0,
    click_rate: row.click_rate, continue_rate: row.continue_rate,
    hidden: [...row.hidden] };
}

function list(value, maximum) {
  if (!Array.isArray(value) || value.length > maximum) throw new Error('Unreadable breakdown.');
  return value;
}

export function validateBreakdowns(data, request, isSponsor) {
  if (!data || typeof data !== 'object' || !Number.isSafeInteger(data.min_shown) || data.min_shown < 1)
    throw new Error('Unreadable breakdown.');
  const days = [];
  for (let day = new Date(request.start_date + 'T00:00:00Z');
       day <= new Date(request.end_date + 'T00:00:00Z'); day.setUTCDate(day.getUTCDate() + 1)) {
    days.push(day.toISOString().slice(0, 10));
  }
  const byDay = list(data.by_day, 31).map((row, index) => {
    if (row.date !== days[index]) throw new Error('Unreadable breakdown.');
    return { date: row.date, ...counts(row) };
  });
  if (byDay.length !== days.length) throw new Error('Unreadable breakdown.');
  const byHour = list(data.by_hour, 24).map((row, index) => {
    if (row.hour !== index) throw new Error('Unreadable breakdown.');
    return { hour: row.hour, ...counts(row) };
  });
  const byWeekday = list(data.by_weekday, 7).map((row, index) => {
    if (row.weekday !== WEEKDAYS[index]) throw new Error('Unreadable breakdown.');
    return { weekday: row.weekday, ...counts(row) };
  });
  if (byHour.length !== 24 || byWeekday.length !== 7) throw new Error('Unreadable breakdown.');
  const byExam = list(data.by_exam, 300).map(row => {
    if (!isText(row.exam) || (request.exam !== 'all' && row.exam !== request.exam))
      throw new Error('Unreadable breakdown.');
    return { exam: row.exam, ...counts(row) };
  });
  const byModule = list(data.by_module, 300).map(row => {
    if (!isText(row.exam) || !isText(row.module) || (request.exam !== 'all' && row.exam !== request.exam))
      throw new Error('Unreadable breakdown.');
    return { exam: row.exam, module: row.module, ...counts(row) };
  });
  const delivery = list(data.delivery, 200).map(row => {
    if (!isText(row.campaign_id) || !isText(row.campaign_name) || !isCount(row.selections) ||
        !isRate(row.delivered_share, 1000) ||
        !(row.booked_share === null || (Number.isSafeInteger(row.booked_share) && row.booked_share >= 0 && row.booked_share <= 100)) ||
        (request.campaign !== 'all' && row.campaign_id !== request.campaign) ||
        (isSponsor ? 'requests' in row : !isCount(row.requests))) throw new Error('Unreadable breakdown.');
    const result = { campaign_id: row.campaign_id, campaign_name: row.campaign_name.trim(),
      selections: row.selections, delivered_share: row.delivered_share, booked_share: row.booked_share };
    if (!isSponsor) result.requests = row.requests;
    return result;
  });
  return { min_shown: data.min_shown, by_day: byDay, by_hour: byHour, by_weekday: byWeekday,
    by_exam: byExam, by_module: byModule, delivery };
}

/** Counts from 1 to 9 arrive hidden (null) and show as "<10". */
export const formatCount = (value, minimum = 10) => value === null ? `<${minimum}` : value.toLocaleString();
export const formatRate = value => value === null ? '—' : value.toFixed(1) + '%';

export function total(rows) {
  const result = rows.reduce((sum, row) => ({ displays: sum.displays + row.displays,
    clicks: sum.clicks + row.clicks, continues: sum.continues + row.continues,
    safety_clicks: sum.safety_clicks + (row.safety_clicks ?? 0),
    video_starts: sum.video_starts + (row.video_starts ?? 0) }),
    { displays: 0, clicks: 0, continues: 0, safety_clicks: 0, video_starts: 0 });
  if (!Object.values(result).every(Number.isSafeInteger)) throw new Error('Report is too large.');
  return result;
}

export function clickRate(summary) {
  return summary.displays ? (100 * summary.clicks / summary.displays).toFixed(1) + '%' : '—';
}

// Use both IDs so matching creative IDs in different campaigns cannot mix.
export const creativeKey = row => JSON.stringify([row.campaign_id, row.creative_id]);
export function selectRows(rows, campaign = 'all', creative = 'all') {
  return rows.filter(row => (campaign === 'all' || row.campaign_id === campaign) &&
    (creative === 'all' || creativeKey(row) === creative));
}
export function creativeOptions(rows, campaign = 'all') {
  return [...new Map(selectRows(rows, campaign).map(row => [creativeKey(row), {
    value: creativeKey(row),
    label: campaign === 'all' ? `${row.campaign_name} · ${row.creative_name}` : row.creative_name
  }])).values()];
}

// ── Friendly exam and module names (same list as the campaign library, admin-library.js) ──
const EXAMS = [['emigs','EMIGS'],['fls','FLS'],['creog','CREOG']];
const MODULES = {"emigs": [["emigs-module-1-practice-test", "EMIGS Module 1"], ["emigs-module-2-practice-test", "EMIGS Module 2"], ["emigs-module-3-part-1", "EMIGS Module 3 (Part 1)"], ["emigs-module-3-part-2", "EMIGS Module 3 (Part 2)"], ["emigs-module-4", "EMIGS Module 4"], ["emigs-module-5", "EMIGS Module 5"], ["emigs-module-6a", "EMIGS Module 6 (Part 1)"], ["emigs-module-6b", "EMIGS Module 6 (Part 2)"], ["emigs-module-7", "EMIGS Module 7"], ["emigs-module-8a", "EMIGS Module 8 (Part 1)"], ["emigs-module-8b", "EMIGS Module 8 (Part 2)"], ["emigs-module-9", "EMIGS Module 9"], ["emigs-module-10-part-1", "EMIGS Module 10 (Part 1)"], ["emigs-module-10-part-2", "EMIGS Module 10 (Part 2)"], ["emigs-module-10-part-3", "EMIGS Module 10 (Part 3)"], ["emigs-module-11", "EMIGS Module 11"], ["emigs-module-12", "EMIGS Module 12"], ["emigs-module-13-final-assessment-part-1", "EMIGS Final Assessment (Part 1)"], ["emigs-module-14-final-assessment-part-2", "EMIGS Final Assessment (Part 2)"], ["emigs-pelvic-anatomy-test", "EMIGS Pelvic Anatomy"], ["emigs-uterine-perforation-test", "EMIGS Uterine Perforation"], ["emigs-electrosurgery-supplemental-part-1", "EMIGS Electrosurgery Supplemental (Part 1)"], ["emigs-electrosurgery-supplemental-part-2", "EMIGS Electrosurgery Supplemental (Part 2)"]], "fls": [["fls-module-1-laparoscopic-equipment-practice-test", "FLS Module 1: Laparoscopic Equipment"], ["fls-module-2-energy-sources-practice-test", "FLS Module 2: Energy Sources"], ["fls-module-3-operating-room-setup", "FLS Module 3: Operating Room Setup"], ["fls-module-4-patient-selection-and-preoperative-assessment", "FLS Module 4: Patient Selection and Preoperative Assessment"], ["fls-module-5-anesthesia-and-patient-positioning", "FLS Module 5: Anesthesia and Patient Positioning"], ["fls-module-6-pneumoperitoneum-and-trocar-placement", "FLS Module 6: Pneumoperitoneum & Trocar Placement"], ["fls-module-7-physiology-of-pneumoperitoneum", "FLS Module 7: Physiology of Pneumoperitoneum"], ["fls-module-8-exiting-the-abdomen", "FLS Module 8: Exiting the Abdomen"], ["fls-module-9-current-and-diagnostic-laparoscopic-procedures", "FLS Module 9: Current and Diagnostic Laparoscopic Procedures"], ["fls-module-10-biopsy", "FLS Module 10: Biopsy"], ["fls-module-11-suturing-stapling", "FLS Module 11: Suturing, Knot Tying, and Stapling"], ["fls-module-12-hemorrhage-hemostasis", "FLS Module 12: Hemorrhage and Hemostasis"], ["fls-module-13-postoperative-care-complications", "FLS Module 13: Post-Operative Care and Complications"], ["fls-final-assessment", "FLS Final Assessment"], ["fls-electrosurgery-supplemental-part-1", "FLS Electrosurgery Supplemental (Part 1)"], ["fls-electrosurgery-supplemental-part-2", "FLS Electrosurgery Supplemental (Part 2)"], ["fls-supplement-air-embolism", "FLS Prep Supplement Test: Air embolism"]], "creog": [["creog-module-1", "CREOGS 1"], ["creog-module-2", "CREOGS 2"], ["creog-module-3", "CREOGS 3"], ["creog-module-4", "CREOGS 4"], ["creog-module-5", "CREOGS 5"], ["creog-procedures-1", "Procedures 1"], ["creog-procedures-2", "Procedures 2"], ["creog-office-practice-1", "Office Practice 1"], ["creog-office-practice-2", "Office Practice 2"], ["creog-obstetrics-1", "Obstetrics 1"], ["creog-obstetrics-2", "Obstetrics 2"], ["creog-gynecology-1", "Gynecology 1"], ["creog-gynecology-2", "Gynecology 2"], ["creog-general-considerations-1", "General Considerations 1"], ["creog-general-considerations-2", "General Considerations 2"]]};
const EXAM_NAMES = new Map(EXAMS);
const MODULE_NAMES = new Map(Object.values(MODULES).flat());
MODULE_NAMES.set('daily-10', 'Daily 10');
/** "creog" → "CREOG"; unknown values are shown as they are. */
export const examLabel = exam => EXAM_NAMES.get(exam) || exam;
/** "emigs-module-12" → "Module 12" (exam prefix dropped, as in the library); unknown values as they are. */
export const moduleLabel = module => /^daily-review-/.test(module) ? 'Daily 10 (older app version)'
  : (MODULE_NAMES.get(module) || module).replace(/^(EMIGS|FLS) /, '');
