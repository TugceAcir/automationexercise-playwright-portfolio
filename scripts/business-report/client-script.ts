export const REPORT_SCRIPT = `
    const search = document.getElementById('search');
    const statusFilter = document.getElementById('status-filter');
    const moduleFilter = document.getElementById('module-filter');
    const browserFilter = document.getElementById('browser-filter');
    const evidenceRun = document.getElementById('evidence-run');
    const evidenceOutcomes = document.getElementById('evidence-outcomes');
    const caseTable = document.getElementById('case-table');
    const cards = [...document.querySelectorAll('.case-card')];
    // A card is one browser execution, or one scenario that passed first time in several browsers.
    const browsersOf = card => (card.dataset.browser || '').split(' ').filter(Boolean);
    const executionsOf = card => browserFilter.value ? 1 : Number(card.dataset.executions || 1);
    const sumExecutions = list => list.reduce((total, card) => total + executionsOf(card), 0);
    const reportRunTime = Date.parse(document.querySelector('#overview time')?.dateTime ?? '');
    const reportDate = new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium' });
    let latestCards = [];
    let latestTimestamp = 0;
    const resultCount = document.getElementById('result-count');
    const caseControls = document.getElementById('case-controls');
    const copySources = new WeakMap();
    const evidenceTitle = document.getElementById('evidence-title');
    const clipboardStatus = document.getElementById('clipboard-status');
    const siteHeader = document.querySelector('.site-header');
    const technicalNavigation = document.querySelector('.report-nav');
    const navigation = [...technicalNavigation.querySelectorAll('a')];
    const technicalSections = navigation.map(link => document.getElementById(link.hash.slice(1)));
    const tabs = [...document.querySelectorAll('[data-report-tab]')];
    const reportActions = [...document.querySelectorAll('[data-report-actions]')];
    const skipLink = document.querySelector('.skip-link');
    const pageSize = 15;
    let limit = pageSize;
    let activeReport = 'business';
    let requestedPrint;
    let printState;
    let navigationFrame;

    const csv = document.querySelector('[data-csv]');
    const csvSource = document.getElementById('csv-source')?.textContent.trim();
    if (csv && csvSource) {
      csv.href = 'data:text/csv;charset=utf-8;base64,' + csvSource;
    }

    function targetText(id) {
      return document.getElementById(id)?.textContent ?? '';
    }

    function joinGherkin(chunks) {
      return [...new Set(chunks.filter(Boolean))].join('\\n\\n');
    }

    const evidenceByScenario = new Map();
    for (const card of cards) {
      const id = card.dataset.scenarioId;
      if (!evidenceByScenario.has(id)) evidenceByScenario.set(id, []);
      evidenceByScenario.get(id).push(card);
    }

    const review = document.getElementById('business-review-cases');
    const reviewTitle = document.getElementById('business-followup-title');
    const reviewCount = document.getElementById('business-review-count');
    const reviewFilters = document.getElementById('business-review-filters');
    const reviewEmpty = document.getElementById('business-review-empty');
    const reviewSearch = document.getElementById('business-review-search');
    const reviewStatus = document.getElementById('business-review-status');
    const reviewReset = document.getElementById('business-review-reset');
    const defaultReviewCount = reviewCount.textContent;
    const affected = new Map();
    const reviewStatuses = new Set();
    const reviewLabels = { Failed: 'Failed', Flaky: 'Passed on retry', Skipped: 'Skipped' };
    for (const card of cards) {
      const { status } = card.dataset;
      if (!Object.hasOwn(reviewLabels, status)) continue;
      reviewStatuses.add(status);
      const [id, , browser] = card.querySelector('.case-meta').textContent.split(' · ');
      const entry = affected.get(id) ?? { title: card.querySelector('.case-title').textContent, statuses: new Map(), cases: [] };
      const browsers = entry.statuses.get(status) ?? new Set();
      browsers.add(browser);
      entry.statuses.set(status, browsers);
      entry.cases.push(card);
      affected.set(id, entry);
    }
    if (affected.size === 0) {
      if (reviewFilters) reviewFilters.hidden = true;
      if (reviewEmpty) reviewEmpty.hidden = false;
    } else {
      for (const [status, label] of Object.entries(reviewLabels)) {
        if (reviewStatuses.has(status)) reviewStatus.add(new Option(label, status));
      }
      for (const [id, entry] of affected) {
        const row = document.createElement('li');
        row.dataset.reviewSearch = (id + ' ' + entry.title).toLowerCase();
        const disclosure = document.createElement('details');
        const summary = document.createElement('summary');
        const summaryText = document.createElement('span');
        const name = document.createElement('strong');
        name.className = 'review-name';
        const code = document.createElement('code');
        code.textContent = id;
        name.append(code, entry.title);
        summaryText.append(name);
        for (const [status, browsers] of entry.statuses) {
          const detail = document.createElement('span');
          detail.className = 'review-status';
          detail.dataset.status = status;
          detail.textContent = reviewLabels[status] + ' · ' + [...browsers].join(', ');
          summaryText.append(detail);
        }
        summary.append(summaryText);
        const body = document.createElement('div');
        body.className = 'review-detail';
        const gherkin = document.createElement('pre');
        gherkin.className = 'gherkin-code';
        gherkin.textContent = targetText(entry.cases[0].dataset.gherkinTarget);
        body.append(gherkin);
        const executions = document.createElement('ul');
        executions.className = 'review-executions';
        for (const card of entry.cases) {
          const [, , browser, duration] = card.querySelector('.case-meta').textContent.split(' · ');
          const detail = document.createElement('li');
          detail.dataset.status = card.dataset.status;
          const note = document.createElement('strong');
          note.textContent = [browser, reviewLabels[card.dataset.status], duration].join(' · ');
          detail.append(note);
          const error = card.querySelector('.case-error');
          if (error) {
            const reason = document.createElement('p');
            reason.textContent = error.textContent;
            detail.append(reason);
          }
          executions.append(detail);
        }
        body.append(executions);
        disclosure.append(summary, body);
        row.append(disclosure);
        review.append(row);
      }
    }

    function filterReview() {
      if (!affected.size) return;
      const status = reviewStatus.value;
      const query = reviewSearch.value.trim().toLowerCase();
      const terms = query.split(/\\s+/u).map(term => term.replace(/^@/u, '')).filter(Boolean);
      let cases = 0;
      let executions = 0;
      for (const row of review.children) {
        const details = [...row.querySelectorAll('.review-executions [data-status]')];
        const matchesSearch = terms.every(term => row.dataset.reviewSearch.includes(term));
        const matching = matchesSearch ? details.filter(item => !status || item.dataset.status === status) : [];
        row.hidden = matching.length === 0;
        if (!row.hidden) cases += 1;
        executions += matching.length;
        if (row.hidden) row.querySelector('details').open = false;
        for (const item of row.querySelectorAll('[data-status]')) item.hidden = Boolean(status && item.dataset.status !== status);
      }
      const filtering = Boolean(status || query);
      reviewReset.hidden = !filtering;
      if (!filtering) {
        reviewCount.textContent = defaultReviewCount;
      } else if (!cases) {
        reviewCount.textContent = 'No cases match the filters.';
      } else {
        const label = status ? reviewLabels[status] + ' · ' : '';
        reviewCount.textContent = label + executions + (executions === 1 ? ' execution' : ' executions') + ' across ' + cases + (cases === 1 ? ' case' : ' cases');
      }
    }

    reviewSearch.addEventListener('input', filterReview);
    reviewStatus.addEventListener('change', filterReview);
    reviewReset.addEventListener('click', () => {
      reviewSearch.value = '';
      reviewStatus.value = '';
      filterReview();
      reviewSearch.focus({preventScroll: true});
    });

    function activeEvidence() {
      return evidenceRun.value === 'latest' ? latestCards : cards;
    }

    function matchingCases() {
      const query = search.value.trim().toLowerCase();
      return activeEvidence().filter(card =>
        (!query || card.dataset.search.includes(query))
        && (!statusFilter.value || card.dataset.status === statusFilter.value)
        && (!moduleFilter.value || card.dataset.module === moduleFilter.value)
        && (!browserFilter.value || browsersOf(card).includes(browserFilter.value))
      );
    }

    function applyFilters() {
      const matching = matchingCases();
      const visible = new Set(matching.slice(0, limit));
      for (const card of [...cards, ...latestCards]) card.hidden = !visible.has(card);
      caseControls.hidden = matching.length <= limit;
      const executions = sumExecutions(matching);
      resultCount.textContent = matching.length
        ? 'Showing ' + visible.size + ' of ' + matching.length + (matching.length === 1 ? ' result' : ' results')
          + ' · ' + executions + (executions === 1 ? ' execution' : ' executions')
        : 'No test cases match the current filters.';
    }

    function refreshFilters() {
      limit = pageSize;
      applyFilters();
    }

    function resetFilters() {
      search.value = '';
      statusFilter.value = '';
      moduleFilter.value = '';
      browserFilter.value = '';
      refreshFilters();
    }

    function exceptionCount(amount, label, data) {
      if (!amount) return document.createTextNode('0');
      const link = document.createElement('a');
      link.href = '#evidence';
      link.className = 'count-link';
      link.textContent = amount;
      link.setAttribute('aria-label', 'See ' + amount + ' ' + label + (amount === 1 ? ' execution' : ' executions'));
      Object.assign(link.dataset, data);
      return link;
    }

    function renderEvidenceOutcomes() {
      const selected = activeEvidence();
      const rows = Object.entries(reviewLabels).map(([status, label]) => {
        const row = document.createElement('li');
        const amount = sumExecutions(selected.filter(card => card.dataset.status === status));
        row.append(label + ' ', exceptionCount(amount, label.toLowerCase(), { evidenceStatus: status }));
        return row;
      });
      evidenceOutcomes.replaceChildren(...rows);
    }

    const browserTotals = { Passed: 0, Flaky: 0, Failed: 0, Skipped: 0 };
    for (const card of cards) {
      if (Object.hasOwn(browserTotals, card.dataset.status)) browserTotals[card.dataset.status] += Number(card.dataset.executions || 1);
    }
    const browserBody = document.querySelector('#browser-table tbody');
    if (browserBody && browserBody.rows.length > 0) {
      const browserTotal = browserBody.insertRow();
      browserTotal.className = 'browser-total';
      const allBrowserHeading = document.createElement('th');
      allBrowserHeading.scope = 'row';
      const allBrowsers = document.createElement('button');
      allBrowsers.type = 'button';
      allBrowsers.className = 'text-button';
      allBrowsers.dataset.setBrowser = '';
      allBrowsers.textContent = 'All';
      allBrowserHeading.append(allBrowsers);
      browserTotal.append(allBrowserHeading);
      for (const amount of Object.values(browserTotals)) {
        const cell = browserTotal.insertCell();
        cell.className = 'num';
        cell.textContent = amount;
      }
    }

    function updateEvidenceChoices() {
      const selected = activeEvidence();
      const browserLabels = { chromium: 'Chromium', firefox: 'Firefox', webkit: 'WebKit' };
      const areas = [...new Set(selected.map(card => card.dataset.module))].sort();
      const browsers = [...new Set(selected.flatMap(browsersOf))].sort();
      moduleFilter.replaceChildren(new Option('All areas', ''), ...areas.map(value => new Option(value, value)));
      browserFilter.replaceChildren(new Option('All browsers', ''), ...browsers.map(value => new Option(browserLabels[value] ?? value, value)));
      renderEvidenceOutcomes();
    }

    evidenceRun.addEventListener('change', () => {
      updateEvidenceChoices();
      resetFilters();
    });

    function createLatestCase(source, index, page) {
      const status = source.dataset.status;
      if (!['Passed', 'Flaky', 'Failed', 'Skipped'].includes(status)) return null;

      if (source.tagName === 'DETAILS') {
        const clone = document.importNode(source, true);
        clone.hidden = true;
        clone.open = false;
        const gherkinEl = clone.querySelector('pre[id^="gherkin-"]');
        const gherkinId = 'latest-case-gherkin-' + index;
        if (gherkinEl) gherkinEl.id = gherkinId;
        clone.dataset.gherkinTarget = gherkinId;
        const command = document.createElement('pre');
        command.hidden = true;
        command.id = 'latest-case-command-' + index;
        const sourceCommandId = source.dataset.commandTarget;
        command.textContent = (sourceCommandId ? page.getElementById(sourceCommandId)?.textContent : '') ?? '';
        clone.dataset.commandTarget = command.id;
        clone.append(command);
        return clone;
      }

      const meta = source.querySelector('.case-meta');
      const title = source.querySelector('.case-header h2');
      const gherkin = source.querySelector('pre[id^="gherkin-"]');
      if (!meta || !title || !gherkin) return null;

      const card = document.createElement('details');
      card.className = 'case-card status-' + status.toLowerCase();
      card.hidden = true;
      const [id, feature] = meta.textContent.split(' | ');
      Object.assign(card.dataset, {
        status, scenarioId: id, module: source.dataset.module ?? feature, browser: source.dataset.browser,
        search: source.dataset.search ?? title.textContent.toLowerCase(), commandTarget: 'latest-case-command-' + index,
      });

      const header = document.createElement('summary');
      const heading = document.createElement('div');
      const metadata = document.createElement('div');
      metadata.className = 'case-meta';
      metadata.textContent = meta.textContent.replaceAll(' | ', ' · ');
      const name = document.createElement('strong');
      const titlePath = title.textContent.split(' > ');
      const nameText = titlePath.pop().trim();
      name.className = 'case-title';
      name.textContent = nameText.charAt(0).toUpperCase() + nameText.slice(1);
      heading.append(metadata, name);
      const badge = document.createElement('span');
      badge.className = 'status';
      badge.dataset.status = status;
      badge.textContent = status;
      const causeText = source.querySelector('.cause')?.textContent;
      if (causeText) {
        const cause = document.createElement('span');
        cause.className = 'cause';
        cause.textContent = causeText;
        badge.append(cause);
      }
      header.append(heading, badge);

      const detail = document.createElement('div');
      detail.className = 'case-detail';
      if (titlePath.length) {
        const breadcrumb = document.createElement('div');
        breadcrumb.className = 'subtle';
        breadcrumb.textContent = titlePath.join(' > ');
        detail.append(breadcrumb);
      }
      const tags = document.createElement('div');
      tags.className = 'subtle';
      tags.textContent = source.querySelector('.case-header .subtle')?.textContent ?? '';
      const steps = document.createElement('pre');
      steps.className = 'gherkin-code';
      steps.textContent = gherkin.textContent;
      detail.append(tags, steps);
      const errorText = [...source.querySelectorAll(':scope > pre')].find(item => !item.id)?.textContent;
      if (errorText) {
        const error = document.createElement('pre');
        error.className = 'case-error';
        error.textContent = errorText;
        detail.append(error);
      }
      const command = document.createElement('pre');
      command.hidden = true;
      command.id = card.dataset.commandTarget;
      command.textContent = source.querySelector('pre[id^="command-"]')?.textContent ?? '';
      card.append(header, detail, command);
      return card;
    }

    async function refreshLatestEvidence() {
      if (!['127.0.0.1', 'localhost'].includes(location.hostname)) return;
      try {
        const response = await fetch('/project-report/', { cache: 'no-store' });
        if (!response.ok) return;
        const page = new DOMParser().parseFromString(await response.text(), 'text/html');
        const isoTime = page.querySelector('#overview time')?.getAttribute('datetime');
        const generated = isoTime ?? page.getElementById('copy-summary')?.textContent.match(/^Generated:\\s*(.+)$/mu)?.[1];
        const timestamp = Date.parse(generated ?? '');
        if (!Number.isFinite(timestamp) || timestamp <= reportRunTime || timestamp <= latestTimestamp) return;

        const found = [...page.querySelectorAll('.case-card')];
        const order = ['Failed', 'Flaky', 'Skipped', 'Passed'];
        const incoming = found.map((source, index) => createLatestCase(source, index, page)).filter(Boolean)
          .sort((first, second) => order.indexOf(first.dataset.status) - order.indexOf(second.dataset.status));
        if (incoming.length === 0 || incoming.length !== found.length) return;
        latestCards.forEach(card => card.remove());
        latestCards = incoming;
        caseTable.append(...incoming);
        latestTimestamp = timestamp;
        const option = evidenceRun.querySelector('[value="latest"]') ?? new Option('', 'latest');
        option.textContent = reportDate.format(timestamp) + ' · Latest UI run';
        if (!option.parentNode) evidenceRun.add(option);
        document.getElementById('evidence-run-field').hidden = false;
        if (evidenceRun.value === 'latest') {
          updateEvidenceChoices();
          resetFilters();
        }
      } catch {
        // The standalone snapshot remains usable when the project report is unavailable.
      }
    }

    for (const [selector, firstStatusColumn, dataKey] of [
      ['#module-table tbody tr', 3, 'setModule'], ['#browser-table tbody tr', 2, 'setBrowser'],
    ]) {
      for (const row of document.querySelectorAll(selector)) {
        const button = row.querySelector('[data-' + (dataKey === 'setModule' ? 'set-module' : 'set-browser') + ']');
        if (!button) continue;
        const value = button.dataset[dataKey];
        for (const [offset, status] of ['Flaky', 'Failed', 'Skipped'].entries()) {
          const cell = row.cells[firstStatusColumn + offset];
          if (!cell) continue;
          const amount = Number(cell.textContent);
          if (amount) cell.replaceChildren(exceptionCount(amount, reviewLabels[status].toLowerCase(), { setStatus: status, [dataKey]: value }));
        }
      }
    }

    function measureNavigation() {
      const sticky = getComputedStyle(siteHeader).position === 'sticky';
      document.documentElement.style.setProperty('--header-offset', (sticky ? siteHeader.offsetHeight : 0) + 'px');
      document.documentElement.style.setProperty('--technical-nav-height', technicalNavigation.offsetHeight + 'px');
    }

    function markSection(hash) {
      for (const link of navigation) {
        if (link.hash === hash) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
    }

    function markVisibleSection() {
      navigationFrame = undefined;
      if (activeReport !== 'technical') return;
      const boundary = technicalNavigation.getBoundingClientRect().bottom + 15;
      const atPageEnd = document.documentElement.scrollHeight - window.innerHeight - window.scrollY <= 2;
      const section = atPageEnd ? technicalSections.at(-1) : technicalSections.findLast(item => item.getBoundingClientRect().top <= boundary);
      markSection('#' + (section ?? technicalSections[0]).id);
    }

    function queueVisibleSection() {
      if (activeReport === 'technical' && navigationFrame === undefined) {
        navigationFrame = requestAnimationFrame(markVisibleSection);
      }
    }

    function activateReport(report) {
      activeReport = report;
      for (const tab of tabs) {
        const active = tab.dataset.reportTab === report;
        tab.setAttribute('aria-selected', active);
        tab.tabIndex = active ? 0 : -1;
        document.getElementById(tab.getAttribute('aria-controls')).hidden = !active;
      }
      for (const group of reportActions) group.hidden = group.dataset.reportActions !== report;
      skipLink.href = '#' + report + '-report';
      document.title = (report === 'business' ? 'Business Report' : 'Technical Report') + ' · Automation Exercise';
      measureNavigation();
    }

    function updateNavigation() {
      const section = { '#technical-report': '#overview', '#commands': '#run-tests', '#accessibility': '#coverage' }[location.hash] ?? location.hash;
      const technical = navigation.some(link => link.hash === section);
      activateReport(technical ? 'technical' : 'business');
      markSection(section);
    }

    function selectReport(tab) {
      activateReport(tab.dataset.reportTab);
      location.hash = tab.getAttribute('aria-controls');
      window.scrollTo(0, 0);
    }

    tabs.forEach((tab, index) => {
      tab.addEventListener('click', () => selectReport(tab));
      tab.addEventListener('keydown', event => {
        const destination = {
          ArrowLeft: (index - 1 + tabs.length) % tabs.length,
          ArrowRight: (index + 1) % tabs.length,
          Home: 0,
          End: tabs.length - 1,
        }[event.key];
        if (destination === undefined) return;
        event.preventDefault();
        selectReport(tabs[destination]);
        tabs[destination].focus();
      });
    });

    document.querySelector('.business-bottom a')?.addEventListener('click', event => {
      event.preventDefault();
      selectReport(tabs[1]);
      tabs[1].focus({preventScroll: true});
    });

    search.addEventListener('input', refreshFilters);
    for (const filter of [statusFilter, moduleFilter, browserFilter]) filter.addEventListener('change', refreshFilters);
    document.getElementById('reset-results').addEventListener('click', resetFilters);
    document.getElementById('load-more').addEventListener('click', () => {
      limit += pageSize;
      applyFilters();
    });
    window.addEventListener('hashchange', updateNavigation);
    window.addEventListener('scroll', queueVisibleSection, {passive: true});
    const navigationResize = new ResizeObserver(() => {
      measureNavigation();
      queueVisibleSection();
    });
    navigationResize.observe(siteHeader);
    navigationResize.observe(technicalNavigation);
    updateNavigation();
    if (location.hash && activeReport === 'technical') {
      requestAnimationFrame(() => document.getElementById(location.hash.slice(1))?.scrollIntoView());
    }
    updateEvidenceChoices();
    applyFilters();
    void refreshLatestEvidence();

    function openEvidence(control) {
      if (evidenceRun.value !== 'snapshot') {
        evidenceRun.value = 'snapshot';
        updateEvidenceChoices();
      }
      resetFilters();
      if (control.dataset.setStatus) statusFilter.value = control.dataset.setStatus;
      if (control.dataset.setModule) moduleFilter.value = control.dataset.setModule;
      if (control.dataset.setBrowser) browserFilter.value = control.dataset.setBrowser;
      refreshFilters();
      activateReport('technical');
      location.hash = 'evidence';
      evidenceTitle.focus({preventScroll: true});
      document.getElementById('evidence').scrollIntoView();
    }

    async function copyText(text) {
      try {
        await navigator.clipboard.writeText(text);
      } catch {
        const previous = document.activeElement;
        const fallback = document.createElement('textarea');
        fallback.className = 'sr-only';
        fallback.value = text;
        fallback.readOnly = true;
        document.body.append(fallback);
        fallback.select();
        let copied = false;
        try {
          copied = document.execCommand('copy');
        } finally {
          fallback.remove();
          previous?.focus({preventScroll: true});
        }
        if (!copied) throw new Error('Clipboard unavailable');
      }
    }

    const copyTimers = new WeakMap();
    const copyToast = document.getElementById('copy-toast');
    let toastTimer;
    document.addEventListener('click', async event => {
      const reviewLink = event.target.closest('[data-review-status]');
      if (reviewLink) {
        event.preventDefault();
        reviewSearch.value = '';
        reviewStatus.value = reviewLink.dataset.reviewStatus;
        filterReview();
        reviewTitle.focus({preventScroll: true});
        document.getElementById('business-review').scrollIntoView();
      }

      const evidenceCount = event.target.closest('[data-evidence-status]');
      if (evidenceCount) {
        event.preventDefault();
        resetFilters();
        statusFilter.value = evidenceCount.dataset.evidenceStatus;
        refreshFilters();
        search.focus({preventScroll: true});
      }

      const filter = event.target.closest('[data-set-status], [data-set-module], [data-set-browser]');
      if (filter) {
        if (filter.tagName === 'A') event.preventDefault();
        openEvidence(filter);
      }

      const copy = event.target.closest('button[data-copy-target], button[data-copy-dynamic]');
      if (!copy) return;
      const value = copySources.get(copy)?.() ?? targetText(copy.dataset.copyTarget);
      if (!value) return;
      clearTimeout(copyTimers.get(copy));
      try {
        await copyText(value);
        copy.dataset.copyState = 'copied';
        copyToast.textContent = 'Copied to clipboard';
      } catch {
        copy.dataset.copyState = 'error';
        copyToast.textContent = 'Clipboard unavailable';
      }
      clipboardStatus.textContent = copy.textContent.trim() + ' · ' + copyToast.textContent;
      copyToast.hidden = false;
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => { copyToast.hidden = true; }, 1600);
      copyTimers.set(copy, setTimeout(() => {
        delete copy.dataset.copyState;
        copyTimers.delete(copy);
      }, 1600));
    });

    const trendInterpretation = document.querySelector('#trend-interpretation .status-chart');
    if (trendInterpretation) {
      document.getElementById('print-trend-body').append(trendInterpretation.cloneNode(true));
    }

    document.querySelectorAll('[data-print]').forEach(button => {
      button.addEventListener('click', () => {
        requestedPrint = button.dataset.print;
        window.print();
      });
    });

    window.addEventListener('beforeprint', () => {
      if (printState) return;
      const mode = requestedPrint ?? activeReport;
      printState = {open: new Map(), commands: []};
      document.body.dataset.printMode = mode;
      if (mode === 'business') return;

      const filtered = mode === 'evidence';
      const included = filtered ? new Set(matchingCases()) : new Set(cards);
      for (const item of document.querySelectorAll('.slow-panel')) {
        printState.open.set(item, item.open);
        item.open = true;
      }
      for (const card of [...cards, ...latestCards]) {
        card.hidden = !included.has(card);
        if (card.hidden) continue;
        printState.open.set(card, card.open);
        card.open = filtered || card.dataset.status !== 'Passed';
        if (!card.open) continue;
        const command = document.createElement('p');
        command.className = 'print-only print-run-command';
        command.textContent = targetText(card.dataset.commandTarget);
        card.querySelector('.case-detail').append(command);
        printState.commands.push(command);
      }
      const printedExecutions = sumExecutions([...included]);
      resultCount.textContent = printedExecutions + (printedExecutions === 1 ? ' execution' : ' executions');
      const generated = filtered && evidenceRun.value === 'latest' ? latestTimestamp : reportRunTime;
      const dateLabel = Number.isFinite(generated) ? reportDate.format(generated) : 'Current run';
      document.querySelector('.print-evidence-scope').textContent = dateLabel + (filtered
        ? ' · Scenario detail for the current selection.'
        : ' · All executions are listed. Failures, retries and skips include scenario detail.');
    });

    window.addEventListener('afterprint', () => {
      if (!printState) return;
      for (const [item, wasOpen] of printState.open) item.open = wasOpen;
      for (const item of printState.commands) item.remove();
      printState = undefined;
      requestedPrint = undefined;
      delete document.body.dataset.printMode;
      applyFilters();
    });
`;

