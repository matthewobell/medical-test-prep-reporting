import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, setPersistence, browserSessionPersistence, GoogleAuthProvider,
  signInWithPopup, onAuthStateChanged, signOut, sendSignInLinkToEmail,
  isSignInWithEmailLink, signInWithEmailLink } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { reportingConfig as config } from './reporting-config.js';
import { dateRange, validateReport, total, clickRate, selectRows, creativeOptions,
  breakdownRequest, formatCount, formatRate, viewerTimeZone, timeZoneName, examLabel, moduleLabel } from './report-model.mjs?v=9';

const $ = id => document.getElementById(id);
const heading = document.querySelector('.identity h1');
const controls = ['range', 'platform', 'creative', 'campaign', 'exam', 'refresh'];
// Exams seen in this session's reports, so the Exam filter keeps its choices while one exam is selected
const knownExams = new Set();
let report = null, generation = 0, appCheck, currentUser = null, busy = false;
const app = initializeApp(config.firebase, 'staff-reporting');
const auth = getAuth(app);
const callable = httpsCallable(getFunctions(app, config.region), config.functionName);
const emailStorageKey = config.environment === 'test' ? 'mtp-reporting-email' : 'mtp-reporting-email:' + config.environment;
let emailLink = isSignInWithEmailLink(auth, window.location.href) ? window.location.href : '';
let authReady = false, authBusy = false;
function setAuthBusy(value) {
  authBusy = value;
  for (const id of ['sign-in', 'sign-in-email', 'email-sign-in', 'new-email-link']) {
    $(id).disabled = !authReady || value;
  }
}
function resetEmailLink() {
  emailLink = '';
  window.history.replaceState(null, '', window.location.pathname);
  try { window.sessionStorage.removeItem(emailStorageKey); } catch {}
  $('email-sign-in').textContent = 'Email me a sign-in link';
  $('email-sign-in-help').textContent = 'We will email you a sign-in link. No password or Google account is needed.';
  $('new-email-link').hidden = true;
}
function emailError(error) {
  const code = error?.code || '';
  if (code.includes('expired-action-code') || code.includes('invalid-action-code'))
    return 'This link has expired or has already been used. Request a new sign-in link.';
  if (code.includes('invalid-email') || code.includes('invalid-credential'))
    return 'Check your email address. To finish signing in, use the address that received this link.';
  if (code.includes('too-many-requests') || code.includes('quota-exceeded'))
    return 'Too many sign-in requests. Please wait and try again later.';
  if (code.includes('user-disabled')) return 'This account is disabled. Contact your administrator.';
  if (code.includes('operation-not-allowed') || code.includes('unauthorized-continue-uri'))
    return 'Email sign-in is not configured yet. Contact your administrator.';
  return 'Email sign-in could not finish. Check your connection and try again, or request a new link.';
}
$('email-sign-in-form').onsubmit = async event => {
  event.preventDefault();
  if (!authReady || authBusy) return;
  const email = $('sign-in-email').value.trim();
  if (!email || !$('sign-in-email').checkValidity()) {
    $('sign-in-email').reportValidity(); return;
  }
  setAuthBusy(true);
  try {
    if (emailLink) {
      const result = await signInWithEmailLink(auth, email, emailLink);
      resetEmailLink();
      $('sign-in-email').value = '';
      handleAuthUser(result.user);
    } else {
      await sendSignInLinkToEmail(auth, email, {
        url: config.websiteBase + 'staff-reporting.html',
        handleCodeInApp: true
      });
      try { window.sessionStorage.setItem(emailStorageKey, email); } catch {}
      message('Sign-in link sent. Check your inbox and spam folder. Open the newest link to continue. Reporting access still requires administrator approval.', false, true);
    }
  } catch (error) {
    message(emailError(error), true);
  } finally { setAuthBusy(false); }
};
$('new-email-link').onclick = () => {
  if (authBusy) return;
  resetEmailLink();
  message('Enter your email address to request a new sign-in link.', false, true);
};


