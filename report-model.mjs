export function dateRange(days, now = new Date()) {
  if (![1, 7, 30].includes(days)) throw new Error('Choose a supported date range.');
  const end = now.toISOString().slice(0, 10);
  const start = new Date(end + 'T00:00:00Z');
  start.setUTCDate(start.getUTCDate() - days + 1);
  return { start_date: start.toISOString().slice(0, 10), end_date: end };
}

export function validateReport(data, request, environment = 'test') {
  if (!['test', 'production'].includes(environment) || !data || data.environment !== environment || data.timezone !== 'UTC' ||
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
    // Safety-information taps are newer; older reports leave them out (counted as 0).
    const safetyClicks = row.safety_clicks ?? 0;
    for (const value of [row.displays, row.clicks, row.continues, safetyClicks]) {
      if (!Number.isSafeInteger(value) || value < 0) throw new Error('Unreadable report.');
    }
    return { campaign_id: row.campaign_id, creative_id: row.creative_id,
      campaign_name: row.campaign_name, creative_name: row.creative_name,
      platform: row.platform, displays: row.displays, clicks: row.clicks, continues: row.continues,
      safety_clicks: safetyClicks };
  });
  return { ...data, rows, scope: headingScope };
}

export function total(rows) {
  const result = rows.reduce((sum, row) => ({ displays: sum.displays + row.displays,
    clicks: sum.clicks + row.clicks, continues: sum.continues + row.continues,
    safety_clicks: sum.safety_clicks + (row.safety_clicks ?? 0) }),
    { displays: 0, clicks: 0, continues: 0, safety_clicks: 0 });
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
