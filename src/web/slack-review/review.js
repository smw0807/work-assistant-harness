/* global document, window, history, location, sessionStorage, navigator, fetch, AbortSignal */
'use strict';

const byId = id => document.getElementById(id);
const showSyncStatus = message => {
  const label = byId('sync-status');
  if (label.textContent !== message) label.textContent = message;
};
const element = (tag, className, value) => {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (value !== undefined) node.textContent = value;
  return node;
};

const statuses = new Map([
  ['REPORTED', ['초안 준비', 'ready', '초안을 확인할 수 없습니다']],
  ['RUNNING', ['분석 중', 'active', '스레드를 분석하고 있어요']],
  ['RECEIVED', ['수신 중', 'active', '스레드를 수집하고 있어요']],
  ['RECORDED', ['수신 완료', 'neutral', '아직 분석 결과가 없어요']],
  ['BLOCKED', ['분석 차단', 'warn', '분석을 진행할 수 없어요']],
  ['FAILED', ['분석 실패', 'failed', '분석에 실패했어요']],
  ['EXPIRED', ['기간 만료', 'neutral', '초안 보관 기한이 지났어요']],
  ['INVALIDATED', ['무효화', 'warn', '이전 초안이 무효화됐어요']],
  ['INTERRUPTED', ['분석 중단', 'warn', '완료 전에 분석이 중단됐어요']],
]);
const statusInfo = status => statuses.get(status) || [status, 'neutral', '조회할 초안이 없어요'];
const reasons = new Map([
  ['SLACK_ANALYSIS_INCOMPLETE_THREAD', '수집한 스레드의 일부 대화가 누락됐어요.'],
  ['SLACK_ANALYSIS_CONNECTION_GAP', 'Slack 연결이 끊겨 스레드 상태를 확인할 수 없어요.'],
  ['SLACK_ANALYSIS_EXPIRED', '분석 결과의 보관 기한이 지났어요.'],
  ['SLACK_ANALYSIS_INVALID_RESPONSE', '모델 응답이 보고서 검증을 통과하지 못했어요.'],
  ['SLACK_ANALYSIS_MODEL_FAILED', '모델 호출을 완료하지 못했어요.'],
  ['SLACK_ANALYSIS_SOURCE_CHANGED', '원본 스레드가 변경됐어요.'],
  ['SLACK_ANALYSIS_QUEUE_FULL', '분석 대기 건수가 한도에 도달했어요.'],
]);
const typeLabel = mention => mention.kind === 'list' ? '리스트' : '채널';
const mentionIdentity = mention => {
  const parts = [mention.sourceId, mention.messageTs];
  if (mention.kind === 'list' && mention.itemId) parts.push(mention.itemId);
  return parts;
};
const keyOf = mention => JSON.stringify(mentionIdentity(mention));
const receivedTime = mention => new Date(mention.receivedAt || Number(mention.messageTs) * 1000);
const shortTime = new Intl.DateTimeFormat('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
const longTime = new Intl.DateTimeFormat('ko-KR', { dateStyle: 'long', timeStyle: 'medium' });
const formatTime = (mention, format) => {
  const date = receivedTime(mention);
  return Number.isFinite(date.getTime()) ? format.format(date) : '';
};

const readSession = () => {
  const fragment = location.hash.slice(1);
  if (fragment) history.replaceState(null, '', location.pathname);
  const supplied = fragment.startsWith('token=') ? fragment.slice(6) : fragment;
  try {
    if (supplied) sessionStorage.setItem('slack-review-session', supplied);
    return supplied || sessionStorage.getItem('slack-review-session');
  } catch {
    return supplied;
  }
};
const token = readSession();
const accessMessage = '터미널의 pnpm start에 표시된 로컬 주소를 다시 열어 주세요.';
const api = async path => {
  if (!token) throw new Error('ACCESS');
  const response = await fetch(path, {
    headers: { Authorization: 'Bearer ' + token }, cache: 'no-store',
    credentials: 'omit', redirect: 'error', signal: AbortSignal.timeout(6000),
  });
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) throw new Error('ACCESS');
    if (response.status === 404) throw new Error('MISSING');
    throw new Error('UNAVAILABLE');
  }
  return response.json();
};

