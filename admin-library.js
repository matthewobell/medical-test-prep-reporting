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
let drafts = [], mediaLibrary = {folders:[],assets:[]}, editor = null, editorRead = null, dirty = false, draftBusy = false, draftRequest = 0;
let section = 'campaigns', selected = null, archiveMode = false;
let remembered = {}, detailTab = 'Overview';
let emailLink = isSignInWithEmailLink(auth, window.location.href) ? window.location.href : '';
const labels = { name:'Name', sponsor_id:'Sponsor', campaign_id:'Campaign', enabled:'Enabled', approved:'Approved',
  logo_url:'Logo link', placement:'Placement', exam:'Exam', module:'Module', start_at:'Starts (inclusive)', end_at:'Ends (exclusive)',
  platforms:'Platforms', exclusive:'Exclusive booking', share_schedule:'Campaign exposure share schedule',
  creative_overrides:'Exam/module creative overrides', rotation_weight:'Creative rotation weight', eyebrow_text:'Eyebrow text',
  headline:'Headline', body_text:'Body text', cta_text:'Button text', click_url:'Destination link', disclaimer_text:'Disclosure',
  media_type:'Media type', image_url:'Image link', video_url:'Video link', video_poster_image_url:'Video poster link',
  display_format:'Display format', video_muted_by_default:'Video muted by default',
  background_color:'Background colour', text_color:'Text colour', button_color:'Button colour', button_text_color:'Button text colour',
  eyebrow_style:'"Supported by" text', headline_style:'Headline text', body_style:'Body text style', button_style:'Button text style',
  continue_style:'"Continue to quiz results" text', warning_title:'Warning title', warning_text:'Warning text',
  safety_link_text:'Safety link text', safety_link_url:'Safety link address', text_alignment:'Text alignment' };
