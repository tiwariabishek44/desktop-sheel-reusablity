import { adToBs } from '../vendor/nepali-date-utils/index.js';

const moduleError = (error, fallback) => error instanceof Error ? error.message : fallback;
const emptyNode = (title, description) => {
  const node = document.createElement('div');
  node.className = 'patient-detail-empty';
  const heading = document.createElement('strong');
  heading.textContent = title;
  const copy = document.createElement('span');
  copy.textContent = description;
  node.append(heading, copy);
  return node;
};

function dateLabel(value) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return '—';
  const [year, month, day] = value.split('-').map(Number);
  try {
    const bs = adToBs(new Date(year, month - 1, day));
    const monthNames = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
    return `${bs.day} ${monthNames[bs.month - 1]} ${bs.year} BS`;
  } catch {
    return value;
  }
}

function displayCaseTitle(value) {
  const title = typeof value === 'string' ? value.trim() : '';
  return title ? `${title[0].toLocaleUpperCase()}${title.slice(1)}` : '';
}

function displayProtocolLabel(nameValue, toothValue) {
  const name = typeof nameValue === 'string' ? nameValue.trim() : '';
  const tooth = toothValue === null || toothValue === undefined ? '' : String(toothValue).trim();
  if (!tooth) return name;
  const escapedTooth = tooth.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const duplicateToothSuffix = new RegExp(`\\s*[·•–—.\\-]\\s*(?:tooth\\s*)?${escapedTooth}$`, 'i');
  const cleanName = name.replace(duplicateToothSuffix, '').trim();
  return `${cleanName || name} - Tooth ${tooth}`;
}

function monthLabel(value) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(value || '')) return value || 'Unknown period';
  const [year, month] = value.split('-').map(Number);
  const monthNames = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
  return `${monthNames[month - 1]} ${year} BS`;
}

function paidDateLabel(value) {
  const match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value || '');
  if (!match) return value || '—';
  const [, year, month, day] = match;
  const monthNumber = Number(month);
  const dayNumber = Number(day);
  const monthNames = ['Baisakh', 'Jestha', 'Asar', 'Shrawan', 'Bhadra', 'Ashwin', 'Kartik', 'Mangsir', 'Poush', 'Magh', 'Falgun', 'Chaitra'];
  if (monthNumber < 1 || monthNumber > 12 || dayNumber < 1 || dayNumber > 32) return value;
  return `${dayNumber} ${monthNames[monthNumber - 1]} ${year} BS`;
}

function statePanel(host, { status, message, retry, skeleton = false }) {
  host.replaceChildren();
  host.removeAttribute('aria-busy');
  if (status === 'ready' || (status === 'loading' && !skeleton)) {
    host.hidden = true;
    return;
  }
  host.hidden = false;
  if (status === 'loading') {
    host.setAttribute('aria-busy', 'true');
    host.append(detailSkeleton());
    return;
  }
  const copy = document.createElement('span');
  copy.textContent = message;
  host.append(copy);
  if (status === 'error' && retry) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'schedule-retry';
    button.textContent = 'Try again';
    button.addEventListener('click', retry);
    host.append(button);
  }
}

function skeletonBlock(className) {
  const node = document.createElement('span');
  node.className = `skeleton ${className}`;
  node.setAttribute('aria-hidden', 'true');
  return node;
}

function renderSkeletonList(host, kind, count = 5) {
  host.setAttribute('aria-busy', 'true');
  const status = document.createElement('span');
  status.className = 'visually-hidden';
  status.textContent = `Loading ${kind}…`;
  const rows = Array.from({ length: count }, () => {
    if (kind === 'cases') {
      const card = document.createElement('article');
      card.className = 'case-card skeleton-card';
      card.setAttribute('aria-hidden', 'true');
      const top = document.createElement('div'); top.className = 'case-card-top';
      const copy = document.createElement('div'); copy.className = 'data-card-copy skeleton-copy';
      copy.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-line long'), skeletonBlock('skeleton-line short'));
      const bottom = document.createElement('div'); bottom.className = 'case-card-bottom';
      bottom.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-action'));
      top.append(copy); card.append(top, bottom); return card;
    }
    if (kind === 'patients') {
      const card = document.createElement('article');
      card.className = 'patient-card skeleton-card';
      card.setAttribute('aria-hidden', 'true');
      const copy = document.createElement('div'); copy.className = 'patient-info skeleton-copy';
      copy.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-line short'));
      card.append(copy, skeletonBlock('skeleton-action')); return card;
    }
    const card = document.createElement('article');
    card.className = 'salary-card skeleton-card';
    card.setAttribute('aria-hidden', 'true');
    const copy = document.createElement('div'); copy.className = 'data-card-copy skeleton-copy';
    copy.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-line short'), skeletonBlock('skeleton-line long'));
    card.append(copy, skeletonBlock('skeleton-action')); return card;
  });
  host.replaceChildren(status, ...rows);
}

function detailSkeleton() {
  const wrapper = document.createElement('div');
  wrapper.className = 'skeleton-state';
  wrapper.setAttribute('aria-hidden', 'true');
  const summary = document.createElement('div'); summary.className = 'skeleton-state-card';
  summary.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-line long'), skeletonBlock('skeleton-line short'));
  wrapper.append(summary);
  for (let index = 0; index < 3; index += 1) {
    const card = document.createElement('div'); card.className = 'skeleton-state-card';
    card.append(skeletonBlock('skeleton-line medium'), skeletonBlock('skeleton-line long'), skeletonBlock('skeleton-line medium'));
    wrapper.append(card);
  }
  return wrapper;
}

function skeletonLoadMore(kind) {
  const wrapper = document.createElement('div');
  wrapper.className = 'skeleton-more';
  wrapper.setAttribute('aria-hidden', 'true');
  wrapper.append(skeletonBlock('skeleton-line medium'));
  const status = document.createElement('span');
  status.className = 'visually-hidden';
  status.textContent = `Loading more ${kind}…`;
  wrapper.append(status);
  return wrapper;
}