let mentions = [];
let filter = 'all';
let selected = null;
let selectedExpiresAt = 0;
let removedNotice = '';
let listVersion = 0;
let detailVersion = 0;
let listSignature = '';
let detailSignature = '';
let expiryTimer;
let pollTimer;
let draftDeadline = 0;
const pollInterval = 5000;

const showEmpty = (title, description = '') => {
  byId('reader').hidden = true;
  byId('detail-empty').hidden = false;
  byId('empty-title').textContent = title;
  byId('empty-description').textContent = description;
};
const clearDetail = () => {
  window.clearTimeout(expiryTimer);
  draftDeadline = 0;
  detailSignature = '';
  byId('detail-json').hidden = true;
  byId('detail-json-content').textContent = '';
  byId('report').hidden = true;
  byId('copy').disabled = true;
  byId('copy-status').textContent = '';
  byId('draft').replaceChildren();
  byId('disclosures').replaceChildren();
};
const setBadge = (badge, status) => {
  const [label, tone] = statusInfo(status);
  badge.textContent = label;
  badge.dataset.tone = tone;
};
const showNotice = (title, description = '') => {
  byId('detail-notice').hidden = false;
  byId('notice-title').textContent = title;
  byId('notice-description').textContent = description;
};
const mentionRow = mention => {
  const row = element('li');
  const button = element('button', 'mention');
  button.type = 'button';
  button.setAttribute('aria-controls', 'reader');
  button.dataset.key = keyOf(mention);
  if (selected && keyOf(selected) === button.dataset.key) button.setAttribute('aria-current', 'true');
  const icon = element('span', 'source-icon', mention.kind === 'channel' ? '#' : '☷');
  icon.setAttribute('aria-hidden', 'true');
  const info = element('span', 'row-info');
  const labels = element('span', 'row-labels');
  labels.append(element('span', '', typeLabel(mention)), element('span', '', formatTime(mention, shortTime)));
  const badge = element('span', 'badge');
  setBadge(badge, mention.status);
  info.append(labels, element('span', 'row-name', mention.sourceId));
  if (mention.kind === 'list' && mention.itemId) {
    const item = element('span', 'row-item', '항목 ' + mention.itemId);
    item.title = item.textContent;
    info.append(item);
  }
  info.append(badge);
  button.append(icon, info);
  row.append(button);
  return row;
};

const filteredMentions = () => filter === 'all' ? mentions : mentions.filter(mention => mention.kind === filter);
const renderList = () => {
  const visible = filteredMentions();
  byId('list-empty').textContent = filter === 'all' ? '아직 수신된 멘션이 없어요.' : '해당 유형의 멘션이 없어요.';
  byId('list-empty').hidden = visible.length > 0;
  const signature = JSON.stringify([visible, filter, selected && keyOf(selected)]);
  if (listSignature === signature) return;
  listSignature = signature;
  const list = byId('mentions');
  const focused = list.contains(document.activeElement) ? document.activeElement.dataset.key : null;
  list.replaceChildren(...visible.map(mentionRow));
  if (focused) {
    const match = Array.from(list.querySelectorAll('button')).find(button => button.dataset.key === focused);
    match?.focus({ preventScroll: true });
  }
  byId('mention-count').textContent = String(visible.length);
};

const showHeading = mention => {
  byId('detail-empty').hidden = true;
  byId('reader').hidden = false;
  const source = [typeLabel(mention), mention.sourceId];
  if (mention.kind === 'list' && mention.itemId) source.push('항목 ' + mention.itemId);
  byId('mention-label').textContent = source.join(' · ');
  byId('mention-date').textContent = '감지 시각 · ' + formatTime(mention, longTime);
  setBadge(byId('detail-status'), mention.status);
};