// Ad look (all optional; empty = the app's standard look). Same names and checks as the ad server.
const COLOR_KEYS = ['background_color','text_color','button_color','button_text_color'];
const STYLE_KEYS = ['eyebrow_style','headline_style','body_style','button_style','continue_style'];
const SAFETY_KEYS = ['warning_title','warning_text','safety_link_text','safety_link_url'];
const ALIGNMENTS = [['left','Left'],['center','Centre'],['right','Right']];
const DESIGN_KEYS = [...COLOR_KEYS, ...STYLE_KEYS, 'text_alignment', ...SAFETY_KEYS];
const TEXT_SIZES = [['small','Small'],['medium','Medium'],['large','Large']];
const TEXT_WEIGHTS = [['regular','Regular'],['medium','Medium'],['semibold','Semibold'],['bold','Bold']];
const TEXT_STYLES = TEXT_SIZES.flatMap(([size,sizeName]) => TEXT_WEIGHTS.map(([weight,weightName]) => [size + '_' + weight, sizeName + ' \u00b7 ' + weightName]));
const HEX_COLOR = /^#[0-9A-Fa-f]{6}$/;
const fields = {
  sponsors:['name','enabled','logo_url'],
  campaigns:['name','sponsor_id','approved','enabled','start_at','end_at','platforms','placement','exam','module','exclusive','share_schedule','creative_overrides'],
  creatives:['name','campaign_id','approved','enabled','start_at','end_at','platforms','rotation_weight','eyebrow_text','headline','body_text','cta_text','click_url','disclaimer_text','display_format','media_type','image_url','video_url','video_poster_image_url','video_muted_by_default',...DESIGN_KEYS]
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
  catalog = null; selected = null; drafts = []; editor = null; editorRead = null; dirty = false; draftBusy = false; ++draftRequest;
  $('review-draft').disabled = false;
  $('editor-fields').replaceChildren(); $('draft-editor').hidden = true; $('browse-panel').hidden = false; $('draft-status').textContent = '';
  $('library').hidden = true; $('loading').hidden = true; $('auth-panel').hidden = false;
  $('records').replaceChildren(); $('details').replaceChildren(); $('fetched').textContent = '';
  $('sponsor-filter').replaceChildren(new Option('All sponsors','all'));
  $('workspace-navigation').hidden = true;
  for (const id of ['campaign-count','creative-count','draft-count']) $(id).textContent = '0';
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
      for (const key of fields[type]) {
        const value = row[key];
        if (value == null) continue;
        if (key.endsWith('_url') && (typeof value !== 'string' || !safeUrl(value))) throw Error('Invalid link');
        if (['enabled','approved','exclusive','video_muted_by_default'].includes(key)) {
          if (typeof value !== 'boolean') throw Error('Invalid flag');
        } else if (key === 'rotation_weight') {
          if (!Number.isSafeInteger(value) || value < 0) throw Error('Invalid weight');
        } else if (key === 'platforms') {
          if (!Array.isArray(value) || value.length > 2 || value.some(p => !['ios','android'].includes(p))) throw Error('Invalid platform');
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
  if (value == null) return DESIGN_KEYS.includes(key) ? 'Standard' : 'Not set';
  if (STYLE_KEYS.includes(key)) return (TEXT_STYLES.find(([option]) => option === value) || [value,value])[1];
  if (key === 'text_alignment') return (ALIGNMENTS.find(([option]) => option === value) || [value,value])[1];
  if (['start_at','end_at'].includes(key)) {
    const when = new Date(value);
    return Number.isFinite(when.getTime()) ? localTime(value) : 'Invalid stored date';
  }
  if (key === 'sponsor_id') return name('sponsors', value) + '\nID: ' + value;
  if (key === 'campaign_id') return name('campaigns', value) + '\nID: ' + value;
  if (typeof value === 'boolean') return value ? 'Yes' : 'No';
  if (key === 'platforms') return value.map(p => p === 'ios' ? 'iOS' : 'Android').join(', ') || 'None';
  if (key === 'exam' || key === 'module') return value || 'Not set';
  return String(value);
}
function detail(row) {
  ++campaignApprovalRequest; campaignApprovalPanel = null;
  ++activationRequest; activationPanel = null;
  ++approvalRequest; approvalPanel = null;
  ++resumeRequest; resumePanel = null;
  ++publishedPreviewRequest;
  ++rollbackRequest; rollbackPanel = null;
  $('details').replaceChildren(node('h2', row.name || row.id,'workspace-title'));
  $('details').append(node('p',row.archived ? 'Archived · Cannot serve ads' : row.enabled ? 'Enabled' : 'Disabled','record-state'));
  const groups = section === 'campaigns' ? [
    ['Overview',['name','sponsor_id','approved','enabled']],
    ['Schedule',['start_at','end_at','share_schedule']],
    ['Targeting',['platforms','placement','exam','module','exclusive','creative_overrides']]
  ] : section === 'creatives' ? [
    ['Overview',['name','campaign_id','approved','enabled','rotation_weight']],
    ['Schedule',['start_at','end_at']],['Targeting',['platforms']],
    ['Content',['eyebrow_text','headline','body_text','cta_text','click_url','disclaimer_text']],
    ['Media',['display_format','media_type','image_url','video_url','video_poster_image_url','video_muted_by_default']],
    ['Design',[...COLOR_KEYS, ...STYLE_KEYS, 'text_alignment']],
    ['Safety',SAFETY_KEYS]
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
  if (index === 0) detailField(list,'Record ID',row.id);
  for (const key of keys) {
    const value = row[key];
    const field = node('div',undefined,'detail-field' + (['share_schedule','creative_overrides'].includes(key) ? ' wide' : ''));
    field.append(node('dt',labels[key]));
    const item = node('dd');
    if (key.endsWith('_url') && value && safeUrl(value)) {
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
    const edit = node('button','Edit as draft'); edit.className = 'related';
    edit.onclick = () => openEditor({kind:section === 'campaigns' ? 'campaign' : 'creative', target_id:row.id,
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
    const resume = node('button','Resume campaign','related'); resume.type = 'button';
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
    const approve = node('button','Review creative approval','related'); approve.type = 'button';
    approve.onclick = () => {
      if (!user || !catalog || editor || approvalBusyTicket !== null) return;
      if (approvalPanel) approvalPanel.remove();
      approvalPanel = node('section',undefined,'note'); approvalPanel.setAttribute('aria-label','Creative approval review');
      $('details').append(approvalPanel); approveCreative(row,approvalPanel);
    };
    $('details').append(approve);
  }
  if (section === 'creatives' && row.approved === true && row.enabled === false) {
    const activate = node('button','Review creative activation','related'); activate.type = 'button';
    activate.onclick = () => {
      if (!user || !catalog || editor || activationBusyTicket !== null) return;
      if (activationPanel) activationPanel.remove();
      activationPanel = node('section',undefined,'note'); activationPanel.setAttribute('aria-label','Creative activation review');
      $('details').append(activationPanel); activateCreative(row,activationPanel);
    };
    $('details').append(activate);
  }
  if (section === 'campaigns' && row.approved === false && row.enabled === false) {
    const approve = node('button','Review campaign approval','related'); approve.type = 'button';
    approve.onclick = () => {
      if (!user || !catalog || editor || campaignApprovalBusyTicket !== null) return;
      if (campaignApprovalPanel) campaignApprovalPanel.remove();
      campaignApprovalPanel = node('section',undefined,'note'); campaignApprovalPanel.setAttribute('aria-label','Campaign approval review');
      $('details').append(campaignApprovalPanel); approveCampaign(row,campaignApprovalPanel);
    };
    $('details').append(approve);
  }
  if (section === 'creatives') $('details').append(node('p','Weights control creative rotation within the selected campaign, not the campaign\u2019s exposure share.','muted'));
  recordActions(row,section === 'creatives' ? 'creative' : section === 'campaigns' ? 'campaign' : 'sponsor');
}
function recordActions(row,kind) {
  const area = node('div',undefined,'lifecycle-actions');
  const archived = row.archived === true;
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
    if (/^(Resume|Review .*activation|Review .*approval|Restore previous settings)/.test(button.textContent)) button.disabled = true;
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
      if (operation === 'delete' && !window.confirm('Permanently delete this archived ' + kind + '? This cannot be undone.')) return;
      confirm.disabled = true; panel.append(node('p','Updating record...'));
      try {
        const receipt = (await requestRecordManage({action:operation,kind,target_id:id,
          confirmation:prepared.confirmation})).data;
        if (!active()) return;
        if (receipt?.environment !== config.environment || receipt.kind !== kind || receipt.target_id !== id ||
            receipt.operation !== operation || !/^[0-9a-f]{64}$/.test(receipt.history_id || '')) throw Error('Invalid receipt');
        await load(); if (user?.uid !== uid || !catalog) return;
        section = kind === 'draft' ? 'drafts' : kind === 'creative' ? 'creatives' : kind + 's';
        selected = operation === 'delete' ? null : id; render();
        notice(kind + ' ' + (operation === 'delete' ? 'deleted' : operation === 'archive' ? 'archived' : 'restored') + '.');
      } catch (error) {
        if (active()) panel.append(node('p',error?.code?.includes('aborted') ?
          'Record changed. Refresh and review again.' : 'Could not complete this action. Refresh the library and review linked records.'));
      } finally { confirm.disabled = false; }
    };
  } catch (error) {
    if (active()) panel.replaceChildren(node('p',error?.message || 'This record cannot be changed yet. Check linked records and delivery status.'));
  }
}
async function approveCampaign(row,panel,confirmation = null,preparedTicket = null,acknowledged = false) {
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
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== true || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !/^[0-9a-f]{64}$/.test(data.settings_digest || '') ||
          !Number.isFinite(Date.parse(data.approved_at))) throw Error('Invalid campaign approval receipt');
      await load();
      if (user?.uid === uid) notice('Campaign approved in the ' + config.projectLabel + '. Enabled remains No. Delivery requires separate activation and eligible allocation.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== false || data.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || !/^[0-9a-f]{64}$/.test(data.settings_digest || '') ||
        data.campaign?.id !== row.id || !Array.isArray(data.warnings) || data.warnings.length > 500 ||
        data.warnings.some(value => typeof value !== 'string' || value.length > 4000)) throw Error('Invalid campaign approval summary');
    const campaign = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[data.campaign],creatives:[]}).campaigns[0];
    if (campaign.approved !== false || campaign.enabled !== false) throw Error('Invalid campaign flags');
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
    const check = node('input'); check.type = 'checkbox';
    const label = node('label'); label.append(check,document.createTextNode(' I reviewed these campaign settings and approve this version.'));
    const confirm = node('button','Confirm campaign approval'); confirm.type = 'button'; confirm.disabled = true;
    check.onchange = () => { confirm.disabled = !check.checked; };
    confirm.onclick = () => { if (check.checked) approveCampaign(row,panel,data.confirmation,ticket,true); };
    panel.append(label,confirm);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff campaign approval access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Campaign approval could not be confirmed. Refresh the library and check Approved before retrying; the request may have completed. Changed settings require a new review.' :
      'Campaign approval checks did not pass. Review sponsor status, dates, required settings, exposure conflicts, and the saved campaign. The campaign must be unapproved and disabled.'));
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
      'Activation checks did not pass. Review the saved approval, private media, sponsor, dates, and platforms. Creatives without recorded approval must be reviewed and approved first.'));
  } finally {
    if (activationBusyTicket === ticket) activationBusyTicket = null;
  }
}
async function approveCreative(row,panel,confirmation = null,preparedTicket = null,acknowledged = false) {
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
      ...(confirmation ? {confirmation} : {})})).data;
    if (!active()) return;
    if (confirmation) {
      if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== true || data.enabled !== false ||
          !/^[0-9a-f]{64}$/.test(data.history_id || '') || !/^[0-9a-f]{64}$/.test(data.content_digest || '') ||
          !Number.isFinite(Date.parse(data.approved_at))) throw Error('Invalid approval receipt');
      await load();
      if (user?.uid === uid) notice('Creative approved in the ' + config.projectLabel + '. Enabled remains No. It will not serve until separately activated.');
      return;
    }
    if (data?.environment !== config.environment || data.target_id !== row.id || data.approved !== false || data.enabled !== false ||
        !/^[0-9a-f]{64}$/.test(data.confirmation || '') || !/^[0-9a-f]{64}$/.test(data.content_digest || '') ||
        data.creative?.id !== row.id) throw Error('Invalid approval summary');
    const creative = validateLibrary({environment:config.environment,fetched_at:new Date().toISOString(),
      sponsors:[],campaigns:[],creatives:[data.creative]}).creatives[0];
    if (creative.approved !== false || creative.enabled !== false || !['image','video'].includes(creative.media_type)) throw Error('Invalid creative');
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
    const check = node('input'); check.type = 'checkbox';
    const label = node('label'); label.append(check,document.createTextNode(' I reviewed this content, destination, and saved media and approve this version.'));
    const confirm = node('button','Confirm creative approval'); confirm.type = 'button'; confirm.disabled = true;
    check.onchange = () => { confirm.disabled = !check.checked; };
    confirm.onclick = () => { if (check.checked) approveCreative(row,panel,data.confirmation,ticket,true); };
    panel.append(label,confirm);
  } catch (error) {
    if (!active()) return;
    if (error?.code?.includes('permission-denied') || error?.code?.includes('unauthenticated')) {
      clearLibrary(); notice('Staff approval access could not be confirmed. Sign in with an approved account.',true); return;
    }
    panel.replaceChildren(node('p',confirmation ?
      'Approval could not be confirmed. Refresh the library and check Approved before retrying; the request may have completed. Changed content or media requires a new review.' :
      'Approval checks did not pass. This flow requires an unapproved, disabled creative with complete content, valid dates, and uploaded private media. Refresh the library and review the saved record.'));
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
      'Activation or resume checks did not pass. Review recorded campaign and creative approvals, uploaded private media, sponsor status, dates, coverage, and positive exposure allocation. Older records without recorded approvals require review before resuming.'));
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
function sponsorEditPanel(row) {
  if (!user || !catalog || editor || section !== 'sponsors' || selected !== row.id) return;
  const existing = $('sponsor-edit-panel'); if (existing) existing.remove();
  const panel = node('section',undefined,'note'); panel.id = 'sponsor-edit-panel';
  panel.append(node('h3','Edit sponsor'));
  const form = node('form'), nameLabel = node('label','Name'), logoLabel = node('label','HTTPS logo link');
  const nameInput = node('input'), logoInput = node('input');
  nameInput.required = logoInput.required = true; nameInput.maxLength = 200;
  logoInput.maxLength = 2048; logoInput.type = 'url';
  nameInput.value = row.name; logoInput.value = row.logo_url;
  nameLabel.append(nameInput); logoLabel.append(logoInput);
  const status = node('p'); status.setAttribute('role','status');
  const review = node('button','Review changes'); review.type = 'submit';
  const cancel = node('button','Cancel','related'); cancel.type = 'button';
  const summary = node('div');
  form.append(nameLabel,logoLabel,review,cancel,status,summary); panel.append(form); $('details').append(panel);
  let busy = false, ticket = 0;
  cancel.onclick = () => { ++ticket; panel.remove(); };
  nameInput.oninput = logoInput.oninput = () => { ++ticket; summary.replaceChildren(); status.textContent = ''; };
  form.onsubmit = async event => {
    event.preventDefault(); if (busy || !form.reportValidity()) return;
    const fields = {name:nameInput.value.trim(),logo_url:logoInput.value.trim()};
    if (fields.name === row.name && fields.logo_url === row.logo_url) {
      status.textContent = 'Change the name or logo link to continue.'; return;
    }
    const run = generation, uid = user.uid, id = row.id, current = ++ticket;
    const active = () => generation === run && user?.uid === uid && panel.isConnected &&
      section === 'sponsors' && selected === id && ticket === current;
    busy = true; review.disabled = true; summary.replaceChildren(); status.textContent = 'Preparing sponsor review...';
    try {
      const prepared = (await requestSponsorEdit({action:'prepare',target_id:id,fields})).data;
      if (!active()) return;
      if (prepared?.environment !== config.environment || prepared.target_id !== id ||
          !/^[0-9a-f]{64}$/.test(prepared.confirmation || '') ||
          prepared.after?.name !== fields.name || prepared.after?.logo_url !== fields.logo_url ||
          prepared.after?.enabled !== row.enabled) throw Error('Invalid review');
      summary.append(node('p','Name: ' + row.name + ' → ' + fields.name),
        node('p','Logo: ' + row.logo_url + ' → ' + fields.logo_url),
        node('p','Enabled remains ' + (row.enabled ? 'Yes' : 'No') + '. Check that the new logo image loads before confirming.'));
      const confirm = node('button','Confirm sponsor changes'); confirm.type = 'button'; summary.append(confirm);
      confirm.onclick = async () => {
        if (busy || !active() || fields.name !== nameInput.value.trim() || fields.logo_url !== logoInput.value.trim()) return;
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
      if (active()) status.textContent = error?.code?.includes('aborted') ? 'Sponsor changed. Refresh and review again.' :
        'Review could not be prepared. Check the name, HTTPS logo link, and connection.';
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
  $('sponsor-create-name').value = ''; $('sponsor-create-logo').value = '';
  $('sponsor-create-status').textContent = '';
  $('sponsor-create-summary').replaceChildren(); $('sponsor-create-summary').hidden = true;
  $('sponsor-create').hidden = false; $('sponsor-create').scrollIntoView?.({block:'start'}); $('sponsor-create-name').focus();
}
async function createSponsor(confirming = false) {
  if (!user || !catalog || !sponsorCreate || sponsorCreateBusy || editor) return;
  if (!$('sponsor-create-form').reportValidity()) return;
  const current = sponsorCreate, run = generation, uid = user.uid, currentCatalog = catalog;
  const values = {name:$('sponsor-create-name').value.trim(),logo_url:$('sponsor-create-logo').value.trim()};
  if (!values.name || values.name.length > 200 || /[\u0000-\u001f\u007f]/.test(values.name)) {
    $('sponsor-create-status').textContent = 'Enter a name of 1 to 200 characters without control characters.'; return;
  }
  try {
    const logo = new URL(values.logo_url);
    if (logo.protocol !== 'https:' || !logo.hostname || logo.username || logo.password ||
        values.logo_url.length > 2048 || /[\s\u0000-\u001f\u007f]/.test(values.logo_url)) throw Error();
  } catch { $('sponsor-create-status').textContent = 'Enter a complete HTTPS logo link without whitespace or embedded credentials.'; return; }
  if (confirming && (!current.prepared || JSON.stringify(current.prepared.fields) !== JSON.stringify(values))) {
    sponsorCreateInvalidate(); return;
  }
  const prepared = current.prepared, ticket = ++sponsorCreateTicket;
  const active = () => generation === run && user?.uid === uid && catalog === currentCatalog &&
    sponsorCreate === current && ticket === sponsorCreateTicket && !$('sponsor-create').hidden && !editor;
  sponsorCreateLock(true);
  $('sponsor-create-status').textContent = confirming ? 'Creating disabled sponsor...' : 'Reviewing sponsor details...';
  try {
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
        data.sponsor.name !== values.name || data.sponsor.logo_url !== values.logo_url ||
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
    $('sponsor-create-status').textContent = error?.code?.includes('aborted') ? 'The form or catalog changed. Review the sponsor again.' :
      confirming ? 'Creation could not be confirmed. Refresh the library to check whether the sponsor was created before starting a new form.' :
      'The review could not be prepared. Check the name, HTTPS logo link, connection, and test service access, then try again.';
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
  return status === 'all' || status === 'archived' && row.archived === true || status === 'active' && row.archived !== true || status === 'approved' && row.approved === true || status === 'unapproved' && row.approved === false || status === 'enabled' && row.enabled === true || status === 'disabled' && row.enabled === false;
}
function renderTable(rows) {
  const columns = section === 'campaigns' ? ['Campaign','Approval','Enabled','Platforms','Exposure share','Ad creatives'] :
    section === 'creatives' ? ['Ad creative','Approval','Enabled','Platforms','Rotation weight'] :
    section === 'sponsors' ? ['Sponsor','Enabled','Campaigns'] : ['Draft','Type','Saved','Revision'];
  const header = node('tr'); for (const title of columns) header.append(node('th',title));
  $('record-head').replaceChildren(header); $('records').replaceChildren();
  if (!rows.length) { const tr = node('tr'), td = node('td','No records match these filters.','empty'); td.colSpan = columns.length; tr.append(td); $('records').append(tr); return; }
  for (const row of rows) {
    const tr = node('tr',undefined,row.id === selected ? 'selected' : '');
    const td = node('td'), button = node('button',row.name || row.id,'name-button');
    button.setAttribute('aria-pressed',String(row.id === selected)); button.onclick = () => selectRecord(row.id); td.append(button);
    const parent = section === 'campaigns' ? name('sponsors',row.sponsor_id) : section === 'creatives' ? name('campaigns',row.campaign_id) : row.id;
    td.append(node('small',parent));
    if (row.archived || section === 'drafts' && row.status === 'archived') td.append(node('small','Archived'));
    tr.append(td);
    const approval = value => { const cell = node('td'); cell.append(node('span',value === true ? 'Approved' : value === false ? 'Not approved' : 'Not set',value === true ? 'badge' : 'badge draft')); return cell; };
    const enabled = value => node('td',value === true ? 'Yes' : value === false ? 'No' : 'Not set');
    if (section === 'campaigns') {
      const shares = [...new Set((row.share_schedule || []).map(entry => entry.percent == null ? 'Not set' : entry.percent + '%'))].join(', ') || 'Not set';
      tr.append(approval(row.approved),enabled(row.enabled),node('td',display('platforms',row.platforms)),node('td',shares),node('td',String(catalog.creatives.filter(item => item.campaign_id === row.id).length)));
    } else if (section === 'creatives') tr.append(approval(row.approved),enabled(row.enabled),node('td',display('platforms',row.platforms)),node('td',display('rotation_weight',row.rotation_weight)));
    else if (section === 'sponsors') tr.append(enabled(row.enabled),node('td',String(catalog.campaigns.filter(item => item.sponsor_id === row.id).length)));
    else tr.append(node('td',row.kind === 'creative' ? 'Creative draft' : 'Campaign draft'),node('td',localTime(row.updated_at)),node('td',String(row.revision)));
    tr.onclick = event => { if (!event || event.target !== button) selectRecord(row.id); };
    $('records').append(tr);
  }
}
function render() {
  if (!catalog || !user) return;
  let archiveTabs = $('archive-section-tabs');
  if (!archiveTabs) {
    if (!$('archive-picker-style')) {
      const style = document.createElement('style'); style.id = 'archive-picker-style';
      style.textContent = '#archive-section-tabs{background:#fff;border:1px solid #d3dfef;border-radius:16px;padding:5px;margin:0 0 22px;gap:4px}#archive-section-tabs button{background:transparent;color:#172747;border:0;border-radius:11px;padding:11px 22px}#archive-section-tabs button[aria-pressed="true"]{background:#cfe2fb;color:#172747}';
      document.head.append(style);
    }
    archiveTabs = node('nav',undefined,'tabs'); archiveTabs.id = 'archive-section-tabs';
    archiveTabs.setAttribute('aria-label','Archive sections');
    for (const [type,label] of [['sponsors','Sponsors'],['campaigns','Campaigns'],['creatives','Ad creatives'],['drafts','Drafts']]) {
      const tab = node('button',label); tab.type = 'button'; tab.onclick = () => switchArchive(type); archiveTabs.append(tab);
    }
    const stats = document.querySelector('.stats'); stats?.parentNode?.insertBefore(archiveTabs,stats);
  }
  archiveTabs.hidden = !archiveMode;
  $('tab-media').setAttribute('aria-pressed', String(section === 'media' && !archiveMode));
  if (section === 'media') { renderMediaLibrary(); return; }
  if (archiveMode) for (const tab of archiveTabs.children) tab.setAttribute('aria-pressed',String(tab.textContent === ({sponsors:'Sponsors',campaigns:'Campaigns',creatives:'Ad creatives',drafts:'Drafts'})[section]));
  const titles = {campaigns:'Campaigns',creatives:'Ad creatives',sponsors:'Sponsors',drafts:'Drafts'};
  $('browse-title').textContent = archiveMode ? 'Archive · ' + titles[section] : titles[section];
  $('browse-description').textContent = archiveMode ? 'Archived records are kept here separately from active work.' : section === 'drafts' ? 'Continue saved work without changing ad delivery.' : section === 'campaigns' ? 'Manage campaigns and the ads within them.' : section === 'creatives' ? 'Manage the ads within your campaigns.' : 'Inspect sponsor records and their campaigns.';
  $('library-search').placeholder = 'Search ' + titles[section].toLowerCase() + ' by name or ID';
  $('campaign-count').textContent = String(catalog.campaigns.length);
  $('creative-count').textContent = String(catalog.creatives.length);
  $('draft-count').textContent = String(drafts.length);
  $('campaign-subtotal').textContent = catalog.campaigns.filter(row => row.enabled && !row.archived).length + ' enabled · ' + catalog.campaigns.filter(row => row.archived).length + ' archived';
  $('creative-subtotal').textContent = catalog.creatives.filter(row => row.enabled && row.approved && !row.archived).length + ' approved and enabled';
  $('draft-subtotal').textContent = 'Not served to users';
  $('guide-sponsor-status').textContent = catalog.sponsors.filter(row => row.enabled && !row.archived).length + ' enabled';
  $('guide-campaign-status').textContent = catalog.campaigns.filter(row => row.enabled && row.approved && !row.archived).length + ' active';
  $('guide-creative-status').textContent = catalog.creatives.filter(row => row.enabled && row.approved && !row.archived).length + ' active';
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
  $('summary').textContent = rows.length + ' ' + section + ' \u00b7 ' + catalog.sponsors.length + ' sponsors, ' + catalog.campaigns.length + ' campaigns, ' + catalog.creatives.length + ' creatives in this ' + config.catalogLabel;
  renderTable(rows);
  if (currentRow) detail(currentRow); else $('details').replaceChildren(node('p','No records match these filters.','empty'));
}
function renderMediaLibrary() {
  archiveMode = false;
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
  $('campaign-count').textContent = String(catalog.campaigns.length); $('creative-count').textContent = String(catalog.creatives.length); $('draft-count').textContent = String(drafts.length);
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
  $('summary').textContent = rows.length + ' drafts \u00b7 Drafts are shown separately from catalog filters and do not serve ads.';
  renderTable(rows); $('details').replaceChildren();
  const draft = currentDraft;
  if (!draft) { $('details').append(node('p','No drafts match this search.','empty')); return; }
  $('details').append(node('h2',draft.name));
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
  const area = node('div',undefined,'lifecycle-actions');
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
  } else if (COLOR_KEYS.includes(key)) {
    // Colour: a picker plus the #RRGGBB code. Empty = the app's standard colour.
    control = node('div',undefined,'color-field'); control.id = id; control.setAttribute('role','group');
    label.id = id + '-label'; control.setAttribute('aria-labelledby',label.id); label.removeAttribute('for');
    const picker = node('input'); picker.type = 'color'; picker.setAttribute('aria-label',(labels[key] || key) + ' picker');
    const code = node('input'); code.type = 'text'; code.maxLength = 7; code.placeholder = 'Standard (e.g. #FFFFFF)';
    code.setAttribute('aria-label',(labels[key] || key) + ' code'); code.spellcheck = false;
    code.value = value ?? ''; picker.value = HEX_COLOR.test(code.value) ? code.value.toLowerCase() : '#1b2942';
    const clear = node('button','Use standard','secondary'); clear.type = 'button';
    const check = () => code.setCustomValidity(code.value === '' || HEX_COLOR.test(code.value) ? '' : 'Use a colour code like #1B2942.');
    picker.oninput = () => { code.value = picker.value.toUpperCase(); check(); dirty = true; syncAdPreview(); };
    code.oninput = () => { check(); if (HEX_COLOR.test(code.value)) picker.value = code.value.toLowerCase(); syncAdPreview(); };
    clear.onclick = () => { code.value = ''; check(); dirty = true; invalidateReview(); syncAdPreview(); };
    control.append(picker,code,clear); check();
    read = () => code.value === '' ? null : code.value.toUpperCase();
  } else if (key === 'text_alignment') {
    control = node('select'); control.append(new Option('Standard (centre)',''));
    for (const [option,text] of ALIGNMENTS) control.append(new Option(text,option));
    if (value != null && !ALIGNMENTS.some(([option]) => option === value)) control.append(new Option(String(value) + ' (not recognised)',String(value)));
    control.value = value ?? '';
    read = () => control.value === '' ? null : control.value;
  } else if (STYLE_KEYS.includes(key)) {
    control = node('select'); control.append(new Option('Standard',''));
    for (const [option,text] of TEXT_STYLES) control.append(new Option(text,option));
    if (value != null && !TEXT_STYLES.some(([option]) => option === value)) control.append(new Option(String(value) + ' (not recognised)',String(value)));
    control.value = value ?? '';
    read = () => control.value === '' ? null : control.value;
  } else if (key === 'display_format') {
    control = node('select');
    control.append(new Option('Square','square'),new Option('Fullscreen','fullscreen'));
    control.value = value ?? 'square';
    read = () => value == null && control.value === 'square' ? null : control.value;
  } else if (choices || ['exclusive','video_muted_by_default','media_type'].includes(key)) {
    control = node('select'); control.append(new Option('Not set',''));
    const options = choices || (key === 'media_type' ? [['image','Image'],['video','Video']] : [['true','Yes'],['false','No']]);
    for (const [option,text] of options) control.append(new Option(text,option));
    if (value != null && !Array.from(control.options).some(option => option.value === String(value))) control.append(new Option(String(value) + ' (not in current catalog)',String(value)));
    control.value = value == null ? '' : String(value);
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
  return read;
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
      ['Media links','Format, type, links and mute setting',['display_format','media_type','video_muted_by_default','image_url','video_url','video_poster_image_url']],
      ['Design','Colours, text styles and alignment (optional)',[...COLOR_KEYS, ...STYLE_KEYS, 'text_alignment']],
      ['Safety information','Boxed warning or safety link (optional)',SAFETY_KEYS]
    ]) {
      const panel = disclosure(title,subtitle,keys.length + ' fields');
      const content = node('div',undefined,'field-grid'); panel.append(content); root.append(panel);
      if (title === 'Design') content.append(node('p','Leave anything empty for the standard look. The apps pick readable text and icon colours automatically when only a background is set. Fullscreen ads fill the phone screen: use tall images or videos (9:16, e.g. 1080 \u00d7 1920).','wide field-help'));
      if (title === 'Safety information') content.append(node('p','Use either a boxed warning (title and text) or a safety link (button text and https address), not both. It appears under "Continue to quiz results".','wide field-help'));
      if (title === 'Media links') content.append(node('p','Square = the card design. Fullscreen = the picture or video fills the screen with glass boxes for the text.','wide field-help'));
      for (const key of keys) parents[key] = content;
    }
  }
  for (const key of fields[type].filter(key => !['approved','enabled'].includes(key))) {
    const choices = key === 'sponsor_id' ? catalog.sponsors.map(row => [row.id,row.name || row.id]) :
      key === 'campaign_id' ? catalog.campaigns.map(row => [row.id,row.name || row.id]) : null;
    const parent = parents[key] || grid;
    readers.push([key,['share_schedule','creative_overrides'].includes(key) ? editList(parent,key,draft.fields[key]) : editField(parent,key,draft.fields[key],choices)]);
  }
  editorRead = () => ({...Object.fromEntries(readers.map(([key,read]) => [key,read()]).filter(([key,value]) => value != null || !DESIGN_KEYS.includes(key))),
    ...(editor.kind === 'creative' ? {media_assets:{...editor.fields.media_assets}} : {})});
  if (draft.kind === 'creative') uploadControls();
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
// Phone preview that mirrors the apps: "Square" = card design, "Fullscreen" = media fills the screen
// with glass boxes. Sizes follow the apps' Small/Medium/Large text styles (approximate).
function adPreviewScreen() {
  const screen = node('div',undefined,'phone-screen ad-preview-screen');
  const ad = node('div',undefined,'ad-preview');
  const top = node('div',undefined,'ad-preview-top ad-preview-box');
  const eyebrow = node('p','Supported by','ad-preview-eyebrow'); eyebrow.dataset.adStyle = 'eyebrow';
  top.append(eyebrow, node('div',undefined,'ad-preview-logo'));
  const media = node('div',undefined,'ad-preview-media');
  media.setAttribute('aria-label','Saved creative media');
  const bottom = node('div',undefined,'ad-preview-bottom ad-preview-box');
  for (const [field,tag,style] of [['headline','h3','headline'],['body_text','p','body'],['cta_text','p','button']]) {
    const text = node(tag,undefined,'ad-preview-' + field); text.dataset.adCopy = field; text.dataset.adStyle = style; bottom.append(text);
  }
  const next = node('p','Continue to quiz results in 5','ad-preview-continue'); next.dataset.adStyle = 'continue';
  bottom.append(next, node('div',undefined,'ad-preview-safety'));
  ad.append(top, media, bottom); screen.append(ad); return {screen,media};
}
const PREVIEW_SIZES = { eyebrow:[12,14,16], headline:[16,18,22], body:[13,15,17], button:[13,15,17], continue:[12,14,16] };
const PREVIEW_DEFAULTS = { eyebrow:'medium_semibold', headline:'medium_bold', body:'medium_regular', button:'medium_semibold', continue:'medium_semibold' };
const PREVIEW_WEIGHTS = { regular:400, medium:500, semibold:600, bold:700 };
function previewIsDark(hex) {
  const n = parseInt(hex.slice(1),16);
  return (0.299*((n>>16)&255) + 0.587*((n>>8)&255) + 0.114*(n&255)) < 150;
}
function syncAdPreview() {
  if (editor?.kind !== 'creative') return;
  const copy = editorRead();
  const fullscreen = copy.display_format === 'fullscreen';
  const colour = key => HEX_COLOR.test(copy[key] || '') ? copy[key] : null;
  // Same defaults as the apps
  const background = fullscreen ? '#1B2942' : (colour('background_color') || '#1B2942');
  const text = colour('text_color') || (fullscreen || previewIsDark(background) ? '#FFFFFF' : '#1B2942');
  const button = colour('button_color') || (fullscreen ? '#FFFFFF' : previewIsDark(background) ? '#2C426A' : '#1B2942');
  const buttonText = colour('button_text_color') || (previewIsDark(button) ? '#FFFFFF' : '#1B2942');
  const campaign = catalog?.campaigns?.find(row => row.id === copy.campaign_id);
  const sponsor = catalog?.sponsors?.find(row => row.id === campaign?.sponsor_id);
  const hasWarning = !!(copy.warning_title || copy.warning_text);
  const hasLink = !hasWarning && !!(copy.safety_link_text && copy.safety_link_url);
  const align = ALIGNMENTS.some(([option]) => option === copy.text_alignment) ? copy.text_alignment : 'center';
  for (const screen of document.querySelectorAll('.ad-preview-screen')) {
    screen.dataset.align = align;
    screen.classList.toggle('fullscreen-format', fullscreen);
    screen.classList.remove('square-format');
    screen.style.background = background; screen.style.color = text;
    for (const field of screen.querySelectorAll('[data-ad-copy]')) {
      const value = (copy[field.dataset.adCopy] || '').trim();
      field.textContent = value; field.hidden = !value;
    }
    for (const field of screen.querySelectorAll('[data-ad-style]')) {
      const kind = field.dataset.adStyle;
      const key = kind === 'continue' ? 'continue_style' : kind + '_style';
      const [size, weight] = (TEXT_STYLES.some(([option]) => option === copy[key]) ? copy[key] : PREVIEW_DEFAULTS[kind]).split('_');
      // App points on a ~390-point-wide phone, as a share of the preview width
      field.style.fontSize = (PREVIEW_SIZES[kind][['small','medium','large'].indexOf(size)] / 3.9) + 'cqw';
      field.style.fontWeight = PREVIEW_WEIGHTS[weight];
    }
    const cta = screen.querySelector('.ad-preview-cta_text');
    cta.style.background = button; cta.style.color = buttonText;
    const logo = screen.querySelector('.ad-preview-logo');
    logo.textContent = sponsor?.name || 'Sponsor logo';
    const safety = screen.querySelector('.ad-preview-safety');
    safety.replaceChildren(); safety.hidden = !(hasWarning || hasLink);
    if (hasWarning) safety.append(node('strong',copy.warning_title || ''), node('span',copy.warning_text || ''));
    else if (hasLink) safety.append(node('span',copy.safety_link_text));
    safety.classList.toggle('is-link', hasLink);
  }
}
function showLocalMedia(file, slot, player) {
  if (localPreviewUrls[slot]) URL.revokeObjectURL(localPreviewUrls[slot]);
  const url = URL.createObjectURL(file); localPreviewUrls[slot] = url; player.replaceChildren();
  const media = node(slot === 'video' ? 'video' : 'img'); media.src = url;
  if (slot === 'video') { media.muted = true; media.autoplay = true; media.loop = true; media.playsInline = true; }
  media.alt = file.name; player.append(media);
}
function uploadControls() {
  const box = disclosure('Private draft media','Image, video and video cover','3 uploads');
  box.append(node('p',editor.id ? 'Upload a file, then save the draft to attach it. Existing uploaded files are kept; replacing an attachment does not delete files.' :
    'Choose your files now. Save draft will upload and attach them.','field-help'));
  const tabs = node('nav',undefined,'media-tabs'); tabs.setAttribute('aria-label','Private media slots');
  const zone = node('div',undefined,'draft-list'), slots = [], buttons = []; box.append(tabs);
  const autoTargets = {};
  for (const [slot,title] of [['image','Creative image'],['video','Creative video'],['poster','Video cover image']]) {
    const wrap = node('div',undefined,'upload-layout'), id = 'upload-' + slot;
    wrap.hidden = slot !== 'image'; slots.push(wrap);
    const tab = node('button',title); tab.type = 'button'; tab.setAttribute('aria-pressed',String(slot === 'image'));
    tab.onclick = () => { slots.forEach(pane => pane.hidden = pane !== wrap); buttons.forEach(button => button.setAttribute('aria-pressed',String(button === tab))); };
    buttons.push(tab); tabs.append(tab);
    const label = node('label',title); label.htmlFor = id;
    const file = node('input'); file.id = id; file.type = 'file'; file.accept = slot === 'video' ? 'video/mp4' : 'image/jpeg,image/png,image/webp';
    file.disabled = false;
    const help = node('p',slot === 'video'
      ? 'MP4 \u00b7 up to 50 MB. Recommended: 15 seconds or less, 720p, under 8 MB, saved with \u201cfast start\u201d so it begins playing quickly. Always add a video cover: it shows while the video loads.'
      : slot === 'poster' ? 'JPEG, PNG, WebP \u00b7 up to 10 MB. Shown while the video loads, so use the video\u2019s opening frame.'
      : 'JPEG, PNG, WebP \u00b7 up to 10 MB','field-help');
    const status = node('p',editor.fields.media_assets[slot] ? 'A private file is attached to this draft.' : 'No private file attached.','muted'); status.setAttribute('role','status');
    const progress = node('progress'); progress.max = 100; progress.value = 0; progress.hidden = true; progress.setAttribute('aria-label',title + ' upload progress');
    const preview = node('button','Preview saved file','secondary'); preview.type = 'button'; preview.hidden = !editor.fields.media_assets[slot];
    const removeSaved = node('button','Remove saved file','danger'); removeSaved.type = 'button'; removeSaved.hidden = !editor.fields.media_assets[slot];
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
      if (editor.id) return uploadMedia(slot,file,status,progress);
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
      showLocalMedia(selectedFile,slot,player); syncAdPreview();
    };
    preview.onclick = () => previewMedia(slot,preview,status,player);
    autoTargets[slot] = {tab,preview,status,player};
    removeSaved.onclick = () => removeSavedMedia(slot,removeSaved,preview,status,player);
    controls.append(label,file,help,status,progress,preview,removeSaved,node('p','Preview frame','field-help'),devices,node('p','Draft text with saved media. The button is inactive and the 5 is a static sample. Native app layout may differ.','field-help'));
    wrap.append(controls,phone); zone.append(wrap);
  }
  box.append(zone); $('editor-fields').append(box); syncAdPreview();
  autoShowMedia(autoTargets);
}
// Show the creative's picture or video in the phone preview as soon as the editor opens:
// a private file attached to the draft, the published record's private file (temporary link),
// or an ordinary https link. Video ads open on the video tab. Nothing is served or counted.
async function autoShowMedia(targets) {
  const current = editor, run = generation, uid = user?.uid;
  const active = () => editor === current && generation === run && user?.uid === uid && !dirty;
  if (!current || current.kind !== 'creative') return;
  const slot = current.fields.media_type === 'video' ? 'video' : 'image';
  const target = targets[slot]; if (!target) return;
  if (slot === 'video') target.tab.onclick();
  if (current.fields.media_assets?.[slot] && current.id) return previewMedia(slot,target.preview,target.status,target.player);
  const field = slot === 'video' ? 'video_url' : 'image_url', link = current.fields[field];
  if (!link || !safeUrl(link)) return;
  let src = link;
  try {
    if (config.publishedMediaPrefix && link.startsWith(config.publishedMediaPrefix)) {
      // A private published file: only the published record's own file can get a temporary staff link
      const record = current.target_id && catalog?.creatives?.find(row => row.id === current.target_id);
      if (!record || record[field] !== link) { if (active()) target.status.textContent = 'Save and publish to preview this private file.'; return; }
      target.status.textContent = 'Loading the published file\u2026';
      const response = await requestPublishedPreview({creative_id:record.id,slot});
      if (!active()) return;
      const data = response.data, url = new URL(data?.url);
      if (data.environment !== config.environment || data.creative_id !== record.id || data.slot !== slot ||
          data.is_preview !== true || data.display_recorded !== false || !safeUrl(url.href) ||
          url.origin + url.pathname !== link || !url.searchParams.has('X-Goog-Signature')) throw Error('Invalid preview');
      src = url.href;
    }
    if (!active() || target.player.childElementCount) return;
    const media = node(slot === 'video' ? 'video' : 'img'); media.src = src; media.referrerPolicy = 'no-referrer';
    if (slot === 'video') { media.muted = true; media.autoplay = true; media.loop = true; media.playsInline = true; }
    else media.alt = 'Creative media preview';
    media.onerror = () => { if (active()) target.status.textContent = 'The media link could not load in the preview.'; };
    target.player.replaceChildren(media);
    target.status.textContent = 'Showing the creative\u2019s current media. Preview only; nothing is served or counted.';
  } catch {
    if (active()) target.status.textContent = 'The current media could not load in the preview. Try Preview saved file, or refresh.';
  }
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
    editor = structuredClone(result.draft); editor.fields.media_assets ||= {}; dirty = false;
    clearMediaPreview(); player.replaceChildren(); preview.hidden = true; removeButton.hidden = true;
    status.textContent = 'Saved file removed. Save a new file only if you want to attach one.';
    invalidateReview(); mediaLock(false);
  } catch (error) {
    if (active()) status.textContent = 'The saved file could not be removed. Refresh the draft and try again.';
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
    if (!response.ok) throw Error('Preview unavailable');
    const blob = await response.blob(); if (!active()) return;
    const allowed = slot === 'video' ? ['video/mp4'] : ['image/jpeg','image/png','image/webp'];
    if (!allowed.includes(blob.type) || blob.size > (slot === 'video' ? 50 : 10)*1024*1024) throw Error('Invalid media');
    clearMediaPreview(); previewUrl = URL.createObjectURL(blob);
    // Keep only one local preview URL alive at a time.
    for (const element of document.querySelectorAll('[data-draft-preview]')) element.remove();
    const element = node(slot === 'video' ? 'video' : 'img'); element.src = previewUrl;
    element.dataset.draftPreview = '';
    if (slot === 'video') { element.controls = true; element.muted = true; element.playsInline = true; } else element.alt = 'Private creative preview';
    player.replaceChildren(element); status.textContent = 'Private preview loaded. This does not serve an ad or record an impression.';
  } catch {
    if (active()) status.textContent = 'Preview could not load. Check your connection and staff access, then try again.';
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
// One user action retains each server-side save, validation, approval and delivery check.
async function publishEditor(startDelivery = false) {
  if (workflowBusy || draftBusy || !editor || !user) return;
  if (!$('draft-form').reportValidity()) return;
  if (publishProgress?.uncertain) {
    $('draft-status').textContent = 'The last change could not be confirmed. Refresh the library and check the record before publishing again.';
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
  const write = async (call, payload) => {
    publishProgress.uncertain = true;
    const data = receipt((await call(payload)).data);
    return data;
  };
  try {
    if (!publishProgress || dirty) {
      if (publishProgress?.published) throw Error('Settings were already published. Reopen the record to make further edits.');
      const saved = await saveEditorDraft();
      if (!saved || !active()) return;
      publishProgress = {published:false, approved:false, target:null, uncertain:false};
    }
    const current = editor;
    const payload = {draft_id:current.id, expected_revision:current.revision};
    const progress = publishProgress;
    if (!progress.published) {
      stage = 'Checking settings'; $('draft-status').textContent = stage + '…';
      const review = validateReview(receipt((await fetchReview(payload)).data), current);
      if (!review.checks_passed) {
        $('draft-status').textContent = review.issues.filter(i => i.severity === 'error').map(i => i.message).join(' ');
        return;
      }
      const values = current.fields;
      const parent = current.kind === 'campaign'
        ? catalog.sponsors.find(row => row.id === values.sponsor_id)
        : catalog.campaigns.find(row => row.id === values.campaign_id);
      const summary = [values.name, parent?.name || '',
        'Dates: ' + (values.start_at || 'No start date') + ' — ' + (values.end_at || 'No end date'),
        'Targeting: ' + [values.exam || parent?.exam, values.module || parent?.module, ...(values.platforms || [])].filter(Boolean).join(', '),
        startDelivery ? 'Publish and enable this record? Delivery still depends on its sponsor, campaign, schedule and eligible ads.' : 'Publish and approve this record, keeping it paused?',
        ...review.issues.filter(i => i.severity === 'warning').map(i => i.message)].filter(Boolean).join('\n\n');
      if (!window.confirm(summary)) { $('draft-status').textContent = 'Draft saved. Publishing cancelled.'; return; }
      const create = current.kind === 'campaign' ? requestCampaignCreate : requestCreativeCreate;
      const prepare = current.target_id ? (current.kind === 'campaign' ? prepareCampaignPublish : prepareCreativePublish) : create;
      const publish = current.target_id ? (current.kind === 'campaign' ? publishCampaignDraft : publishCreativeDraft) : create;
      stage = 'Publishing settings'; $('draft-status').textContent = stage + '…';
      const prepared = receipt((await prepare(payload)).data);
      const checked = validateReview(prepared.review, current);
      if (!checked.checks_passed) throw Error('Settings changed. Check the draft and try again.');
      const target = current.target_id || prepared.new_target_id;
      if (typeof target !== 'string' || !target.startsWith(current.kind + '-')) throw Error('Invalid record identifier.');
      const result = await write(publish, {...payload, confirmation:token(prepared)});
      if (result.target_id !== target || result.draft_id !== current.id || result.revision !== current.revision ||
          (current.target_id ? result.settings_published !== true : result.created !== true)) throw Error('Publication could not be confirmed.');
      progress.target = target; progress.published = true; progress.uncertain = false;
    }
    const approval = current.kind === 'campaign' ? requestCampaignApproval : requestCreativeApproval;
    if (!progress.approved) {
      stage = 'Approving settings'; $('draft-status').textContent = stage + '…';
      const prepared = receipt((await approval({action:'prepare', target_id:progress.target})).data);
      if (prepared.target_id !== progress.target) throw Error('Unexpected approval record.');
      const result = await write(approval, {action:'approve', target_id:progress.target, confirmation:token(prepared)});
      if (result.target_id !== progress.target || result.approved !== true || result.enabled !== false) throw Error('Approval could not be confirmed.');
      progress.approved = true; progress.uncertain = false;
    }
    if (startDelivery) {
      stage = 'Enabling delivery'; $('draft-status').textContent = stage + '…';
      const activate = current.kind === 'campaign' ? requestCampaignResume : requestCreativeActivation;
      const prepared = receipt((await activate({action:'prepare', target_id:progress.target})).data);
      if (prepared.target_id !== progress.target) throw Error('Unexpected delivery record.');
      const result = await write(activate, {action:current.kind === 'campaign' ? 'resume' : 'activate', target_id:progress.target, confirmation:token(prepared)});
      if (result.target_id !== progress.target || result.enabled !== true || result.approved !== true) throw Error('Delivery status could not be confirmed.');
      progress.uncertain = false;
    }
    await load();
    notice(startDelivery ? 'Published and enabled. Delivery follows the saved schedule and eligibility rules.' : 'Published and approved. This record is paused.');
  } catch (error) {
    if (active()) $('draft-status').textContent = stage + ' could not finish. ' +
      (publishProgress?.published ? 'Settings are published. ' : '') +
      (publishProgress?.uncertain ? 'Refresh the library and check the record before retrying; the last request may have completed.' :
        String(error?.message || 'Try again.').replace(/^Firebase: /, '').slice(0, 600));
  } finally {
    document.body.inert = false; workflowBusy = false;
  }
}
$('review-draft').onclick = () => publishEditor(false);
$('publish-start').onclick = () => publishEditor(true);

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
$('sponsor-create-form').onchange = sponsorCreateInvalidate;
$('sponsor-create-close').onclick = () => {
  if (sponsorCreateBusy) return;
  sponsorCreate = null; ++sponsorCreateTicket; $('sponsor-create').hidden = true; $('sponsor-create-summary').replaceChildren();
};
$('new-campaign').onclick = () => openEditor({kind:'campaign',target_id:null,fields:{}});
$('new-creative').onclick = () => openEditor({kind:'creative',target_id:null,fields:{}});
$('guide-sponsor').onclick = () => { switchSection('sponsors'); openSponsorCreate(); };
$('guide-campaign').onclick = () => { switchSection('campaigns'); $('new-campaign').click(); };
$('guide-creative').onclick = () => { switchSection('creatives'); $('new-creative').click(); };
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
  $('account').textContent = user?.email ? 'Signed in: ' + user.email : 'Admin and ads-team access only';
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
$('sponsor-filter').onchange = () => { if (!catalog) return; selected = null; updateCampaigns(); render(); };
$('campaign-filter').onchange = () => { selected = null; render(); };
function switchSection(type) {
  section = type; archiveMode = false; selected = null; detailTab = 'Overview'; $('library-search').value = ''; $('record-status').value = 'all'; render();
}
function switchArchive(type = section === 'media' ? 'campaigns' : section) {
  section = type; archiveMode = true; selected = null; detailTab = 'Overview'; $('library-search').value = ''; $('record-status').value = 'archived'; render();
}
for (const type of Object.keys(fields)) $('tab-' + type).onclick = () => switchSection(type);
$('tab-media').onclick = () => switchSection('media');
$('tab-archive').onclick = () => switchArchive();
$('library-search').oninput = () => { selected = null; render(); };
$('record-status').onchange = () => { selected = null; render(); };
$('search-form').onsubmit = event => { event.preventDefault(); selected = null; render(); };
try { await setPersistence(auth,browserSessionPersistence); }
catch { notice('Session storage is unavailable; continuing with the browser default sign-in session.',true); }
onAuthStateChanged(auth,handleUser); ready = true; authControls(false);