let toastTimer;
function message(text, error = false, sticky = false) {
  clearTimeout(toastTimer);
  $('status').textContent = text;
  $('status').setAttribute('role', error ? 'alert' : 'status');
  $('notification').hidden = false;
  $('notification').classList.toggle('error', error);
  if (!sticky && !error) toastTimer = setTimeout(() => { $('notification').hidden = true; }, 5000);
}
$('dismiss-status').onclick = () => { clearTimeout(toastTimer); $('notification').hidden = true; };
function clearReport() {
  report = null;
  heading.textContent = 'Campaign Reporting';
  $('dashboard-content').hidden = true;
  $('dashboard-loading').hidden = true;
  $('sign-in-panel').hidden = false;
  $('portal-page').setAttribute('data-view', 'entry');
  $('cards').replaceChildren();
  $('period').textContent = '';
  $('report').hidden = true;
  $('breakdowns').hidden = true;
  $('campaign').replaceChildren(new Option('All campaigns', 'all'));
  $('creative').replaceChildren(new Option('All creatives', 'all'));
}
function setBusy(value) {
  busy = value;
  controls.forEach(id => $(id).disabled = value || !currentUser || (['campaign', 'creative', 'exam'].includes(id) && !report));
  $('report').setAttribute('aria-busy', String(value));
}
function readableError(error) {
  const code = error?.code || '';
  if (code.includes('permission-denied')) return 'Your account does not have reporting access. Ask your administrator to enable your staff account.';
  if (code.includes('unauthenticated')) return 'Please sign out and sign in again.';
  if (code.includes('popup-blocked')) return 'Your browser blocked the Google sign-in window. Allow pop-ups for this website and try again.';
  if (code.includes('popup-closed') || code.includes('cancelled-popup')) return 'Sign-in was cancelled. You can try again.';
  if (code.includes('unauthorized-domain')) return 'Sign-in is not configured for this website. Contact your administrator.';
  if (code.includes('appCheck') || code.includes('app-check') || code.includes('failed-precondition')) return 'Website verification is not ready. Contact your administrator.';
  return 'Reports could not be loaded. Check your connection and try again. If this continues, contact your administrator.';
}
function updateCreatives() {
  $('creative').replaceChildren(new Option('All creatives', 'all'));
  if (!report) return;
  for (const option of creativeOptions(report.rows, $('campaign').value)) {
    $('creative').append(new Option(option.label, option.value));
  }
}
function render() {
  if (!report || !currentUser) return;
  heading.textContent = 'Campaign Dashboard: ' + (report.scope.type === 'sponsor' ? report.scope.name : 'All');
  // Sponsor accounts can't open the campaign library, so its link shows for staff only
  $('nav-library-group').hidden = report.scope.type === 'sponsor';
  const rows = selectRows(report.rows, $('campaign').value, $('creative').value);
  const sums = total(rows);
  $('cards').replaceChildren();
  for (const [label, count, help] of [
    ['Placement Views', sums.displays.toLocaleString(), 'Times the sponsor\u2019s image, video cover or video appeared on screen'],
    ['Video Starts', sums.video_starts.toLocaleString(), 'Times a sponsor video actually began playing on screen'],
    ['Ad Clicks', sums.clicks.toLocaleString(), 'At most one click per placement view'],
    ['Continued Learning', sums.continues.toLocaleString(), 'Number of Keep Learning taps'],
    ['Safety Info Taps', sums.safety_clicks.toLocaleString(), 'Taps on the Safety Information button'],
    ['Click Rate', clickRate(sums), 'Ad clicks divided by placement views']]) {
    const card = document.createElement('article'); card.className = 'card';
    const title = document.createElement('h2'); title.textContent = label;
    const number = document.createElement('div'); number.className = 'number'; number.textContent = count;
    const description = document.createElement('p'); description.textContent = help;
    card.append(title, description, number); $('cards').append(card);
  }
  const AP_MONTHS = ['Jan.', 'Feb.', 'March', 'April', 'May', 'June', 'July', 'Aug.', 'Sept.', 'Oct.', 'Nov.', 'Dec.'];
  const formatDay = day => {
    const d = new Date(day + 'T00:00:00Z');
    return `${AP_MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
  };
  const when = new Date(report.fetched_at);
  const fetched = `${AP_MONTHS[when.getMonth()]} ${when.getDate()}, ${when.getFullYear()}, ` +
    new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(when);
  $('period').textContent = `${formatDay(report.start_date)} through ${formatDay(report.end_date)} | ` +
    `${timeZoneName(report.timezone, when)} | Fetched ${fetched}`;
  $('dashboard-loading').hidden = true;
  $('report').hidden = false;
  $('dashboard-content').hidden = false;
  $('sign-in-panel').hidden = true;
  $('portal-page').setAttribute('data-view', 'dashboard');
  renderBreakdowns(report.breakdowns);
  if (!rows.length) message('No activity for these filters. Try another date range, platform, campaign, or creative.', false, true);
}

// ── Breakdowns (exam, module, day, hour, weekday, delivered vs. booked) ──
function cell(row, text, numeric = false, hidden = false) {
  const td = document.createElement('td'); td.textContent = text;
  if (numeric) td.className = 'num';
  if (hidden) { td.classList.add('hidden-value'); td.title = 'Fewer than 10, hidden to protect privacy'; }
  row.append(td); return td;
}
function fillTable(id, headings, items, toCells, emptyText) {
  const head = document.createElement('tr');
  headings.forEach(([label, numeric]) => {
    const th = document.createElement('th'); th.textContent = label; th.scope = 'col';
    if (numeric) th.className = 'num'; head.append(th);
  });
  const thead = document.createElement('thead'); thead.append(head);
  const tbody = document.createElement('tbody');
  if (!items.length) {
    const tr = document.createElement('tr'); tr.className = 'empty-row';
    cell(tr, emptyText).colSpan = headings.length; tbody.append(tr);
  }
  for (const item of items) { const tr = document.createElement('tr'); toCells(tr, item); tbody.append(tr); }
  $(id).replaceChildren(thead, tbody);
}
function countCells(tr, item, minimum) {
  cell(tr, formatCount(item.displays, minimum), true, item.displays === null);
  cell(tr, formatCount(item.clicks, minimum), true, item.clicks === null);
  cell(tr, formatRate(item.click_rate), true);
  cell(tr, formatRate(item.continue_rate), true);
}
function drawBars(id, items, labelOf, minimum, showLabel = () => true) {
  const shown = items.map(item => item.displays ?? 0);
  const peak = Math.max(1, ...shown);
  const bars = document.createElement('div'); bars.className = 'bars';
  const labels = document.createElement('div'); labels.className = 'bar-labels';
  const roomForValues = items.length <= 14;
  items.forEach(item => {
    const bar = document.createElement('div'); bar.className = 'bar';
    const value = formatCount(item.displays, minimum);
    bar.title = `${labelOf(item, true)}: ${value} placement view${item.displays === 1 ? '' : 's'}`;
    if (roomForValues) {
      const text = document.createElement('span'); text.className = 'bar-value'; text.textContent = value; bar.append(text);
    }
    const fill = document.createElement('span'); fill.className = 'bar-fill';
    if (item.displays === null) fill.classList.add('hidden');
    else fill.style.height = (100 * item.displays / peak) + '%';
    bar.append(fill); bars.append(bar);
    const label = document.createElement('span'); label.textContent = showLabel(item) ? labelOf(item, false) : '';
    labels.append(label);
  });
  bars.setAttribute('role', 'img');
  bars.setAttribute('aria-label', items.map(item => `${labelOf(item, true)} ${formatCount(item.displays, minimum)}`).join(', '));
  $(id).replaceChildren(bars, labels);
}
function renderBreakdowns(b) {
  if (!b) { $('breakdowns').hidden = true; return; }
  const minimum = b.min_shown;
  const isSponsor = report.scope.type === 'sponsor';
  const deliveryHeadings = [['Campaign'], ['Booked share', true], ['Delivered share', true], ['Ads picked', true]];
  if (!isSponsor) deliveryHeadings.push(['Ad requests', true]);
  fillTable('delivery-table', deliveryHeadings, b.delivery, (tr, item) => {
    cell(tr, item.campaign_name);
    cell(tr, item.booked_share === null ? 'Varies' : item.booked_share + '%', true);
    cell(tr, formatRate(item.delivered_share), true);
    cell(tr, formatCount(item.selections, minimum), true, item.selections === null);
    if (!isSponsor) cell(tr, formatCount(item.requests, minimum), true, item.requests === null);
  }, 'No ads picked for these filters yet. Delivery is counted from the date this feature was turned on.');
  const columns = [['Placement views', true], ['Clicks', true], ['Click rate', true], ['Continue rate', true]];
  fillTable('exam-table', [['Exam'], ...columns], b.by_exam,
    (tr, item) => { cell(tr, examLabel(item.exam)); countCells(tr, item, minimum); }, 'No placement views for these filters.');
  fillTable('module-table', [['Module'], ...columns], b.by_module,
    (tr, item) => { cell(tr, b.by_exam.length > 1 ? `${examLabel(item.exam)} · ${moduleLabel(item.module)}` : moduleLabel(item.module)); countCells(tr, item, minimum); },
    'No placement views for these filters.');
  const shortDay = (item, full) => {
    const d = new Date(item.date + 'T00:00:00Z');
    return full ? d.toLocaleDateString('en-US', { timeZone: 'UTC', weekday: 'short', month: 'short', day: 'numeric' })
                : `${d.getUTCMonth() + 1}/${d.getUTCDate()}`;
  };
  const every = Math.ceil(b.by_day.length / 10);
  drawBars('day-bars', b.by_day, shortDay, minimum, item => b.by_day.indexOf(item) % every === 0);
  const hourLabel = (item, full) => {
    const h = item.hour % 12 || 12, suffix = item.hour < 12 ? 'a.m.' : 'p.m.';
    return full ? `${h} ${suffix}` : `${h}${item.hour < 12 ? 'a' : 'p'}`;
  };
  drawBars('hour-bars', b.by_hour, hourLabel, minimum, item => item.hour % 3 === 0);
  drawBars('weekday-bars', b.by_weekday, (item, full) => full ? item.weekday : item.weekday.slice(0, 3), minimum);
  $('breakdowns').hidden = false;
}
function updateExams(selected) {
  for (const row of report?.breakdowns?.by_exam ?? []) knownExams.add(row.exam);
  if (selected !== 'all') knownExams.add(selected);
  $('exam').replaceChildren(new Option('All exams', 'all'),
    ...[...knownExams].sort((a, b) => examLabel(a).localeCompare(examLabel(b))).map(exam => new Option(examLabel(exam), exam)));
  $('exam').value = selected;
}

async function loadReport() {
  if (!currentUser) return;
  const user = currentUser, run = ++generation;
  // Keep the campaign, creative and exam choices across reloads; breakdowns follow them.
  const keep = { campaign: $('campaign').value, creative: $('creative').value, exam: $('exam').value };
  // Every number is grouped into this viewer's own local days and hours
  const zone = viewerTimeZone();
  const request = { ...dateRange(Number($('range').value), new Date(), zone), platform: $('platform').value,
    ...breakdownRequest(keep.creative, keep.campaign, keep.exam), timezone: zone };
  let reloadAll = false;
  clearReport(); $('sign-in-panel').hidden = true; $('dashboard-loading').hidden = false;
  $('portal-page').setAttribute('data-view', 'loading');
  setBusy(true); clearTimeout(toastTimer); $('notification').hidden = true;
  try {
    appCheck ||= initializeAppCheck(app, { provider: new ReCaptchaEnterpriseProvider(config.siteKey),
      isTokenAutoRefreshEnabled: true });
    const response = await callable(request);
    if (run !== generation || currentUser?.uid !== user.uid) return;
    report = validateReport(response.data, request, config.environment);
    const campaigns = new Map(report.rows.map(row => [row.campaign_id, row.campaign_name]));
    for (const [id, name] of campaigns) $('campaign').append(new Option(name, id));
    if (campaigns.has(keep.campaign)) $('campaign').value = keep.campaign;
    updateCreatives();
    if ([...$('creative').options].some(option => option.value === keep.creative)) $('creative').value = keep.creative;
    updateExams(keep.exam);
    // A chosen campaign or creative with no activity in the new dates: show everything instead.
    reloadAll = $('campaign').value !== keep.campaign || $('creative').value !== keep.creative;
    if (reloadAll) return;
    render();
    if (report.rows.length) message('Report refreshed. Showing activity from the ' + config.projectLabel + '.');
  } catch (error) {
    if (run !== generation || currentUser?.uid !== user.uid) return;
    clearReport(); message(readableError(error), true);
  } finally {
    if (run === generation) setBusy(false);
    if (reloadAll && run === generation) loadReport();
  }
}

$('sign-in').disabled = true;
$('sign-in').onclick = async () => {
  if (!authReady || authBusy) return;
  setAuthBusy(true);
  if (emailLink) resetEmailLink();
  const provider = new GoogleAuthProvider(); provider.setCustomParameters({ prompt: 'select_account' });
  try { await signInWithPopup(auth, provider); }
  catch (error) { message(readableError(error), true); }
  finally { setAuthBusy(false); }
};
$('sign-out').onclick = async () => {
  ++generation; clearReport(); setBusy(true);
  resetEmailLink(); $('sign-in-email').value = '';
  try { await signOut(auth); }
  catch { setBusy(false); message('Sign-out could not finish. Close this tab to end this reporting session.', true); }
};
$('range').onchange = loadReport; $('platform').onchange = loadReport;
$('campaign').onchange = () => { updateCreatives(); loadReport(); };
$('creative').onchange = loadReport;
$('exam').onchange = loadReport;
$('refresh').onclick = loadReport;

function handleAuthUser(user) {
  ++generation; currentUser = user; knownExams.clear(); clearReport(); setBusy(false);
  $('exam').replaceChildren(new Option('All exams', 'all'));
  $('sign-out').hidden = !user;
  $('account').textContent = user?.email ? 'Signed in: ' + user.email : 'Staff reporting';
  $('account').dataset.initial = user?.email ? user.email.trim().charAt(0).toUpperCase() : '';
  if (emailLink) {
    $('email-sign-in').textContent = 'Confirm email and sign in';
    $('email-sign-in-help').textContent = 'Enter the email address that received this link to finish signing in.';
    $('new-email-link').hidden = false;
    message('Confirm the email address that received your sign-in link.', false, true);
  } else if (user) {
    loadReport();
  } else {
    clearTimeout(toastTimer); $('notification').hidden = true;
  }
}
try {
  await setPersistence(auth, browserSessionPersistence);
  if (emailLink) {
    try { $('sign-in-email').value = window.sessionStorage.getItem(emailStorageKey) || ''; } catch {}
  }
  onAuthStateChanged(auth, handleAuthUser);
  authReady = true; setAuthBusy(false);
} catch {
  clearReport(); message('Your browser could not start a secure sign-in session. Check browser storage settings and reload this page.', true);
}