const disclosure = (title, contents) => {
  const section = element('details');
  const summary = element('summary', '', title);
  const body = element('div', 'section-content');
  if (typeof contents === 'string') {
    body.textContent = contents;
  } else {
    summary.append(element('span', 'disclosure-count', String(contents.length)));
    const items = element('ul');
    for (const value of contents) {
      const row = element('li', '', typeof value === 'string' ? value : value.text);
      if (value.references?.length) {
        const refs = value.references.map(ref => ref.evidenceId + ' · ' + ref.startLine + '–' + ref.endLine + '줄');
        row.append(element('span', 'references', refs.join(' / ')));
      }
      items.append(row);
    }
    body.append(items);
  }
  section.append(summary, body);
  return section;
};

const showDetail = detail => {
  showHeading(detail.mention);
  const deadline = Date.parse(detail.expiresAt);
  selectedExpiresAt = Number.isFinite(deadline) ? deadline : 0;
  const available = detail.mention.status === 'REPORTED' && detail.report && deadline > Date.now();
  // 응답을 받은 사이 기한이 지난 보고서는 JSON 보기에서도 제외한다.
  const json = detail.report && !available ? '' : JSON.stringify(detail, null, 2);
  if (json && detailSignature === json) return;
  clearDetail();
  if (json) {
    detailSignature = json;
    byId('detail-json-content').textContent = json;
    byId('detail-json').hidden = false;
  }
  if (!available) {
    const status = detail.mention.status === 'REPORTED' && deadline <= Date.now() ? 'EXPIRED' : detail.mention.status;
    setBadge(byId('detail-status'), status);
    showNotice(statusInfo(status)[2], reasons.get(detail.reason) || detail.reason || '');
    return;
  }
  draftDeadline = deadline;
  byId('draft').textContent = detail.report.answerDraft;
  byId('copy').disabled = false;
  byId('report').hidden = false;
  byId('detail-notice').hidden = true;
  const sections = [
    ['스레드 요약', detail.report.summary], ['확인된 사실', detail.report.facts],
    ['가설', detail.report.hypotheses], ['추가 질문', detail.report.questions], ['분석의 한계', detail.report.limitations],
  ];
  byId('disclosures').replaceChildren(...sections.filter(([, content]) => content.length).map(([title, content]) => disclosure(title, content)));
  expiryTimer = window.setTimeout(() => {
    clearDetail();
    setBadge(byId('detail-status'), 'EXPIRED');
    showNotice(statusInfo('EXPIRED')[2]);
  }, Math.max(0, deadline - Date.now()));
};

const loadSelected = async mention => {
  const version = ++detailVersion;
  const sameMention = selected && keyOf(selected) === keyOf(mention);
  const changed = !sameMention || selected.status !== mention.status;
  if (!sameMention) byId('detail-json').open = false;
  selected = mention;
  removedNotice = '';
  if (changed || byId('reader').hidden) {
    if (changed) selectedExpiresAt = 0;
    clearDetail();
    showHeading(mention);
    showNotice('초안을 확인하고 있어요');
  }
  renderList();
  try {
    const path = '/api/mentions/' + mentionIdentity(mention).map(encodeURIComponent).join('/');
    const detail = await api(path);
    if (version !== detailVersion) return;
    if (!detail || keyOf(detail.mention) !== keyOf(mention)) throw new Error('MISSING');
    showDetail(detail);
  } catch (error) {
    if (version !== detailVersion) return;
    clearDetail();
    byId('detail-status').textContent = '조회 불가';
    byId('detail-status').dataset.tone = 'warn';
    const message = error.message === 'ACCESS' ? accessMessage : '다음 갱신에서 다시 확인합니다.';
    showNotice(error.message === 'MISSING' ? '멘션을 더 이상 조회할 수 없어요' : '초안을 불러오지 못했어요', message);
  }
};

