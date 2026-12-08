import { initializeApp } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app.js';
import { getAuth, setPersistence, browserSessionPersistence, onAuthStateChanged, GoogleAuthProvider,
  signInWithPopup, signOut, sendSignInLinkToEmail, isSignInWithEmailLink, signInWithEmailLink } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-auth.js';
import { initializeAppCheck, ReCaptchaEnterpriseProvider, getToken } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-app-check.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/12.19.0/firebase-functions.js';
import { reportingConfig as config } from './reporting-config.js';

const $ = id => document.getElementById(id);
const app = initializeApp(config.firebase, 'staff-reporting');
const auth = getAuth(app);
const fetchLibrary = httpsCallable(getFunctions(app, config.region), 'get_admin_library');
let user = null, catalog = null, generation = 0, appCheck, timer, ready = false, authBusy = false;
const fetchDrafts = httpsCallable(getFunctions(app, config.region), 'get_ad_drafts');
const persistDraft = httpsCallable(getFunctions(app, config.region), 'save_ad_draft');
const fetchReview = httpsCallable(getFunctions(app, config.region), 'review_ad_draft');
const requestCampaignApproval = httpsCallable(getFunctions(app, config.region), 'approve_campaign');
let campaignApprovalRequest = 0, campaignApprovalBusyTicket = null, campaignApprovalPanel = null;
const requestCreativeActivation = httpsCallable(getFunctions(app, config.region), 'activate_creative');
let activationRequest = 0, activationBusyTicket = null, activationPanel = null;
const requestCreativeApproval = httpsCallable(getFunctions(app, config.region), 'approve_creative');
let approvalRequest = 0, approvalBusyTicket = null, approvalPanel = null;
const requestCreativeCreate = httpsCallable(getFunctions(app, config.region), 'create_creative');
const requestCampaignCreate = httpsCallable(getFunctions(app, config.region), 'create_campaign');
const prepareCampaignPublish = httpsCallable(getFunctions(app, config.region), 'prepare_campaign_publish');
const publishCampaignDraft = httpsCallable(getFunctions(app, config.region), 'publish_campaign_draft');
const prepareCreativePublish = httpsCallable(getFunctions(app, config.region), 'prepare_creative_publish');
const publishCreativeDraft = httpsCallable(getFunctions(app, config.region), 'publish_creative_draft');
const requestPublishedPreview = httpsCallable(getFunctions(app, config.region), 'preview_published_media');
let publishedPreviewRequest = 0;
const requestCampaignResume = httpsCallable(getFunctions(app, config.region), 'resume_campaign');
let resumeRequest = 0, resumeBusyTicket = null, resumePanel = null;
const requestSponsorActivate = httpsCallable(getFunctions(app, config.region), 'activate_sponsor');
const requestSponsorPause = httpsCallable(getFunctions(app, config.region), 'pause_sponsor');
let sponsorStatusRequest = 0, sponsorStatusBusy = null, sponsorStatusPanel = null;
const requestSponsorCreate = httpsCallable(getFunctions(app, config.region), 'create_sponsor');
const requestSponsorEdit = httpsCallable(getFunctions(app, config.region), 'edit_sponsor');
const requestRecordManage = httpsCallable(getFunctions(app, config.region), 'manage_ad_record');
let sponsorCreate = null, sponsorCreateBusy = false, sponsorCreateTicket = 0;
const requestCreativePause = httpsCallable(getFunctions(app, config.region), 'pause_creative');
let creativePauseBusy = false, creativePauseRequest = 0;
const requestCampaignPause = httpsCallable(getFunctions(app, config.region), 'pause_campaign');
const requestCampaignRollback = httpsCallable(getFunctions(app, config.region), 'campaign_rollback');
let rollbackRequest = 0, rollbackBusyTicket = null, rollbackPanel = null;
let campaignPauseBusy = false, pauseRequest = 0;
let reviewRequest = 0;
const prepareUpload = httpsCallable(getFunctions(app, config.region), 'prepare_ad_upload');
const completeUpload = httpsCallable(getFunctions(app, config.region), 'complete_ad_upload');
const removeUpload = httpsCallable(getFunctions(app, config.region), 'remove_ad_asset');
const fetchMediaLibrary = httpsCallable(getFunctions(app, config.region), 'get_media_library');
const createMediaFolder = httpsCallable(getFunctions(app, config.region), 'create_media_folder_record');
const moveMediaAsset = httpsCallable(getFunctions(app, config.region), 'move_media_asset_record');
let uploadTask = null, previewUrl = null, localPreviewUrls = {};
let workflowBusy = false, publishProgress = null;
let pendingMedia = {};
let savedMedia = {}; // the files attached to the draft as last saved on the server
let drafts = [], mediaLibrary = {folders:[],assets:[]}, editor = null, editorRead = null, dirty = false, draftBusy = false, draftRequest = 0;
let section = 'campaigns', selected = null, archiveMode = false;
let remembered = {}, detailTab = 'Overview';
// Display-only paging: all records are already loaded; this limits how many rows are drawn at once.
const PAGE_SIZE = 25;
let visibleCount = PAGE_SIZE;
let emailLink = isSignInWithEmailLink(auth, window.location.href) ? window.location.href : '';
const labels = { name:'Name', sponsor_id:'Sponsor', campaign_id:'Campaign', enabled:'Enabled', approved:'Approved',
  logo_url:'Logo', logo_on_white:'Logo background card', logo_background:'Logo background colour', placement:'Placement', exam:'Exam', module:'Module', start_at:'Starts (inclusive)', end_at:'Ends (exclusive)',
  platforms:'Platforms', exclusive:'Exclusive booking', share_schedule:'Campaign exposure share schedule',
  creative_overrides:'Exam/module creative overrides', rotation_weight:'Creative rotation weight', eyebrow_text:'Eyebrow text (optional)',
  headline:'Headline (optional)', body_text:'Body text', cta_text:'Button text', click_url:'Destination link', disclaimer_text:'Disclosure (optional)',
  media_type:'Media type', image_url:'Image link', video_url:'Video link', video_poster_image_url:'Video poster link',
  display_format:'Display format', video_muted_by_default:'Video muted by default',
  button_color:'Button colour', warning_title:'Boxed warning title', warning_text:'Boxed warning text',
  safety_link_text:'Safety button text', safety_link_url:'Safety information link',
  background_color:'Background colour', text_color:'Text colour', button_text_color:'Button text colour',
  eyebrow_style:'"Supported by" text', headline_style:'Headline text', body_style:'Body text style', button_style:'Button text style',
  continue_style:'"Continue to quiz results" text', text_alignment:'Text alignment' };
// Ad look (all optional; empty = the app's standard look). Same names and checks as the ad server.
const DESIGN_COLOR_KEYS = ['background_color','text_color','button_text_color'];
const STYLE_KEYS = ['eyebrow_style','headline_style','body_style','button_style','continue_style'];
const DESIGN_KEYS = [...DESIGN_COLOR_KEYS, ...STYLE_KEYS, 'text_alignment'];
const TEXT_SIZES = [['small','Small'],['medium','Medium'],['large','Large']];
const TEXT_WEIGHTS = [['regular','Regular'],['medium','Medium'],['semibold','Semibold'],['bold','Bold']];
const TEXT_STYLES = TEXT_SIZES.flatMap(([size,sizeName]) => TEXT_WEIGHTS.map(([weight,weightName]) => [size + '_' + weight, sizeName + ' \u00b7 ' + weightName]));
const ALIGNMENTS = [['left','Left'],['center','Centre'],['right','Right']];
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const SAFETY_DEFAULT = 'Tap here for Important Safety Information and Full Prescribing Information';
const BUTTON_DEFAULT = '#2C426A';
// Targeting choices that match what the app sends when it asks for an ad.
const PLACEMENTS = [['quiz_completion','End of quiz']];
const EXAMS = [['emigs','EMIGS'],['fls','FLS'],['creog','CREOG']];
// Module IDs and titles exactly as the app's quiz files define them (JSONs/EMIGS, FLS, CREOG).
const MODULES = {"emigs": [["emigs-module-1-practice-test", "EMIGS Module 1"], ["emigs-module-2-practice-test", "EMIGS Module 2"], ["emigs-module-3-part-1", "EMIGS Module 3 (Part 1)"], ["emigs-module-3-part-2", "EMIGS Module 3 (Part 2)"], ["emigs-module-4", "EMIGS Module 4"], ["emigs-module-5", "EMIGS Module 5"], ["emigs-module-6a", "EMIGS Module 6 (Part 1)"], ["emigs-module-6b", "EMIGS Module 6 (Part 2)"], ["emigs-module-7", "EMIGS Module 7"], ["emigs-module-8a", "EMIGS Module 8 (Part 1)"], ["emigs-module-8b", "EMIGS Module 8 (Part 2)"], ["emigs-module-9", "EMIGS Module 9"], ["emigs-module-10-part-1", "EMIGS Module 10 (Part 1)"], ["emigs-module-10-part-2", "EMIGS Module 10 (Part 2)"], ["emigs-module-10-part-3", "EMIGS Module 10 (Part 3)"], ["emigs-module-11", "EMIGS Module 11"], ["emigs-module-12", "EMIGS Module 12"], ["emigs-module-13-final-assessment-part-1", "EMIGS Final Assessment (Part 1)"], ["emigs-module-14-final-assessment-part-2", "EMIGS Final Assessment (Part 2)"], ["emigs-pelvic-anatomy-test", "EMIGS Pelvic Anatomy"], ["emigs-uterine-perforation-test", "EMIGS Uterine Perforation"], ["emigs-electrosurgery-supplemental-part-1", "EMIGS Electrosurgery Supplemental (Part 1)"], ["emigs-electrosurgery-supplemental-part-2", "EMIGS Electrosurgery Supplemental (Part 2)"]], "fls": [["fls-module-1-laparoscopic-equipment-practice-test", "FLS Module 1: Laparoscopic Equipment"], ["fls-module-2-energy-sources-practice-test", "FLS Module 2: Energy Sources"], ["fls-module-3-operating-room-setup", "FLS Module 3: Operating Room Setup"], ["fls-module-4-patient-selection-and-preoperative-assessment", "FLS Module 4: Patient Selection and Preoperative Assessment"], ["fls-module-5-anesthesia-and-patient-positioning", "FLS Module 5: Anesthesia and Patient Positioning"], ["fls-module-6-pneumoperitoneum-and-trocar-placement", "FLS Module 6: Pneumoperitoneum & Trocar Placement"], ["fls-module-7-physiology-of-pneumoperitoneum", "FLS Module 7: Physiology of Pneumoperitoneum"], ["fls-module-8-exiting-the-abdomen", "FLS Module 8: Exiting the Abdomen"], ["fls-module-9-current-and-diagnostic-laparoscopic-procedures", "FLS Module 9: Current and Diagnostic Laparoscopic Procedures"], ["fls-module-10-biopsy", "FLS Module 10: Biopsy"], ["fls-module-11-suturing-stapling", "FLS Module 11: Suturing, Knot Tying, and Stapling"], ["fls-module-12-hemorrhage-hemostasis", "FLS Module 12: Hemorrhage and Hemostasis"], ["fls-module-13-postoperative-care-complications", "FLS Module 13: Post-Operative Care and Complications"], ["fls-final-assessment", "FLS Final Assessment"], ["fls-electrosurgery-supplemental-part-1", "FLS Electrosurgery Supplemental (Part 1)"], ["fls-electrosurgery-supplemental-part-2", "FLS Electrosurgery Supplemental (Part 2)"], ["fls-supplement-air-embolism", "FLS Prep Supplement Test: Air embolism"]], "creog": [["creog-module-1", "CREOGS 1"], ["creog-module-2", "CREOGS 2"], ["creog-module-3", "CREOGS 3"], ["creog-module-4", "CREOGS 4"], ["creog-module-5", "CREOGS 5"], ["creog-procedures-1", "Procedures 1"], ["creog-procedures-2", "Procedures 2"], ["creog-office-practice-1", "Office Practice 1"], ["creog-office-practice-2", "Office Practice 2"], ["creog-obstetrics-1", "Obstetrics 1"], ["creog-obstetrics-2", "Obstetrics 2"], ["creog-gynecology-1", "Gynecology 1"], ["creog-gynecology-2", "Gynecology 2"], ["creog-general-considerations-1", "General Considerations 1"], ["creog-general-considerations-2", "General Considerations 2"]]};
function targetLabel(key, value) {
  const list = key === 'placement' ? PLACEMENTS : key === 'exam' ? EXAMS : Object.values(MODULES).flat();
  return list.find(([option]) => option === value)?.[1];
}
const fields = {
  sponsors:['name','enabled','logo_url','logo_on_white','logo_background'],
  campaigns:['name','sponsor_id','approved','enabled','start_at','end_at','platforms','placement','exam','module','exclusive','share_schedule','creative_overrides'],
  creatives:['name','campaign_id','approved','enabled','start_at','end_at','platforms','rotation_weight','eyebrow_text','headline','body_text','cta_text','click_url','disclaimer_text','display_format','media_type','image_url','video_url','video_poster_image_url','video_muted_by_default','button_color','warning_title','warning_text','safety_link_text','safety_link_url',...DESIGN_KEYS]
};
function node(tag, text, className) {
  const element = document.createElement(tag);
  if (text !== undefined) element.textContent = text;
  if (className) element.className = className;
  return element;
}
function notice(text, error = false) {
  clearTimeout(timer); $('notice').textContent = text; $('notice').hidden = false;
  $('notice').setAttribute('role', error ? 'alert' : 'status');
  timer = setTimeout(() => { $('notice').hidden = true; }, 5000);
}
function googleSignInMessage(error) {
  switch (error?.code) {
    case 'auth/popup-blocked':
      return 'Your browser blocked Google sign-in. Allow pop-ups for this site or request an email sign-in link below.';
    case 'auth/popup-closed-by-user':
    case 'auth/cancelled-popup-request':
      return 'Google sign-in was cancelled. Try again or request an email sign-in link below.';
    case 'auth/unauthorized-domain':
    case 'auth/operation-not-allowed':
      return 'Google sign-in needs to be configured for this website. Use an email sign-in link or contact your administrator.';
    case 'auth/network-request-failed':
      return 'Google sign-in could not connect. Check your connection and try again.';
    default:
      return 'Google sign-in could not finish. Try again or request an email sign-in link below.';
  }
}