export const RUNNER_SCRIPT = `
    (() => {
      const state = document.getElementById('runner-state');
      const help = document.getElementById('runner-help');
      const workspace = document.getElementById('runner-workspace');
      const groupTabs = document.getElementById('runner-groups');
      const groupButtons = [...groupTabs.querySelectorAll('[data-runner-group]')];
      const search = document.getElementById('runner-search');
      const list = document.getElementById('runner-scenarios');
      const empty = document.getElementById('runner-no-matches');
      const moreCases = document.getElementById('runner-more');
      const caseCount = document.getElementById('runner-case-count');
      const caseTemplate = document.getElementById('runner-case-template');
      const selectVisible = document.getElementById('runner-select-visible');
      const clear = document.getElementById('runner-clear');
      const selectedLabel = document.getElementById('runner-selected');
      const selectedButton = document.getElementById('runner-run-selected');
      const fullButton = document.getElementById('runner-run-full');
      const copySelected = document.getElementById('runner-copy-selected');
      const copyFull = document.getElementById('runner-copy-full');
      const fullTitle = document.getElementById('runner-full-title');
      const scope = document.getElementById('runner-scope');
      const note = document.getElementById('runner-note');
      const feedback = document.getElementById('runner-feedback');
      const output = document.getElementById('runner-output');
      const log = document.getElementById('runner-log');
      const reportLinks = document.getElementById('runner-reports');
      const supplemental = JSON.parse(targetText('supplemental-gherkin') || '{}');
      const casePage = 8;

      const groupInfo = {
        ui: { label: 'UI tests', title: 'Full UI regression', note: 'Tests run across configured browsers and update the project’s local business report.' },
        accessibility: { label: 'Accessibility', title: 'Full accessibility suite', note: 'Runs the Chromium accessibility baseline and produces its own accessibility report.' },
        api: { label: 'API contract', title: 'Full API suite', note: 'The full suite includes read-only checks and account lifecycle tests that create and delete generated demo accounts.' },
      };
      const picked = new Map();
      let groups = [];
      let activeGroup = 'ui';
      let selected = new Set();
      let scenarios = [];
      let rows = [];
      let caseLimit = casePage;
      let currentRun;
      let pending = false;
      let available = false;
      let timer;
      let shownReports = '';
      let observedUiRun;

      function text(element, value) {
        if (element.textContent !== value) element.textContent = value;
      }

      function message(value) {
        text(feedback, value);
        feedback.hidden = !value;
      }

      function renderControls() {
        const busy = pending || currentRun?.status === 'running';
        const group = groups.find(item => item.id === activeGroup);
        const groupHasCases = (group?.scenarios.length ?? 0) > 0;
        const nextCount = scenarios.reduce((total, scenario) => total + (selected.has(scenario.id) ? scenario.executions : 0), 0);
        text(selectedLabel, selected.size
          ? selected.size + (selected.size === 1 ? ' scenario' : ' scenarios') + ' selected · ' + nextCount + (nextCount === 1 ? ' execution' : ' executions')
          : '0 scenarios selected');
        selectedButton.disabled = !available || busy || selected.size === 0;
        fullButton.disabled = !available || busy || !groupHasCases;
        copySelected.disabled = !rows.some(row => selected.has(row.id) && row.gherkin);
        copyFull.disabled = !rows.some(row => row.gherkin);
        selectVisible.disabled = !rows.some(row => !row.element.hidden && !row.checkbox.checked);
        clear.disabled = selected.size === 0;
      }

      function filterRows() {
        const query = search.value.toLowerCase().trim();
        const matching = rows.filter(row => row.search.includes(query));
        const visible = new Set(matching.slice(0, caseLimit));
        for (const row of rows) row.element.hidden = !visible.has(row);
        empty.hidden = matching.length > 0;
        moreCases.hidden = matching.length <= caseLimit;
        text(caseCount, matching.length ? 'Showing ' + visible.size + ' of ' + matching.length + ' cases' : '');
        renderControls();
      }

      function select(row, checked) {
        row.checkbox.checked = checked;
        if (checked) selected.add(row.id);
        else selected.delete(row.id);
      }

      function caseGherkin(scenario, evidence) {
        if (evidence.length) return targetText(evidence[0].dataset.gherkinTarget);
        const template = supplemental[scenario.id];
        if (!template) return '';
        const [feature, ...steps] = template;
        return ['Feature: ' + feature, '', 'Scenario: ' + scenario.title, ...steps.map(step => '  ' + step)].join('\\n');
      }

      function caseCommand(scenario) {
        const grep = " --grep '(?:^|\\\\s)@" + scenario.id + "(?=\\\\s|$)'";
        if (activeGroup === 'accessibility') return 'npm run test:a11y --' + grep;
        if (activeGroup === 'api') return 'npm --prefix api-contract run ' + (scenario.suite === 'lifecycle' ? 'test:lifecycle' : 'test:api') + ' --' + grep;
        return 'npx playwright test' + grep;
      }

      function caseCsv(scenario, evidence, command, gherkin) {
        if (evidence.length) return evidence.map(card => targetText(card.dataset.csvTarget)).join('\\n');
        const feature = supplemental[scenario.id]?.[0] ?? groupInfo[activeGroup].label;
        const browser = activeGroup === 'accessibility' ? 'Chromium' : '';
        return [feature, scenario.title, browser, '', '', '', '@' + scenario.id, command, gherkin]
          .map(value => '"' + value.replaceAll('"', '""') + '"').join(',');
      }

      function scenarioRow(scenario) {
        const fragment = caseTemplate.content.cloneNode(true);
        const element = fragment.firstElementChild;
        const checkbox = element.querySelector('input');
        const evidence = evidenceByScenario.get(scenario.id) ?? [];
        const gherkin = caseGherkin(scenario, evidence);
        const command = caseCommand(scenario);
        const browserCommands = evidence.map(card => targetText(card.dataset.commandTarget)).filter(Boolean);
        const context = scenario.suite ? (scenario.suite === 'lifecycle' ? 'Account lifecycle' : 'Read-only')
          : (activeGroup === 'accessibility' ? 'Chromium check' : scenario.executions + ' browser executions');
        checkbox.checked = selected.has(scenario.id);
        element.querySelector('[data-selection-label]').textContent = 'Select ' + scenario.id + ' ' + scenario.title;
        element.querySelector('[data-runner-id]').textContent = scenario.id;
        element.querySelector('[data-runner-context]').textContent = context;
        element.querySelector('[data-runner-title]').textContent = scenario.title.charAt(0).toUpperCase() + scenario.title.slice(1);
        element.querySelector('[data-runner-gherkin]').textContent = gherkin || 'Gherkin is not recorded for this scenario.';
        const copyValues = {gherkin, command, csv: caseCsv(scenario, evidence, command, gherkin), browsers: browserCommands.join('\\n')};
        for (const button of element.querySelectorAll('[data-runner-copy]')) {
          const key = button.dataset.runnerCopy;
          const value = copyValues[key];
          if (key === 'browsers') button.hidden = !value;
          button.disabled = !value;
          copySources.set(button, () => value);
        }
        const row = { id: scenario.id, element, checkbox, gherkin, search: (scenario.id + ' ' + scenario.title + ' ' + context + ' ' + gherkin).toLowerCase() };
        checkbox.addEventListener('change', () => {
          select(row, checkbox.checked);
          renderControls();
        });
        return row;
      }

      function activateGroup(id) {
        const group = groups.find(item => item.id === id);
        if (!group) return;
        const info = groupInfo[id];
        activeGroup = id;
        if (!picked.has(id)) picked.set(id, new Set());
        selected = picked.get(id);
        scenarios = group.scenarios;
        for (const button of groupButtons) {
          const active = button.dataset.runnerGroup === id;
          button.setAttribute('aria-selected', active);
          button.tabIndex = active ? 0 : -1;
          if (active) workspace.setAttribute('aria-labelledby', button.id);
        }
        rows = scenarios.map(scenarioRow);
        list.replaceChildren(...rows.map(row => row.element));
        list.setAttribute('aria-label', info.label + ' runnable cases');
        search.value = '';
        caseLimit = casePage;
        text(fullTitle, info.title);
        const readonly = id === 'api' ? scenarios.filter(scenario => scenario.suite === 'read').length : 0;
        text(scope, group.unavailableReason
          ? group.unavailableReason
          : id === 'api'
            ? readonly + ' read-only · ' + (scenarios.length - readonly) + ' account lifecycle'
            : group.executions + (id === 'ui' ? ' executions across configured browsers' : ' Chromium checks'));
        text(note, info.note);
        filterRows();
      }

      function elapsedLabel(start, end) {
        const seconds = Math.max(0, Math.floor((end - start) / 1000));
        if (seconds < 60) return seconds + 's';
        return Math.floor(seconds / 60) + 'm ' + seconds % 60 + 's';
      }

      function renderRun(run) {
        currentRun = run;
        const status = run?.status ?? 'ready';
        state.dataset.state = status;
        text(state, { ready: 'Runner ready', running: 'Running', passed: 'Run passed', failed: 'Run needs attention' }[status]);
        output.hidden = !run;
        if (run) {
          const info = groupInfo[run.group];
          const label = run.mode === 'full' ? info.title : info.label + ' · Selected cases';
          const elapsed = elapsedLabel(run.startedAt, run.finishedAt ?? Date.now());
          const outcomes = run.stages.map(stage => {
            if (stage.totals) {
              const totals = stage.totals;
              return stage.label + ': ' + totals.passed + ' first pass, ' + totals.flaky + ' retry, ' + totals.failed + ' failed, ' + totals.skipped + ' skipped';
            }
            return stage.label + ': ' + stage.status;
          });
          const finished = run.status === 'running' ? 'Running' : run.status === 'passed' ? 'Completed' : 'Ended with errors';
          message([label, finished, elapsed, ...outcomes].join(' · '));
          const pinned = log.scrollTop + log.clientHeight >= log.scrollHeight - 15;
          text(log, run.log || 'Waiting for Playwright output…');
          if (pinned) log.scrollTop = log.scrollHeight;
          const uiReport = run.stages.find(stage => stage.report === '/project-report/');
          if (uiReport && run.finishedAt && run.finishedAt !== observedUiRun) {
            observedUiRun = run.finishedAt;
            void refreshLatestEvidence();
          }
          const reports = run.stages.filter(stage => stage.report && stage !== uiReport);
          const reportKeys = reports.map(stage => stage.report).join(' ');
          if (shownReports !== reportKeys) {
            shownReports = reportKeys;
            reportLinks.replaceChildren(...reports.map(stage => {
              const link = document.createElement('a');
              link.className = 'button';
              link.href = stage.report;
              link.target = '_blank';
              link.rel = 'noopener';
              link.textContent = 'Open ' + stage.label + ' report';
              return link;
            }));
          }
        }
        renderControls();
      }

      async function api(path, options) {
        const response = await fetch(path, { ...options, cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error ?? 'The local runner request failed.');
        return data;
      }

      function schedulePolling() {
        clearTimeout(timer);
        if (currentRun?.status === 'running') timer = setTimeout(poll, 1900);
      }

      async function poll() {
        try {
          const { run } = await api('/api/runs/current');
          renderRun(run);
        } catch {
          message('Run status is temporarily unavailable. Waiting for the local runner.');
        }
        schedulePolling();
      }

      async function start(mode) {
        pending = true;
        renderControls();
        try {
          const { run } = await api('/api/runs', {
            method: 'POST',
            headers: {'Content-Type': 'application/json'},
            body: JSON.stringify({group: activeGroup, mode, ids: mode === 'selected' ? [...selected] : []}),
          });
          renderRun(run);
          output.open = true;
        } catch (error) {
          await poll();
          if (currentRun?.status !== 'running') message(error.message);
        } finally {
          pending = false;
          renderControls();
          schedulePolling();
        }
      }

      async function connect() {
        const localHost = location.protocol === 'http:' && ['127.0.0.1', 'localhost'].includes(location.hostname);
        if (!localHost) {
          text(state, 'Local runner required');
          help.hidden = false;
          return;
        }
        try {
          const catalog = await api('/api/catalog');
          groups = catalog.groups;
          for (const button of groupButtons) {
            const group = groups.find(item => item.id === button.dataset.runnerGroup);
            if (!group) continue;
            text(button.querySelector('small'), group.unavailableReason
              ? 'Unavailable'
              : group.scenarios.length + (group.id === 'accessibility' ? ' checks' : ' cases'));
          }
          available = true;
          groupTabs.hidden = false;
          workspace.hidden = false;
          activateGroup(activeGroup);
          const { run } = await api('/api/runs/current');
          renderRun(run);
          schedulePolling();
        } catch {
          text(state, 'Runner unavailable');
          message('The local report could not connect to Playwright.');
        }
      }

      copySources.set(copySelected, () => joinGherkin(rows.filter(row => selected.has(row.id)).map(row => row.gherkin)));
      copySources.set(copyFull, () => joinGherkin(rows.map(row => row.gherkin)));
      search.addEventListener('input', () => {
        caseLimit = casePage;
        filterRows();
      });
      moreCases.addEventListener('click', () => {
        caseLimit += casePage;
        filterRows();
      });
      groupButtons.forEach((button, index) => {
        button.addEventListener('click', () => activateGroup(button.dataset.runnerGroup));
        button.addEventListener('keydown', event => {
          const next = {
            ArrowRight: (index + 1) % groupButtons.length,
            ArrowLeft: (index - 1 + groupButtons.length) % groupButtons.length,
            Home: 0,
            End: groupButtons.length - 1,
          }[event.key];
          if (next === undefined) return;
          event.preventDefault();
          const destination = groupButtons[next];
          activateGroup(destination.dataset.runnerGroup);
          destination.focus();
        });
      });
      selectVisible.addEventListener('click', () => {
        for (const row of rows) if (!row.element.hidden) select(row, true);
        renderControls();
      });
      clear.addEventListener('click', () => {
        for (const row of rows) select(row, false);
        renderControls();
      });
      selectedButton.addEventListener('click', () => start('selected'));
      fullButton.addEventListener('click', () => start('full'));
      connect();
    })();
`;