const selectVisible = (filterChanged = false) => {
  const visible = filteredMentions();
  const previous = visible.find(mention => selected && keyOf(mention) === keyOf(selected));
  if (filterChanged) removedNotice = '';
  else if (selected && !previous) {
    removedNotice = selectedExpiresAt > 0 && selectedExpiresAt <= Date.now()
      ? '선택한 멘션의 보관 기한이 지났어요' : '선택한 멘션이 최근 목록에서 사라졌어요';
  }
  const next = previous || (!removedNotice && visible[0]);
  if (next) return loadSelected(next);
  ++detailVersion;
  selected = null;
  clearDetail();
  renderList();
  if (removedNotice) showEmpty(removedNotice, visible.length ? '목록에서 다른 멘션을 선택해 주세요.' : '');
  else showEmpty('검토할 멘션이 없어요', filter === 'all' ? '새 멘션이 수신되면 이곳에 표시됩니다.' : '다른 유형을 선택해 주세요.');
};

const reload = async () => {
  window.clearTimeout(pollTimer);
  if (document.hidden) return;
  const version = ++listVersion;
  try {
    const payload = await api('/api/mentions');
    if (version !== listVersion) return;
    mentions = payload.mentions;
    byId('alert').hidden = true;
    showSyncStatus('자동 갱신 중');
    await selectVisible();
  } catch (error) {
    if (version !== listVersion) return;
    ++detailVersion;
    clearDetail();
    mentions = [];
    renderList();
    byId('list-empty').textContent = '목록을 불러오지 못했어요.';
    showSyncStatus('연결 확인 필요');
    byId('alert').textContent = error.message === 'ACCESS' ? accessMessage : '멘션 목록에 연결할 수 없어요. 수신기가 실행 중인지 확인해 주세요.';
    byId('alert').hidden = false;
    showEmpty('조회할 수 없어요');
  } finally {
    if (version === listVersion && token && !document.hidden) pollTimer = window.setTimeout(reload, pollInterval);
  }
};

byId('filters').addEventListener('click', event => {
  const kind = event.target.closest('button')?.dataset.kind;
  if (!kind || kind === filter) return;
  filter = kind;
  for (const button of byId('filters').querySelectorAll('button')) button.setAttribute('aria-pressed', String(button.dataset.kind === kind));
  if (byId('alert').hidden) void selectVisible(true);
});
byId('mentions').addEventListener('click', event => {
  const key = event.target.closest('button')?.dataset.key;
  const mention = mentions.find(item => keyOf(item) === key);
  if (mention) {
    void loadSelected(mention);
    if (event.detail === 0) byId('draft-heading').focus();
  }
});
byId('refresh').addEventListener('click', reload);
byId('copy').addEventListener('click', async () => {
  if (draftDeadline <= Date.now()) {
    clearDetail();
    setBadge(byId('detail-status'), 'EXPIRED');
    showNotice(statusInfo('EXPIRED')[2]);
    return;
  }
  const signature = detailSignature;
  try {
    await navigator.clipboard.writeText(byId('draft').textContent);
    if (signature === detailSignature) byId('copy-status').textContent = '복사했어요.';
  } catch {
    if (signature === detailSignature) byId('copy-status').textContent = '초안의 텍스트를 선택해 복사해 주세요.';
  }
});

const suspend = () => {
  ++listVersion;
  ++detailVersion;
  window.clearTimeout(pollTimer);
  clearDetail();
  if (selected) showNotice('초안을 확인하고 있어요');
};
document.addEventListener('visibilitychange', () => {
  if (document.hidden) suspend();
  else void reload();
});
window.addEventListener('pagehide', suspend);
window.addEventListener('pageshow', event => { if (event.persisted) void reload(); });
void reload();