function authControls(busy) {
  authBusy = busy;
  for (const id of ['google','email','email-submit','email-retry']) $(id).disabled = !ready || busy;
}
function clearLibrary() {
  ++sponsorStatusRequest; sponsorStatusBusy = null; sponsorStatusPanel = null;
  sponsorCreate = null; sponsorCreateBusy = false; ++sponsorCreateTicket;
  $('sponsor-create').hidden = true; $('sponsor-create-summary').replaceChildren();
  ++campaignApprovalRequest; campaignApprovalBusyTicket = null; campaignApprovalPanel = null;
  ++activationRequest; activationBusyTicket = null; activationPanel = null;
  ++approvalRequest; approvalBusyTicket = null; approvalPanel = null;
  ++resumeRequest; resumeBusyTicket = null; resumePanel = null;
  ++rollbackRequest; rollbackBusyTicket = null; rollbackPanel = null;
  creativePauseBusy = false; ++creativePauseRequest;
  campaignPauseBusy = false; ++pauseRequest;
  invalidateReview();
  clearMediaPreview();
  catalog = null; selected = null; visibleCount = PAGE_SIZE; drafts = []; editor = null; editorRead = null; dirty = false; draftBusy = false; ++draftRequest;
  $('review-draft').disabled = false;
  $('editor-fields').replaceChildren(); $('draft-editor').hidden = true; $('browse-panel').hidden = false; $('draft-status').textContent = '';
  $('library').hidden = true; $('loading').hidden = true; $('auth-panel').hidden = false;
  $('records').replaceChildren(); $('details').replaceChildren(); $('fetched').textContent = '';
  $('sponsor-filter').replaceChildren(new Option('All sponsors','all'));
  $('workspace-navigation').hidden = true;
  for (const id of ['stat-label','stat-count','stat-subtotal']) $(id).textContent = '';
  $('record-head').replaceChildren();
  $('library-filters').hidden = true; $('library-search').value = ''; $('record-status').value = 'all'; remembered = {}; section = 'campaigns'; detailTab = 'Overview';
  $('campaign-filter').replaceChildren(new Option('All campaigns','all'));
}
function safeUrl(value) {
  try { const url = new URL(value); return url.protocol === 'https:' && !url.username && !url.password; }
  catch { return false; }
}
function validateLibrary(data) {
  if (!data || data.environment !== config.environment || !Number.isFinite(Date.parse(data.fetched_at))) throw Error('Invalid library');
  for (const type of Object.keys(fields)) {
    if (!Array.isArray(data[type]) || data[type].length > 500) throw Error('Invalid library');
    const seen = new Set();
    for (const row of data[type]) {
      if (!row || typeof row.id !== 'string' || !row.id || row.id.length > 200 || row.id.includes('/') || seen.has(row.id)) throw Error('Invalid record');
      seen.add(row.id);
      if (row.archived != null && typeof row.archived !== 'boolean') throw Error('Invalid archive state');
      if (row.approved_by_override != null && row.approved_by_override !== true) throw Error('Invalid approval flag');
      for (const key of fields[type]) {
        const value = row[key];
        if (value == null) continue;
        if (key.endsWith('_url') && (typeof value !== 'string' || !safeUrl(value))) throw Error('Invalid link');
        if (['enabled','approved','exclusive','video_muted_by_default','logo_on_white'].includes(key)) {
          if (typeof value !== 'boolean') throw Error('Invalid flag');
        } else if (key === 'rotation_weight') {
          if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid weight');
        } else if (key === 'platforms') {
          if (!Array.isArray(value) || value.length > 2 || value.some(p => !['ios','android'].includes(p))) throw Error('Invalid platform');
        } else if (key === 'module' && Array.isArray(value)) {
          if (!value.length || value.length > 50 || value.some(v => typeof v !== 'string' || !v || v.length > 200)) throw Error('Invalid module list');
        } else if (['share_schedule','creative_overrides'].includes(key)) {
          if (!Array.isArray(value) || value.length > 200 || value.some(v => !v || typeof v !== 'object' || Array.isArray(v))) throw Error('Invalid schedule');
        } else if (typeof value !== 'string' || value.length > 4000) throw Error('Invalid text');
      }
    }
  }
  return data;
}
function name(type, id) { return catalog[type].find(row => row.id === id)?.name || id || 'Not set'; }
function localTime(value) {
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) return 'Invalid stored date';
  return date.toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}) + ' at ' +
    date.toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZoneName:'short'}).replace(/\s+([AP]M)/,'$1');
}
function selectionKey() { return 'campaign-library-selection-v1:' + (config.environment === 'test' ? '' : config.environment + ':') + user.uid; }
function restoreSelection() {
  remembered = {}; section = 'campaigns'; selected = null; archiveMode = false;
  try {
    const saved = JSON.parse(window.localStorage.getItem(selectionKey()));
    if (saved && ['sponsors','campaigns','creatives','drafts'].includes(saved.section)) {
      section = saved.section;
      for (const type of ['sponsors','campaigns','creatives','drafts']) {
        const id = saved.records?.[type];
        if (typeof id === 'string' && id.length <= 200 && !id.includes('/')) remembered[type] = id;
      }
    }
  } catch { /* Browsing still works when storage is unavailable. */ }
}
function rememberSelection() {
  if (!user || !catalog) return;
  try { window.localStorage.setItem(selectionKey(),JSON.stringify({section,records:remembered})); } catch {}
}
function chooseRow(rows) {
  const row = rows.find(row => row.id === selected) || rows.find(row => row.id === remembered[section]) || rows[0];
  selected = row?.id || null;
  if (row && !$('library-search').value.trim()) remembered[section] = row.id;
  rememberSelection(); return row;
}
function matchesSearch(row) {
  const query = $('library-search').value.trim().toLocaleLowerCase();
  let campaign, sponsor;
  if (section === 'creatives') campaign = catalog.campaigns.find(item => item.id === row.campaign_id);
  else if (section === 'campaigns') campaign = row;
  if (campaign) sponsor = catalog.sponsors.find(item => item.id === campaign.sponsor_id);
  return [row.id,row.name,row.target_id,row.kind,campaign?.id,campaign?.name,sponsor?.id,sponsor?.name]
    .filter(Boolean).join(' ').toLocaleLowerCase().includes(query);
}
function selectRecord(id) {
  selected = id; remembered[section] = id; detailTab = 'Overview'; rememberSelection(); render();
}
function detailField(list,title,value,wide = false) {
  const field = node('div',undefined,'detail-field' + (wide ? ' wide' : ''));
  field.append(node('dt',title),node('dd',value)); list.append(field); return field;
}
function display(key, value) {
  if (key === 'display_format') return value === 'fullscreen' ? 'Fullscreen' : 'Square';
  if (key === 'logo_on_white') return value === false ? 'Off (logo sits on the ad background)' : 'On';
  if (key === 'logo_background') return value || '#FFFFFF (white)';
  if (key === 'exam' && value == null) return 'All exams';
  if (key === 'module' && value == null) return 'All modules';
  if (value == null && DESIGN_KEYS.includes(key)) return 'Standard';
  if (value == null) return 'Not set';
  if (STYLE_KEYS.includes(key)) return (TEXT_STYLES.find(([option]) => option === value) || [value,value])[1];
  if (key === 'text_alignment') return (ALIGNMENTS.find(([option]) => option === value) || [value,value])[1];
  if (key === 'module' && Array.isArray(value)) return value.map(item => targetLabel('module',item) || item).join(', ');
  if (['placement','exam','module'].includes(key)) return targetLabel(key,value) ? targetLabel(key,value) + ' (' + value + ')' : String(value);
  if (['start_at','end_at'].includes(key)) {
    const when = new Date(value);
    return Number.isFinite(when.getTime()) ? localTime(value) : 'Invalid stored date';
  }
  if (key === 'sponsor_id') return name('sponsors', value) + '\nID: ' + value;
  if (key === 'campaign_id') return name('campaigns', value) + '\nID: ' + value;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (key === 'platforms') return value.map(p => p === 'ios' ? 'iOS' : 'Android').join(', ') || 'None';
  return String(value);
}
function detail(row) {
  ++campaignApprovalRequest; campaignApprovalPanel = null;
  ++activationRequest; activationPanel = null;
  ++approvalRequest; approvalPanel = null;
  ++resumeRequest; resumePanel = null;
  ++publishedPreviewRequest;
  ++rollbackRequest; rollbackPanel = null;
  const state = row.archived ? 'Archived \u00b7 Cannot serve ads' : [typeof row.approved === 'boolean' ? (row.approved ? (row.approved_by_override ? 'Approved by override' : 'Approved') : 'Not approved') : null,
    row.enabled ? 'Enabled' : 'Disabled'].filter(Boolean).join(' \u00b7 ');
  $('details').replaceChildren(detailHeader(row.name || row.id,row.id,state,row.archived ? '' : row.enabled ? 'on' : row.approved === false ? 'wait' : ''));
  const groups = section === 'campaigns' ? [
    ['Overview',['name','sponsor_id','approved','enabled']],
    ['Schedule',['start_at','end_at','share_schedule']],
    ['Targeting',['platforms','placement','exam','module','exclusive','creative_overrides']]
  ] : section === 'creatives' ? [
    ['Overview',['name','campaign_id','approved','enabled','rotation_weight']],
    ['Schedule',['start_at','end_at']],['Targeting',['platforms']],
    ['Content',['eyebrow_text','headline','body_text','cta_text','click_url','button_color','disclaimer_text','warning_title','warning_text','safety_link_text','safety_link_url']],
    ['Media',['display_format','media_type','image_url','video_url','video_poster_image_url','video_muted_by_default']],
    ['Design',DESIGN_KEYS]
  ] : [['Overview',fields[section]]];
  if (!groups.some(([title]) => title === detailTab)) detailTab = 'Overview';
  const panes = [], buttons = [], nav = node('nav',undefined,'detail-tabs');
  nav.setAttribute('aria-label','Record detail sections');
  if (groups.length > 1) $('details').append(nav);
  for (const [index,[title,keys]] of groups.entries()) {
  const list = node('dl',undefined,'detail-pane'); list.hidden = title !== detailTab;
  const button = node('button',title); button.type = 'button';
  button.setAttribute('aria-pressed',String(title === detailTab));
  button.onclick = () => { detailTab = title; panes.forEach((pane,i) => pane.hidden = i !== index); buttons.forEach((tab,i) => tab.setAttribute('aria-pressed',String(i === index))); };
  panes.push(list); buttons.push(button); nav.append(button);
  for (const key of keys) {
    const value = row[key];
    const field = node('div',undefined,'detail-field' + (['share_schedule','creative_overrides'].includes(key) ? ' wide' : ''));
    field.append(node('dt',labels[key]));
    const item = node('dd');
    if (['sponsor_id','campaign_id'].includes(key) && value != null) {
      item.append(document.createTextNode(name(key === 'sponsor_id' ? 'sponsors' : 'campaigns',value)),node('span','ID: ' + value,'field-id'));
    } else if (key === 'logo_url' && section === 'sponsors' && isUploadedLogo(value)) {
      const button = node('button','Show logo','secondary'); button.type = 'button';
      const status = node('p','Uploaded logo','muted'); status.setAttribute('role','status');
      const stage = node('div',undefined,'logo-stage');
      button.onclick = () => showSponsorLogo(row,button,status,stage);
      item.append(button,status,stage);
    } else if (key.endsWith('_url') && value && safeUrl(value)) {
      const link = node('a',value); link.href = value; link.target = '_blank'; link.rel = 'noopener noreferrer'; item.append(link);
    } else if (['share_schedule','creative_overrides'].includes(key)) {
      if (!value?.length) item.textContent = value == null ? 'Not set' : 'None';
      for (const entry of value || []) {
        const box = node('div',undefined,'nested');
        if (key === 'share_schedule') {
          box.append(node('p','Share: ' + (entry.percent ?? 'Not set') + '%'),
            node('p','Starts: ' + display('start_at',entry.start_at)),node('p','Ends: ' + display('end_at',entry.end_at)));
        } else {
          box.append(node('p','Placement: ' + (entry.placement ?? 'Not set')),
            node('p','Exam: ' + (entry.exam ?? 'All exams')),node('p','Module: ' + (entry.module ?? 'All modules')),
            node('p','Allowed creatives: ' + (entry.creative_ids || []).map(id => name('creatives',id)).join(', ')));
        }
        item.append(box);
      }
    } else item.textContent = display(key,value);
    field.append(item); list.append(field);
  }
  if (section === 'creatives' && title === 'Media') {
    for (const [slot,key,label] of [['image','image_url','image'],['video','video_url','video'],['poster','video_poster_image_url','cover']]) {
      if (!row[key]?.startsWith(config.publishedMediaPrefix + 'published/')) continue;
      const field = node('div',undefined,'detail-field wide');
      const button = node('button','Preview published ' + label); button.type = 'button';
      const status = node('p',undefined,'muted'); status.setAttribute('role','status');
      const stage = node('div');
      button.onclick = () => publishedMediaPreview(row,slot,button,status,stage);
      field.append(button,status,stage); list.append(field);
    }
  }
  $('details').append(list);
  }
  if (section === 'campaigns' || section === 'creatives') {
    // Each record has at most one open draft: reopen it rather than starting a second one.
    const openDraft = drafts.find(draft => draft.target_id === row.id && draft.status === 'draft');
    const edit = node('button',openDraft ? 'Open draft' : 'Edit as draft'); edit.className = 'related';
    edit.onclick = () => openDraft ? readDraft(openDraft.id,edit) : openEditor({kind:section === 'campaigns' ? 'campaign' : 'creative', target_id:row.id,
      fields:Object.fromEntries(fields[section].filter(key => !['approved','enabled'].includes(key)).map(key => [key,row[key]]))});
    $('details').append(edit);
  }
  if (section === 'sponsors' || section === 'campaigns') {
    const related = node('div',undefined,'related');
    const button = node('button',section === 'sponsors' ? 'View campaigns' : 'View creatives');
    button.onclick = () => {
      if (section === 'sponsors') { $('sponsor-filter').value = row.id; updateCampaigns(); section = 'campaigns'; }
      else { $('campaign-filter').value = row.id; section = 'creatives'; }
      selected = null; render();
    };
    related.append(button); $('details').append(related);
  }
  if (section === 'sponsors' && typeof row.enabled === 'boolean') {
    const edit = node('button','Edit sponsor','related'); edit.type = 'button';
    edit.onclick = () => sponsorEditPanel(row);
    $('details').append(edit);
    const action = row.enabled ? 'pause' : 'activate';
    const button = node('button',row.enabled ? 'Review sponsor pause' : 'Review sponsor activation','related'); button.type = 'button';
    button.onclick = () => {
      if (!user || !catalog || editor || sponsorStatusBusy !== null) return;
      if (sponsorStatusPanel) sponsorStatusPanel.remove();
      sponsorStatusPanel = node('section',undefined,'note'); sponsorStatusPanel.setAttribute('aria-label','Sponsor status review');
      $('details').append(sponsorStatusPanel); sponsorStatus(row,sponsorStatusPanel,action);
    };
    $('details').append(button);
  }
  if (section === 'campaigns') {
    const restore = node('button','Restore previous settings','related'); restore.type = 'button';
    restore.onclick = () => {
      if (rollbackBusyTicket !== null || !user || !catalog || editor) return;
      const panel = node('section',undefined,'note'); panel.style.marginTop = '24px'; panel.setAttribute('aria-label','Campaign restoration');
      if (rollbackPanel) rollbackPanel.remove(); rollbackPanel = panel; $('details').append(panel);
      rollbackCampaign(row,panel,'list');
    };
    $('details').append(restore);
  }
  if (section === 'campaigns' && row.enabled === true) {
    const pause = node('button','Pause campaign','related'); pause.type = 'button';
    pause.onclick = () => pauseCampaign(row,pause); $('details').append(pause);
  }
  if (section === 'campaigns' && row.enabled === false && row.approved === true) {
    const resume = node('button','Start delivery','related'); resume.type = 'button';
    resume.onclick = () => {
      if (resumeBusyTicket !== null || !user || !catalog || editor) return;
      if (resumePanel) resumePanel.remove();
      resumePanel = node('section',undefined,'note'); resumePanel.setAttribute('aria-label','Campaign resume review');
      $('details').append(resumePanel); resumeCampaign(row,resumePanel);
    };
    $('details').append(resume);
  }
  if (section === 'creatives' && row.enabled === true) {
    const pause = node('button','Pause creative','related'); pause.type = 'button';
    pause.onclick = () => pauseCreative(row,pause); $('details').append(pause);
  }
  if (section === 'creatives' && row.approved === false && row.enabled === false) {
    const approve = node('button','Approve','related'); approve.type = 'button';
    approve.onclick = () => {
      if (!user || !catalog || editor || approvalBusyTicket !== null) return;
      if (approvalPanel) approvalPanel.remove();
      approvalPanel = node('section',undefined,'note'); approvalPanel.setAttribute('aria-label','Creative approval review');
      $('details').append(approvalPanel); approveCreative(row,approvalPanel);
    };
    $('details').append(approve);
  }
  if (section === 'creatives' && row.approved === true && row.enabled === false) {
    const activate = node('button','Start delivery','related'); activate.type = 'button';
    activate.onclick = () => {
      if (!user || !catalog || editor || activationBusyTicket !== null) return;
      if (activationPanel) activationPanel.remove();
      activationPanel = node('section',undefined,'note'); activationPanel.setAttribute('aria-label','Creative activation review');
      $('details').append(activationPanel); activateCreative(row,activationPanel);
    };
    $('details').append(activate);
  }
  if (section === 'campaigns' && row.approved === false && row.enabled === false) {
    const approve = node('button','Approve','related'); approve.type = 'button';
    approve.onclick = () => {
      if (!user || !catalog || editor || campaignApprovalBusyTicket !== null) return;
      if (campaignApprovalPanel) campaignApprovalPanel.remove();
      campaignApprovalPanel = node('section',undefined,'note'); campaignApprovalPanel.setAttribute('aria-label','Campaign approval review');
      $('details').append(campaignApprovalPanel); approveCampaign(row,campaignApprovalPanel);
    };
    $('details').append(approve);
  }
  if (section === 'creatives') $('details').append(node('p','Weights control creative rotation within the selected campaign, not the campaign\u2019s exposure share.','muted detail-note'));
  arrangeDetailActions();
  recordActions(row,section === 'creatives' ? 'creative' : section === 'campaigns' ? 'campaign' : 'sponsor');
}
function detailHeader(title,id,status,tone) {
  const head = node('div',undefined,'detail-head'), text = node('div');
  text.append(node('h2',title,'workspace-title'),node('p',id,'record-id'));
  head.append(text,node('span',status,'status-pill' + (tone ? ' ' + tone : '')));
  return head;
}
// Gathers the panel's buttons into one row: everyday actions on the left, pausing on the right.
function arrangeDetailActions() {
  const details = $('details'), bar = node('div',undefined,'detail-actions');
  const left = node('div',undefined,'action-group'), right = node('div',undefined,'action-group end');
  for (const element of [...details.children]) {
    if (element.matches('button.related')) (/^(Pause|Review sponsor pause)/.test(element.textContent) ? right : left).append(element);
    else if (element.matches('div.related')) left.append(...element.children);
    else if (element.matches('.detail-note')) right.append(element);
  }
  const first = left.querySelector('button');
  if (first && /^(Edit as draft|Open draft)$/.test(first.textContent)) first.classList.add('primary');
  if (left.children.length || right.children.length) { bar.append(left,right); details.append(bar); }
}
// Archive, restore and delete stay one click away, in a clearly labelled section.
function moreActions(open) {
  const box = node('details',undefined,'lifecycle-actions'); box.open = open;
  box.append(node('summary','More actions: archive or delete')); return box;
}
function recordActions(row,kind) {
  const archived = row.archived === true;
  const area = moreActions(archived);
  const archive = node('button',archived ? 'Restore from archive' : 'Archive ' + kind);
  archive.type = 'button'; archive.disabled = !archived && row.enabled !== false;
  const remove = node('button','Delete ' + kind,'danger'); remove.type = 'button'; remove.disabled = !archived;
  for (const button of [archive,remove]) {
    const operation = button === remove ? 'delete' : archived ? 'restore' : 'archive';
    button.onclick = () => manageRecord(kind,row.id,operation,area);
  }
  area.append(archive,remove);
  if (!archived && row.enabled !== false) area.append(node('p','Pause this record before archiving it.','muted'));
  if (!archived) area.append(node('p','Archive a paused record before deleting it.','muted'));
  $('details').append(area);
  if (archived) for (const button of $('details').querySelectorAll('button.related')) {
    if (/^(Approve|Start delivery|Review .*activation|Restore previous settings)/.test(button.textContent)) button.disabled = true;
  }
}
async function manageRecord(kind,id,operation,area) {
  if (!user || !catalog || editor) return;
  const run = generation, uid = user.uid, active = () => generation === run && user?.uid === uid &&
    area.isConnected && selected === id;
  const panel = node('section',undefined,'note'); area.querySelector('.lifecycle-review')?.remove();
  panel.classList.add('lifecycle-review'); area.append(panel);
  panel.append(node('p','Checking linked records and report history...'));
  try {
    const prepared = (await requestRecordManage({action:'prepare',kind,target_id:id,operation})).data;
    if (!active()) return;
    if (prepared?.environment !== config.environment || prepared.kind !== kind || prepared.target_id !== id ||
        prepared.operation !== operation || !/^[0-9a-f]{64}$/.test(prepared.confirmation || '')) throw Error('Invalid review');
    panel.replaceChildren(node('h3','Review ' + operation),node('p',prepared.name),node('p',prepared.message));
    const confirm = node('button','Confirm ' + operation,operation === 'delete' ? 'danger' : '');
    confirm.type = 'button'; panel.append(confirm);
    confirm.onclick = async () => {
      if (!active() || confirm.disabled) return;
      if (operation === 'delete' && !window.confirm(prepared.message || 'Permanently delete this archived ' + kind + '? This cannot be undone.')) return;
      confirm.disabled = true; panel.append(node('p','Updating record...'));
      try {
        const receipt = (await requestRecordManage({action:operation,kind,target_id:id,
          confirmation:prepared.confirmation})).data;
        if (!active()) return;
        if (receipt?.environment !== config.environment || receipt.kind !== kind || receipt.target_id !== id ||
            receipt.operation !== operation || !/^[0-9a-f]{64}$/.test(receipt.history_id || '')) throw Error('Invalid receipt');
        // Come back to the same section, archive view and filters the action started from.
        const place = {section, archiveMode, status:$('record-status').value, search:$('library-search').value,
          sponsor:$('sponsor-filter').value, campaign:$('campaign-filter').value};
        await load(); if (user?.uid !== uid || !catalog) return;
        section = place.section; archiveMode = place.archiveMode; visibleCount = PAGE_SIZE;
        $('record-status').value = place.status; $('library-search').value = place.search;
        if ([...$('sponsor-filter').options].some(option => option.value === place.sponsor)) $('sponsor-filter').value = place.sponsor;
        updateCampaigns();
        if ([...$('campaign-filter').options].some(option => option.value === place.campaign)) $('campaign-filter').value = place.campaign;
        selected = operation === 'delete' ? null : id; render();
        notice(kind + ' ' + (operation === 'delete' ? 'deleted' : operation === 'archive' ? 'archived' : 'restored') + '.');
      } catch (error) {
        if (active()) panel.append(node('p',error?.code?.includes('aborted') ?
          'Something changed since this review. Refresh and review again.' :
          error?.code?.includes('failed-precondition') && error.message ? error.message :
          'Could not complete this action. Refresh the library and review linked records.'));
      } finally { confirm.disabled = false; }
    };
  } catch (error) {
    if (active()) panel.replaceChildren(node('p',error?.message || 'This record cannot be changed yet. Check linked records and delivery status.'));
  }
}
// Show the server's specific reason when a check is refused; otherwise the general explanation.
function checkReason(error, fallback) {
  const code = String(error?.code || '');
  const message = typeof error?.message === 'string' ? error.message.replace(/^Firebase: /,'').trim() : '';
  return (code.includes('invalid-argument') || code.includes('failed-precondition')) && message && message.length <= 600 ? message : fallback;
}
// The server's answer to "may this person approve this version?" Older servers send nothing.
function approvalRule(value) {
  if (value === undefined) return {status:'clear',blocked:false,override_allowed:false};
  if (!value || !['clear','self','unknown'].includes(value.status) || typeof value.blocked !== 'boolean' ||
      typeof value.override_allowed !== 'boolean') throw Error('Invalid approval rule');
  return value;
}
// Approval checkbox and button, plus the admin override reason when the server allows one.
function approvalControls(panel,rule,statement,buttonText,submit) {
  if (rule.blocked && !rule.override_allowed) {
    panel.append(node('p',rule.status === 'unknown' ?
      'You can\u2019t approve this version because the record can\u2019t show who changed it. Republish it to start a complete record, or ask an admin to approve it with an override.' :
      'You can\u2019t approve this version because you changed it. Ask a different admin or ads-team member to approve it.','approval-blocked'));
    return;
  }
  const check = node('input'); check.type = 'checkbox';
  const label = node('label'); label.append(check,document.createTextNode(statement));
  let reason = null;
  if (rule.override_allowed) {
    const box = node('div',undefined,'override-box'), id = 'override-reason-' + (++controlNumber);
    const title = node('label',rule.blocked ? 'Admin override reason (required)' : 'Admin override reason (optional in the test project)');
    title.htmlFor = id;
    reason = node('input'); reason.id = id; reason.maxLength = 500;
    reason.placeholder = 'For example: no second reviewer is available before launch';
    box.append(title,reason,node('p','10 to 500 characters. Saved with the approval and in the change history.','muted'));
    panel.append(box);
  }
  const confirm = node('button',rule.blocked ? 'Approve with admin override' : buttonText); confirm.type = 'button'; confirm.disabled = true;
  const ready = () => {
    const text = reason ? reason.value.trim() : '';
    confirm.disabled = !check.checked || (rule.blocked && text.length < 10) || (text.length > 0 && text.length < 10);
    if (reason && !rule.blocked) confirm.textContent = text ? 'Approve with admin override' : buttonText;
  };
  check.onchange = ready; if (reason) reason.oninput = ready;
  confirm.onclick = () => { if (!confirm.disabled) submit(reason && reason.value.trim() ? reason.value.trim() : null); };
  panel.append(label,confirm);
}
// Show the server's own explanation when a confirmed approval is refused.
function approvalRefusal(error,overrideReason) {
  const code = error?.code || '';
  if ((code.includes('failed-precondition') || code.includes('invalid-argument') ||
       (overrideReason && code.includes('permission-denied'))) && typeof error.message === 'string' && error.message) {
    return error.message.replace(/^Firebase: /,'').slice(0,600);
  }
  return null;
}
async function approveCampaign(row,panel,confirmation = null,preparedTicket = null,acknowledged = false,overrideReason = null) {
  if (!user || !catalog || editor || campaignApprovalBusyTicket !== null ||
      (confirmation && (!acknowledged || preparedTicket !== campaignApprovalRequest))) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++campaignApprovalRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'campaigns' && selected === row.id && campaignApprovalPanel === panel && ticket === campaignApprovalRequest && panel.isConnected;
  campaignApprovalBusyTicket = ticket;
  const status = node('p',confirmation ? 'Saving the confirmed campaign approval...' : 'Checking campaign settings and booking conflicts...');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); panel.replaceChildren(status);
  try {
    const data = (await requestCampaignApproval({action:confirmation ? 'approve' : 'prepare',target_id:row.id,
      ...(confirmation ? {confirmation,...(overrideReason ? {override_reason:overrideReason} : {})} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== true || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !/^[0-9a-f]{64}$/.test(data.settings_digest || '') ||
          !Number.isFinite(Date.parse(data.approved_at)) || (data.override != null && typeof data.override !== 'boolean')) throw Error('Invalid campaign approval receipt');
      await load();
      if (user?.uid === uid) notice('Campaign approved in the ' + config.projectLabel + (data.override ? ' with an admin override' : '') + '. Enabled remains No. Delivery requires separate activation and eligible allocation.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== false || data.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || !/^[0-9a-f]{64}$/.test(data.settings_digest || '') ||
        data.campaign?.id !== row.id || !Array.isArray(data.warnings) || data.warnings.length > 500 ||
        data.warnings.some(value => typeof value !== 'string' || value.length > 4000)) throw Error('Invalid campaign approval summary');
    const campaign = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[data.campaign],creatives:[]}).campaigns[0];
    if (campaign.approved !== false || campaign.enabled !== false) throw Error('Invalid campaign flags');
    const rule = approvalRule(data.approval_rule);
    panel.replaceChildren(node('h3','Review campaign approval'),node('p',
      'Only Approved changes from No to Yes. Enabled stays No. Review the exact sponsor, dates, platforms, targeting, exposure shares, and creative overrides. Nothing has been approved yet.'));
    const list = node('dl');
    for (const key of fields.campaigns) detailField(list,labels[key],reviewValue(key,campaign[key]),['share_schedule','creative_overrides'].includes(key));
    panel.append(list);
    if (data.warnings.length) {
      panel.append(node('h4','Warnings'));
      const warnings = node('ul'); for (const warning of data.warnings) warnings.append(node('li',warning)); panel.append(warnings);
    }
    panel.append(node('p','Approval does not enable delivery or reserve exposure. Publishing edits or restoring settings clears approval and disables the campaign. Confirmation rechecks the saved configuration.','muted'));
    approvalControls(panel,rule,' I reviewed these campaign settings and approve this version.','Confirm campaign approval',
      reason => approveCampaign(row,panel,data.confirmation,ticket,true,reason));
  } catch (error) {
    if (!active()) return;
    const refusal = confirmation && approvalRefusal(error,overrideReason);
    if (refusal) { panel.replaceChildren(node('p',refusal,'approval-blocked')); return; }
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff campaign approval access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Campaign approval could not be confirmed. Refresh the library and check Approved before retrying; the request may have completed. Changed settings require a new review.' :
      checkReason(error,'Campaign approval checks did not pass. Review sponsor status, dates, required settings, exposure conflicts, and the saved campaign. The campaign must be unapproved and disabled.')));
  } finally {
    if (campaignApprovalBusyTicket === ticket) campaignApprovalBusyTicket = null;
  }
}
async function activateCreative(row,panel,confirmation = null,preparedTicket = null) {
  if (!user || !catalog || editor || activationBusyTicket !== null ||
      (confirmation && preparedTicket !== activationRequest)) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++activationRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'creatives' && selected === row.id && activationPanel === panel && ticket === activationRequest && panel.isConnected;
  activationBusyTicket = ticket;
  const status = node('p',confirmation ? 'Enabling the confirmed creative...' : 'Checking approval, private media, and campaign status...');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); panel.replaceChildren(status);
  try {
    const data = (await requestCreativeActivation({action:confirmation ? 'activate' : 'prepare',target_id:row.id,
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.activated !== true || data.approved !== true || data.enabled !== true ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !/^[0-9a-f]{64}$/.test(data.content_digest || '') ||
          !Number.isFinite(Date.parse(data.activated_at))) throw Error('Invalid activation receipt');
      await load();
      if (user?.uid === uid) notice('Creative enabled in the ' + config.projectLabel + '. Approval preserved. Delivery still requires an active campaign and eligible schedule.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== true || data.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || data.creative?.id !== row.id ||
        !/^[0-9a-f]{64}$/.test(data.approval?.content_digest || '') ||
        typeof data.approval?.approved_by !== 'string' || !data.approval.approved_by || data.approval.approved_by.length > 200 ||
        !Number.isFinite(Date.parse(data.approval?.approved_at)) || !Array.isArray(data.warnings) ||
        data.warnings.length > 500 || data.warnings.some(value => typeof value !== 'string' || value.length > 4000)) throw Error('Invalid activation summary');
    const checked = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[data.campaign],creatives:[data.creative]});
    const creative = checked.creatives[0], campaign = checked.campaigns[0];
    if (creative.approved !== true || creative.enabled !== false || creative.campaign_id !== campaign.id ||
        !['image','video'].includes(creative.media_type)) throw Error('Invalid activation records');
    const slots = creative.media_type === 'image' ? {image:'image_url'} : {video:'video_url',poster:'video_poster_image_url'};
    if (!data.approval.media || Object.keys(data.approval.media).length !== Object.keys(slots).length) throw Error('Invalid approval evidence');
    for (const [slot,key] of Object.entries(slots)) {
      const evidence = data.approval.media[slot];
      if (!evidence || !/^published\/[0-9a-f]{64}$/.test(evidence.path || '') ||
          creative[key] !== config.publishedMediaPrefix + evidence.path ||
          !/^[0-9]{1,30}$/.test(evidence.generation || '') || !Number.isSafeInteger(evidence.size) || evidence.size <= 0 ||
          evidence.size > (slot === 'video' ? 50 : 10)*1024*1024 || !/^[A-Za-z0-9+/]{6}==$/.test(evidence.crc32c || '') ||
          !(slot === 'video' ? ['video/mp4'] : ['image/png','image/jpeg','image/webp']).includes(evidence.content_type)) throw Error('Invalid approved media');
    }
    panel.replaceChildren(node('h3','Review creative activation'),node('p',
      'Only Enabled changes from No to Yes. Approval and creative settings stay unchanged. This action does not approve or enable the parent campaign. Nothing has been activated yet.'));
    const list = node('dl');
    for (const key of fields.creatives) detailField(list,labels[key],reviewValue(key,creative[key]));
    detailField(list,'Parent campaign approved',display('approved',campaign.approved));
    detailField(list,'Parent campaign enabled',display('enabled',campaign.enabled));
    detailField(list,'Creative approved by',data.approval.approved_by);
    detailField(list,'Creative approved at',localTime(data.approval.approved_at));
    panel.append(list);
    if (data.warnings.length) {
      panel.append(node('h4','Warnings'));
      const warnings = node('ul'); for (const warning of data.warnings) warnings.append(node('li',warning)); panel.append(warnings);
    }
    for (const slot of Object.keys(slots)) panel.append(node('p','Verified private ' + (slot === 'poster' ? 'video cover' : slot) + ' version: ' + data.approval.media[slot].generation,'muted'));
    panel.append(node('p','The saved content and private media match their recorded approval. Confirming rechecks them, staff access, dates, platforms, and current campaign configuration.','muted'));
    const confirm = node('button','Confirm creative activation'); confirm.type = 'button';
    confirm.onclick = () => activateCreative(row,panel,data.confirmation,ticket);
    panel.append(confirm);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff activation access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Activation could not be confirmed. Refresh the library and check Enabled before retrying; the request may have completed. Changed content, media, or approval requires a new review.' :
      checkReason(error,'Activation checks did not pass. Review the saved approval, private media, sponsor, dates, and platforms. Creatives without recorded approval must be reviewed and approved first.')));
  } finally {
    if (activationBusyTicket === ticket) activationBusyTicket = null;
  }
}
async function approveCreative(row,panel,confirmation = null,preparedTicket = null,acknowledged = false,overrideReason = null) {
  if (!user || !catalog || editor || approvalBusyTicket !== null ||
      (confirmation && (!acknowledged || preparedTicket !== approvalRequest))) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++approvalRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'creatives' && selected === row.id && approvalPanel === panel && ticket === approvalRequest && panel.isConnected;
  approvalBusyTicket = ticket;
  const status = node('p',confirmation ? 'Saving the confirmed creative approval...' : 'Checking saved content and private media...');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); panel.replaceChildren(status);
  try {
    const data = (await requestCreativeApproval({action:confirmation ? 'approve' : 'prepare',target_id:row.id,
      ...(confirmation ? {confirmation,...(overrideReason ? {override_reason:overrideReason} : {})} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== true || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !/^[0-9a-f]{64}$/.test(data.content_digest || '') ||
          !Number.isFinite(Date.parse(data.approved_at)) || (data.override != null && typeof data.override !== 'boolean')) throw Error('Invalid approval receipt');
      await load();
      if (user?.uid === uid) notice('Creative approved in the ' + config.projectLabel + (data.override ? ' with an admin override' : '') + '. Enabled remains No. It will not serve until separately activated.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== false || data.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || !/^[0-9a-f]{64}$/.test(data.content_digest || '') ||
        data.creative?.id !== row.id) throw Error('Invalid approval summary');
    const creative = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[],creatives:[data.creative]}).creatives[0];
    if (creative.approved !== false || creative.enabled !== false || !['image','video'].includes(creative.media_type)) throw Error('Invalid creative');
    const rule = approvalRule(data.approval_rule);
    const slots = creative.media_type === 'image' ? {image:'image_url'} : {video:'video_url',poster:'video_poster_image_url'};
    if (!data.media || Object.keys(data.media).length !== Object.keys(slots).length || !Array.isArray(data.warnings) ||
        data.warnings.length > 500 || data.warnings.some(value => typeof value !== 'string' || value.length > 4000)) throw Error('Invalid media evidence');
    for (const [slot,key] of Object.entries(slots)) {
      const evidence = data.media[slot];
      if (!evidence || !/^published\/[0-9a-f]{64}$/.test(evidence.path || '') ||
          creative[key] !== config.publishedMediaPrefix + evidence.path ||
          !/^[0-9]{1,30}$/.test(evidence.generation || '') || !Number.isSafeInteger(evidence.size) || evidence.size <= 0 ||
          evidence.size > (slot === 'video' ? 50 : 10)*1024*1024 || !/^[A-Za-z0-9+/]{6}==$/.test(evidence.crc32c || '') ||
          !(slot === 'video' ? ['video/mp4'] : ['image/png','image/jpeg','image/webp']).includes(evidence.content_type)) throw Error('Invalid private media');
    }
    panel.replaceChildren(node('h3','Review creative approval'),node('p',
      'Approval changes from No to Yes. Enabled stays No. Review the saved content, destination, dates, platforms, and media before confirming. Nothing has been approved yet.'));
    const list = node('dl');
    for (const key of fields.creatives) detailField(list,labels[key],reviewValue(key,creative[key]));
    panel.append(list);
    if (data.warnings.length) {
      panel.append(node('h4','Warnings'));
      const warnings = node('ul'); for (const warning of data.warnings) warnings.append(node('li',warning)); panel.append(warnings);
    }
    for (const [slot,key] of Object.entries(slots)) {
      const label = slot === 'poster' ? 'video cover' : slot;
      panel.append(node('p','Private ' + label + ' version: ' + data.media[slot].generation,'muted'));
      const preview = node('button','Preview saved ' + label); preview.type = 'button';
      const previewStatus = node('p',undefined,'muted'); previewStatus.setAttribute('role','status');
      const stage = node('div');
      preview.onclick = () => publishedMediaPreview(creative,slot,preview,previewStatus,stage);
      panel.append(preview,previewStatus,stage);
    }
    panel.append(node('p','Private file versions were checked. Image appearance and video playback require your review. Publishing edits will clear approval and disable this creative.','muted'));
    approvalControls(panel,rule,' I reviewed this content, destination, and saved media and approve this version.','Confirm creative approval',
      reason => approveCreative(row,panel,data.confirmation,ticket,true,reason));
  } catch (error) {
    if (!active()) return;
    const refusal = confirmation && approvalRefusal(error,overrideReason);
    if (refusal) { panel.replaceChildren(node('p',refusal,'approval-blocked')); return; }
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff approval access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Approval could not be confirmed. Refresh the library and check Approved before retrying; the request may have completed. Changed content or media requires a new review.' :
      checkReason(error,'Approval checks did not pass. This flow requires an unapproved, disabled creative with complete content, valid dates, and uploaded private media. Refresh the library and review the saved record.')));
  } finally {
    if (approvalBusyTicket === ticket) approvalBusyTicket = null;
  }
}
async function resumeCampaign(row,panel,confirmation = null,preparedTicket = null) {
  if (!user || !catalog || editor || resumeBusyTicket !== null ||
      (preparedTicket !== null && preparedTicket !== resumeRequest)) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++resumeRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'campaigns' && selected === row.id && resumePanel === panel && ticket === resumeRequest && panel.isConnected;
  resumeBusyTicket = ticket;
  const status = node('p',confirmation ? 'Resuming the confirmed campaign...' : 'Checking campaign eligibility...');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); panel.replaceChildren(status);
  try {
    const data = (await requestCampaignResume({action:confirmation ? 'resume' : 'prepare',target_id:row.id,
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.resumed !== true || data.enabled !== true ||
          data.approved !== true || data.approval_verified !== true || !/^[0-9a-f]{64}$/.test(data.settings_digest || '') ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !Number.isFinite(Date.parse(data.resumed_at))) throw Error('Invalid resume receipt');
      await load();
      if (user?.uid === uid) notice('Campaign enabled in the ' + config.projectLabel + ' after approval and private-media verification. Delivery follows its saved schedule and targeting.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.enabled !== false || data.approved !== true ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || !data.campaign || data.campaign.id !== row.id) throw Error('Invalid resume summary');
    const campaign = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[data.campaign],creatives:[]}).campaigns[0];
    if (campaign.enabled !== false || campaign.approved !== true || !campaign.platforms?.length ||
        !data.eligible_creatives || Object.keys(data.eligible_creatives).length !== campaign.platforms.length ||
        !campaign.platforms.every(platform => Array.isArray(data.eligible_creatives[platform]) &&
          data.eligible_creatives[platform].length > 0 && data.eligible_creatives[platform].length <= 500 &&
          data.eligible_creatives[platform].every(id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,128}$/.test(id)))) throw Error('Invalid eligibility summary');
    if (data.approval_verified !== true || !/^[0-9a-f]{64}$/.test(data.campaign_approval?.settings_digest || '') ||
        typeof data.campaign_approval?.approved_by !== 'string' || !data.campaign_approval.approved_by ||
        data.campaign_approval.approved_by.length > 200 || !Number.isFinite(Date.parse(data.campaign_approval?.approved_at)) ||
        !Array.isArray(data.verified_creatives) || data.verified_creatives.length > 500) throw Error('Missing verified approvals');
    const expectedIds = new Set(campaign.platforms.flatMap(platform => data.eligible_creatives[platform]));
    const verifiedIds = new Set();
    for (const approved of data.verified_creatives) {
      if (!approved || !expectedIds.has(approved.id) || verifiedIds.has(approved.id) ||
          !/^[0-9a-f]{64}$/.test(approved.content_digest || '') || typeof approved.approved_by !== 'string' ||
          !approved.approved_by || approved.approved_by.length > 200 || !Number.isFinite(Date.parse(approved.approved_at)) ||
          !approved.media || !['image','poster,video'].includes(Object.keys(approved.media).sort().join(','))) throw Error('Invalid verified creative approval');
      verifiedIds.add(approved.id);
      for (const [slot,evidence] of Object.entries(approved.media)) {
        if (!evidence || !/^published\/[0-9a-f]{64}$/.test(evidence.path || '') ||
            !/^[0-9]{1,30}$/.test(evidence.generation || '') || !Number.isSafeInteger(evidence.size) || evidence.size <= 0 ||
            evidence.size > (slot === 'video' ? 50 : 10)*1024*1024 || !/^[A-Za-z0-9+/]{6}==$/.test(evidence.crc32c || '') ||
            !(slot === 'video' ? ['video/mp4'] : ['image/png','image/jpeg','image/webp']).includes(evidence.content_type)) throw Error('Invalid verified private media');
      }
    }
    if (verifiedIds.size !== expectedIds.size) throw Error('Incomplete verified creative coverage');
    panel.replaceChildren(node('h3','Review campaign activation or resume'),
      node('p','Only Enabled changes from No to Yes. Approval and all settings below stay unchanged. Nothing has resumed yet.'));
    const list = node('dl');
    for (const key of fields.campaigns) detailField(list,labels[key],reviewValue(key,campaign[key]));
    panel.append(list);
    for (const platform of campaign.platforms) panel.append(node('p',
      (platform === 'ios' ? 'iOS' : 'Android') + ' eligible creatives: ' + data.eligible_creatives[platform].map(id => name('creatives',id)).join(', ')));
    panel.append(node('p','Campaign settings match the approval recorded on ' + localTime(data.campaign_approval.approved_at) + '.','muted'));
    for (const approved of data.verified_creatives) {
      panel.append(node('p','Verified creative: ' + name('creatives',approved.id) + ' (approved ' + localTime(approved.approved_at) + ').'));
      for (const [slot,evidence] of Object.entries(approved.media)) panel.append(node('p',
        'Verified private ' + (slot === 'poster' ? 'video cover' : slot) + ' version: ' + evidence.generation,'muted'));
    }
    panel.append(node('p','Recorded campaign approval, each eligible creative approval, current private-media versions, sponsor status, dates, coverage, allocation, and booking conflicts were checked. This does not retest visual playback. Confirmation rechecks the current configuration.','muted'));
    const confirm = node('button','Confirm resume campaign'); confirm.type = 'button';
    confirm.onclick = () => resumeCampaign(row,panel,data.confirmation,ticket);
    panel.append(confirm);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff resume access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Resume could not be confirmed. Refresh the library and check Enabled before trying again; the request may have completed.' :
      checkReason(error,'Activation or resume checks did not pass. Review recorded campaign and creative approvals, uploaded private media, sponsor status, dates, coverage, and positive exposure allocation. Older records without recorded approvals require review before resuming.')));
  } finally {
    if (resumeBusyTicket === ticket) resumeBusyTicket = null;
  }
}
async function pauseCampaign(row,button) {
  if (!user || !catalog || editor || campaignPauseBusy || row.enabled !== true) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++pauseRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog &&
    ticket === pauseRequest && !editor;
  campaignPauseBusy = true; button.disabled = true;
  let sent = false;
  try {
    const summary = (await requestCampaignPause({action:'prepare',target_id:row.id})).data;
    if (!active() || section !== 'campaigns' || selected !== row.id) return;
    if (summary?.environment !== config.environment || summary.target_id !== row.id || summary.enabled !== true ||
        typeof summary.name !== 'string' || !summary.name || summary.name.length > 200 ||
        !/^[0-9a-f]{64}$/.test(summary.confirmation || '')) throw Error('Invalid pause summary');
    if (!window.confirm('Pause \u201c' + summary.name + '\u201d?\n\nThis stops new ad selections for this campaign. Ads already displayed may finish. Approval, dates, targeting, and exposure share stay unchanged.')) return;
    if (!active()) return;
    sent = true;
    const receipt = (await requestCampaignPause({action:'pause',target_id:row.id,confirmation:summary.confirmation})).data;
    if (!active()) return;
    if (receipt?.environment !== config.environment || receipt.target_id !== row.id || receipt.paused !== true || receipt.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(receipt.history_id || '') || !Number.isFinite(Date.parse(receipt.paused_at))) throw Error('Invalid pause receipt');
    await load();
    if (user?.uid === uid) notice('Campaign paused in the ' + config.projectLabel + '. New ad selections for it are stopped.');
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff pause access could not be confirmed. Sign in with an approved account.',true); return;
    }
    notice(error?.code?.includes('aborted') ? 'The campaign changed. Refresh the library and confirm its pause again.' :
      error?.code?.includes('failed-precondition') ? 'This campaign is already disabled or its state needs review. Refresh the library.' :
      sent ? 'Pause could not be confirmed. Refresh the library to check Enabled before trying again; the request may have completed.' :
      'A pause confirmation could not be prepared. Refresh the library and try again.',true);
  } finally {
    button.disabled = false;
    if (pauseRequest === ticket) campaignPauseBusy = false;
  }
}
async function sponsorStatus(row,panel,action,prepared = null,preparedTicket = null) {
  if (!user || !catalog || editor || sponsorStatusBusy !== null || !['activate','pause'].includes(action) ||
      (prepared && preparedTicket !== sponsorStatusRequest)) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++sponsorStatusRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'sponsors' && selected === row.id && sponsorStatusPanel === panel && panel.isConnected && ticket === sponsorStatusRequest;
  sponsorStatusBusy = ticket;
  panel.replaceChildren();
  const status = node('p',prepared ? (action === 'activate' ? 'Activating sponsor...' : 'Pausing sponsor...') : 'Preparing sponsor review...');
  status.setAttribute('role','status'); status.setAttribute('aria-live','polite'); panel.append(status);
  const callable = action === 'activate' ? requestSponsorActivate : requestSponsorPause;
  try {
    const data = (await callable({action:prepared ? action : 'prepare',target_id:row.id,
      ...(prepared ? {confirmation:prepared.confirmation} : {})})).data;
    if (!active()) return;
    if (prepared) {
      const enabled = action === 'activate';
      if (data?.environment !== config.environment || data.target_id !== row.id || data.enabled !== enabled ||
          data[enabled ? 'activated' : 'paused'] !== true || data[enabled ? 'activated_by' : 'paused_by'] !== uid ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !Number.isFinite(Date.parse(data[enabled ? 'activated_at' : 'paused_at']))) throw Error('Invalid sponsor status receipt');
      if (enabled && (data.approval_verified !== true || !Array.isArray(data.potential_campaign_ids) ||
          JSON.stringify([...data.potential_campaign_ids].sort()) !== JSON.stringify([...prepared.campaignIds].sort()))) throw Error('Invalid activation evidence');
      await load();
      if (user?.uid !== uid || generation !== run + 1 || !catalog) return;
      section = 'sponsors'; selected = row.id; remembered.sponsors = row.id;
      $('sponsor-filter').value = 'all'; $('campaign-filter').value = 'all'; $('record-status').value = 'all'; $('library-search').value = '';
      rememberSelection(); render();
      const result = node('p',enabled ? 'Sponsor activated in the ' + config.projectLabel + '. Campaign and creative settings were preserved.' :
        'Sponsor paused in the ' + config.projectLabel + '. New ad selections across its campaigns are stopped; campaign and creative settings were preserved.');
      result.setAttribute('role','status'); $('details').append(result); return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.enabled !== (action === 'pause') ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '')) throw Error('Invalid sponsor review');
    let sponsor, linked = [], campaignIds = [];
    if (action === 'activate') {
      if (data.approval_verified !== true || !Array.isArray(data.linked_campaigns) || data.linked_campaigns.length > 500 ||
          !Array.isArray(data.warnings) || data.warnings.length > 10 || data.warnings.some(v => typeof v !== 'string' || v.length > 1000)) throw Error('Invalid activation review');
      const checked = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),sponsors:[data.sponsor],campaigns:data.linked_campaigns,creatives:[]});
      sponsor = checked.sponsors[0]; linked = data.linked_campaigns;
      if (sponsor.id !== row.id || sponsor.enabled !== false || sponsor.name !== row.name || sponsor.logo_url !== row.logo_url ||
          new Set(linked.map(c => c.id)).size !== linked.length || linked.some(c => c.sponsor_id !== row.id || typeof c.may_deliver !== 'boolean' || typeof c.scheduled_for_later !== 'boolean')) throw Error('Mismatched sponsor review');
      const knownLinked = currentCatalog.campaigns.filter(c => c.sponsor_id === row.id);
      if (JSON.stringify(knownLinked.map(c => c.id).sort()) !== JSON.stringify(linked.map(c => c.id).sort()) ||
          linked.some(c => c.may_deliver && (c.approved !== true || c.enabled !== true) || c.scheduled_for_later && !c.may_deliver)) throw Error('Incomplete linked campaign review');
      campaignIds = linked.filter(c => c.may_deliver).map(c => c.id);
      const proofs = data.verified_campaign_approvals, creatives = data.verified_creative_approvals;
      if (!proofs || typeof proofs !== 'object' || Array.isArray(proofs) || !creatives || typeof creatives !== 'object' || Array.isArray(creatives) ||
          JSON.stringify(Object.keys(proofs).sort()) !== JSON.stringify([...campaignIds].sort()) || Object.keys(creatives).length > 500) throw Error('Missing verified approvals');
      for (const proof of Object.values(proofs)) {
        if (!/^[0-9a-f]{64}$/.test(proof?.settings_digest || '') || typeof proof.approved_by !== 'string' || !proof.approved_by || !Number.isFinite(Date.parse(proof.approved_at))) throw Error('Invalid campaign approval');
      }
      for (const [id,proof] of Object.entries(creatives)) {
        const creative = currentCatalog.creatives.find(c => c.id === id);
        if (!creative || !campaignIds.includes(creative.campaign_id) || !/^[0-9a-f]{64}$/.test(proof?.content_digest || '') ||
            typeof proof.approved_by !== 'string' || !proof.approved_by || !Number.isFinite(Date.parse(proof.approved_at)) ||
            !proof.media || typeof proof.media !== 'object' || Array.isArray(proof.media)) throw Error('Invalid creative approval');
        const slots = creative.media_type === 'image' ? ['image'] : ['poster','video'];
        if (JSON.stringify(Object.keys(proof.media).sort()) !== JSON.stringify([...slots].sort())) throw Error('Missing private media evidence');
        for (const [slot,media] of Object.entries(proof.media)) {
          if (!/^published\/[0-9a-f]{64}$/.test(media?.path || '') || !/^[0-9]{1,30}$/.test(media.generation || '') ||
              !Number.isInteger(media.size) || media.size <= 0 || media.size > (slot === 'video' ? 50 : 10)*1024*1024 ||
              !(slot === 'video' ? ['video/mp4'] : ['image/jpeg','image/png','image/webp']).includes(media.content_type) ||
              !/^[A-Za-z0-9+/]{6}==$/.test(media.crc32c || '')) throw Error('Invalid private media evidence');
        }
      }
      if (campaignIds.some(id => !Object.keys(creatives).some(key => currentCatalog.creatives.find(c => c.id === key)?.campaign_id === id))) throw Error('Missing campaign creative proof');
    } else {
      if (typeof data.name !== 'string' || data.name !== row.name || !data.name || data.name.length > 200) throw Error('Invalid sponsor pause review');
      sponsor = row;
    }
    panel.replaceChildren(node('h3',action === 'activate' ? 'Review sponsor activation' : 'Review sponsor pause'),
      node('p','Name: ' + sponsor.name),node('p','Sponsor ID: ' + row.id));
    if (action === 'activate') {
      panel.append(node('p','Logo link: ' + sponsor.logo_url),node('p','Only Enabled changes from No to Yes. Campaign and creative settings stay unchanged. Nothing has been activated yet.'));
      if (!linked.length) panel.append(node('p','No linked campaigns. Enabling this sponsor alone will not serve any ads.'));
      for (const campaign of linked) {
        panel.append(node('p',campaign.name + ' (ID: ' + campaign.id + ') — ' +
          (campaign.may_deliver ? (campaign.scheduled_for_later ? 'May deliver during its future schedule.' : 'May deliver now or during its remaining schedule.') : 'Not eligible to deliver under its current flags, dates, or allocation.') +
          ' Approved: ' + (campaign.approved ? 'Yes' : 'No') + '. Enabled: ' + (campaign.enabled ? 'Yes' : 'No') + '.'));
      }
      for (const warning of data.warnings) panel.append(node('p',warning));
      panel.append(node('p','Relevant recorded approvals and private media versions were checked. Confirming rechecks current settings.'));
    } else panel.append(node('p','Only Enabled changes from Yes to No. This stops new ad selections across all campaigns belonging to this sponsor. Ads already displayed may finish. Campaign and creative settings stay unchanged. Nothing has been paused yet.'));
    const confirm = node('button',action === 'activate' ? 'Confirm sponsor activation' : 'Confirm sponsor pause'); confirm.type = 'button';
    confirm.onclick = () => { if (active()) sponsorStatus(row,panel,action,{confirmation:data.confirmation,campaignIds},ticket); };
    panel.append(confirm);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Sponsor status access requires enabled admin or ads-team authorization. Sign in again.',true); return;
    }
    status.setAttribute('role','alert');
    status.textContent = error?.code?.includes('aborted') ? 'The sponsor or linked delivery settings changed. Refresh the library and review again.' : prepared ?
      'The change could not be confirmed. Refresh the library to check Enabled before trying again; the request may have completed.' : action === 'activate' ?
      'Activation review could not be prepared. Check sponsor status, linked campaign and creative approvals, private media, dates, coverage, booking conflicts, and service access. Older records need recorded approval before reactivation.' :
      'Pause review could not be prepared. Refresh the library and check sponsor status and service access.';
  } finally { if (sponsorStatusBusy === ticket) sponsorStatusBusy = null; }
}
function sponsorCreateLock(busy) {
  sponsorCreateBusy = busy;
  $('sponsor-create-fields').disabled = busy;
  $('sponsor-create-review').disabled = busy;
  $('sponsor-create-close').disabled = busy;
}
// A colour picker plus a typed colour code (e.g. #F4F1EA) that stay in step.
function colourPair(initial, label) {
  const wrap = node('span',undefined,'colour-field'), picker = node('input'), text = node('input');
  picker.type = 'color'; picker.value = initial; picker.setAttribute('aria-label',label + ' picker');
  text.maxLength = 7; text.value = initial; text.setAttribute('aria-label',label + ' code');
  picker.oninput = () => { text.value = picker.value.toUpperCase(); text.dispatchEvent(new Event('input',{bubbles:true})); };
  text.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) picker.value = text.value; };
  wrap.append(picker,text);
  return {wrap, read:() => text.value.trim().toUpperCase(), valid:() => /^#[0-9A-F]{6}$/i.test(text.value.trim())};
}
// Sponsor logos are uploaded files, copied into delivery storage when the sponsor is saved.
const LOGO_TYPES = ['image/jpeg','image/png','image/webp'], LOGO_LIMIT = 2 * 1024 * 1024;
function isUploadedLogo(value) { return typeof value === 'string' && value.startsWith(config.publishedMediaPrefix + 'published/'); }
function logoProblem(file) {
  if (!file) return 'Choose a logo file.';
  if (!LOGO_TYPES.includes(file.type) || !file.size || file.size > LOGO_LIMIT || file.name.length > 200) return 'Choose a JPEG, PNG, or WebP logo up to 2 MB.';
  return '';
}
function showLocalLogo(file, image) {
  if (image.dataset.url) URL.revokeObjectURL(image.dataset.url);
  if (!file || logoProblem(file)) { image.hidden = true; image.removeAttribute('src'); delete image.dataset.url; return; }
  image.dataset.url = URL.createObjectURL(file); image.src = image.dataset.url; image.hidden = false;
}
async function uploadLogo(file, status) {
  const problem = logoProblem(file); if (problem) throw Object.assign(Error(problem),{shown:true});
  status.textContent = 'Uploading logo\u2026';
  const prepared = (await prepareUpload({draft_id:null,slot:'logo',name:file.name,size:file.size,content_type:file.type})).data;
  const url = new URL(prepared.upload_url);
  if (prepared.environment !== config.environment || !/^[0-9a-f]{32}$/.test(prepared.asset?.id || '') || prepared.asset.slot !== 'logo' ||
      url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com' || url.username || url.password) throw Error('Invalid upload response');
  await new Promise((resolve,reject) => {
    const request = new XMLHttpRequest();
    request.open('PUT',url.href); request.setRequestHeader('Content-Type',file.type); request.timeout = 5 * 60 * 1000;
    request.onload = () => request.status >= 200 && request.status < 300 ? resolve() : reject(Error('Storage returned HTTP ' + request.status));
    request.onerror = request.ontimeout = request.onabort = () => reject(Error('Upload interrupted'));
    request.send(file);
  });
  status.textContent = 'Checking the logo\u2026';
  const done = (await completeUpload({asset_id:prepared.asset.id})).data;
  if (done.environment !== config.environment || done.asset?.id !== prepared.asset.id || done.asset.status !== 'ready') throw Error('Invalid completion');
  return prepared.asset.id;
}
async function showSponsorLogo(row,button,status,stage) {
  const id = row.id, run = generation;
  const active = () => generation === run && section === 'sponsors' && selected === id;
  button.disabled = true; status.textContent = 'Loading logo\u2026';
  try {
    const data = (await requestPublishedPreview({sponsor_id:id})).data, url = new URL(data?.url);
    if (!active()) return;
    if (data.environment !== config.environment || data.sponsor_id !== id || data.is_preview !== true || data.display_recorded !== false ||
        url.origin + url.pathname !== row.logo_url || !url.searchParams.has('X-Goog-Signature')) throw Error('Invalid preview');
    const image = node('img'); image.src = url.href; image.alt = (row.name || 'Sponsor') + ' logo'; image.referrerPolicy = 'no-referrer';
    stage.replaceChildren(image); status.textContent = 'Uploaded logo. Preview only.';
  } catch (error) {
    if (active()) status.textContent = 'The logo could not be shown' + (error?.code ? ' (' + String(error.code).replace(/^functions\//,'') + ')' : '') + '.';
  } finally { if (active()) button.disabled = false; }
}
function sponsorEditPanel(row) {
  if (!user || !catalog || editor || section !== 'sponsors' || selected !== row.id) return;
  const existing = $('sponsor-edit-panel'); if (existing) existing.remove();
  const panel = node('section',undefined,'note'); panel.id = 'sponsor-edit-panel';
  panel.append(node('h3','Edit sponsor'));
  const form = node('form'), nameLabel = node('label','Name'), logoLabel = node('label','Replace logo (optional)');
  const nameInput = node('input'), logoInput = node('input'), logoImage = node('img',undefined,'logo-preview');
  nameInput.required = true; nameInput.maxLength = 200;
  logoInput.type = 'file'; logoInput.accept = LOGO_TYPES.join(','); logoImage.hidden = true; logoImage.alt = 'New logo preview';
  nameInput.value = row.name;
  nameLabel.append(nameInput); logoLabel.append(logoInput,node('small','JPEG, PNG or WebP \u00b7 up to 2 MB. Leave empty to keep the current logo.','field-help'),logoImage);
  // Whether the logo sits on a white card in the ad (the default) or directly on the navy background.
  const whiteLabel = node('label',undefined,'checkbox-line'), whiteInput = node('input'), onWhite = row.logo_on_white !== false;
  whiteInput.type = 'checkbox'; whiteInput.checked = onWhite;
  whiteLabel.append(whiteInput,document.createTextNode(' Show a background card behind the logo'));
  const startColour = row.logo_background || '#FFFFFF', colour = colourPair(startColour,'Logo background colour');
  const colourLabel = node('label','Logo background colour'); colourLabel.append(colour.wrap); colourLabel.hidden = !onWhite;
  whiteInput.addEventListener('change',() => { colourLabel.hidden = !whiteInput.checked; });
  let uploaded = null;
  const status = node('p'); status.setAttribute('role','status');
  const review = node('button','Review changes'); review.type = 'submit';
  const cancel = node('button','Cancel','related'); cancel.type = 'button';
  const summary = node('div');
  form.append(nameLabel,logoLabel,whiteLabel,colourLabel,review,cancel,status,summary); panel.append(form); $('details').append(panel);
  let busy = false, ticket = 0;
  cancel.onclick = () => { ++ticket; panel.remove(); };
  nameInput.oninput = whiteInput.onchange = colour.wrap.oninput = () => { ++ticket; summary.replaceChildren(); status.textContent = ''; };
  logoInput.onchange = () => {
    ++ticket; uploaded = null; summary.replaceChildren();
    const file = logoInput.files?.[0]; showLocalLogo(file,logoImage);
    status.textContent = file ? logoProblem(file) : '';
  };
  form.onsubmit = async event => {
    event.preventDefault(); if (busy || !form.reportValidity()) return;
    const file = logoInput.files?.[0], name = nameInput.value.trim(), white = whiteInput.checked;
    if (white && !colour.valid()) { status.textContent = 'Enter a background colour like #FFFFFF.'; return; }
    const bg = white ? colour.read() : startColour, bgChanged = white && bg !== startColour;
    if (name === row.name && !file && white === onWhite && !bgChanged) { status.textContent = 'Change the name, logo, or logo background to continue.'; return; }
    if (file && logoProblem(file)) { status.textContent = logoProblem(file); return; }
    const run = generation, uid = user.uid, id = row.id, current = ++ticket;
    const active = () => generation === run && user?.uid === uid && panel.isConnected &&
      section === 'sponsors' && selected === id && ticket === current;
    busy = true; review.disabled = true; summary.replaceChildren(); status.textContent = 'Preparing sponsor review...';
    try {
      if (file && !uploaded) uploaded = await uploadLogo(file,status);
      if (!active()) return;
      const fields = {name, ...(file ? {logo_asset_id:uploaded} : {}), ...(white !== onWhite ? {logo_on_white:white} : {}), ...(bgChanged ? {logo_background:bg} : {})};
      status.textContent = 'Preparing sponsor review...';
      const prepared = (await requestSponsorEdit({action:'prepare',target_id:id,fields})).data;
      if (!active()) return;
      if (prepared?.environment !== config.environment || prepared.target_id !== id ||
          !/^[0-9a-f]{64}$/.test(prepared.confirmation || '') || prepared.after?.name !== name ||
          (file ? !isUploadedLogo(prepared.after?.logo_url) : prepared.after?.logo_url !== row.logo_url) ||
          prepared.after?.enabled !== row.enabled || (prepared.after?.logo_on_white ?? true) !== white ||
          (bgChanged && prepared.after?.logo_background !== bg)) throw Error('Invalid review');
      summary.append(node('p','Name: ' + (name === row.name ? name + ' (unchanged)' : row.name + ' \u2192 ' + name)),
        node('p','Logo: ' + (file ? 'replaced with ' + file.name : 'unchanged')),
        node('p','Background card behind logo: ' + (white ? 'On, ' + bg : 'Off') + (white === onWhite && !bgChanged ? ' (unchanged)' : '')),
        node('p','Enabled remains ' + (row.enabled ? 'Yes' : 'No') + '.'));
      const confirm = node('button','Confirm sponsor changes'); confirm.type = 'button'; summary.append(confirm);
      confirm.onclick = async () => {
        if (busy || !active() || name !== nameInput.value.trim() || file !== logoInput.files?.[0] || white !== whiteInput.checked ||
            (white && colour.read() !== bg)) return;
        busy = true; confirm.disabled = review.disabled = cancel.disabled = true; status.textContent = 'Saving sponsor changes...';
        try {
          const receipt = (await requestSponsorEdit({action:'update',target_id:id,fields,confirmation:prepared.confirmation})).data;
          if (!active()) return;
          if (receipt?.environment !== config.environment || receipt.target_id !== id || receipt.updated !== true ||
              !/^[0-9a-f]{64}$/.test(receipt.history_id || '')) throw Error('Invalid receipt');
          await load(); if (user?.uid !== uid || !catalog) return;
          section = 'sponsors'; selected = id; remembered.sponsors = id; rememberSelection(); render();
          notice('Sponsor details updated. Delivery status was not changed.');
        } catch (error) {
          if (active()) status.textContent = error?.code?.includes('aborted') ?
            'Sponsor changed. Refresh the library and review again.' : 'Update could not be confirmed. Refresh to check its current details.';
        } finally { busy = false; if (panel.isConnected) { review.disabled = false; confirm.disabled = false; cancel.disabled = false; } }
      };
      status.textContent = 'Review ready. Nothing has changed yet.';
    } catch (error) {
      if (active()) status.textContent = error?.shown ? error.message : error?.code?.includes('aborted') ? 'Sponsor changed. Refresh and review again.' :
        checkReason(error,'Review could not be prepared. Check the name, the logo file, and your connection.');
    } finally { busy = false; if (panel.isConnected) review.disabled = false; }
  };
  nameInput.focus(); panel.scrollIntoView?.({block:'nearest'});
}
function sponsorCreateInvalidate() {
  if (!sponsorCreate || sponsorCreateBusy) return;
  sponsorCreate.prepared = null; ++sponsorCreateTicket;
  $('sponsor-create-summary').replaceChildren(); $('sponsor-create-summary').hidden = true;
  $('sponsor-create-status').textContent = 'Changes need a new review. Nothing has been created.';
}
function openSponsorCreate() {
  if (!user || !catalog || sponsorCreateBusy) return;
  if (editor && !leaveEditor()) return;
  if (sponsorCreate) { $('sponsor-create').scrollIntoView?.({block:'start'}); return; }
  const bytes = new Uint8Array(16); window.crypto.getRandomValues(bytes);
  sponsorCreate = {request_id:Array.from(bytes,value => value.toString(16).padStart(2,'0')).join(''),prepared:null};
  ++sponsorCreateTicket; sponsorCreateLock(false);
  $('sponsor-create-name').value = ''; $('sponsor-create-logo').value = ''; $('sponsor-create-logo-white').checked = true;
  $('sponsor-create-bg').value = '#FFFFFF'; $('sponsor-create-bg-picker').value = '#FFFFFF'; $('sponsor-create-bg-label').hidden = false; showLocalLogo(null,$('sponsor-create-logo-preview'));
  $('sponsor-create-status').textContent = '';
  $('sponsor-create-summary').replaceChildren(); $('sponsor-create-summary').hidden = true;
  $('sponsor-create').hidden = false; $('sponsor-create').scrollIntoView?.({block:'start'}); $('sponsor-create-name').focus();
}
async function createSponsor(confirming = false) {
  if (!user || !catalog || !sponsorCreate || sponsorCreateBusy || editor) return;
  if (!$('sponsor-create-form').reportValidity()) return;
  const current = sponsorCreate, run = generation, uid = user.uid, currentCatalog = catalog;
  const name = $('sponsor-create-name').value.trim(), file = $('sponsor-create-logo').files?.[0];
  if (!name || name.length > 200 || /[\u0000-\u001f\u007f]/.test(name)) {
    $('sponsor-create-status').textContent = 'Enter a name of 1 to 200 characters without control characters.'; return;
  }
  if (logoProblem(file)) { $('sponsor-create-status').textContent = logoProblem(file); return; }
  // The logo uploads once per chosen file; the review and creation both use that upload.
  if (current.logoFile !== file) { current.logoFile = file; current.logoId = null; }
  const onWhite = $('sponsor-create-logo-white').checked, bg = $('sponsor-create-bg').value.trim().toUpperCase();
  if (onWhite && !/^#[0-9A-F]{6}$/.test(bg)) { $('sponsor-create-status').textContent = 'Enter a background colour like #FFFFFF.'; return; }
  const values = {name, logo_asset_id:current.logoId, logo_on_white:onWhite, ...(onWhite && bg !== '#FFFFFF' ? {logo_background:bg} : {})};
  if (confirming && (!current.prepared || JSON.stringify(current.prepared.fields) !== JSON.stringify(values))) {
    sponsorCreateInvalidate(); return;
  }
  const prepared = current.prepared, ticket = ++sponsorCreateTicket;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog &&
    sponsorCreate === current && ticket === sponsorCreateTicket && !$('sponsor-create').hidden && !editor;
  sponsorCreateLock(true);
  $('sponsor-create-status').textContent = confirming ? 'Creating disabled sponsor...' : 'Reviewing sponsor details...';
  try {
    if (!values.logo_asset_id) {
      values.logo_asset_id = current.logoId = await uploadLogo(file,$('sponsor-create-status'));
      if (!active()) return;
      $('sponsor-create-status').textContent = 'Reviewing sponsor details...';
    }
    const data = (await requestSponsorCreate({action:confirming ? 'create' : 'prepare',request_id:current.request_id,fields:values,
      ...(confirming ? {confirmation:prepared.confirmation} : {})})).data;
    if (!active()) return;
    if (confirming) {
      if (data?.environment !== config.environment || data.target_id !== prepared.target_id || data.created !== true || data.enabled !== false ||
          data.created_by !== uid || !/^[0-9a-f]{64}$/.test(data.history_id || '') || !Number.isFinite(Date.parse(data.created_at))) throw Error('Invalid creation receipt');
      await load();
      if (user?.uid !== uid || generation !== run + 1 || !catalog) return;
      section = 'sponsors'; selected = data.target_id; remembered.sponsors = data.target_id;
      $('sponsor-filter').value = 'all'; $('campaign-filter').value = 'all'; $('record-status').value = 'all'; $('library-search').value = '';
      rememberSelection(); render(); notice('Sponsor created in the ' + config.projectLabel + '. Enabled: No. No campaigns or reporting access were created.');
      return;
    }
    if (data?.environment !== config.environment || data.enabled !== false || !/^sponsor-[0-9a-f]{64}$/.test(data.new_target_id || '') ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || data.sponsor?.enabled !== false ||
        data.sponsor.name !== values.name || !isUploadedLogo(data.sponsor.logo_url) || data.sponsor.logo_on_white !== values.logo_on_white ||
        (data.sponsor.logo_background ?? undefined) !== values.logo_background ||
        !Array.isArray(data.warnings) || data.warnings.length > 10 || data.warnings.some(v => typeof v !== 'string' || v.length > 1000)) throw Error('Invalid sponsor summary');
    current.prepared = {fields:values,confirmation:data.confirmation,target_id:data.new_target_id};
    sponsorCreateLock(false);
    await createSponsor(true);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Sponsor creation requires enabled admin or ads-team access. Sign in again.',true); return;
    }
    if (error?.code?.includes('aborted')) {
      current.prepared = null; $('sponsor-create-summary').replaceChildren(); $('sponsor-create-summary').hidden = true;
    }
    $('sponsor-create-status').textContent = error?.shown ? error.message : error?.code?.includes('aborted') ? 'The form or catalog changed. Review the sponsor again.' :
      confirming ? 'Creation could not be confirmed. Refresh the library to check whether the sponsor was created before starting a new form.' :
      checkReason(error,'The review could not be prepared. Check the name, the logo file, and your connection, then try again.');
  } finally { if (sponsorCreate === current && generation === run && user?.uid === uid) sponsorCreateLock(false); }
}
async function pauseCreative(row,button) {
  if (!user || !catalog || editor || creativePauseBusy || row.enabled !== true) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++creativePauseRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog &&
    ticket === creativePauseRequest && !editor;
  creativePauseBusy = true; button.disabled = true;
  notice('Preparing creative pause confirmation...');
  let sent = false;
  try {
    const summary = (await requestCreativePause({action:'prepare',target_id:row.id})).data;
    if (!active() || section !== 'creatives' || selected !== row.id) return;
    if (summary?.environment !== config.environment || summary.target_id !== row.id || summary.enabled !== true ||
        typeof summary.name !== 'string' || !summary.name || summary.name.length > 200 ||
        !/^[0-9a-f]{64}$/.test(summary.confirmation || '')) throw Error('Invalid pause summary');
    if (!window.confirm('Pause \u201c' + summary.name + '\u201d?\n\nThis stops new ad selections for this creative. Ads already displayed may finish. Approval, content, media, and parent campaign settings stay unchanged. Other eligible ads may continue. If none remain, delivery may fall back or skip.')) return;
    if (!active()) return;
    notice('Pausing creative...');
    sent = true;
    const receipt = (await requestCreativePause({action:'pause',target_id:row.id,confirmation:summary.confirmation})).data;
    if (!active()) return;
    if (receipt?.environment !== config.environment || receipt.target_id !== row.id || receipt.paused !== true || receipt.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(receipt.history_id || '') || !Number.isFinite(Date.parse(receipt.paused_at))) throw Error('Invalid pause receipt');
    await load();
    if (user?.uid === uid) notice('Creative paused in the ' + config.projectLabel + '. New ad selections for it are stopped.');
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff pause access could not be confirmed. Sign in with an approved account.',true); return;
    }
    notice(error?.code?.includes('aborted') ? 'The creative changed. Refresh the library and confirm its pause again.' :
      error?.code?.includes('failed-precondition') ? 'This creative is already disabled or its state needs review. Refresh the library.' :
      sent ? 'Pause could not be confirmed. Refresh the library to check Enabled before trying again; the request may have completed.' :
      'A pause confirmation could not be prepared. Refresh the library and try again.',true);
  } finally {
    button.disabled = false;
    if (creativePauseRequest === ticket) creativePauseBusy = false;
  }
}
async function rollbackCampaign(row,panel,action,historyId = null,confirmation = null,preparedTicket = null) {
  if (!user || !catalog || editor || rollbackBusyTicket !== null || (preparedTicket !== null && preparedTicket !== rollbackRequest)) return;
  const run = generation, uid = user.uid, currentCatalog = catalog, ticket = ++rollbackRequest;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog && !editor &&
    section === 'campaigns' && selected === row.id && ticket === rollbackRequest && rollbackPanel === panel;
  rollbackBusyTicket = ticket;
  panel.replaceChildren(node('p',action === 'list' ? 'Loading previous settings changes...' : action === 'prepare' ? 'Checking the proposed restoration...' : 'Restoring the confirmed campaign settings...'));
  try {
    const data = (await requestCampaignRollback({action,target_id:row.id,
      ...(historyId ? {history_id:historyId} : {}),...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (data?.environment !== config.environment || data.target_id !== row.id) throw Error('Invalid restoration response');
    if (action === 'list') {
      if (!Array.isArray(data.entries) || data.entries.length > 100 || data.entries.some(entry =>
          typeof entry.id !== 'string' || !entry.id || entry.id.length > 200 || entry.id.includes('/') ||
          !['publish','rollback'].includes(entry.action) || !Number.isFinite(Date.parse(entry.performed_at)) ||
          !Array.isArray(entry.fields) || entry.fields.some(key => !fields.campaigns.includes(key) || ['approved','enabled'].includes(key)))) throw Error('Invalid campaign history');
      panel.replaceChildren(node('h3','Restore previous settings'),node('p','Choose a history entry to restore all editable settings to how they were immediately before that change. You will review the exact restoration first. Confirming clears approval and disables the campaign.'));
      if (!data.entries.length) panel.append(node('p','No previous settings changes are available for this campaign.'));
      for (const entry of data.entries) {
        const item = node('div'); item.style.marginTop = '14px';
        item.append(node('p','Before ' + (entry.action === 'publish' ? 'publication' : 'restoration') + ' on ' + localTime(entry.performed_at) + '. Changed: ' + entry.fields.map(key => labels[key]).join(', ')));
        const choose = node('button','Review this restoration'); choose.type = 'button';
        choose.onclick = () => rollbackCampaign(row,panel,'prepare',entry.id); item.append(choose); panel.append(item);
      }
    } else if (action === 'prepare') {
      const review = validateReview(data.review,{id:'rollback-' + historyId,revision:1,kind:'campaign',target_id:row.id});
      if (data.source_history_id !== historyId || !review.checks_passed || !review.changes.length ||
          !/^[0-9a-f]{64}$/.test(data.confirmation || '') || typeof data.current_flags?.approved !== 'boolean' ||
          typeof data.current_flags?.enabled !== 'boolean' || data.approval_cleared !== true ||
          data.resulting_flags?.approved !== false || data.resulting_flags?.enabled !== false) throw Error('Invalid restoration summary');
      panel.replaceChildren(node('h3','Review restoration'),node('p','This will restore the settings listed below. It clears Approval and sets Enabled to No. The restored version requires a new approval and separate activation before delivery.'));
      const list = node('dl');
      for (const change of review.changes) detailField(list,labels[change.field],
        'Current: ' + reviewValue(change.field,change.before) + '\nRestore: ' + reviewValue(change.field,change.after),['share_schedule','creative_overrides'].includes(change.field));
      panel.append(list);
      for (const issue of review.issues) panel.append(node('p','Warning: ' + issue.message));
      panel.append(node('p','After restoration: Approved: No. Enabled: No. Previous approval is cleared.'));
      const restore = node('button','Confirm restoration','primary'); restore.type = 'button';
      restore.onclick = () => rollbackCampaign(row,panel,'rollback',historyId,data.confirmation,ticket); panel.append(restore);
    } else {
      if (data.source_history_id !== historyId || data.settings_restored !== true || !/^[0-9a-f]{64}$/.test(data.history_id || '') ||
          !Number.isFinite(Date.parse(data.rolled_back_at)) || data.approval_cleared !== true ||
          data.resulting_flags?.approved !== false || data.resulting_flags?.enabled !== false) throw Error('Invalid restoration receipt');
      await load();
      if (user?.uid === uid) notice('Previous campaign settings restored in the ' + config.projectLabel + '. Approval cleared. Enabled: No. Review and activation are required before delivery.');
    }
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff restoration access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',error?.code?.includes('aborted') ?
      'The campaign, history, or bookings changed. Refresh the library and prepare a new restoration summary.' : action === 'rollback' ?
      'Restoration could not be confirmed. Refresh the library before trying again; the request may have completed.' :
      action === 'list' ? 'Campaign history could not be loaded. Refresh the library and try again.' :
      'Previous settings could not be prepared. They may already match the campaign or conflict with current bookings. Refresh the library and try again.'));
  } finally {
    if (rollbackBusyTicket === ticket) rollbackBusyTicket = null;
  }
}
async function publishedMediaPreview(row,slot,button,status,stage) {
  if (!user || editor || section !== 'creatives' || selected !== row.id) return;
  const run = generation, uid = user.uid, ticket = publishedPreviewRequest;
  const active = () => generation === run && user?.uid === uid && !editor &&
    section === 'creatives' && selected === row.id && publishedPreviewRequest === ticket;
  button.disabled = true; stage.replaceChildren(); status.textContent = 'Preparing a temporary media link...';
  try {
    const response = await requestPublishedPreview({creative_id:row.id,slot});
    if (!active()) return;
    const data = response.data, url = new URL(data?.url);
    const original = row[slot === 'image' ? 'image_url' : slot === 'video' ? 'video_url' : 'video_poster_image_url'];
    if (data.environment !== config.environment || data.creative_id !== row.id || data.slot !== slot ||
        data.is_preview !== true || data.display_recorded !== false || !safeUrl(url.href) ||
        url.origin + url.pathname !== original || !url.searchParams.has('X-Goog-Signature') ||
        !Number.isFinite(Date.parse(data.expires_at)) || Date.parse(data.expires_at) <= Date.now()) throw Error('Invalid preview');
    const media = node(slot === 'video' ? 'video' : 'img');
    media.src = url.href; media.referrerPolicy = 'no-referrer'; media.style.maxWidth = '100%'; media.style.maxHeight = '420px';
    if (slot === 'video') { media.controls = true; media.muted = true; media.playsInline = true; }
    else media.alt = 'Published creative media preview';
    media.onerror = () => { if (active()) status.textContent = 'The temporary link was created, but media could not load. Generate a fresh preview or check delivery permissions.'; };
    media.onload = media.onloadeddata = () => { if (active()) status.textContent = 'Media loaded. Preview only; no ad display or reporting event was recorded.'; };
    const link = node('a','Open temporary link'); link.href = url.href; link.target = '_blank'; link.rel = 'noopener noreferrer';
    stage.append(media,link); status.textContent = 'Temporary link ready until ' + localTime(data.expires_at) + '. Preview only; no ad display recorded.';
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff preview access could not be confirmed. Sign in with an approved account.',true); return;
    }
    status.textContent = 'Published media preview could not be prepared. Check signing permissions and try again. No ad was activated or counted.';
  } finally { if (active()) button.disabled = false; }
}
function updateCampaigns() {
  $('campaign-filter').replaceChildren(new Option('All campaigns','all'));
  for (const row of catalog.campaigns.filter(row => $('sponsor-filter').value === 'all' || row.sponsor_id === $('sponsor-filter').value)) {
    $('campaign-filter').append(new Option(row.name || row.id,row.id));
  }
}
function matchesStatus(row) {
  const status = $('record-status').value;
  return status === 'all' || status === 'archived' && row.archived === true || status === 'active' && row.archived !== true || status === 'approved' && row.approved === true || status === 'unapproved' && row.approved === false || status === 'awaiting' && row.approved === false && row.enabled === false && row.archived !== true || status === 'enabled' && row.enabled === true || status === 'disabled' && row.enabled === false;
}
function showSummary(shown, total, label, extra) {
  const summary = $('summary');
  summary.replaceChildren('Showing ' + shown + ' of ' + total + ' ' + label + (extra ? ' \u00b7 ' + extra : ''));
  if (shown >= total) return;
  const more = node('button','Show more','link-button'); more.type = 'button';
  more.onclick = () => {
    visibleCount = shown + PAGE_SIZE; render();
    $('records').children[shown]?.querySelector('button')?.focus();
  };
  summary.append(' \u00b7 ',more);
}
function renderTable(rows) {
  const columns = section === 'campaigns' ? ['Campaign','Approval','Enabled','Platforms','Exposure share','Creatives'] :
    section === 'creatives' ? ['Creative','Approval','Enabled','Platforms','Rotation weight'] :
    section === 'sponsors' ? ['Sponsor','Enabled','Campaigns'] : ['Draft','Type','Saved','Revision'];
  const numeric = ['Creatives','Rotation weight','Campaigns','Revision'];
  const header = node('tr'); for (const title of columns) header.append(node('th',title,numeric.includes(title) ? 'num' : undefined));
  $('record-head').replaceChildren(header); $('records').replaceChildren();
  if (!rows.length) { const tr = node('tr'), td = node('td','No records match these filters.','empty'); td.colSpan = columns.length; tr.append(td); $('records').append(tr); return 0; }
  const shown = Math.min(rows.length, Math.max(visibleCount, rows.findIndex(row => row.id === selected) + 1));
  for (const row of rows.slice(0, shown)) {
    const tr = node('tr',undefined,row.id === selected ? 'selected' : '');
    const td = node('td'), button = node('button',row.name || row.id,'name-button');
    button.setAttribute('aria-pressed',String(row.id === selected)); button.onclick = () => selectRecord(row.id); td.append(button);
    const parent = section === 'campaigns' ? name('sponsors',row.sponsor_id) : section === 'creatives' ? name('campaigns',row.campaign_id) : row.id;
    td.append(node('small',parent,['sponsors','drafts'].includes(section) ? 'mono' : undefined));
    if (row.archived || section === 'drafts' && row.status === 'archived') td.append(node('small','Archived'));
    tr.append(td);
    const approval = value => { const cell = node('td'); cell.append(node('span',value === true ? 'Approved' : value === false ? 'Not approved' : 'Not set',value === true ? 'badge' : 'badge draft')); return cell; };
    const enabled = value => { const cell = node('td'); cell.append(node('span',value === true ? 'Yes' : value === false ? 'No' : 'Not set',value === true ? 'state on' : 'state')); return cell; };
    const platforms = list => { const cell = node('td'); if (!list?.length) cell.textContent = list ? 'None' : 'Not set'; for (const p of list || []) cell.append(node('span',p === 'ios' ? 'iOS' : 'Android','chip')); return cell; };
    if (section === 'campaigns') {
      const shares = [...new Set((row.share_schedule || []).map(entry => entry.percent == null ? 'Not set' : entry.percent + '%'))].join(', ') || 'Not set';
      const shareCell = node('td'), percents = [...new Set((row.share_schedule || []).map(entry => entry.percent))];
      if (percents.length === 1 && Number.isFinite(percents[0])) {
        const bar = node('span',undefined,'share-bar'); bar.style.setProperty('--share',Math.max(0,Math.min(100,percents[0])) + '%');
        shareCell.append(bar,node('span',percents[0] + '%'));
      } else shareCell.textContent = shares;
      // Count matches "View creatives" (active only); archived creatives are shown separately.
      const linked = catalog.creatives.filter(item => item.campaign_id === row.id), archivedCount = linked.filter(item => item.archived === true).length;
      const countCell = node('td',String(linked.length - archivedCount),'num');
      if (archivedCount) countCell.append(node('small',' +' + archivedCount + ' archived'));
      tr.append(approval(row.approved),enabled(row.enabled),platforms(row.platforms),shareCell,countCell);
    } else if (section === 'creatives') tr.append(approval(row.approved),enabled(row.enabled),platforms(row.platforms),node('td',display('rotation_weight',row.rotation_weight),'num'));
    else if (section === 'sponsors') tr.append(enabled(row.enabled),node('td',String(catalog.campaigns.filter(item => item.sponsor_id === row.id).length),'num'));
    else tr.append(node('td',row.kind === 'creative' ? 'Creative draft' : 'Campaign draft'),node('td',localTime(row.updated_at)),node('td',String(row.revision),'num'));
    tr.onclick = event => { if (!event || event.target !== button) selectRecord(row.id); };
    $('records').append(tr);
  }
  return shown;
}
// One count card for the section on screen.
function sectionStat() {
  const card = document.querySelector('.stats'); if (!card) return;
  card.hidden = section === 'media';
  if (section === 'media') return;
  const rows = section === 'drafts' ? drafts : catalog[section];
  const archived = section === 'drafts' ? rows.filter(row => row.status === 'archived').length : rows.filter(row => row.archived === true).length;
  const active = rows.length - archived;
  const enabled = section === 'drafts' ? null : rows.filter(row => row.archived !== true && row.enabled === true && (section === 'sponsors' || row.approved === true)).length;
  $('stat-label').textContent = (archiveMode ? 'Archived ' : '') + ({campaigns:'campaigns',creatives:'creatives',sponsors:'sponsors',drafts:'drafts'})[section].replace(/^./, letter => archiveMode ? letter : letter.toUpperCase());
  $('stat-count').textContent = String(archiveMode ? archived : active);
  $('stat-subtotal').textContent = archiveMode ? active + ' active' :
    section === 'drafts' ? 'Not served to users · ' + archived + ' archived' :
    enabled + (section === 'sponsors' ? ' enabled' : ' approved and enabled') + ' · ' + archived + ' archived';
}
// Only the create buttons that belong to the section on screen.
function createButtons() {
  const show = archiveMode || section === 'media' || section === 'drafts' ? [] :
    ({campaigns:['new-campaign'],creatives:['new-creative'],sponsors:['new-sponsor']})[section] || [];
  for (const id of ['new-campaign','new-creative','new-sponsor']) $(id).hidden = !show.includes(id);
}
function render() {
  if (!catalog || !user) return;
  let archiveTabs = $('archive-section-tabs');
  if (!archiveTabs) {
    archiveTabs = node('nav',undefined,'tabs'); archiveTabs.id = 'archive-section-tabs';
    archiveTabs.setAttribute('aria-label','Archive sections');
    for (const [type,label] of [['sponsors','Sponsors'],['campaigns','Campaigns'],['creatives','Creatives'],['drafts','Drafts']]) {
      const tab = node('button',label); tab.type = 'button'; tab.onclick = () => switchArchive(type); archiveTabs.append(tab);
    }
    const stats = document.querySelector('.stats'); stats?.parentNode?.insertBefore(archiveTabs,stats);
  }
  archiveTabs.hidden = !archiveMode;
  $('tab-media').setAttribute('aria-pressed', String(section === 'media' && !archiveMode));
  if (section === 'media') { renderMediaLibrary(); return; }
  if (archiveMode) for (const tab of archiveTabs.children) tab.setAttribute('aria-pressed',String(tab.textContent === ({sponsors:'Sponsors',campaigns:'Campaigns',creatives:'Creatives',drafts:'Drafts'})[section]));
  const titles = {campaigns:'Campaigns',creatives:'Creatives',sponsors:'Sponsors',drafts:'Drafts'};
  $('browse-title').textContent = archiveMode ? 'Archive · ' + titles[section] : titles[section];
  $('browse-description').textContent = archiveMode ? 'Archived records are kept here separately from active work.' : section === 'drafts' ? 'Continue saved work without changing ad delivery.' : section === 'campaigns' ? 'Manage campaigns and the ads within them.' : section === 'creatives' ? 'Manage the ads within your campaigns.' : 'Inspect sponsor records and their campaigns.';
  $('library-search').placeholder = 'Search ' + titles[section].toLowerCase() + ' by name or ID';
  sectionStat();
  createButtons();
  $('record-status').disabled = archiveMode;
  $('tab-archive').setAttribute('aria-pressed',String(archiveMode));
  $('tab-drafts').setAttribute('aria-pressed',String(section === 'drafts' && !archiveMode));
  $('sponsor-filter').disabled = section === 'drafts';
  if (section === 'drafts') { renderDrafts(); return; }
  const sponsor = $('sponsor-filter').value, campaign = $('campaign-filter').value;
  const campaignIds = new Set(catalog.campaigns.filter(row =>
    (sponsor === 'all' || row.sponsor_id === sponsor) && (campaign === 'all' || row.id === campaign)).map(row => row.id));
  const rows = catalog[section].filter(row => archiveMode ? row.archived === true : row.archived !== true).filter(row => section === 'sponsors' ? sponsor === 'all' || row.id === sponsor :
    section === 'campaigns' ? campaignIds.has(row.id) : campaignIds.has(row.campaign_id)).filter(matchesSearch).filter(matchesStatus);
  const currentRow = chooseRow(rows);
  for (const type of Object.keys(fields)) $('tab-' + type).setAttribute('aria-pressed',String(section === type && !archiveMode));
  $('campaign-filter').disabled = section === 'sponsors';
  showSummary(renderTable(rows),rows.length,section,catalog.sponsors.length + ' sponsors, ' + catalog.campaigns.length + ' campaigns, ' + catalog.creatives.length + ' creatives in this ' + config.catalogLabel);
  if (currentRow) detail(currentRow); else $('details').replaceChildren(node('p','No records match these filters.','empty'));
}
function renderMediaLibrary() {
  archiveMode = false;
  sectionStat(); createButtons();
  $('browse-title').textContent = 'Media library';
  $('browse-description').textContent = 'Private creative files organized by sponsor and folder.';
  $('library-search').placeholder = 'Search media by filename or ID';
  $('library-search').value = $('library-search').value || '';
  $('record-status').disabled = true; $('sponsor-filter').disabled = false; $('campaign-filter').disabled = true;
  $('library-filters').hidden = false;
  for (const type of ['campaigns','creatives','sponsors','drafts','archive','media']) if ($('tab-' + type)) $('tab-' + type).setAttribute('aria-pressed','false');
  $('tab-media').setAttribute('aria-pressed','true');
  $('record-head').innerHTML = '<tr><th>File</th><th>Type</th><th>Folder</th><th>Draft</th></tr>';
  if (!mediaLibrary) {
    $('records').replaceChildren();
    $('details').replaceChildren();
    $('summary').textContent = 'Media library unavailable. Click Refresh library to retry.';
    return;
  }
  const query = $('library-search').value.trim().toLocaleLowerCase();
  const folderName = id => mediaLibrary.folders.find(folder => folder.id === id)?.name || 'Unfiled';
  const assets = mediaLibrary.assets.filter(asset => !query || [asset.name,asset.id,asset.content_type].some(value => String(value || '').toLocaleLowerCase().includes(query)));
  $('records').replaceChildren();
  for (const asset of assets) {
    const tr = node('tr');
    const folder = node('select'); folder.append(new Option('Unfiled',''));
    for (const item of mediaLibrary.folders) folder.append(new Option(item.name + ' · ' + (catalog.sponsors.find(row => row.id === item.sponsor_id)?.name || item.sponsor_id), item.id));
    folder.value = asset.folder_id || '';
    const move = node('button','Move','secondary'); move.type = 'button';
    move.onclick = async () => { move.disabled = true; try { await moveMediaAsset({asset_id:asset.id,folder_id:folder.value || null}); asset.folder_id = folder.value || null; renderMediaLibrary(); } catch { move.disabled = false; notice('The media file could not be moved. Refresh the library and try again.',true); } };
    const folderCell = node('td'); folderCell.append(folder,move);
    tr.append(node('td',asset.name || asset.id),node('td',asset.content_type || asset.slot),folderCell,node('td',asset.draft_id || '—')); $('records').append(tr);
  }
  $('summary').textContent = assets.length + ' files · ' + mediaLibrary.folders.length + ' folders';
  $('details').replaceChildren();
  const panel = node('section',undefined,'media-library-panel'); panel.append(node('h2','Sponsor folders'),node('p','Folders can contain nested subfolders. Existing files remain private until attached to a creative and published.','muted'));
  const form = node('form',undefined,'folder-form');
  const sponsor = node('select'); sponsor.append(new Option('Choose sponsor','')); for (const row of catalog.sponsors.filter(row => !row.archived)) sponsor.append(new Option(row.name || row.id,row.id));
  const parent = node('select'); parent.append(new Option('Top-level folder',''));
  const nameInput = node('input'); nameInput.placeholder = 'Folder name'; nameInput.maxLength = 120; nameInput.required = true;
  sponsor.onchange = () => { parent.replaceChildren(new Option('Top-level folder','')); for (const folder of mediaLibrary.folders.filter(folder => folder.sponsor_id === sponsor.value)) parent.append(new Option(folder.name,folder.id)); };
  const create = node('button','Create folder'); create.type = 'submit'; form.append(sponsor,nameInput,parent,create);
  const status = node('p',undefined,'muted'); form.onsubmit = async event => { event.preventDefault(); if (!sponsor.value) { status.textContent = 'Choose a sponsor first.'; return; } create.disabled = true; status.textContent = 'Creating folder…'; try { const result = await createMediaFolder({name:nameInput.value.trim(),sponsor_id:sponsor.value,parent_id:parent.value || null}); mediaLibrary.folders.push(result.data.folder); nameInput.value = ''; sponsor.dispatchEvent(new Event('change')); status.textContent = 'Folder created.'; renderMediaLibrary(); } catch { status.textContent = 'Folder could not be created. Check your access and try again.'; } finally { create.disabled = false; } };
  panel.append(form,status); const list = node('ul'); for (const folder of mediaLibrary.folders) { const li = node('li',folder.name + (folder.parent_id ? ' (subfolder)' : '') + ' · ' + (catalog.sponsors.find(row => row.id === folder.sponsor_id)?.name || folder.sponsor_id)); list.append(li); } panel.append(list); $('details').append(panel);
}
async function load() {
  if (!user) return;
  const run = ++generation, uid = user.uid;
  clearLibrary(); $('auth-panel').hidden = true; $('loading').hidden = false; $('refresh').disabled = true;
  clearTimeout(timer); $('notice').hidden = true;
  try {
    appCheck ||= initializeAppCheck(app,{provider:new ReCaptchaEnterpriseProvider(config.siteKey),isTokenAutoRefreshEnabled:true});
    const [response, draftResponse, mediaResponse] = await Promise.all([fetchLibrary({}), fetchDrafts({draft_id:null}), fetchMediaLibrary({}).catch(() => null)]);
    if (run !== generation || user?.uid !== uid) return;
    catalog = validateLibrary(response.data); drafts = validateDraftList(draftResponse.data);
    const media = mediaResponse?.data;
    mediaLibrary = media?.environment === config.environment && Array.isArray(media.folders) && Array.isArray(media.assets)
      && media.folders.length <= 500 && media.assets.length <= 500 ? media : null;
    for (const row of catalog.sponsors) $('sponsor-filter').append(new Option(row.name || row.id,row.id));
    restoreSelection(); updateCampaigns(); render();
    $('library-filters').hidden = false; $('workspace-navigation').hidden = false;
    $('library').hidden = false; $('loading').hidden = true;
    $('fetched').textContent = 'Fetched ' + localTime(catalog.fetched_at) + ' (local time). Schedule times use your browser\u2019s local time zone.';
  } catch (error) {
    if (run !== generation || user?.uid !== uid) return;
    clearLibrary();
    notice(error?.code?.includes('permission-denied') ? 'This account does not have admin or ads-team library access.' :
      'The campaign library could not load. Check your connection or contact your administrator.',true);
  } finally { if (run === generation) $('refresh').disabled = false; }
}
function validDraft(value, full = false) {
  if (!value || value.environment !== config.environment || !['draft','archived'].includes(value.status) || !['campaign','creative'].includes(value.kind) ||
      typeof value.id !== 'string' || !value.id || value.id.includes('/') || value.id.length > 200 ||
      !Number.isSafeInteger(value.revision) || value.revision < 1 ||
      (value.target_id !== null && (typeof value.target_id !== 'string' || !value.target_id || value.target_id.includes('/'))) ||
      typeof value.name !== 'string' || typeof value.updated_by !== 'string' ||
      !Number.isFinite(Date.parse(value.updated_at))) throw Error('Invalid draft response');
  if (full) {
    if (!value.fields || typeof value.fields !== 'object' || Array.isArray(value.fields)) throw Error('Invalid draft fields');
    const type = value.kind === 'campaign' ? 'campaigns' : 'creatives';
    if (Object.keys(value.fields).some(key => (!fields[type].includes(key) && !(type === 'creatives' && key === 'media_assets')) || ['approved','enabled'].includes(key))) throw Error('Invalid draft fields');
    const assets = value.fields.media_assets;
    if (assets !== undefined && (!assets || typeof assets !== 'object' || Array.isArray(assets) || Object.keys(assets).some(key => !['image','video','poster'].includes(key)) || Object.values(assets).some(id => typeof id !== 'string' || !id || id.length > 200 || id.includes('/')))) throw Error('Invalid media references');
    // Reuse the library field checks before putting any stored values into controls.
    validateLibrary({environment:config.environment,fetched_at:value.updated_at,sponsors:[],campaigns:[],creatives:[],
      [type]:[{id:value.id,...value.fields}]});
  }
  return value;
}
function validateDraftList(data) {
  if (data?.environment !== config.environment || !Array.isArray(data.drafts) || data.drafts.length > 500) throw Error('Invalid draft list');
  const ids = new Set();
  for (const draft of data.drafts) { validDraft(draft); if (ids.has(draft.id)) throw Error('Duplicate draft'); ids.add(draft.id); }
  return data.drafts;
}
function draftMetadata(draft) {
  return draft.id ? 'Saved ' + localTime(draft.updated_at) + ' \u00b7 Staff ID: ' + draft.updated_by + ' \u00b7 Revision ' + draft.revision + ' \u00b7 Draft ID: ' + draft.id : 'Not saved yet';
}
function renderDrafts() {
  for (const type of Object.keys(fields)) $('tab-' + type).setAttribute('aria-pressed','false');
  $('campaign-filter').disabled = true;
  const status = archiveMode ? 'archived' : ($('record-status').value === 'all' ? 'active' : $('record-status').value);
  const rows = drafts.filter(matchesSearch).filter(row => status === 'all' ||
    status === 'archived' && row.status === 'archived' || status === 'active' && row.status === 'draft');
  const currentDraft = chooseRow(rows);
  showSummary(renderTable(rows),rows.length,'drafts','Drafts are shown separately from catalog filters and do not serve ads.'); $('details').replaceChildren();
  const draft = currentDraft;
  if (!draft) { $('details').append(node('p','No drafts match this search.','empty')); return; }
  $('details').append(detailHeader(draft.name,draft.id,draft.status === 'archived' ? 'Archived draft' : draft.kind === 'creative' ? 'Creative draft' : 'Campaign draft',''));
  const metadata = node('dl');
  for (const [title,value] of [['Saved',localTime(draft.updated_at)],['Revision',String(draft.revision)],
    ['Staff ID',draft.updated_by],['Draft ID',draft.id],['Status',draft.status === 'archived' ? 'Archived' : draft.target_id ? 'Draft of existing record: ' + draft.target_id : 'Draft for a new record']]) {
    detailField(metadata,title,value);
  }
  $('details').append(metadata);
  const button = node('button','Open draft','related');
  button.disabled = draft.status === 'archived';
  button.onclick = () => readDraft(draft.id, button);
  $('details').append(button);
  arrangeDetailActions();
  const area = moreActions(draft.status === 'archived');
  const archive = node('button',draft.status === 'archived' ? 'Restore draft' : 'Archive draft');
  archive.onclick = () => manageRecord('draft',draft.id,draft.status === 'archived' ? 'restore' : 'archive',area);
  area.append(archive);
  if (draft.status === 'archived') {
    const remove = node('button','Delete draft','danger');
    remove.onclick = () => manageRecord('draft',draft.id,'delete',area);
    area.append(remove);
  }
  $('details').append(area);
}
async function readDraft(id, button) {
  const run = generation, uid = user?.uid, ticket = ++draftRequest;
  if (!uid) return;
  const wasEditing = !!editor;
  if (wasEditing) { draftBusy = true; $('draft-fields').disabled = true; $('save-draft').disabled = true; $('close-draft').disabled = true; }
  if (button) button.disabled = true;
  try {
    const response = await fetchDrafts({draft_id:id});
    if (run !== generation || user?.uid !== uid || ticket !== draftRequest) return;
    if (response.data?.environment !== config.environment) throw Error('Invalid draft response');
    const draft = validDraft(response.data.draft,true);
    if (draft.id !== id) throw Error('Unexpected draft');
    openEditor(draft);
  } catch (error) {
    if (run !== generation || user?.uid !== uid || ticket !== draftRequest) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff access could not be confirmed. Sign in with an approved account.',true);
    } else notice('The draft could not load. Refresh the library and try again.',true);
  } finally {
    if (button) button.disabled = false;
    if (run === generation && user?.uid === uid && wasEditing && editor) {
      draftBusy = false; $('draft-fields').disabled = false; $('save-draft').disabled = false; $('close-draft').disabled = false;
    }
  }
}
function localDate(value) {
  if (!value) return '';
  const date = new Date(value);
  if (!Number.isFinite(date.getTime())) throw Error('Invalid draft date');
  const pad = (n, length = 2) => String(n).padStart(length,'0');
  return date.getFullYear() + '-' + pad(date.getMonth()+1) + '-' + pad(date.getDate()) + 'T' +
    pad(date.getHours()) + ':' + pad(date.getMinutes()) + ':' + pad(date.getSeconds()) + '.' + pad(date.getMilliseconds(),3);
}
let controlNumber = 0;
function editField(parent, key, value, choices = null) {
  const box = node('div',undefined,'editor-field field-' + key), id = 'draft-control-' + (++controlNumber);
  const label = node('label',labels[key] || ({percent:'Exposure share (%)',creative_ids:'Allowed creatives'})[key] || key);
  label.htmlFor = id; box.append(label);
  let control, read;
  if (key === 'platforms' || key === 'creative_ids') {
    control = node('div',undefined,'choices'); control.id = id; control.setAttribute('role','group');
    label.id = id + '-label'; control.setAttribute('aria-labelledby',label.id); label.removeAttribute('for');
    const options = key === 'platforms' ? [['ios','iOS'],['android','Android']] :
      catalog.creatives.map(row => [row.id,row.name || row.id]);
    for (const existing of value || []) if (!options.some(([option]) => option === existing)) options.push([existing,existing + ' (not in current catalog)']);
    const inputs = options.map(([option,text]) => {
      const input = node('input'); input.type = 'checkbox'; input.value = option; input.checked = (value || []).includes(option);
      const wrap = node('label'); wrap.append(input,document.createTextNode(text)); control.append(wrap); return input;
    });
    read = () => inputs.filter(input => input.checked).map(input => input.value);
  } else if (key === 'button_color') {
    // A brand colour for the main button; blank uses the standard navy.
    control = node('div',undefined,'colour-field'); control.id = id;
    const picker = node('input'), text = node('input');
    picker.type = 'color'; picker.value = value || BUTTON_DEFAULT; picker.setAttribute('aria-label','Pick button colour');
    text.maxLength = 7; text.placeholder = BUTTON_DEFAULT + ' (standard)'; text.value = value || ''; text.setAttribute('aria-label','Button colour code');
    picker.oninput = () => { text.value = picker.value.toUpperCase(); };
    text.oninput = () => { if (/^#[0-9a-f]{6}$/i.test(text.value)) picker.value = text.value; };
    control.append(picker,text);
    read = () => text.value.trim() ? text.value.trim().toUpperCase() : null;
  } else if (DESIGN_COLOR_KEYS.includes(key)) {
    // Background, text and button-text colours; blank uses the app's standard (readable) colours.
    control = node('div',undefined,'colour-field'); control.id = id;
    const picker = node('input'), text = node('input');
    picker.type = 'color'; picker.value = HEX_COLOR.test(value || '') ? value.toLowerCase() : '#1b2942';
    picker.setAttribute('aria-label','Pick ' + (labels[key] || key).toLowerCase());
    text.maxLength = 7; text.placeholder = 'Standard (e.g. #FFFFFF)'; text.value = value || '';
    text.setAttribute('aria-label',(labels[key] || key) + ' code');
    const check = () => text.setCustomValidity(text.value.trim() === '' || HEX_COLOR.test(text.value.trim()) ? '' : 'Use a colour code like #1B2942.');
    picker.oninput = () => { text.value = picker.value.toUpperCase(); check(); };
    text.oninput = () => { check(); if (HEX_COLOR.test(text.value.trim())) picker.value = text.value.trim().toLowerCase(); };
    const clear = node('button','Use standard','secondary'); clear.type = 'button';
    clear.onclick = () => { text.value = ''; check(); dirty = true; invalidateReview(); syncAdPreview(); };
    control.append(picker,text,clear); check();
    read = () => text.value.trim() ? text.value.trim().toUpperCase() : null;
  } else if (STYLE_KEYS.includes(key) || key === 'text_alignment') {
    control = node('select');
    const options = key === 'text_alignment' ? ALIGNMENTS : TEXT_STYLES;
    control.append(new Option(key === 'text_alignment' ? 'Standard (centre)' : 'Standard',''));
    for (const [option,text] of options) control.append(new Option(text,option));
    if (value != null && !options.some(([option]) => option === value)) control.append(new Option(String(value) + ' (not recognised)',String(value)));
    control.value = value ?? '';
    read = () => control.value === '' ? null : control.value;
  } else if (key === 'module' && parent.classList.contains('targeting-grid')) {
    // Campaigns can target several modules of one exam. Nothing ticked means all modules.
    box.classList.add('wide');
    control = node('div',undefined,'choices module-choices'); control.id = id; control.setAttribute('role','group');
    label.id = id + '-label'; control.setAttribute('aria-labelledby',label.id); label.removeAttribute('for');
    const chosen = value == null ? [] : [value].flat();
    const hint = node('p','Choose an exam first to pick modules. With no exam, the campaign covers all modules.','field-help module-hint');
    control.append(hint);
    const known = Object.entries(MODULES).flatMap(([exam,list]) => list.map(([option,text]) => [option,text,exam]));
    for (const existing of chosen) if (!known.some(([option]) => option === existing)) known.push([existing,existing + ' (not used by the app)','']);
    const inputs = known.map(([option,text,exam]) => {
      const input = node('input'); input.type = 'checkbox'; input.value = option; input.checked = chosen.includes(option);
      const wrap = node('label'); wrap.dataset.exam = exam; wrap.append(input,document.createTextNode(text.replace(/^(EMIGS|FLS) /,''))); control.append(wrap); return input;
    });
    // One module is stored as text, several as a list, none as "all modules".
    read = () => { const ticked = inputs.filter(input => input.checked && !input.parentElement.hidden).map(input => input.value);
      return ticked.length === 0 ? null : ticked.length === 1 ? ticked[0] : ticked; };
  } else if (['placement','exam','module'].includes(key)) {
    // Dropdowns use the exact values the app sends; blank exam or module means "all".
    control = node('select');
    control.append(new Option(({placement:'Choose a placement',exam:'All exams',module:'All modules'})[key],''));
    if (key === 'module') for (const [exam,label] of EXAMS) {
      const group = node('optgroup'); group.label = label; group.dataset.exam = exam;
      for (const [option,text] of MODULES[exam]) group.append(new Option(text,option));
      control.append(group);
    } else for (const [option,text] of key === 'placement' ? PLACEMENTS : EXAMS) control.append(new Option(text,option));
    if (value != null && !Array.from(control.options).some(option => option.value === String(value))) control.append(new Option(String(value) + ' (not used by the app)',String(value)));
    control.value = value == null ? '' : String(value);
    read = () => control.value === '' ? null : control.value;
  } else if (choices || ['exclusive','video_muted_by_default','media_type','display_format'].includes(key)) {
    control = node('select');
    control.append(new Option(({media_type:'Choose a media type',display_format:'Choose a display format'})[key] || 'Not set',''));
    if (key === 'display_format') choices = [['square','Square'],['fullscreen','Fullscreen']];
    const options = choices || (key === 'media_type' ? [['image','Image'],['video','Video']] : [['true','Yes'],['false','No']]);
    for (const [option,text] of options) control.append(new Option(text,option));
    if (value != null && !Array.from(control.options).some(option => option.value === String(value))) control.append(new Option(String(value) + ' (not in current catalog)',String(value)));
    // Video is muted by default unless someone chooses otherwise.
    control.value = value == null ? (key === 'video_muted_by_default' ? 'true' : '') : String(value);
    read = () => control.value === '' ? null : ['exclusive','video_muted_by_default'].includes(key) ? control.value === 'true' : control.value;
  } else {
    control = node(['body_text','disclaimer_text','warning_text'].includes(key) ? 'textarea' : 'input');
    if (['start_at','end_at'].includes(key)) {
      control.type = 'datetime-local'; control.step = '0.001'; control.value = localDate(value);
      const original = control.value;
      read = () => !control.value ? null : control.value === original && value ? value : new Date(control.value).toISOString();
    } else if (['rotation_weight','percent'].includes(key)) {
      control.type = 'number'; control.min = key === 'percent' ? '0' : '1'; control.max = key === 'percent' ? '100' : String(Number.MAX_SAFE_INTEGER); control.step = '1'; control.value = value ?? '';
      read = () => control.value === '' ? null : Number(control.value);
    } else {
      if (key.endsWith('_url')) control.type = 'url';
      control.maxLength = key.endsWith('_url') ? 2048 : key === 'name' || ['exam','module','placement'].includes(key) ? 200 : 4000;
      control.value = value ?? ''; read = () => control.value === '' ? null : control.value;
    }
  }
  if (!control.id) control.id = id;
  box.append(control); parent.append(box);
  if (key === 'module') linkExamAndModule(parent);
  return read;
}
// Show only the chosen exam's modules; clear a module that belongs to a different exam.
function linkExamAndModule(parent) {
  const exam = parent.querySelector(':scope > .field-exam select'), checklist = parent.querySelector(':scope > .field-module .module-choices');
  if (exam && checklist) {
    // Show only the chosen exam's modules; untick any from another exam.
    const filter = () => {
      for (const wrap of checklist.querySelectorAll('label')) {
        const on = !!exam.value && (wrap.dataset.exam === exam.value || (!wrap.dataset.exam && wrap.querySelector('input').checked));
        wrap.hidden = !on; if (!on) wrap.querySelector('input').checked = false;
      }
      checklist.querySelector('.module-hint').hidden = !!exam.value;
    };
    exam.addEventListener('change',filter); filter(); return;
  }
  const module = parent.querySelector(':scope > .field-module select');
  if (!exam || !module) return;
  const groups = [...module.querySelectorAll('optgroup')];
  const filter = () => {
    const current = module.value;
    for (const group of groups) group.remove();
    for (const group of groups) if (!exam.value || group.dataset.exam === exam.value) module.append(group);
    // "All exams" means all modules too, so a module is only kept while its specialty is chosen.
    module.value = exam.value && [...module.options].some(option => option.value === current) ? current : '';
  };
  exam.addEventListener('change',filter);
  // A module always belongs to a specialty: picking one under "All exams" selects its specialty.
  module.addEventListener('change',() => {
    const owner = module.selectedOptions[0]?.parentElement?.dataset?.exam;
    if (owner && exam.value !== owner) { exam.value = owner; filter(); }
  });
  filter();
}
function editList(parent, key, values) {
  const box = node('fieldset',undefined,'wide'); box.append(node('legend',labels[key]));
  box.append(node('p',key === 'share_schedule' ? 'Shares describe this campaign\u2019s intended exposure over each period. Full booking and overlap checks happen before publishing.' :
    'Choose existing creatives for a placement, exam, or module. Leave unfinished settings blank to complete later.','field-help'));
  const list = node('div',undefined,'draft-list'), rows = [], maximum = key === 'share_schedule' ? 100 : 200;
  const add = node('button',key === 'share_schedule' ? 'Add share period' : 'Add creative override','secondary'); add.type = 'button';
  function append(value = {}) {
    if (rows.length >= maximum) return;
    const entry = node('fieldset',undefined,'draft-entry'); entry.append(node('legend',key === 'share_schedule' ? 'Share period' : 'Creative override'));
    const keys = key === 'share_schedule' ? ['start_at','end_at','percent'] : ['placement','exam','module','creative_ids'];
    const readers = keys.map(field => [field,editField(entry,field,value[field])]);
    const row = {entry,read:() => Object.fromEntries(readers.map(([field,read]) => [field,read()]))};
    const remove = node('button','Remove from draft','secondary'); remove.type = 'button';
    remove.onclick = () => { rows.splice(rows.indexOf(row),1); entry.remove(); add.disabled = false; dirty = true; invalidateReview(); };
    entry.append(remove); list.append(entry); rows.push(row); add.disabled = rows.length >= maximum;
  }
  for (const value of values || []) append(value);
  add.onclick = () => { append(); dirty = true; invalidateReview(); };
  box.append(list,add); parent.append(box);
  return () => rows.map(row => row.read());
}
function openEditor(draft) {
  publishProgress = null;
  if (!catalog || !user) return;
  pendingMedia = {};
  clearMediaPreview(); invalidateReview();
  if (draft.id) {
    section = 'drafts'; selected = draft.id; remembered.drafts = draft.id; rememberSelection();
    for (const type of ['campaigns','creatives','sponsors','drafts','archive','media']) {
      if ($('tab-' + type)) $('tab-' + type).setAttribute('aria-pressed',String(type === 'drafts'));
    }
  }
  ++draftRequest; editor = structuredClone(draft); dirty = false; draftBusy = false;
  if (editor.kind === 'creative') editor.fields.media_assets ||= {};
  savedMedia = {...(editor.fields.media_assets || {})};
  $('draft-fields').disabled = false; $('save-draft').disabled = false; $('close-draft').disabled = false; $('review-draft').disabled = false;
  $('draft-editor').hidden = false; $('browse-panel').hidden = true; $('reload-draft').hidden = true;
  $('draft-status').textContent = '';
  $('editor-title').textContent = (draft.kind === 'campaign' ? 'Campaign' : 'Creative') + ' draft';
  $('draft-metadata').textContent = draftMetadata(draft) + (draft.target_id ? ' \u00b7 Based on record: ' + draft.target_id : ' \u00b7 New record');
  $('editor-fields').replaceChildren();
  const type = draft.kind === 'campaign' ? 'campaigns' : 'creatives', readers = [];
  const root = $('editor-fields');
  const details = node('section',undefined,'form-section wide');
  details.append(node('h3','Details','section-heading'));
  const grid = node('div',undefined,'field-grid ' + draft.kind + '-grid'); details.append(grid); root.append(details);
  const parents = {};
  if (draft.kind === 'campaign') {
    const targeting = node('section',undefined,'form-section wide'); targeting.append(node('h3','Targeting','section-heading'));
    const targetGrid = node('div',undefined,'field-grid targeting-grid'); targeting.append(targetGrid); root.append(targeting);
    for (const key of ['platforms','placement','exam','module','exclusive']) parents[key] = targetGrid;
    const lists = node('div',undefined,'schedule-grid wide'); root.append(lists);
    parents.share_schedule = lists; parents.creative_overrides = lists;
  } else {
    grid.append(node('p','Rotation weight applies within a campaign, not to its exposure share.','wide field-help'));
    for (const [title,subtitle,keys] of [
      ['Copy','Headline, body, button and link',['eyebrow_text','headline','body_text','disclaimer_text','cta_text','click_url']],
      ['Button and safety information','Button colour, boxed warning or safety link',['button_color','warning_title','warning_text','safety_link_text','safety_link_url']],
      ['Design','Colours, text styles and alignment (optional)',DESIGN_KEYS]
    ]) {
      const panel = disclosure(title,subtitle,keys.length + ' fields');
      const content = node('div',undefined,'field-grid'); panel.append(content); root.append(panel);
      if (title === 'Design') content.append(node('p','Leave anything empty for the standard look; the apps pick readable text, button and status-bar colours from the background. Fullscreen ads fill the phone screen: use tall images or videos (9:16, e.g. 1080 \u00d7 1920).','wide field-help'));
      for (const key of keys) parents[key] = content;
      if (keys.includes('warning_title')) {
        // The bottom of the ad shows nothing, a boxed warning, or a safety-information button.
        panel.classList.add('safety-section');
        const box = node('div',undefined,'editor-field wide'), label = node('label','Bottom of the ad'), choose = node('select');
        choose.id = 'safety-mode'; label.htmlFor = choose.id;
        choose.append(new Option('Nothing','none'),new Option('Boxed warning','warning'),new Option('Safety information button','safety'));
        const f = draft.fields;
        choose.value = f.warning_title || f.warning_text ? 'warning' : f.safety_link_url || f.safety_link_text ? 'safety' : 'none';
        box.append(label,choose); content.append(box);
      }
    }
    const media = disclosure('Media','Format, type and files','');
    media.classList.add('media-section'); media.open = true;
    const content = node('div',undefined,'field-grid'); media.append(content); root.append(media);
    for (const key of ['display_format','media_type','video_muted_by_default']) parents[key] = content;
    // Published file links are kept and sent unchanged, but are not typed by hand.
    const links = node('div'); links.hidden = true; media.append(links);
    for (const key of ['image_url','video_url','video_poster_image_url']) parents[key] = links;
    parents.mediaSection = media;
  }
  for (const key of fields[type].filter(key => !['approved','enabled'].includes(key))) {
    const choices = key === 'sponsor_id' ? catalog.sponsors.map(row => [row.id,row.name || row.id]) :
      key === 'campaign_id' ? catalog.campaigns.map(row => [row.id,row.name || row.id]) : null;
    const parent = parents[key] || grid;
    readers.push([key,['share_schedule','creative_overrides'].includes(key) ? editList(parent,key,draft.fields[key]) : editField(parent,key,draft.fields[key],choices)]);
  }
  editorRead = () => {
    // Empty design settings are left out (standard look), so older ad servers still accept the draft.
    const values = Object.fromEntries(readers.map(([key,read]) => [key,read()])
      .filter(([key,value]) => value != null || !DESIGN_KEYS.includes(key)));
    if (editor.kind !== 'creative') return values;
    // Only the chosen bottom section is kept: a boxed warning or a safety link, never both.
    const mode = $('safety-mode')?.value || 'none';
    if (mode !== 'warning') values.warning_title = values.warning_text = null;
    if (mode !== 'safety') values.safety_link_text = values.safety_link_url = null;
    // One source per media slot: an uploaded file replaces the published link, and
    // links for slots the chosen media type does not use are cleared.
    const used = values.media_type === 'image' ? ['image'] : values.media_type === 'video' ? ['video','poster'] : null;
    for (const [slot,key] of Object.entries(MEDIA_SLOTS)) {
      if (editor.fields.media_assets[slot] || pendingMedia[slot] || (used && !used.includes(slot))) values[key] = null;
      else if (values[key] == null && publishedLink(slot)) values[key] = publishedLink(slot);
    }
    return {...values, media_assets:{...editor.fields.media_assets}};
  };
  if (draft.kind === 'creative') uploadControls(parents.mediaSection);
  $('editor-title').tabIndex = -1; $('editor-title').focus();
}
function clearMediaPreview() {
  if (uploadTask) { uploadTask.abort(); uploadTask = null; }
  if (previewUrl) { URL.revokeObjectURL(previewUrl); previewUrl = null; }
  for (const url of Object.values(localPreviewUrls)) URL.revokeObjectURL(url);
  localPreviewUrls = {};
}
function disclosure(title,subtitle,count) {
  const box = node('details',undefined,'disclosure wide');
  const summary = node('summary'), heading = node('span',undefined,'disclosure-heading');
  heading.append(node('strong',title),node('span',subtitle,'field-help'));
  summary.append(heading,node('span',count,'disclosure-count')); box.append(summary); return box;
}
function adPreviewScreen() {
  // Mirrors the apps. Square (card): "Supported by", sponsor card, picture, headline, body, button,
  // "Continue to quiz results", bottom section. Fullscreen: the picture fills the screen and the text
  // sits in two glass boxes.
  const screen = node('div',undefined,'phone-screen ad-preview-screen');
  const ad = node('div',undefined,'ad-preview');
  const top = node('div',undefined,'ad-preview-top ad-preview-box');
  const supported = node('p','Supported by','ad-preview-supported'); supported.dataset.adStyle = 'eyebrow';
  const sponsor = node('div',undefined,'ad-preview-sponsor'); sponsor.dataset.adSponsor = '';
  top.append(supported,sponsor);
  const media = node('div',undefined,'ad-preview-media');
  media.setAttribute('aria-label','Saved creative media');
  const bottom = node('div',undefined,'ad-preview-bottom ad-preview-box');
  for (const [field,tag,style] of [['headline','h3','headline'],['body_text','p','body'],['cta_text','p','button']]) {
    const text = node(tag,undefined,'ad-preview-' + field); text.dataset.adCopy = field; text.dataset.adStyle = style; bottom.append(text);
  }
  const next = node('p','Continue to quiz results in 5','ad-preview-continue'); next.dataset.adStyle = 'continue';
  const warning = node('div',undefined,'ad-preview-warning'); warning.dataset.adWarning = '';
  warning.append(node('strong'),node('span'));
  const safety = node('div',undefined,'ad-preview-safety'); safety.dataset.adSafety = '';
  bottom.append(next,warning,safety);
  ad.append(top,media,bottom);
  screen.append(ad); return {screen,media};
}
// Text sizes (app points on a ~390-point-wide phone) and weights for the Small/Medium/Large styles.
const PREVIEW_SIZES = { eyebrow:[12,14,16], headline:[16,18,22], body:[13,15,17], button:[13,15,17], continue:[12,14,16] };
const PREVIEW_DEFAULTS = { eyebrow:'medium_semibold', headline:'medium_bold', body:'medium_regular', button:'medium_semibold', continue:'medium_semibold' };
const PREVIEW_WEIGHTS = { regular:400, medium:500, semibold:600, bold:700 };
function previewIsDark(hex) {
  const n = parseInt(hex.slice(1),16);
  return (0.299*((n>>16)&255) + 0.587*((n>>8)&255) + 0.114*(n&255)) < 150;
}
// The parent campaign's sponsor: its name, and its uploaded logo once loaded.
let previewSponsor = {id:null,name:'',logo:null};
async function loadPreviewSponsor(campaignId) {
  const campaign = catalog?.campaigns.find(row => row.id === campaignId);
  const sponsor = campaign && catalog.sponsors.find(row => row.id === campaign.sponsor_id);
  if (!sponsor) { previewSponsor = {id:null,name:'',logo:null}; return; }
  if (previewSponsor.id === sponsor.id) return;
  previewSponsor = {id:sponsor.id,name:sponsor.name || '',logo:null,onWhite:sponsor.logo_on_white !== false,background:sponsor.logo_background || '#FFFFFF'};
  if (!isUploadedLogo(sponsor.logo_url)) { if (sponsor.logo_url && safeUrl(sponsor.logo_url)) previewSponsor.logo = sponsor.logo_url; return; }
  try {
    const data = (await requestPublishedPreview({sponsor_id:sponsor.id})).data, url = new URL(data?.url);
    if (previewSponsor.id === sponsor.id && data.sponsor_id === sponsor.id && url.origin + url.pathname === sponsor.logo_url) previewSponsor.logo = url.href;
  } catch { /* The sponsor name is shown instead. */ }
  if (previewSponsor.id === sponsor.id) syncAdPreview();
}
function syncAdPreview() {
  if (editor?.kind !== 'creative') return;
  const copy = editorRead();
  for (const text of document.querySelectorAll('[data-ad-copy]')) {
    const value = copy[text.dataset.adCopy] || '';
    text.textContent = value;
    text.hidden = !value.trim();
    if (text.dataset.adCopy === 'cta_text') text.style.background = /^#[0-9a-f]{6}$/i.test(copy.button_color || '') ? copy.button_color : BUTTON_DEFAULT;
  }
  loadPreviewSponsor(copy.campaign_id);
  for (const card of document.querySelectorAll('[data-ad-sponsor]')) {
    card.classList.toggle('no-card', previewSponsor.onWhite === false);
    card.style.background = previewSponsor.onWhite === false ? '' : (previewSponsor.background || '#FFFFFF');
    const rgb = parseInt((previewSponsor.background || '#FFFFFF').slice(1),16);
    const dark = 0.299 * (rgb >> 16 & 255) + 0.587 * (rgb >> 8 & 255) + 0.114 * (rgb & 255) < 150;
    card.style.color = previewSponsor.onWhite !== false && dark ? '#fff' : '';
    if (previewSponsor.logo) {
      if (card.querySelector('img')?.src !== previewSponsor.logo) {
        const image = node('img'); image.src = previewSponsor.logo; image.alt = previewSponsor.name + ' logo'; image.referrerPolicy = 'no-referrer';
        card.replaceChildren(image);
      }
    } else card.replaceChildren(node('span',previewSponsor.name || 'Sponsor logo'));
  }
  for (const box of document.querySelectorAll('[data-ad-warning]')) {
    box.hidden = !(copy.warning_title || copy.warning_text);
    box.children[0].textContent = copy.warning_title || ''; box.children[1].textContent = copy.warning_text || '';
  }
  for (const box of document.querySelectorAll('[data-ad-safety]')) {
    box.hidden = !copy.safety_link_url && !copy.safety_link_text;
    box.textContent = copy.safety_link_text || SAFETY_DEFAULT;
  }
  const mode = $('safety-mode')?.value || 'none';
  for (const key of ['warning_title','warning_text']) { const field = document.querySelector('.safety-section .field-' + key); if (field) field.hidden = mode !== 'warning'; }
  for (const key of ['safety_link_text','safety_link_url']) { const field = document.querySelector('.safety-section .field-' + key); if (field) field.hidden = mode !== 'safety'; }
  const safetyText = document.querySelector('.safety-section .field-safety_link_text input'); if (safetyText) safetyText.placeholder = SAFETY_DEFAULT;
  const type = copy.media_type, used = type === 'image' ? ['image'] : type === 'video' ? ['video','poster'] : ['image','video','poster'];
  const mute = document.querySelector('.media-section .field-video_muted_by_default'); if (mute) mute.hidden = type !== 'video';
  for (const tab of document.querySelectorAll('.media-section .media-tabs button[data-slot]')) tab.hidden = !used.includes(tab.dataset.slot);
  const panes = [...document.querySelectorAll('.media-section .upload-layout[data-slot]')];
  if (panes.length && panes.every(pane => pane.hidden || !used.includes(pane.dataset.slot))) document.querySelector('.media-section .media-tabs button[data-slot="' + used[0] + '"]')?.click();
  // The app shows square unless fullscreen is chosen.
  const fullscreen = copy.display_format === 'fullscreen';
  // Colours with the same defaults as the apps
  const colour = key => HEX_COLOR.test(copy[key] || '') ? copy[key] : null;
  const background = fullscreen ? '#1B2942' : (colour('background_color') || '#1B2942');
  const textColour = colour('text_color') || (fullscreen || previewIsDark(background) ? '#FFFFFF' : '#1B2942');
  const button = colour('button_color') || (fullscreen ? '#FFFFFF' : previewIsDark(background) ? '#2C426A' : '#1B2942');
  const buttonText = colour('button_text_color') || (previewIsDark(button) ? '#FFFFFF' : '#1B2942');
  const align = ALIGNMENTS.some(([option]) => option === copy.text_alignment) ? copy.text_alignment : 'center';
  for (const screen of document.querySelectorAll('.ad-preview-screen')) {
    screen.classList.toggle('fullscreen-format', fullscreen);
    screen.dataset.align = align;
    screen.style.background = background; screen.style.color = textColour;
    for (const field of screen.querySelectorAll('[data-ad-style]')) {
      const kind = field.dataset.adStyle, key = kind + '_style';
      const [size, weight] = (TEXT_STYLES.some(([option]) => option === copy[key]) ? copy[key] : PREVIEW_DEFAULTS[kind]).split('_');
      field.style.fontSize = (PREVIEW_SIZES[kind][['small','medium','large'].indexOf(size)] / 3.9) + 'cqw';
      field.style.fontWeight = PREVIEW_WEIGHTS[weight];
    }
    const cta = screen.querySelector('.ad-preview-cta_text');
    if (cta) { cta.style.background = button; cta.style.color = buttonText; }
    // A faint edge so a white logo card still shows on a light background (as in the apps)
    for (const card of screen.querySelectorAll('[data-ad-sponsor]'))
      card.style.boxShadow = !fullscreen && !previewIsDark(background) ? 'inset 0 0 0 1px rgba(27,41,66,.12)' : '';
  }
}
// Square-format ads show pictures and videos in a fixed area about 5:4 (wider than tall); other shapes are trimmed.
function squareNote(media, status) {
  if (!status) return;
  const check = () => {
    const w = media.naturalWidth || media.videoWidth, h = media.naturalHeight || media.videoHeight;
    const ratio = w / h;
    if (w && h && (ratio < 1.15 || ratio > 1.4) && !status.textContent.includes('will be trimmed'))
      status.textContent += ' This file is ' + w + ' × ' + h + ', so its edges will be trimmed to fit square-format ads. 1350 × 1080 (5:4) is recommended.';
  };
  media.addEventListener(media.tagName === 'VIDEO' ? 'loadedmetadata' : 'load', check, {once:true});
}
function showLocalMedia(file, slot, player, status) {
  if (localPreviewUrls[slot]) URL.revokeObjectURL(localPreviewUrls[slot]);
  const url = URL.createObjectURL(file); localPreviewUrls[slot] = url; player.replaceChildren();
  const media = node(slot === 'video' ? 'video' : 'img'); media.src = url;
  if (slot === 'video') { media.muted = true; media.autoplay = true; media.loop = true; media.playsInline = true; }
  media.alt = file.name; squareNote(media, status); player.append(media);
}
const MEDIA_SLOTS = {image:'image_url', video:'video_url', poster:'video_poster_image_url'};
// The creative's current published file for a slot (the live record first, then the draft's copy).
function publishedLink(slot) {
  const record = editor?.target_id && catalog?.creatives.find(row => row.id === editor.target_id);
  return record?.[MEDIA_SLOTS[slot]] || editor?.fields?.[MEDIA_SLOTS[slot]] || null;
}
// Which file a slot uses right now, in plain words.
function mediaSource(slot) {
  if (pendingMedia[slot]) return 'New file chosen. Save draft to upload it.';
  if (editor.fields.media_assets[slot]) return editor.target_id ? 'New uploaded file. It replaces the published file when you publish.' : 'Uploaded file attached to this draft.';
  if (publishedLink(slot)) return 'Using the published file. Upload a new file to replace it.';
  return 'No file yet. Upload one below.';
}
function uploadControls(box) {
  box.append(node('p',editor.id ? 'Upload a file, then save the draft to attach it.' :
    'Choose your files now. Save draft will upload and attach them.','field-help'));
  const tabs = node('nav',undefined,'media-tabs'); tabs.setAttribute('aria-label','Media files');
  const zone = node('div',undefined,'draft-list'), slots = [], buttons = []; box.append(tabs);
  for (const [slot,title] of [['image','Creative image'],['video','Creative video'],['poster','Video cover image']]) {
    const wrap = node('div',undefined,'upload-layout'), id = 'upload-' + slot;
    wrap.hidden = slot !== 'image'; wrap.dataset.slot = slot; slots.push(wrap);
    const tab = node('button',title); tab.type = 'button'; tab.setAttribute('aria-pressed',String(slot === 'image')); tab.dataset.slot = slot;
    tab.onclick = () => { slots.forEach(pane => pane.hidden = pane !== wrap); buttons.forEach(button => button.setAttribute('aria-pressed',String(button === tab))); autoPreview(wrap); };
    buttons.push(tab); tabs.append(tab);
    const label = node('label',title); label.htmlFor = id;
    const file = node('input'); file.id = id; file.type = 'file'; file.accept = slot === 'video' ? 'video/mp4' : 'image/jpeg,image/png,image/webp';
    file.disabled = false;
    const help = node('p',(slot === 'video'
      ? 'MP4 \u00b7 up to 50 MB. Recommended: 15 seconds or less, 720p, under 8 MB, saved with \u201cfast start\u201d so it begins playing quickly. Always add a video cover: it shows while the video loads.'
      : slot === 'poster' ? 'JPEG, PNG, WebP \u00b7 up to 10 MB. Shown while the video loads, so use the video\u2019s opening frame.'
      : 'JPEG, PNG, WebP \u00b7 up to 10 MB') + ' Square-format ads: 1350 \u00d7 1080 (5:4); fullscreen ads: 1080 \u00d7 1920 (9:16).','field-help');
    const status = node('p',mediaSource(slot),'muted'); status.setAttribute('role','status');
    const progress = node('progress'); progress.max = 100; progress.value = 0; progress.hidden = true; progress.setAttribute('aria-label',title + ' upload progress');
    const preview = node('button','Show in preview','secondary'); preview.type = 'button';
    preview.hidden = !editor.fields.media_assets[slot] && !(editor.target_id && publishedLink(slot));
    const removeSaved = node('button','Remove file','danger'); removeSaved.type = 'button'; removeSaved.hidden = !editor.fields.media_assets[slot];
    const {screen,media:player} = adPreviewScreen();
    const phone = node('div',undefined,'phone-frame ad-preview-frame'); phone.append(screen);
    const controls = node('div',undefined,'upload-controls'), devices = node('div',undefined,'media-tabs');
    const deviceButtons = [];
    for (const device of ['iPhone','Android']) {
      const button = node('button',device); button.type = 'button'; button.setAttribute('aria-pressed',String(device === 'iPhone'));
      button.onclick = () => { phone.className = 'phone-frame ad-preview-frame' + (device === 'Android' ? ' android' : ''); deviceButtons.forEach(other => other.setAttribute('aria-pressed',String(other === button))); };
      deviceButtons.push(button); devices.append(button);
    }
    file.onchange = () => {
      if (editor.id) {
        const chosen = file.files?.[0];
        return uploadMedia(slot,file,status,progress).then(ok => {
          if (ok && chosen) { removeSaved.hidden = false; showLocalMedia(chosen,slot,player,status); }
        });
      }
      const selectedFile = file.files?.[0];
      if (!selectedFile) return;
      const maximum = (slot === 'video' ? 50 : 10) * 1024 * 1024;
      const types = slot === 'video' ? ['video/mp4'] : ['image/jpeg','image/png','image/webp'];
      if (!types.includes(selectedFile.type) || !selectedFile.size || selectedFile.size > maximum || selectedFile.name.length > 200) {
        status.textContent = 'Choose a supported file within the displayed size limit.';
        file.value = '';
        return;
      }
      pendingMedia[slot] = selectedFile;
      dirty = true;
      status.textContent = selectedFile.name + ' selected. Save draft to upload and attach it.';
      showLocalMedia(selectedFile,slot,player,status); syncAdPreview(); removeSaved.hidden = false;
    };
    preview.onclick = () => editor.fields.media_assets[slot] ? previewMedia(slot,preview,status,player) : publishedDraftPreview(slot,preview,status,player);
    wrap.autoPreview = () => { if (!preview.hidden && !player.children.length && !dirty && !draftBusy) preview.click(); };
    removeSaved.onclick = () => removeMediaFile(slot,removeSaved,preview,status,player,file);
    controls.append(label,file,help,status,progress,preview,removeSaved,node('p','Preview frame','field-help'),devices,node('p','Draft text with the current file. The button is inactive and the countdown is a static sample. Native app layout may differ.','field-help'));
    wrap.append(controls,phone); zone.append(wrap);
  }
  box.append(zone); syncAdPreview();
  autoPreview(slots.find(pane => !pane.hidden));
}
function autoPreview(pane) { pane?.autoPreview?.(); }
// Show the creative's current published file in the draft preview (no ad display is recorded).
async function publishedDraftPreview(slot,button,status,player) {
  const original = publishedLink(slot);
  if (!editor?.target_id || !original || !user || draftBusy) return;
  const current = editor, run = generation, uid = user.uid;
  const active = () => editor === current && generation === run && user?.uid === uid;
  button.disabled = true; status.textContent = 'Loading the published file\u2026';
  try {
    const data = (await requestPublishedPreview({creative_id:current.target_id,slot})).data, url = new URL(data?.url);
    if (!active()) return;
    if (data.environment !== config.environment || data.creative_id !== current.target_id || data.slot !== slot ||
        data.is_preview !== true || data.display_recorded !== false || !safeUrl(url.href) ||
        url.origin + url.pathname !== original || !url.searchParams.has('X-Goog-Signature')) throw Error('Invalid preview');
    const media = node(slot === 'video' ? 'video' : 'img');
    media.src = url.href; media.referrerPolicy = 'no-referrer';
    if (slot === 'video') { media.controls = true; media.muted = true; media.playsInline = true; } else media.alt = 'Published creative media';
    player.replaceChildren(media); status.textContent = mediaSource(slot);
  } catch (error) {
    if (active()) status.textContent = 'The published file could not be shown' + (error?.code ? ' (' + String(error.code).replace(/^functions\//,'') + ')' : '') + '. ' + mediaSource(slot);
  } finally { if (active()) button.disabled = false; }
}
// Remove the file in a media slot, whatever state it's in: only chosen, uploaded but not saved, or saved.
function removeMediaFile(slot,removeButton,preview,status,player,input) {
  if (!editor || draftBusy) return;
  const clearShown = () => {
    if (localPreviewUrls[slot]) { URL.revokeObjectURL(localPreviewUrls[slot]); delete localPreviewUrls[slot]; }
    player.replaceChildren(); if (input) input.value = '';
    preview.hidden = !editor.fields.media_assets?.[slot] && !(editor.target_id && publishedLink(slot));
    syncAdPreview();
  };
  if (pendingMedia[slot]) {
    delete pendingMedia[slot]; clearShown();
    removeButton.hidden = !editor.fields.media_assets?.[slot];
    status.textContent = 'File removed. ' + mediaSource(slot);
    return;
  }
  const assetId = editor.fields.media_assets?.[slot];
  if (!assetId) { clearShown(); removeButton.hidden = true; return; }
  if (savedMedia[slot] !== assetId) {
    // Uploaded in this session but not saved to the draft yet: drop it here; the saved draft is unchanged.
    if (savedMedia[slot]) editor.fields.media_assets[slot] = savedMedia[slot]; else delete editor.fields.media_assets[slot];
    dirty = true; invalidateReview(); clearShown();
    removeButton.hidden = !editor.fields.media_assets[slot];
    status.textContent = savedMedia[slot] ? 'New upload removed. The previously saved file is still attached; tap Remove file again to remove it too.'
      : 'Upload removed. ' + mediaSource(slot);
    return;
  }
  return removeSavedMedia(slot,removeButton,preview,status,player);
}
async function removeSavedMedia(slot,removeButton,preview,status,player) {
  const assetId = editor?.fields?.media_assets?.[slot];
  if (!assetId || !editor?.id || draftBusy) return;
  if (!window.confirm('Remove this saved file from the draft? This permanently deletes the private upload.')) return;
  const current = editor, run = generation, uid = user?.uid;
  const active = () => editor === current && generation === run && user?.uid === uid;
  mediaLock(true); status.textContent = 'Removing saved file…';
  try {
    const response = await removeUpload({draft_id: current.id, slot, asset_id: assetId});
    if (!active()) return;
    const result = response.data;
    if (result.environment !== config.environment || !result.draft?.id || result.draft.id !== current.id) throw Error('Invalid removal response');
    editor = structuredClone(result.draft); editor.fields.media_assets ||= {}; dirty = false; savedMedia = {...editor.fields.media_assets};
    clearMediaPreview(); player.replaceChildren(); removeButton.hidden = true;
    preview.hidden = !(editor.target_id && publishedLink(slot));
    status.textContent = 'Uploaded file removed. ' + mediaSource(slot);
    invalidateReview(); mediaLock(false);
  } catch (error) {
    if (active()) status.textContent = 'The saved file could not be removed' +
      (error?.message ? ': ' + String(error.message).replace(/^Firebase: /,'').slice(0,300) : '.') + ' Refresh the draft and try again.';
  } finally { if (active()) mediaLock(false); }
}
function mediaLock(busy) {
  draftBusy = busy; $('draft-fields').disabled = busy; $('save-draft').disabled = busy; $('close-draft').disabled = busy;
}
async function uploadMedia(slot,input,status,progress) {
  const file = input.files?.[0];
  if (!file || !editor?.id || !user || draftBusy) return;
  const maximum = (slot === 'video' ? 50 : 10) * 1024 * 1024;
  const types = slot === 'video' ? ['video/mp4'] : ['image/jpeg','image/png','image/webp'];
  if (!types.includes(file.type) || !file.size || file.size > maximum || file.name.length > 200) {
    status.textContent = 'Choose a supported file within the displayed size limit.'; input.value = ''; return;
  }
  const current = editor, run = generation, uid = user.uid;
  const active = () => editor === current && generation === run && user?.uid === uid;
  let stage = 'Preparing the upload';
  mediaLock(true); status.textContent = 'Preparing private upload\u2026'; progress.hidden = false; progress.value = 0;
  try {
    const prepared = await prepareUpload({draft_id:current.id,slot,name:file.name,size:file.size,content_type:file.type});
    if (!active()) return;
    const data = prepared.data, url = new URL(data.upload_url);
    if (data.environment !== config.environment || !data.asset?.id || data.asset.slot !== slot || url.protocol !== 'https:' || url.hostname !== 'storage.googleapis.com' || url.username || url.password) throw Error('Invalid upload response');
    status.textContent = 'Uploading ' + file.name + '\u2026';
    stage = 'Sending the file to storage';
    await new Promise((resolve,reject) => {
      const request = new XMLHttpRequest(); uploadTask = request;
      request.open('PUT',url.href); request.setRequestHeader('Content-Type',file.type); request.timeout = 20 * 60 * 1000;
      request.upload.onprogress = event => { if (active() && event.lengthComputable) progress.value = Math.round(event.loaded / event.total * 100); };
      request.onload = () => request.status >= 200 && request.status < 300 ? resolve() : reject(Error('Storage returned HTTP ' + request.status));
      request.onerror = request.ontimeout = request.onabort = () => reject(Error('Upload interrupted'));
      request.send(file);
    });
    uploadTask = null; if (!active()) return;
    status.textContent = 'Checking uploaded file\u2026';
    stage = 'Checking the uploaded file';
    const completed = await completeUpload({asset_id:data.asset.id});
    if (!active()) return;
    const result = completed.data;
    if (result.environment !== config.environment || result.asset?.status !== 'ready' || result.asset.id !== data.asset.id || result.asset.slot !== slot) throw Error('Invalid completion');
    current.fields.media_assets[slot] = result.asset.id; dirty = true; invalidateReview();
    status.textContent = 'Upload checked. Click Save draft to attach this file, then reopen its preview.';
    progress.value = 100;
    return true;
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff access could not be confirmed. Sign in with an approved account.',true); return;
    }
    const reason = error?.code || (/^(Storage returned HTTP \d+|Upload interrupted|Invalid completion|Invalid upload response)$/.test(error?.message) ? error.message : 'request failed');
    const detail = error?.code === 'functions/invalid-argument' && typeof error.message === 'string'
      ? ' ' + error.message.slice(0, 300) : '';
    status.textContent = stage + ' failed (' + reason + ').' + detail + ' Your previous saved attachment is unchanged.';
  } finally {
    if (active()) { input.value = ''; mediaLock(false); }
  }
}
async function previewMedia(slot,button,status,player) {
  if (!editor?.id || !user || draftBusy) return;
  if (dirty) { status.textContent = 'Save the draft before previewing its attached media.'; return; }
  const current = editor, run = generation, uid = user.uid;
  const active = () => editor === current && generation === run && user?.uid === uid;
  mediaLock(true); status.textContent = 'Checking access and loading private preview\u2026';
  try {
    const [token, attestation] = await Promise.all([user.getIdToken(), getToken(appCheck)]);
    if (!active()) return;
    const url = new URL(config.draftPreviewUrl);
    url.searchParams.set('draft_id',current.id); url.searchParams.set('slot',slot);
    const response = await fetch(url,{headers:{Authorization:'Bearer ' + token,'X-Firebase-AppCheck':attestation.token},cache:'no-store',credentials:'omit',referrerPolicy:'no-referrer'});
    if (!active()) return;
    if (!response.ok) throw Object.assign(Error('Preview unavailable'),{status:response.status});
    const blob = await response.blob(); if (!active()) return;
    const allowed = slot === 'video' ? ['video/mp4'] : ['image/jpeg','image/png','image/webp'];
    if (!allowed.includes(blob.type) || blob.size > (slot === 'video' ? 50 : 10)*1024*1024) throw Error('Invalid media');
    clearMediaPreview(); previewUrl = URL.createObjectURL(blob);
    // Keep only one local preview URL alive at a time.
    for (const element of document.querySelectorAll('[data-draft-preview]')) element.remove();
    const element = node(slot === 'video' ? 'video' : 'img'); element.src = previewUrl;
    element.dataset.draftPreview = '';
    if (slot === 'video') { element.controls = true; element.muted = true; element.playsInline = true; } else element.alt = 'Private creative preview';
    player.replaceChildren(element); status.textContent = 'Private preview loaded. This does not serve an ad or record an impression.'; squareNote(element, status);
  } catch (error) {
    if (active()) status.textContent = 'Preview could not load (' + (error?.status ? 'server answered ' + error.status :
      error?.message === 'Invalid media' ? 'unsupported file' : 'the preview service could not be reached') + '). Refresh the library and try again.';
  } finally { if (active()) mediaLock(false); }
}

function invalidateReview() {
  ++reviewRequest;
  $('draft-review').replaceChildren(); $('draft-review').hidden = true;
}
function validateReview(data, draft) {
  if (!data || data.environment !== config.environment || data.activation_performed !== false || data.draft_id !== draft.id ||
      data.revision !== draft.revision || data.kind !== draft.kind || data.target_id !== draft.target_id ||
      typeof data.checks_passed !== 'boolean' || !Number.isFinite(Date.parse(data.reviewed_at)) ||
      typeof data.basis !== 'string' || data.basis.length > 2000 || !Array.isArray(data.issues) || data.issues.length > 500 ||
      !Array.isArray(data.changes) || data.changes.length > 30) throw Error('Invalid review response');
  for (const issue of data.issues) {
    if (!issue || !['error','warning'].includes(issue.severity) || typeof issue.field !== 'string' ||
        typeof issue.message !== 'string' || issue.message.length > 4000) throw Error('Invalid review issue');
  }
  if (data.checks_passed === data.issues.some(issue => issue.severity === 'error')) throw Error('Inconsistent review result');
  const allowed = fields[draft.kind === 'campaign' ? 'campaigns' : 'creatives'].filter(key => !['approved','enabled'].includes(key));
  if (draft.kind === 'creative') allowed.push('media_assets');
  const seen = new Set();
  for (const change of data.changes) {
    if (!change || !allowed.includes(change.field) || seen.has(change.field) ||
        !Object.hasOwn(change,'before') || !Object.hasOwn(change,'after') ||
        JSON.stringify(change).length > 100000) throw Error('Invalid proposed changes');
    seen.add(change.field);
  }
  return data;
}
function reviewValue(key, value) {
  if (value == null) return 'Not set';
  if (key === 'media_assets') return Object.keys(value).length ? Object.keys(value).map(slot =>
    (slot === 'poster' ? 'Video cover image' : slot === 'video' ? 'Video' : 'Image') + ': private attachment').join('\n') : 'No private attachments';
  if (['share_schedule','creative_overrides'].includes(key)) {
    if (!value.length) return 'None';
    return value.map((entry,index) => key === 'share_schedule' ?
      'Period ' + (index+1) + ': ' + (entry.percent ?? 'Not set') + '%\n' + display('start_at',entry.start_at) + '\nUntil: ' + display('end_at',entry.end_at) :
      'Override ' + (index+1) + ': ' + (entry.placement || 'Not set') + ' \u00b7 Exam: ' + (entry.exam || 'All') + ' \u00b7 Module: ' + (entry.module || 'All') + '\nCreatives: ' + (entry.creative_ids || []).map(id => name('creatives',id)).join(', ')).join('\n\n');
  }
  return display(key,value);
}
function showReview(data, finalSummary = false) {
  const box = $('draft-review'); box.replaceChildren(); box.hidden = false;
  const heading = node('h2',data.checks_passed ? 'No blocking issues found' : 'Draft needs attention'); heading.tabIndex = -1;
  box.append(heading,node('p','Saved revision ' + data.revision + ' \u00b7 Draft ID: ' + data.draft_id + ' \u00b7 Reviewed ' + localTime(data.reviewed_at),'muted'),
    node('p',finalSummary ? (['campaign','creative'].includes(data.kind) && data.target_id === null ? 'Final creation summary. Confirm below to create an unapproved, disabled ' + data.kind + ' in the ' + config.projectLabel + '.' : 'Final publishing summary. Confirm below to update ' + data.kind + ' settings used for ad delivery in the ' + config.projectLabel + '.') : 'Review only. No ad was approved, published, or activated.'),node('p',data.basis,'muted'));
  for (const severity of ['error','warning']) {
    const items = data.issues.filter(issue => issue.severity === severity);
    if (!items.length) continue;
    box.append(node('h3',severity === 'error' ? 'Blocking issues' : 'Warnings'));
    const list = node('ul');
    for (const issue of items) list.append(node('li',(labels[issue.field] || ({media_assets:'Private media',configuration:'Configuration',changes:'Changes',target_id:'Existing record'})[issue.field] || issue.field) + ': ' + issue.message));
    box.append(list);
  }
  box.append(node('h3',data.target_id ? 'Proposed changes to existing record' : 'Proposed new record'));
  const list = node('dl');
  for (const change of data.changes) {
    list.append(node('dt',labels[change.field] || 'Private media'),node('dd','Current: ' + reviewValue(change.field,change.before) + '\nProposed: ' + reviewValue(change.field,change.after)));
  }
  box.append(data.changes.length ? list : node('p','No editable field changes.'));
  if (!finalSummary && data.kind === 'campaign' && data.target_id === null && data.checks_passed && data.changes.length) {
    const prepare = node('button','Prepare inactive campaign summary'); prepare.type = 'button';
    prepare.onclick = () => createCampaign(); box.append(prepare);
  }
  if (!finalSummary && data.kind === 'creative' && data.target_id === null && data.checks_passed && data.changes.length) {
    const prepare = node('button','Prepare inactive creative summary'); prepare.type = 'button';
    prepare.onclick = () => createCreative(); box.append(prepare);
  }
  if (!finalSummary && ['campaign','creative'].includes(data.kind) && data.target_id && data.checks_passed && data.changes.length) {
    const prepare = node('button','Prepare publishing summary'); prepare.type = 'button';
    prepare.onclick = () => campaignPublish(); box.append(prepare);
  }
  heading.focus();
}
async function createCampaign(confirmation = null, preparedTicket = null) {
  if (!editor || !user || draftBusy || dirty || !editor.id || editor.kind !== 'campaign' || editor.target_id !== null ||
      (confirmation && preparedTicket !== reviewRequest)) return;
  const current = editor, run = generation, uid = user.uid, ticket = reviewRequest;
  const active = () => editor === current && generation === run && user?.uid === uid && ticket === reviewRequest;
  mediaLock(true); $('review-draft').disabled = true;
  $('draft-status').textContent = confirmation ? 'Creating the inactive campaign...' : 'Checking the inactive campaign summary...';
  try {
    const data = (await requestCampaignCreate({draft_id:current.id,expected_revision:current.revision,
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (!confirmation) {
      const review = validateReview(data?.review,current);
      if (data.environment !== config.environment || !/^[0-9a-f]{64}$/.test(data.confirmation || '') ||
          !/^campaign-[0-9a-f]{64}$/.test(data.new_target_id || '') || data.approved !== false || data.enabled !== false ||
          !review.checks_passed || !review.changes.length || review.kind !== 'campaign' || review.target_id !== null) throw Error('Invalid creation summary');
      showReview(review,true);
      $('draft-review').append(node('p','Creates a new campaign in the ' + config.projectLabel + ' with Approved: No and Enabled: No. It will not serve ads. Approval and activation require separate actions.'),
        node('p','New record ID: ' + data.new_target_id,'muted'));
      const confirm = node('button','Create inactive campaign','primary'); confirm.type = 'button';
      confirm.onclick = () => createCampaign(data.confirmation,ticket); $('draft-review').append(confirm);
      $('draft-status').textContent = 'Review the saved settings and warnings, then choose Create inactive campaign to confirm.';
    } else {
      if (data?.environment !== config.environment || data.draft_id !== current.id || data.revision !== current.revision ||
          !/^campaign-[0-9a-f]{64}$/.test(data.target_id || '') || data.created !== true || data.approved !== false || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !Number.isFinite(Date.parse(data.created_at))) throw Error('Invalid creation receipt');
      await load();
      if (user?.uid === uid) notice('New campaign created in the ' + config.projectLabel + '. Approved: No. Enabled: No. It will not serve ads.');
    }
  } catch (error) {
    if (!active()) return;
    invalidateReview();
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff creation access could not be confirmed. Sign in with an approved account.',true); return;
    }
    $('draft-status').textContent = error?.code?.includes('already-exists') ?
      'This draft already created a campaign. Refresh the library and open that campaign.' : error?.code?.includes('aborted') ?
      'The draft or catalog changed. Review again and prepare a new summary.' : confirmation ?
      'Creation could not be confirmed. Refresh the library before trying again; the request may have completed.' :
      'A creation summary could not be prepared. Review the saved draft and correct blocking issues.';
  } finally {
    if (generation === run && user?.uid === uid && editor === current) { mediaLock(false); $('review-draft').disabled = false; }
  }
}
async function createCreative(confirmation = null, preparedTicket = null) {
  if (!editor || !user || draftBusy || dirty || !editor.id || editor.kind !== 'creative' || editor.target_id !== null ||
      (confirmation && preparedTicket !== reviewRequest)) return;
  const current = editor, run = generation, uid = user.uid, ticket = reviewRequest;
  const active = () => editor === current && generation === run && user?.uid === uid && ticket === reviewRequest;
  mediaLock(true); $('review-draft').disabled = true;
  $('draft-status').textContent = confirmation ? 'Creating the inactive creative...' : 'Checking the inactive creative summary...';
  try {
    const data = (await requestCreativeCreate({draft_id:current.id,expected_revision:current.revision,
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (!confirmation) {
      const review = validateReview(data?.review,current);
      if (data.environment !== config.environment || !/^[0-9a-f]{64}$/.test(data.confirmation || '') ||
          !/^creative-[0-9a-f]{64}$/.test(data.new_target_id || '') || data.approved !== false || data.enabled !== false ||
          !review.checks_passed || !review.changes.length || review.kind !== 'creative' || review.target_id !== null) throw Error('Invalid creation summary');
      showReview(review,true);
      $('draft-review').append(node('p','Creates a new creative in the ' + config.projectLabel + ' with Approved: No and Enabled: No. It will not serve ads. Approval and activation require separate actions.'),
        node('p','New record ID: ' + data.new_target_id,'muted'));
      const confirm = node('button','Create inactive creative','primary'); confirm.type = 'button';
      confirm.onclick = () => createCreative(data.confirmation,ticket); $('draft-review').append(confirm);
      $('draft-status').textContent = 'Review the saved settings and warnings, then choose Create inactive creative to confirm.';
    } else {
      if (data?.environment !== config.environment || data.draft_id !== current.id || data.revision !== current.revision ||
          !/^creative-[0-9a-f]{64}$/.test(data.target_id || '') || data.created !== true || data.approved !== false || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !Number.isFinite(Date.parse(data.created_at))) throw Error('Invalid creation receipt');
      await load();
      if (user?.uid === uid) notice('New creative created in the ' + config.projectLabel + '. Approved: No. Enabled: No. It will not serve ads.');
    }
  } catch (error) {
    if (!active()) return;
    invalidateReview();
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff creation access could not be confirmed. Sign in with an approved account.',true); return;
    }
    $('draft-status').textContent = error?.code?.includes('already-exists') ?
      'This draft already created a creative. Refresh the library and open that creative.' : error?.code?.includes('aborted') ?
      'The draft or catalog changed. Review again and prepare a new summary.' : confirmation ?
      'Creation could not be confirmed. Refresh the library before trying again; the request may have completed.' :
      'A creation summary could not be prepared. Review the saved draft and correct blocking issues.';
  } finally {
    if (generation === run && user?.uid === uid && editor === current) { mediaLock(false); $('review-draft').disabled = false; }
  }
}
async function campaignPublish(confirmation = null, preparedTicket = null) {
  if (!editor || !user || draftBusy || dirty || !editor.id || !['campaign','creative'].includes(editor.kind) || !editor.target_id) return;
  if (confirmation && preparedTicket !== reviewRequest) return;
  const current = editor, run = generation, uid = user.uid, ticket = reviewRequest;
  const active = () => editor === current && generation === run && user?.uid === uid && ticket === reviewRequest;
  mediaLock(true); $('review-draft').disabled = true;
  $('draft-status').textContent = confirmation ? 'Publishing the confirmed ' + editor.kind + ' settings\u2026' : 'Preparing the final publishing summary\u2026';
  try {
    const publishCall = current.kind === 'creative' ? publishCreativeDraft : publishCampaignDraft;
    const prepareCall = current.kind === 'creative' ? prepareCreativePublish : prepareCampaignPublish;
    const response = confirmation ? await publishCall({draft_id:current.id,expected_revision:current.revision,confirmation}) :
      await prepareCall({draft_id:current.id,expected_revision:current.revision});
    if (!active()) return;
    const data = response.data;
    if (!confirmation) {
      const review = validateReview(data?.review,current);
      const flags = data.current_flags;
      if (data.environment !== config.environment || !/^[0-9a-f]{64}$/.test(data.confirmation || '') ||
          !review.checks_passed || !review.changes.length || review.kind !== current.kind || !review.target_id ||
          typeof flags?.approved !== 'boolean' || typeof flags?.enabled !== 'boolean' ||
          (data.approval_cleared !== true || data.resulting_flags?.approved !== false || data.resulting_flags?.enabled !== false)) throw Error('Invalid publishing summary');
      showReview(review,true);
      $('draft-review').append(node('p',current.kind === 'creative' ?
        'After publication: Approved: No. Enabled: No. Existing approval is cleared. This creative stops serving until separately reviewed and activated.' :
        'After publication: Approved: No. Enabled: No. Existing approval is cleared. This campaign stops serving until separately reviewed and activated.'));
      const publish = node('button','Publish ' + current.kind + ' settings','primary'); publish.type = 'button';
      publish.onclick = () => campaignPublish(data.confirmation,ticket); $('draft-review').append(publish);
      $('draft-status').textContent = 'Check the exact changes and warnings above, then choose Publish ' + current.kind + ' settings to confirm.';
    } else {
      if (data?.environment !== config.environment || data.draft_id !== current.id || data.revision !== current.revision ||
          data.target_id !== current.target_id || data.settings_published !== true || typeof data.history_id !== 'string' ||
          !/^[0-9a-f]{64}$/.test(data.history_id) || !Number.isFinite(Date.parse(data.published_at)) ||
          (data.approval_cleared !== true || data.resulting_flags?.approved !== false || data.resulting_flags?.enabled !== false)) throw Error('Invalid publication receipt');
      await load();
      if (user?.uid === uid) notice(current.kind === 'creative' ?
        'Creative edits published in the ' + config.projectLabel + '. Approval cleared. Enabled: No. Review and activation are required before delivery.' :
        'Campaign edits published in the ' + config.projectLabel + '. Approval cleared. Enabled: No. Review and activation are required before delivery.');
    }
  } catch (error) {
    if (!active()) return;
    invalidateReview();
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff publishing access could not be confirmed. Sign in with an approved account.',true); return;
    }
    $('draft-status').textContent = error?.code?.includes('aborted') ?
      'The draft or stored catalog changed. Review again and prepare a new publishing summary.' :
      confirmation ? 'Publication could not be confirmed. Refresh the library and review the current record before trying again; the request may have completed.' :
      'A publishing summary could not be prepared. Review the saved draft and correct any blocking issues, then try again.';
  } finally {
    if (generation === run && user?.uid === uid && editor === current) { mediaLock(false); $('review-draft').disabled = false; }
  }
}
// Publish paused: save, check, confirm, then publish with Approved: No and Enabled: No.
// Approval and delivery are separate actions in the record's detail panel.
async function publishEditor() {
  if (workflowBusy || draftBusy || !editor || !user) return;
  if (!$('draft-form').reportValidity()) return;
  if (publishProgress?.uncertain) {
    $('draft-status').textContent = 'The last change could not be confirmed. Refresh the library and check the record before publishing again.';
    return;
  }
  if (publishProgress?.published && !dirty) {
    $('draft-status').textContent = 'These settings are already published. Approve them from the record’s detail panel.';
    return;
  }
  workflowBusy = true;
  document.body.inert = true;
  const uid = user.uid, run = generation;
  let stage = 'Saving draft';
  const active = () => user?.uid === uid && generation === run && editor;
  const receipt = data => {
    if (!active()) throw Error('Your session changed. Refresh the library to check the result.');
    if (data?.environment !== config.environment) throw Error('The server returned an unexpected environment.');
    return data;
  };
  const token = data => {
    if (!/^[0-9a-f]{64}$/.test(data.confirmation || '')) throw Error('The server could not confirm these settings.');
    return data.confirmation;
  };
  try {
    if (!publishProgress || dirty) {
      if (publishProgress?.published) throw Error('Settings were already published. Reopen the record to make further edits.');
      const saved = await saveEditorDraft();
      if (!saved || !active()) return;
      publishProgress = {published:false, target:null, uncertain:false};
    }
    const current = editor;
    const payload = {draft_id:current.id, expected_revision:current.revision};
    const progress = publishProgress;
    const create = current.kind === 'campaign' ? requestCampaignCreate : requestCreativeCreate;
    const prepare = current.target_id ? (current.kind === 'campaign' ? prepareCampaignPublish : prepareCreativePublish) : create;
    const publish = current.target_id ? (current.kind === 'campaign' ? publishCampaignDraft : publishCreativeDraft) : create;
    // One server check: it validates the saved draft and issues the one-time confirmation code.
    stage = 'Checking settings'; $('draft-status').textContent = stage + '…';
    const prepared = receipt((await prepare(payload)).data);
    const review = validateReview(prepared.review, current);
    if (!review.checks_passed) {
      $('draft-status').textContent = review.issues.filter(i => i.severity === 'error').map(i => i.message).join(' ');
      return;
    }
    const target = current.target_id || prepared.new_target_id;
    if (typeof target !== 'string' || !target.startsWith(current.kind + '-')) throw Error('Invalid record identifier.');
    const values = current.fields;
    const parent = current.kind === 'campaign'
      ? catalog.sponsors.find(row => row.id === values.sponsor_id)
      : catalog.campaigns.find(row => row.id === values.campaign_id);
    const summary = [values.name, parent?.name || '',
      'Starts: ' + display('start_at', values.start_at) + '\nEnds: ' + display('end_at', values.end_at),
      'Targeting: ' + [values.exam || parent?.exam, [values.module || parent?.module].flat().join(', '), ...(values.platforms || [])].filter(Boolean).join(', '),
      'Publish these settings paused? The record will be Approved: No and Enabled: No until it is approved and delivery is started from its detail panel.',
      ...review.issues.filter(i => i.severity === 'warning').map(i => i.message)].filter(Boolean).join('\n\n');
    if (!window.confirm(summary)) { $('draft-status').textContent = 'Draft saved. Publishing cancelled.'; return; }
    if (!active()) return;
    stage = 'Publishing settings'; $('draft-status').textContent = stage + '…';
    progress.uncertain = true;
    const result = receipt((await publish({...payload, confirmation:token(prepared)})).data);
    if (result.target_id !== target || result.draft_id !== current.id || result.revision !== current.revision ||
        (current.target_id ? result.settings_published !== true : result.created !== true) ||
        result.approved === true || result.enabled === true) throw Error('Publication could not be confirmed.');
    progress.target = target; progress.published = true; progress.uncertain = false;
    await load();
    notice('Published paused. Approved: No. Enabled: No. Approve it from the record’s detail panel, then start delivery.');
  } catch (error) {
    if (active()) $('draft-status').textContent = stage + ' could not finish. ' +
      (publishProgress?.published ? 'Settings are published. ' : '') +
      (publishProgress?.uncertain ? 'Refresh the library and check the record before retrying; the last request may have completed.' :
        String(error?.message || 'Try again.').replace(/^Firebase: /, '').slice(0, 600));
  } finally {
    document.body.inert = false; workflowBusy = false;
  }
}
$('review-draft').onclick = () => publishEditor();

function leaveEditor() {
  if (draftBusy || (dirty && !window.confirm('Discard unsaved draft changes and return to the library?'))) return false;
  clearMediaPreview(); invalidateReview();
  editor = null; editorRead = null; dirty = false; ++draftRequest;
  pendingMedia = {};
  $('editor-fields').replaceChildren(); $('draft-editor').hidden = true; $('browse-panel').hidden = false; render(); return true;
}
$('draft-form').oninput = () => { dirty = true; invalidateReview(); syncAdPreview(); };
$('draft-form').onchange = () => { dirty = true; invalidateReview(); };
$('close-draft').onclick = leaveEditor;
$('close-draft').textContent = 'Cancel';
$('sponsor-create-close').textContent = 'Cancel';
$('new-sponsor').onclick = openSponsorCreate;
$('sponsor-create-form').onsubmit = event => { event.preventDefault(); createSponsor(); };
$('sponsor-create-form').oninput = sponsorCreateInvalidate;
$('sponsor-create-logo-white').addEventListener('change',() => { $('sponsor-create-bg-label').hidden = !$('sponsor-create-logo-white').checked; });
$('sponsor-create-bg-picker').addEventListener('input',() => { $('sponsor-create-bg').value = $('sponsor-create-bg-picker').value.toUpperCase(); });
$('sponsor-create-bg').addEventListener('input',() => { const v = $('sponsor-create-bg').value.trim(); if (/^#[0-9a-f]{6}$/i.test(v)) $('sponsor-create-bg-picker').value = v; });
$('sponsor-create-logo').addEventListener('change',() => {
  const file = $('sponsor-create-logo').files?.[0]; showLocalLogo(file,$('sponsor-create-logo-preview'));
  if (file && logoProblem(file)) $('sponsor-create-status').textContent = logoProblem(file);
});
$('sponsor-create-form').onchange = sponsorCreateInvalidate;
$('sponsor-create-close').onclick = () => {
  if (sponsorCreateBusy) return;
  sponsorCreate = null; ++sponsorCreateTicket; $('sponsor-create').hidden = true; $('sponsor-create-summary').replaceChildren();
};
$('new-campaign').onclick = () => openEditor({kind:'campaign',target_id:null,fields:{}});
$('new-creative').onclick = () => openEditor({kind:'creative',target_id:null,fields:{}});
$('tab-drafts').onclick = () => switchSection('drafts');
$('reload-draft').onclick = () => {
  if (editor?.id && !draftBusy && (!dirty || window.confirm('Discard your unsaved changes and load the latest saved version?'))) readDraft(editor.id,$('reload-draft'));
};
window.addEventListener('beforeunload',event => { if (workflowBusy || dirty || draftBusy || campaignPauseBusy || creativePauseBusy || rollbackBusyTicket !== null) { event.preventDefault(); event.returnValue = ''; } });
async function saveEditorDraft() {
  if (!editor || !user || draftBusy) return;
  const run = generation, uid = user.uid, current = editor;
  let expectedEditor = current;
  let values;
  try { values = editorRead(); }
  catch { $('draft-status').textContent = 'Check the dates and field values before saving.'; return; }
  invalidateReview();
  draftBusy = true; $('draft-fields').disabled = true; $('save-draft').disabled = true; $('close-draft').disabled = true;
  $('reload-draft').hidden = true; $('draft-status').textContent = 'Saving draft\u2026';
  try {
    const response = await persistDraft({draft_id:current.id || null,expected_revision:current.revision || 0,
      kind:current.kind,target_id:current.target_id,fields:values});
    if (run !== generation || user?.uid !== uid || editor !== current) return;
    if (response.data?.environment !== config.environment) throw Error('Invalid draft response');
    const saved = validDraft(response.data.draft,true);
    if (saved.kind !== current.kind || saved.target_id !== current.target_id || (current.id && saved.id !== current.id)) throw Error('Unexpected draft');
    drafts = [saved,...drafts.filter(row => row.id !== saved.id)].sort((a,b) => b.updated_at.localeCompare(a.updated_at));
    const queuedMedia = pendingMedia;
    openEditor(saved);
    const savedEditor = editor; expectedEditor = editor;
    pendingMedia = {...queuedMedia};
    for (const [slot, file] of Object.entries(queuedMedia)) {
      const uploaded = await uploadMedia(slot, {files:[file], value:''}, $('draft-status'), {hidden:true, value:0});
      if (run !== generation || user?.uid !== uid || editor !== savedEditor) return;
      if (!uploaded) {
        $('draft-status').textContent += ' The draft was saved. Choose the file again to retry.';
        return;
      }
      delete pendingMedia[slot];
    }
    if (Object.keys(queuedMedia).length) {
      mediaLock(true);
      let attached;
      try {
        attached = await persistDraft({draft_id:editor.id,expected_revision:editor.revision,
          kind:editor.kind,target_id:editor.target_id,fields:editorRead()});
      } catch {
        if (editor === savedEditor) $('draft-status').textContent = 'Draft and uploads were created, but attachments could not be saved. Click Save draft to retry.';
        return;
      }
      if (run !== generation || user?.uid !== uid || editor !== savedEditor) return;
      if (attached.data?.environment !== config.environment) throw Error('Invalid draft response');
      const finalDraft = validDraft(attached.data.draft,true);
      drafts = [finalDraft,...drafts.filter(row => row.id !== finalDraft.id)];
      if (finalDraft.id !== savedEditor.id || finalDraft.kind !== savedEditor.kind || finalDraft.target_id !== savedEditor.target_id) throw Error('Unexpected attachment response');
      openEditor(finalDraft); expectedEditor = editor;
    }
    $('draft-status').textContent = 'Draft saved. Served ads have not changed.';
    return editor;
  } catch (error) {
    if (run !== generation || user?.uid !== uid || editor !== expectedEditor) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff access could not be confirmed. Sign in with an approved account.',true); return;
    }
    const conflict = error?.code?.includes('aborted');
    $('draft-status').textContent = conflict ? 'Someone else saved this draft. Your edits are still here and were not saved. Copy anything you want to keep before reloading the saved version.' :
      error?.code?.includes('invalid-argument') ? 'Draft could not save. Check HTTPS links, whole-number weights and shares, and that each end time follows its start time. Your edits are still here.' :
      'Save could not be confirmed. Your edits are still here. Refresh the draft list before retrying a new draft to avoid creating a duplicate.';
    $('reload-draft').hidden = !conflict || !current.id;
  } finally {
    if (run === generation && user?.uid === uid && editor) {
      draftBusy = false; $('draft-fields').disabled = false; $('save-draft').disabled = false; $('close-draft').disabled = false;
    }
  }
}
$('draft-form').onsubmit = async event => {
  event.preventDefault();
  if (workflowBusy || draftBusy) return;
  workflowBusy = true; document.body.inert = true;
  try { await saveEditorDraft(); }
  finally { workflowBusy = false; document.body.inert = false; }
};

function resetLink() {
  emailLink = ''; window.history.replaceState(null,'',window.location.pathname);
  $('email-submit').textContent = 'Email me a sign-in link'; $('email-retry').hidden = true;
  $('email-help').textContent = 'We will email you a sign-in link. No password is needed.';
}
function handleUser(value) {
  ++generation; user = value; clearLibrary(); $('sign-out').hidden = !user;
  $('account').textContent = user?.email || 'Admin and ads-team access only';
  $('account').dataset.initial = user?.email ? user.email[0].toUpperCase() : '';
  if (emailLink) {
    $('email-submit').textContent = 'Confirm email and sign in'; $('email-retry').hidden = false;
    $('email-help').textContent = 'Enter the email address that received this link to finish signing in.';
  } else if (user) load();
}
$('google').onclick = async () => {
  if (!ready || authBusy) return;
  authControls(true); if (emailLink) resetLink();
  const provider = new GoogleAuthProvider(); provider.setCustomParameters({prompt:'select_account'});
  try { await signInWithPopup(auth,provider); }
  catch (error) { notice(googleSignInMessage(error), true); }
  finally { authControls(false); }
};
$('email-form').onsubmit = async event => {
  event.preventDefault(); if (!ready || authBusy) return;
  const email = $('email').value.trim();
  if (!email || !$('email').checkValidity()) { $('email').reportValidity(); return; }
  authControls(true);
  try {
    if (emailLink) {
      const result = await signInWithEmailLink(auth,email,emailLink);
      resetLink(); $('email').value = ''; handleUser(result.user);
    } else {
      await sendSignInLinkToEmail(auth,email,{url:config.websiteBase + 'admin-library.html',handleCodeInApp:true});
      notice('Sign-in link sent. Check your inbox and spam folder. Only approved admin and ads-team accounts can access this library.');
    }
  } catch { notice('Email sign-in could not finish. Confirm the recipient email, check your connection, or request a new link.',true); }
  finally { authControls(false); }
};
$('email-retry').onclick = resetLink;
$('sign-out').onclick = async () => {
  if ((dirty || draftBusy || campaignPauseBusy || creativePauseBusy || rollbackBusyTicket !== null) && !window.confirm('Leave this editor and sign out? Any unsaved changes will be discarded. A save, publication, pause, or restoration already sent may still finish.')) return;
  ++generation; clearLibrary(); resetLink(); $('email').value = '';
  try { await signOut(auth); } catch { notice('Sign-out could not finish. Close this tab to end this session.',true); }
};
$('refresh').onclick = load;
$('sponsor-filter').onchange = () => { if (!catalog) return; selected = null; visibleCount = PAGE_SIZE; updateCampaigns(); render(); };
$('campaign-filter').onchange = () => { selected = null; visibleCount = PAGE_SIZE; render(); };
function switchSection(type) {
  section = type; archiveMode = false; selected = null; visibleCount = PAGE_SIZE; detailTab = 'Overview'; $('library-search').value = ''; $('record-status').value = 'all'; render();
}
function switchArchive(type = section === 'media' ? 'campaigns' : section) {
  section = type; archiveMode = true; selected = null; visibleCount = PAGE_SIZE; detailTab = 'Overview'; $('library-search').value = ''; $('record-status').value = 'archived'; render();
}
for (const type of Object.keys(fields)) $('tab-' + type).onclick = () => switchSection(type);
$('tab-media').onclick = () => switchSection('media');
$('tab-archive').onclick = () => switchArchive();
$('library-search').oninput = () => { selected = null; visibleCount = PAGE_SIZE; render(); };
$('record-status').onchange = () => { selected = null; visibleCount = PAGE_SIZE; render(); };
$('search-form').onsubmit = event => { event.preventDefault(); selected = null; visibleCount = PAGE_SIZE; render(); };
try { await setPersistence(auth,browserSessionPersistence); }
catch { notice('Session storage is unavailable; continuing with the browser default sign-in session.',true); }
onAuthStateChanged(auth,handleUser); ready = true; authControls(false);