export function initializeDoctorModules(root, apiRequest) {
  let context = { user: null, linkId: null, clinicName: null };
  let moduleUser = null;
  let moduleClinics = [];
  let activeModulePage = null;
  let cases = [];
  let casesCursor = null;
  let casesStatus = 'idle';
  let casesError = '';
  let casesRequest = 0;
  let casesStatusFilter = 'in_progress';
  let casesCounts = null;
  let casesLocalData = null;
  let patients = [];
  let patientsCursor = null;
  let patientsStatus = 'idle';
  let patientsError = '';
  let patientsRequest = 0;
  let patientsQuery = '';
  let patientsSearchTimer = 0;
  let selectedCase = null;
  let selectedPatient = null;
  let caseDetailRequest = 0;
  let patientDetailRequest = 0;
  let earningsStatus = 'idle';
  let earningsRequest = 0;

  const casesList = root.querySelector('#cases-list');
  const appShell = root.querySelector('#app-view');
  const caseListView = root.querySelector('#case-list-view');
  const caseDetailView = root.querySelector('#case-detail-view');
  const casesHeader = root.querySelector('#cases-title').closest('.page-header');
  const casesState = document.createElement('div');
  casesState.className = 'schedule-state';
  casesState.setAttribute('role', 'status');
  casesState.setAttribute('aria-live', 'polite');
  casesHeader.after(casesState);
  const casesClinicFilters = document.createElement('div');
  casesClinicFilters.className = 'clinic-filter-chips filter-chips';
  casesClinicFilters.setAttribute('role', 'group');
  casesClinicFilters.setAttribute('aria-label', 'Filter cases by clinic');
  casesState.after(casesClinicFilters);
  const casesOverview = document.createElement('section');
  casesOverview.className = 'home-overview cases-overview';
  casesOverview.setAttribute('aria-label', 'Case overview');
  casesOverview.innerHTML = '<div class="home-overview-heading"><div><p>YOUR CASELOAD</p><h2>At a glance</h2></div><span class="home-overview-note" id="cases-overview-date">This clinic</span></div><div class="home-overview-stats"><div class="home-overview-stat"><strong id="cases-overview-active">—</strong><span>In progress</span></div><div class="home-overview-stat"><strong id="cases-overview-completed">—</strong><span>Completed</span></div></div>';
  casesClinicFilters.after(casesOverview);
  const casesStatusFilters = document.createElement('div');
  casesStatusFilters.className = 'schedule-tabs cases-status-tabs';
  casesStatusFilters.setAttribute('role', 'group');
  casesStatusFilters.setAttribute('aria-label', 'Filter cases by status');
  const caseFilterButtons = new Map();
  const caseFilters = [
    { value: 'in_progress', label: 'In progress', key: 'inProgress' },
    { value: 'completed', label: 'Completed', key: 'completed' },
  ];
  for (const filter of caseFilters) {
    const button = document.createElement('button');
    button.className = 'schedule-chip case-status-tab';
    button.type = 'button';
    button.setAttribute('aria-pressed', String(filter.value === casesStatusFilter));
    button.addEventListener('click', () => {
      if (casesStatusFilter === filter.value) return;
      casesStatusFilter = filter.value;
      renderCaseFilters();
      void loadCases(true);
    });
    const label = document.createElement('span');
    label.textContent = filter.label;
    const count = document.createElement('span');
    count.className = 'chip-count';
    count.textContent = '—';
    button.append(label, count);
    casesStatusFilters.append(button);
    caseFilterButtons.set(filter.value, { button, count, key: filter.key });
  }
  casesOverview.after(casesStatusFilters);
  const casesResults = document.createElement('div');
  casesResults.className = 'schedule-results cases-results';
  casesResults.innerHTML = '<strong id="cases-results-title">Cases</strong><span id="cases-results-count" aria-live="polite">—</span>';
  casesList.before(casesResults);
  const caseDetailHeader = caseDetailView.querySelector('.patient-detail-header');
  const caseDetailState = document.createElement('div');
  caseDetailState.className = 'schedule-state';
  caseDetailState.setAttribute('role', 'status');
  caseDetailState.setAttribute('aria-live', 'polite');
  caseDetailHeader.after(caseDetailState);
  const caseProtocolTrack = root.querySelector('#case-protocol-track');
  caseProtocolTrack.addEventListener('click', (event) => {
    const clickedButton = event.target.closest('.case-protocol-toggle');
    if (!clickedButton || !caseProtocolTrack.contains(clickedButton)) return;
    const wasExpanded = clickedButton.getAttribute('aria-expanded') === 'true';
    for (const button of caseProtocolTrack.querySelectorAll('.case-protocol-toggle')) {
      const expanded = !wasExpanded && button === clickedButton;
      button.setAttribute('aria-expanded', String(expanded));
      const panel = button.closest('.case-protocol-card')?.querySelector('.case-protocol-expanded');
      if (panel) panel.hidden = !expanded;
      const action = button.querySelector('.case-protocol-toggle-action');
      if (action) action.firstChild.textContent = expanded ? 'Close' : 'View';
    }
  });
  const caseOverview = caseDetailView.querySelector('.case-detail-overview');
  caseOverview.querySelector('.case-detail-track')?.remove();
  const caseProtocolSection = caseDetailView.querySelector('.case-detail-section');
  const caseDetailIdentity = caseOverview.querySelector('.case-detail-identity');
  const caseDetailStatus = document.createElement('span');
  caseDetailStatus.className = 'status-badge case-detail-status';
  const caseDetailLabel = document.createElement('span');
  caseDetailLabel.className = 'case-detail-label';
  caseDetailLabel.textContent = 'Chief complaint';
  const caseDetailTitle = caseDetailIdentity.querySelector('h2');
  caseDetailTitle.before(caseDetailLabel);
  const caseDetailPatientRow = document.createElement('div');
  caseDetailPatientRow.className = 'case-detail-patient-row';
  const caseDetailPatientCopy = document.createElement('div');
  caseDetailPatientCopy.className = 'case-detail-patient-copy';
  caseDetailPatientCopy.append(
    caseDetailIdentity.querySelector('p'),
    caseDetailIdentity.querySelector('#case-detail-id'),
  );
  caseDetailPatientRow.append(
    caseDetailPatientCopy,
    caseDetailStatus,
  );
  caseDetailTitle.after(caseDetailPatientRow);
  const caseProtocolContext = document.createElement('p');
  caseProtocolContext.className = 'case-protocol-context';
  caseProtocolContext.textContent = 'Treatment plans linked to this complaint';
  caseProtocolSection.querySelector('.case-detail-section-heading').after(caseProtocolContext);
  const caseDetailFacts = document.createElement('div');
  caseDetailFacts.className = 'case-detail-facts';
  caseOverview.append(caseDetailFacts);
  const caseDetailOutcome = document.createElement('section');
  caseDetailOutcome.className = 'case-detail-outcome';
  caseDetailOutcome.innerHTML = '<h3>Outcome</h3><p></p>';
  caseOverview.append(caseDetailOutcome);

  function apiPath(path, query = {}) {
    const params = new URLSearchParams({ linkId: context.linkId, ...query });
    return `${path}?${params.toString()}`;
  }

  function caseStatus(recordStatus) {
    const value = String(recordStatus || 'unknown').toLowerCase();
    if (value === 'open') return { value, label: 'In progress' };
    if (value === 'completed') return { value, label: 'Completed' };
    if (value === 'closed') return { value, label: 'Closed' };
    return { value: 'unknown', label: 'Status unavailable' };
  }

  function casesForFilter(records, filter) {
    if (filter === 'in_progress') return records.filter((record) => String(record.status || '').toLowerCase() === 'open');
    if (filter === 'completed') return records.filter((record) => ['completed', 'closed'].includes(String(record.status || '').toLowerCase()));
    return records;
  }

  function countCases(records) {
    return {
      all: records.length,
      inProgress: records.filter((record) => String(record.status || '').toLowerCase() === 'open').length,
      completed: records.filter((record) => ['completed', 'closed'].includes(String(record.status || '').toLowerCase())).length,
    };
  }

  function renderCaseFilters() {
    for (const filter of caseFilters) {
      const item = caseFilterButtons.get(filter.value);
      item.button.setAttribute('aria-pressed', String(filter.value === casesStatusFilter));
      item.count.textContent = casesCounts ? String(casesCounts[filter.key] ?? 0) : '—';
    }
    const active = casesCounts?.inProgress ?? '—';
    const completed = casesCounts?.completed ?? '—';
    const activeNode = root.querySelector('#cases-overview-active');
    const completedNode = root.querySelector('#cases-overview-completed');
    activeNode.textContent = String(active);
    completedNode.textContent = String(completed);
    if (casesStatus === 'loading' && !casesCounts) {
      activeNode.setAttribute('aria-busy', 'true');
      completedNode.setAttribute('aria-busy', 'true');
    } else {
      activeNode.removeAttribute('aria-busy');
      completedNode.removeAttribute('aria-busy');
    }
    const selected = caseFilters.find((filter) => filter.value === casesStatusFilter);
    root.querySelector('#cases-results-title').textContent = `${selected?.label || 'In progress'} cases`;
    const total = casesCounts?.[selected?.key || 'inProgress'];
    root.querySelector('#cases-results-count').textContent = total === undefined
      ? '—'
      : `${total} ${total === 1 ? 'case' : 'cases'}`;
  }

  function renderCases() {
    renderCaseFilters();
    statePanel(casesState, {
      status: casesStatus,
      message: casesError || 'No assigned cases are available for this clinic link.',
      retry: () => void loadCases(true),
    });
    casesList.removeAttribute('aria-busy');
    casesList.replaceChildren();
    if (casesStatus === 'loading' && !cases.length) {
      renderSkeletonList(casesList, 'cases');
      return;
    }
    if (casesStatus === 'ready' && !cases.length) {
      const selected = caseFilters.find((filter) => filter.value === casesStatusFilter);
      casesList.append(emptyNode(
        `No ${selected?.label.toLowerCase() || 'matching'} cases`,
        'Try the other status filter to see more of your cases.',
      ));
      return;
    }
    const cards = cases.map((record, index) => {
      const card = document.createElement('article');
      card.className = 'case-card';
      const top = document.createElement('div');
      top.className = 'case-card-top';
      const copy = document.createElement('div');
      copy.className = 'data-card-copy';
      const patient = document.createElement('strong');
      patient.className = 'case-card-patient';
      patient.textContent = record.patientName;
      const title = document.createElement('span');
      title.className = 'case-card-title';
      title.textContent = displayCaseTitle(record.title);
      const status = document.createElement('span');
      const statusInfo = caseStatus(record.status);
      status.className = `status-badge case-status-chip ${statusInfo.value}`;
      status.textContent = statusInfo.label;
      const opened = document.createElement('span');
      opened.className = 'case-card-status';
      opened.textContent = `Opened ${dateLabel(record.openedOn)}`;
      copy.append(patient, title, opened);
      top.append(copy, status);
      const view = document.createElement('button');
      view.className = 'view-button case-view-button';
      view.type = 'button';
      view.textContent = 'Details →';
      view.setAttribute('aria-label', `Open case details for ${record.patientName}`);
      view.addEventListener('click', () => void openCaseDetail(record));
      const bottom = document.createElement('div');
      bottom.className = 'case-card-bottom';
      const progressGroup = document.createElement('div');
      progressGroup.className = 'case-card-progress';
      const progress = document.createElement('span');
      progress.className = 'case-completion';
      progress.textContent = `${record.completedStages} of ${record.totalStages} stages complete`;
      const progressTrack = document.createElement('span');
      progressTrack.className = 'case-card-progress-track';
      progressTrack.setAttribute('role', 'progressbar');
      progressTrack.setAttribute('aria-label', `${record.patientName}: treatment progress`);
      progressTrack.setAttribute('aria-valuemin', '0');
      progressTrack.setAttribute('aria-valuemax', String(Math.max(1, Number(record.totalStages) || 0)));
      progressTrack.setAttribute('aria-valuenow', String(Number(record.completedStages) || 0));
      const fill = document.createElement('span');
      const totalStages = Number(record.totalStages) || 0;
      const completedStages = Number(record.completedStages) || 0;
      fill.style.width = `${totalStages ? Math.min(100, completedStages / totalStages * 100) : 0}%`;
      progressTrack.append(fill);
      progressGroup.append(progress, progressTrack);
      bottom.append(progressGroup, view);
      card.append(top, bottom);
      card.setAttribute('aria-posinset', String(index + 1));
      return card;
    });
    if (casesCursor !== null && casesStatus === 'loading') {
      casesList.setAttribute('aria-busy', 'true');
      cards.push(skeletonLoadMore('cases'));
    } else if (casesCursor !== null) {
      const more = document.createElement('button');
      more.className = 'schedule-retry';
      more.type = 'button';
      more.textContent = 'Load more cases';
      more.addEventListener('click', () => void loadCases(false));
      cards.push(more);
    }
    casesList.replaceChildren(...cards);
  }

  async function loadCases(reset) {
    if (!context.user || !context.linkId) {
      casesStatus = 'error';
      casesError = 'No active clinic staff link is available for this doctor profile.';
      renderCases();
      return;
    }
    if (casesLocalData) {
      cases = casesForFilter(casesLocalData, casesStatusFilter);
      casesCursor = null;
      casesStatus = 'ready';
      casesError = '';
      renderCases();
      return;
    }
    const request = ++casesRequest;
    const cursor = reset ? null : casesCursor;
    if (reset) {
      cases = [];
      casesCursor = null;
    }
    casesStatus = 'loading';
    casesError = '';
    renderCases();
    try {
      const payload = await apiRequest(context.user, apiPath('/v1/doctor/cases', {
        limit: '20',
        status: casesStatusFilter,
        ...(cursor ? { cursor } : {}),
      }));
      if (request !== casesRequest) return;
      if (!Array.isArray(payload.cases) || !(payload.nextCursor === null || typeof payload.nextCursor === 'string')) {
        throw new Error('The Cases response was incomplete. Try again.');
      }
      const counts = payload.counts;
      const validCounts = counts && ['all', 'inProgress', 'completed'].every((key) => Number.isFinite(Number(counts[key])));
      if (validCounts) {
        casesLocalData = null;
        cases = reset ? payload.cases : [...cases, ...payload.cases];
        casesCounts = {
          all: Number(counts.all),
          inProgress: Number(counts.inProgress),
          completed: Number(counts.completed),
        };
        casesCursor = payload.nextCursor;
      } else {
        // Keep the connected preview usable while it points at an older Worker response.
        const allCases = reset ? [...payload.cases] : [...cases, ...payload.cases];
        let nextCursor = payload.nextCursor;
        let pageCount = 0;
        while (nextCursor !== null) {
          if (request !== casesRequest) return;
          if (++pageCount > 2000) throw new Error('Too many assigned cases to load at once. Try again later.');
          const nextPage = await apiRequest(context.user, apiPath('/v1/doctor/cases', {
            limit: '50', status: 'all', cursor: nextCursor,
          }));
          if (request !== casesRequest) return;
          if (!Array.isArray(nextPage.cases) || !(nextPage.nextCursor === null || typeof nextPage.nextCursor === 'string')) {
            throw new Error('The Cases response was incomplete. Try again.');
          }
          allCases.push(...nextPage.cases);
          nextCursor = nextPage.nextCursor;
        }
        casesLocalData = allCases;
        casesCounts = countCases(allCases);
        cases = casesForFilter(allCases, casesStatusFilter);
        casesCursor = null;
      }
      casesStatus = 'ready';
      renderCases();
    } catch (error) {
      if (request !== casesRequest) return;
      casesStatus = 'error';
      casesError = moduleError(error, 'Your cases could not be loaded.');
      renderCases();
    }
  }

  function renderCaseDetail(data) {
    const record = data.case;
    const protocols = Array.isArray(record.protocols) ? record.protocols : [];
    const stages = protocols.flatMap((protocol) => protocol.stages || []).filter((stage) => stage.status !== 'cancelled');
    const completeCount = stages.filter((stage) => stage.status === 'done').length;
    root.querySelector('#case-detail-name').textContent = displayCaseTitle(record.title);
    root.querySelector('#case-detail-patient').textContent = record.patientName;
    root.querySelector('#case-detail-id').textContent = record.patientNumber ? `Patient code · ${record.patientNumber}` : '';
    const statusInfo = caseStatus(record.status);
    caseDetailStatus.className = `status-badge case-detail-status ${statusInfo.value}`;
    caseDetailStatus.textContent = statusInfo.label;
    root.querySelector('.case-detail-progress-copy > span').textContent = 'Stages complete';
    root.querySelector('.case-detail-progress-copy > strong').textContent = `${completeCount} of ${stages.length} stages · ${statusInfo.label}`;
    root.querySelector('#case-protocol-heading').textContent = 'Treatment protocols';
    root.querySelector('#case-protocol-count').textContent = `${protocols.length} ${protocols.length === 1 ? 'protocol' : 'protocols'}`;
    const facts = [
      { label: 'Opened', value: dateLabel(record.openedOn) },
      ...(record.closedOn ? [{ label: 'Closed', value: dateLabel(record.closedOn) }] : []),
    ].map((fact) => {
      const item = document.createElement('div'); item.className = 'case-detail-fact';
      const label = document.createElement('span'); label.textContent = fact.label;
      const value = document.createElement('strong'); value.textContent = fact.value;
      item.append(label, value);
      return item;
    });
    caseDetailFacts.replaceChildren(...facts);
    caseDetailOutcome.hidden = !String(record.outcomeNote || '').trim();
    caseDetailOutcome.querySelector('p').textContent = record.outcomeNote || '';
    caseProtocolTrack.replaceChildren();
    const cards = protocols.map((protocol, index) => {
      const card = document.createElement('article');
      card.className = 'case-protocol-card';
      const activeStages = (protocol.stages || []).filter((stage) => stage.status !== 'cancelled');
      const done = activeStages.filter((stage) => stage.status === 'done').length;
      const protocolStatus = protocol.status === 'completed' ? 'Completed' : protocol.status === 'active' ? 'In progress' : protocol.status;
      const toggle = document.createElement('button');
      toggle.className = 'case-protocol-toggle';
      toggle.type = 'button';
      toggle.id = `case-protocol-toggle-${index}`;
      toggle.setAttribute('aria-expanded', 'false');
      toggle.setAttribute('aria-controls', `case-protocol-panel-${index}`);
      const toggleCopy = document.createElement('span');
      toggleCopy.className = 'case-protocol-toggle-copy';
      const identity = document.createElement('span');
      identity.className = 'case-protocol-identity-row';
      const name = document.createElement('strong');
      name.textContent = displayProtocolLabel(protocol.name, protocol.toothCode);
      identity.append(name);
      const progressBlock = document.createElement('div');
      progressBlock.className = 'case-protocol-progress';
      const progressCopy = document.createElement('div');
      progressCopy.className = 'case-protocol-progress-copy';
      const label = document.createElement('span'); label.textContent = 'Stages complete';
      const value = document.createElement('strong'); value.textContent = `${done} of ${activeStages.length}`;
      progressCopy.append(label, value);
      progressBlock.append(progressCopy);
      toggleCopy.append(identity, progressBlock);
      const toggleAction = document.createElement('span');
      toggleAction.className = 'case-protocol-toggle-action';
      toggleAction.append(document.createTextNode('View'));
      const chevron = document.createElement('span');
      chevron.className = 'case-protocol-chevron';
      chevron.setAttribute('aria-hidden', 'true');
      toggleAction.append(chevron);
      toggle.append(toggleCopy, toggleAction);
      const expandedPanel = document.createElement('div');
      expandedPanel.className = 'case-protocol-expanded';
      expandedPanel.id = `case-protocol-panel-${index}`;
      expandedPanel.setAttribute('aria-labelledby', toggle.id);
      expandedPanel.hidden = true;
      const meta = document.createElement('p');
      meta.className = 'case-protocol-meta';
      meta.textContent = [protocol.treatmentArea, protocolStatus].filter(Boolean).join(' · ');
      const stageList = document.createElement('div'); stageList.className = 'case-stage-list';
      for (const stage of protocol.stages || []) {
        const row = document.createElement('div'); row.className = 'case-stage-row';
        const copy = document.createElement('div'); copy.className = 'case-stage-copy';
        const title = document.createElement('strong'); title.className = 'case-stage-name'; title.textContent = stage.name;
        const status = document.createElement('span'); status.className = 'case-stage-date';
        const completedNames = (stage.completedBy || []).map((person) => person.name);
        status.textContent = stage.status === 'done'
          ? `Completed ${dateLabel(stage.completedOn)}${completedNames.length ? ` · ${completedNames.join(', ')}` : ''}`
          : stage.status === 'cancelled' ? 'Cancelled' : 'Pending';
        copy.append(title, status);
        const marker = document.createElement('span'); marker.className = `case-stage-marker ${stage.status || 'pending'}`;
        marker.setAttribute('role', 'img');
        marker.setAttribute('aria-label', `${stage.name}: ${stage.status}`);
        marker.textContent = stage.status === 'done' ? '✓' : stage.status === 'cancelled' ? '–' : '•';
        row.append(copy, marker); stageList.append(row);
      }
      expandedPanel.append(meta, stageList);
      card.append(toggle, expandedPanel);
      return card;
    });
    caseProtocolTrack.replaceChildren(...cards);
    if (!cards.length) caseProtocolTrack.append(emptyNode('No treatment protocols', 'No treatment protocols have been recorded for this case.'));
  }

  async function openCaseDetail(record) {
    selectedCase = record;
    const request = ++caseDetailRequest;
    appShell.classList.remove('patient-detail-open');
    appShell.classList.add('case-detail-open');
    caseListView.hidden = true;
    caseDetailView.hidden = false;
    root.querySelector('#case-detail-name').textContent = displayCaseTitle(record.title);
    root.querySelector('#case-detail-patient').textContent = record.patientName;
    root.querySelector('#case-detail-id').textContent = record.patientNumber ? `Patient code · ${record.patientNumber}` : '';
    const initialStatus = caseStatus(record.status);
    caseDetailStatus.className = `status-badge case-detail-status ${initialStatus.value}`;
    caseDetailStatus.textContent = initialStatus.label;
    caseOverview.hidden = true;
    caseProtocolSection.hidden = true;
    statePanel(caseDetailState, { status: 'loading', skeleton: true });
    try {
      const payload = await apiRequest(context.user, apiPath(`/v1/doctor/cases/${encodeURIComponent(record.caseId)}`));
      if (request !== caseDetailRequest || selectedCase?.caseId !== record.caseId) return;
      if (!payload.case || !Array.isArray(payload.case.protocols)) throw new Error('The case detail response was incomplete. Try again.');
      renderCaseDetail(payload);
      statePanel(caseDetailState, { status: 'ready' });
      caseOverview.hidden = false;
      caseProtocolSection.hidden = false;
    } catch (error) {
      if (request !== caseDetailRequest) return;
      statePanel(caseDetailState, { status: 'error', message: moduleError(error, 'Case details could not be loaded.'), retry: () => void openCaseDetail(record) });
    }
    root.querySelector('#page-content').scrollTop = 0;
  }

  function resetCaseDetail() {
    ++caseDetailRequest;
    selectedCase = null;
    appShell.classList.remove('case-detail-open');
    caseDetailView.hidden = true;
    caseListView.hidden = false;
    statePanel(caseDetailState, { status: 'ready' });
    root.querySelector('#page-content').scrollTop = 0;
  }
  root.querySelector('#case-detail-back').addEventListener('click', resetCaseDetail);

  const patientsList = root.querySelector('#patients-list');
  const patientsSearch = root.querySelector('#patients-search');
  const patientsCount = root.querySelector('#patients-count');
  const patientListView = root.querySelector('#patient-list-view');
  const patientDetailView = root.querySelector('#patient-detail-view');
  const patientDetailBack = root.querySelector('#patient-detail-back');
  const patientDetailTabs = root.querySelector('#patient-detail-tabs');
  const patientDetailPanel = root.querySelector('#patient-detail-panel');
  const patientHeader = root.querySelector('#patients-title').closest('.page-header');
  const patientsState = document.createElement('div');
  patientsState.className = 'schedule-state';
  patientsState.setAttribute('role', 'status');
  patientsState.setAttribute('aria-live', 'polite');
  patientHeader.after(patientsState);
  const patientsClinicFilters = document.createElement('div');
  patientsClinicFilters.className = 'clinic-filter-chips filter-chips';
  patientsClinicFilters.setAttribute('role', 'group');
  patientsClinicFilters.setAttribute('aria-label', 'Filter patients by clinic');
  patientsState.after(patientsClinicFilters);
  const patientDetailHeader = patientDetailView.querySelector('.patient-detail-header');
  const patientDetailClinic = document.createElement('span');
  patientDetailClinic.className = 'clinic-record-badge';
  patientDetailHeader.after(patientDetailClinic);
  const patientDetailState = document.createElement('div');
  patientDetailState.className = 'schedule-state';
  patientDetailState.setAttribute('role', 'status');
  patientDetailState.setAttribute('aria-live', 'polite');
  patientDetailHeader.after(patientDetailState);
  const patientSections = [
    { id: 'profile', label: 'Patient Profile' },
    { id: 'complaints', label: 'Chief Complaints' },
    { id: 'notes', label: 'Patient Notes' },
    { id: 'timeline', label: 'Clinical Timeline' },
    { id: 'periodontal', label: 'Periodontal Chart' },
    { id: 'treatment', label: 'Treatment Plan' },
    { id: 'imaging', label: 'X-Ray Imaging' },
    { id: 'prescriptions', label: 'Prescriptions' },
    { id: 'followups', label: 'Follow-Ups' },
  ];
  let activePatientSection = 'profile';
  const patientTabs = new Map();

  function renderPatients() {
    statePanel(patientsState, {
      status: patientsStatus,
      message: patientsError || 'No patients are connected to this doctor through assigned cases.',
      retry: () => void loadPatients(true),
    });
    patientsList.removeAttribute('aria-busy');
    patientsList.replaceChildren();
    patientsCount.textContent = patientsStatus === 'loading' && !patients.length
      ? (patientsQuery ? 'Searching…' : 'Loading…')
      : patientsCursor !== null
        ? `${patients.length} shown`
        : `${patients.length} ${patients.length === 1 ? 'patient' : 'patients'}`;
    if (patientsStatus === 'loading' && !patients.length) {
      renderSkeletonList(patientsList, 'patients');
      return;
    }
    if (patientsStatus === 'ready' && !patients.length) {
      patientsList.append(emptyNode(
        patientsQuery ? 'No matching patients' : 'No assigned patients',
        patientsQuery ? 'Try another name or choose a different clinic.' : 'Patients appear here when at least one case is assigned to your linked doctor staff record.',
      ));
      return;
    }
    const cards = patients.map((patient) => {
      const card = document.createElement('article'); card.className = 'patient-card';
      const copy = document.createElement('div'); copy.className = 'patient-info';
      const name = document.createElement('strong'); name.textContent = patient.fullName;
      const date = document.createElement('span'); date.className = 'patient-date'; date.textContent = dateLabel(patient.latestCaseOpenedOn);
      copy.append(name, date);
      const view = document.createElement('button'); view.className = 'view-button'; view.type = 'button'; view.textContent = 'Detail';
      view.setAttribute('aria-label', `Open patient details for ${patient.fullName}`);
      view.addEventListener('click', () => void openPatientDetail(patient));
      card.append(copy, view); return card;
    });
    if (patientsCursor !== null && patientsStatus === 'loading') {
      patientsList.setAttribute('aria-busy', 'true');
      cards.push(skeletonLoadMore('patients'));
    } else if (patientsCursor !== null) {
      const more = document.createElement('button'); more.className = 'schedule-retry'; more.type = 'button';
      more.textContent = 'Load more patients';
      more.addEventListener('click', () => void loadPatients(false));
      cards.push(more);
    }
    patientsList.replaceChildren(...cards);
  }

  async function loadPatients(reset) {
    if (!context.user || !context.linkId) {
      patientsStatus = 'error';
      patientsError = 'No active clinic staff link is available for this doctor profile.';
      renderPatients();
      return;
    }
    const request = ++patientsRequest;
    const cursor = reset ? null : patientsCursor;
    if (reset) { patients = []; patientsCursor = null; }
    patientsStatus = 'loading'; patientsError = ''; renderPatients();
    try {
      const payload = await apiRequest(context.user, apiPath('/v1/doctor/patients', {
        limit: '20',
        ...(patientsQuery ? { q: patientsQuery } : {}),
        ...(cursor ? { cursor } : {}),
      }));
      if (request !== patientsRequest) return;
      if (!Array.isArray(payload.patients) || !(payload.nextCursor === null || typeof payload.nextCursor === 'string')) throw new Error('The Patients response was incomplete. Try again.');
      patients = reset ? payload.patients : [...patients, ...payload.patients];
      patientsCursor = payload.nextCursor; patientsStatus = 'ready'; renderPatients();
    } catch (error) {
      if (request !== patientsRequest) return;
      patientsStatus = 'error'; patientsError = moduleError(error, 'Your patients could not be loaded.'); renderPatients();
    }
  }

  patientsSearch.addEventListener('input', () => {
    patientsQuery = patientsSearch.value.trim();
    ++patientsRequest;
    window.clearTimeout(patientsSearchTimer);
    patientsSearchTimer = window.setTimeout(() => void loadPatients(true), 250);
  });

  function appendListCard(container, titleText, detailText) {
    const item = document.createElement('div'); item.className = 'patient-timeline-item';
    const title = document.createElement('strong'); title.textContent = titleText;
    const detail = document.createElement('span'); detail.textContent = detailText;
    item.append(title, detail); container.append(item);
  }

  function renderPatientSection() {
    const patient = selectedPatient;
    if (!patient) return;
    patientDetailPanel.setAttribute('aria-labelledby', `patient-section-${activePatientSection}`);
    const listCard = (headingText, rows, emptyTitle, emptyDescription, renderRow) => {
      if (!rows?.length) return emptyNode(emptyTitle, emptyDescription);
      const card = document.createElement('article'); card.className = 'patient-detail-card';
      const heading = document.createElement('h2'); heading.textContent = headingText; card.append(heading);
      rows.forEach((row) => renderRow(card, row));
      return card;
    };
    if (activePatientSection === 'profile') {
      const medical = patient.medicalProfile || {};
      const card = document.createElement('article'); card.className = 'patient-detail-card';
      const heading = document.createElement('h2'); heading.textContent = 'Patient profile';
      const facts = document.createElement('div'); facts.className = 'patient-facts';
      const entries = [
        ['Patient number', patient.patientNumber], ['Status', patient.status], ['Date of birth', patient.dateOfBirth ? dateLabel(patient.dateOfBirth) : '—'],
        ['Sex', patient.sex], ['Phone', patient.phone], ['Address', patient.address], ['Registered', dateLabel(patient.registeredOn)],
      ];
      entries.forEach(([label, value]) => {
        const fact = document.createElement('div'); fact.className = 'patient-fact';
        const key = document.createElement('span'); key.textContent = label;
        const val = document.createElement('strong'); val.textContent = value || '—';
        fact.append(key, val); facts.append(fact);
      });
      card.append(heading, facts);
      for (const [label, value] of [['Conditions', medical.conditionsSummary], ['Current medications', medical.currentMedicationsSummary], ['Habits', medical.habitsSummary], ['Medical notes', medical.medicalNotes]]) {
        if (value) appendListCard(card, label, value);
      }
      patientDetailPanel.replaceChildren(card); return;
    }
    if (activePatientSection === 'complaints') {
      patientDetailPanel.replaceChildren(listCard('Cases and chief complaints', patient.cases, 'No assigned cases', 'No cases assigned to your linked doctor staff record.', (card, row) => appendListCard(card, row.title, `${row.status} · Opened ${dateLabel(row.openedOn)}${row.outcomeNote ? ` · ${row.outcomeNote}` : ''}`)));
      return;
    }
    if (activePatientSection === 'notes') {
      patientDetailPanel.replaceChildren(listCard('Patient notes', patient.notes, 'No case notes', 'No active notes are recorded on your assigned cases.', (card, row) => appendListCard(card, `${row.type === 'visit' ? 'Visit note' : 'Patient note'} · ${dateLabel(row.noteDate)}`, row.body)));
      return;
    }
    if (activePatientSection === 'timeline') {
      patientDetailPanel.replaceChildren(listCard('Clinical timeline', patient.timeline, 'No clinical timeline entries', 'Assigned-case clinical activity will appear here when recorded.', (card, row) => appendListCard(card, `${row.title} · ${dateLabel(row.occurredOn)}`, row.detail)));
      return;
    }
    if (activePatientSection === 'periodontal') {
      patientDetailPanel.replaceChildren(listCard('Periodontal chart', patient.periodontalChart, 'No periodontal measurements', 'No periodontal chart entries are recorded for this patient.', (card, row) => appendListCard(card, `Tooth ${row.toothCode} · ${row.siteCode}`, `Recorded ${dateLabel(row.recordedOn)} · Pocket depth ${row.pocketDepthTenthsMm === null ? '—' : `${row.pocketDepthTenthsMm / 10} mm`} · Recession ${row.recessionTenthsMm === null ? '—' : `${row.recessionTenthsMm / 10} mm`} · Bleeding ${row.bleedingOnProbing === null ? '—' : row.bleedingOnProbing ? 'Yes' : 'No'} · Mobility ${row.mobilityGrade || '—'}`)));
      return;
    }
    if (activePatientSection === 'treatment') {
      patientDetailPanel.replaceChildren(listCard('Treatment plans', patient.protocols, 'No treatment plans', 'No treatment protocols have been recorded on your assigned cases.', (card, protocol) => {
        const stages = (protocol.stages || []).map((stage) => `${stage.name}: ${stage.status}${stage.completedBy?.length ? ` · ${stage.completedBy.map((person) => person.name).join(', ')}` : ''}`).join(' / ');
        appendListCard(card, protocol.name, `${protocol.caseTitle || ''}${protocol.toothCode ? ` · Tooth ${protocol.toothCode}` : ''} · ${protocol.status}${stages ? ` · ${stages}` : ''}`);
      }));
      return;
    }
    if (activePatientSection === 'prescriptions') {
      patientDetailPanel.replaceChildren(listCard('Issued prescriptions', patient.prescriptions, 'No issued prescriptions', 'No issued prescriptions are linked to your assigned cases.', (card, row) => appendListCard(card, `${row.medicine_name} · ${dateLabel(row.prescribed_on)}`, [row.dose, row.frequency, row.duration, row.instructions, row.note].filter(Boolean).join(' · '))));
      return;
    }
    if (activePatientSection === 'followups') {
      patientDetailPanel.replaceChildren(listCard('Follow-ups requested by you', patient.followUps, 'No assigned follow-ups', 'No current follow-ups for this patient were requested by your linked staff record.', (card, row) => appendListCard(card, `${dateLabel(row.due_on)}${row.due_time ? ` · ${row.due_time}` : ''} · ${row.status}`, row.reason)));
      return;
    }
    patientDetailPanel.replaceChildren(emptyNode('Images unavailable in mobile view', 'Image files remain in the clinic workspace. The doctor mobile API does not return private storage links or image bytes.'));
  }

  function selectPatientSection(sectionId) {
    activePatientSection = sectionId;
    patientTabs.forEach((tab, id) => {
      const selected = id === sectionId;
      tab.setAttribute('aria-selected', String(selected));
      if (selected) patientDetailTabs.scrollTo({ left: Math.max(0, tab.offsetLeft - 18), behavior: 'smooth' });
    });
    if (selectedPatient) renderPatientSection();
  }

  for (const section of patientSections) {
    const tab = document.createElement('button');
    tab.className = 'patient-detail-tab'; tab.type = 'button'; tab.id = `patient-section-${section.id}`;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-selected', 'false'); tab.setAttribute('aria-controls', 'patient-detail-panel');
    tab.dataset.patientSection = section.id; tab.textContent = section.label;
    tab.addEventListener('click', () => selectPatientSection(section.id));
    patientDetailTabs.append(tab); patientTabs.set(section.id, tab);
  }

  async function openPatientDetail(patient) {
    selectedPatient = patient;
    const request = ++patientDetailRequest;
    appShell.classList.remove('case-detail-open');
    appShell.classList.add('patient-detail-open');
    patientListView.hidden = true; patientDetailView.hidden = false;
    patientDetailClinic.textContent = context.clinicName || 'Clinic';
    patientDetailTabs.hidden = true;
    patientDetailPanel.replaceChildren();
    statePanel(patientDetailState, { status: 'loading', skeleton: true });
    root.querySelector('#page-content').scrollTop = 0;
    try {
      const payload = await apiRequest(context.user, apiPath(`/v1/doctor/patients/${encodeURIComponent(patient.patientId)}`));
      if (request !== patientDetailRequest || selectedPatient?.patientId !== patient.patientId) return;
      if (!payload.patient || !Array.isArray(payload.patient.cases)) throw new Error('The patient detail response was incomplete. Try again.');
      selectedPatient = payload.patient;
      patientDetailTabs.hidden = false;
      patientTabs.get('imaging').hidden = !payload.patient.unavailableSections?.includes('imaging');
      activePatientSection = 'profile';
      selectPatientSection('profile');
      statePanel(patientDetailState, { status: 'ready' });
    } catch (error) {
      if (request !== patientDetailRequest) return;
      statePanel(patientDetailState, { status: 'error', message: moduleError(error, 'Patient details could not be loaded.'), retry: () => void openPatientDetail(patient) });
    }
  }

  function resetPatientDetail() {
    ++patientDetailRequest;
    selectedPatient = null;
    appShell.classList.remove('patient-detail-open');
    patientDetailView.hidden = true;
    patientListView.hidden = false;
    statePanel(patientDetailState, { status: 'ready' });
    patientDetailTabs.scrollLeft = 0;
  }
  patientDetailBack.addEventListener('click', resetPatientDetail);

  const earningsHeader = root.querySelector('#earnings-title').closest('.page-header');
  const earningsClinicFilters = document.createElement('div');
  earningsClinicFilters.className = 'clinic-filter-chips filter-chips';
  earningsClinicFilters.setAttribute('role', 'group');
  earningsClinicFilters.setAttribute('aria-label', 'Filter earnings by clinic');
  earningsHeader.after(earningsClinicFilters);
  const salaryList = root.querySelector('#salary-list');

  function renderClinicFilters() {
    [
      ['cases', casesClinicFilters],
      ['patients', patientsClinicFilters],
      ['earnings', earningsClinicFilters],
    ].forEach(([page, host]) => {
      host.replaceChildren();
      host.hidden = moduleClinics.length === 0;
      moduleClinics.forEach(clinic => {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'filter-chip clinic-filter-chip';
        button.textContent = clinic.clinicName;
        button.setAttribute('aria-pressed', String(activeModulePage === page && context.linkId === clinic.linkId));
        button.addEventListener('click', () => {
          if (activeModulePage !== page || context.linkId === clinic.linkId) return;
          context = { user: moduleUser, linkId: clinic.linkId, clinicName: clinic.clinicName };
          renderClinicFilters();
          if (page === 'cases') {
            resetCaseDetail();
            casesCounts = null;
            casesLocalData = null;
            void loadCases(true);
          } else if (page === 'patients') {
            window.clearTimeout(patientsSearchTimer);
            resetPatientDetail();
            void loadPatients(true);
          } else {
            void loadEarnings();
          }
        });
        host.append(button);
      });
    });
  }

  function renderEarnings(data = null) {
    if (earningsStatus !== 'ready') {
      if (earningsStatus === 'loading') {
        const count = root.querySelector('#salary-count');
        count.setAttribute('aria-busy', 'true');
        const countSkeleton = skeletonBlock('skeleton-inline');
        countSkeleton.style.width = '28px';
        count.replaceChildren(countSkeleton);
        renderSkeletonList(salaryList, 'salary payouts');
      } else if (earningsStatus === 'error') {
        const count = root.querySelector('#salary-count');
        count.removeAttribute('aria-busy');
        count.textContent = '';
        salaryList.removeAttribute('aria-busy');
        salaryList.replaceChildren();
      }
      return;
    }
    root.querySelector('#salary-count').removeAttribute('aria-busy');
    salaryList.removeAttribute('aria-busy');
    const earnings = data || { payoutCount: 0, payouts: [] };
    root.querySelector('#salary-count').textContent = `${earnings.payoutCount} paid ${earnings.payoutCount === 1 ? 'slip' : 'slips'}`;
    if (!earnings.payouts.length) {
      salaryList.replaceChildren(emptyNode('No salary payouts', 'Recorded salary payouts for this clinic link will appear here.'));
      return;
    }
    salaryList.replaceChildren(...earnings.payouts.map((record) => {
      const card = document.createElement('article'); card.className = 'salary-card';
      const copy = document.createElement('div'); copy.className = 'data-card-copy';
      const title = document.createElement('strong'); title.textContent = monthLabel(record.payPeriod);
      const status = document.createElement('span'); status.className = 'status-badge paid'; status.textContent = `Paid · ${paidDateLabel(record.paidOn)}`;
      const payoutType = document.createElement('span'); payoutType.textContent = record.payoutType;
      copy.append(title, status, payoutType);
      const amount = document.createElement('span'); amount.className = 'salary-amount'; amount.textContent = `Rs ${Number(record.amount || 0).toLocaleString('en-IN')}`;
      card.append(copy, amount); return card;
    }));
  }

  async function loadEarnings() {
    if (!context.user || !context.linkId) {
      earningsStatus = 'error'; renderEarnings(); return;
    }
    const request = ++earningsRequest;
    earningsStatus = 'loading'; renderEarnings();
    try {
      const payload = await apiRequest(context.user, apiPath('/v1/doctor/earnings'));
      if (request !== earningsRequest) return;
      if (!payload.earnings || !Array.isArray(payload.earnings.payouts)) throw new Error('The Earnings response was incomplete. Try again.');
      earningsStatus = 'ready'; renderEarnings(payload.earnings);
    } catch {
      if (request !== earningsRequest) return;
      earningsStatus = 'error'; renderEarnings();
    }
  }
  function setClinics(user, clinics) {
    moduleUser = user;
    moduleClinics = Array.isArray(clinics) ? clinics : [];
    renderClinicFilters();
  }

  function activatePage(page) {
    if (!['cases', 'patients', 'earnings'].includes(page)) return;
    appShell.classList.remove('patient-detail-open', 'case-detail-open');
    activeModulePage = page;
    ++casesRequest; ++patientsRequest; ++earningsRequest; ++caseDetailRequest; ++patientDetailRequest;
    context = { user: moduleUser, linkId: null, clinicName: null };
    const clinic = moduleClinics[0] || null;
    if (clinic) context = { user: moduleUser, linkId: clinic.linkId, clinicName: clinic.clinicName };
    selectedCase = null; selectedPatient = null;
    caseDetailView.hidden = true; caseListView.hidden = false;
    patientDetailView.hidden = true; patientListView.hidden = false; patientDetailTabs.hidden = false;
    caseProtocolTrack.replaceChildren(); patientDetailPanel.replaceChildren();
    renderClinicFilters();
    if (page === 'cases') {
      cases = []; casesCursor = null; casesStatus = 'idle'; casesError = '';
      casesStatusFilter = 'in_progress'; casesCounts = null; casesLocalData = null; renderCaseFilters();
    }
    if (!moduleUser || !clinic) {
      const message = 'No active clinic staff link is available for this doctor profile.';
      if (page === 'cases') { casesStatus = 'error'; casesError = message; renderCases(); }
      if (page === 'patients') { patientsStatus = 'error'; patientsError = message; renderPatients(); }
      if (page === 'earnings') { earningsStatus = 'error'; renderEarnings(); }
      return;
    }
    if (page === 'cases') {
      void loadCases(true);
    } else if (page === 'patients') {
      window.clearTimeout(patientsSearchTimer);
      patientsQuery = '';
      patientsSearch.value = '';
      patients = []; patientsCursor = null; patientsStatus = 'idle'; patientsError = '';
      void loadPatients(true);
    } else {
      earningsStatus = 'idle';
      void loadEarnings();
    }
  }

  async function refreshPage(page) {
    if (page !== activeModulePage) return;
    if (page === 'cases') {
      casesLocalData = null;
      await loadCases(true);
    } else if (page === 'patients') {
      window.clearTimeout(patientsSearchTimer);
      await loadPatients(true);
    } else if (page === 'earnings') {
      await loadEarnings();
    }
  }

  function clear() {
    appShell.classList.remove('patient-detail-open', 'case-detail-open');
    context = { user: null, linkId: null, clinicName: null };
    moduleUser = null; moduleClinics = []; activeModulePage = null;
    ++casesRequest; ++patientsRequest; ++earningsRequest; ++caseDetailRequest; ++patientDetailRequest;
    cases = []; casesCursor = null; casesStatus = 'idle'; casesError = '';
    casesStatusFilter = 'in_progress'; casesCounts = null; casesLocalData = null;
    patients = []; patientsCursor = null; patientsStatus = 'idle'; patientsError = '';
    patientsQuery = '';
    window.clearTimeout(patientsSearchTimer);
    patientsSearch.value = '';
    earningsStatus = 'idle';
    selectedCase = null; selectedPatient = null;
    caseDetailView.hidden = true; caseListView.hidden = false;
    patientDetailView.hidden = true; patientListView.hidden = false; patientDetailTabs.hidden = false;
    caseProtocolTrack.replaceChildren(); patientDetailPanel.replaceChildren();
    statePanel(caseDetailState, { status: 'ready' });
    statePanel(patientDetailState, { status: 'ready' });
    salaryList.replaceChildren();
    salaryList.removeAttribute('aria-busy');
    root.querySelector('#salary-count').textContent = '';
    root.querySelector('#salary-count').removeAttribute('aria-busy');
    renderClinicFilters();
    renderCases(); renderPatients(); renderEarnings();
  }

  renderClinicFilters();
  renderCases();
  renderPatients();
  renderEarnings();
  return { setClinics, activatePage, refreshPage, clear, resetCaseDetail, resetPatientDetail };
}
