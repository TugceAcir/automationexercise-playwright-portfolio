export const REPORT_STYLES = `
    :root {
      color-scheme: light;
      --ink: #221d37; --muted: #5a536d; --line: #dfd9ec; --paper: #fff; --canvas: #f6f3fa;
      --navy: #231638; --accent: #5736a9; --accent-hover: #432582; --accent-soft: #eee7ff;
      --passed: #177e67; --flaky: #a16c0b; --failed: #ad432f; --skipped: #64748b;
      --blue: #a16c0b; --shadow: 0 2px 5px #13254c08;
      --type-small: 13.5px; --type-body: 15px; --type-label: 16px; --type-panel: 18px;
      --type-section: 22px; --type-title: clamp(27px,3.2vw,35px); --type-metric: clamp(26px,3vw,35px);
      --header-offset: 0px; --technical-nav-height: 0px;
      font: var(--type-body)/1.45 "Aptos", "Segoe UI", system-ui, sans-serif;
      color: var(--ink); background: var(--canvas);
    }
    * { box-sizing: border-box; }
    body, h1, h2, h3, p, dl, dd, ul { margin: 0; }
    [hidden] { display: none !important; }
    .print-only { display: none; }
    button, input, select { font: inherit; }
    button, .button, .report-nav a, summary { cursor: pointer; }
    :focus-visible { outline: 2px solid #673ebd; outline-offset: 3px; }
    a { color: var(--accent-hover); }
    .wrap { max-width: 1320px; margin: 0 auto; padding-inline: clamp(14px, 3vw, 36px); }
    .sr-only, .skip-link:not(:focus) { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    .skip-link:focus { position: absolute; z-index: 6; padding: 10px; background: var(--paper); color: var(--accent); }
    .site-header { background: radial-gradient(ellipse at 80% -25%,#5b3985 0%,transparent 56%),linear-gradient(108deg,#20152e,#352050); color: #fff; position: sticky; top: 0; z-index: 3; }
    .masthead { min-height: 79px; display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 10px 24px; padding-block: 13px; }
    .identity { color: inherit; text-decoration: none; display: flex; align-items: center; gap: 12px; }
    .identity strong { display: block; font-size: clamp(18px,2.8vw,26px); line-height: 1.14; letter-spacing: -.037em; font-weight: 740; }
    .brand { flex: 0 0 42px; aspect-ratio: 1; display: flex; align-items: end; justify-content: center; gap: 3px; border-radius: 12px; background: #49316b; padding-bottom: 11px; }
    .brand i { width: 4px; border-radius: 3px; background: #dac7ff; height: 7px; }
    .brand i:nth-child(2) { height: 12px; }
    .brand i:nth-child(3) { height: 17px; background: #83dac8; }
    .header-actions, .actions { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
    button, .button {
      display: inline-flex; align-items: center; justify-content: center; gap: 6px;
      border: 1px solid var(--line); border-radius: 8px; background: var(--paper);
      color: var(--ink); min-height: 39px; padding: 8px 12px; text-decoration: none; font-size: var(--type-small); font-weight: 650; line-height: 1.25;
    }
    button:hover, .button:hover { color: var(--accent-hover); border-color: #9db2e3; }
    .header-actions button, .header-actions .button { color: #f7f1ff; background: #392752; border-color: #755e99; }
    .header-actions button:hover, .header-actions .button:hover { background: #53366e; border-color: #d7c5ed; }
    .header-actions .primary { color: #301c52; background: #e8d9ff; border-color: #e8d9ff; }
    .header-actions .primary:hover { color: #301c52; background: #fff; }
    .download-icon { position: relative; width: 16px; height: 16px; flex: 0 0 16px; background: linear-gradient(currentColor,currentColor) center 1px / 2px 8px no-repeat; }
    .download-icon::before { content: ""; position: absolute; box-sizing: border-box; left: 5px; top: 4px; width: 6px; height: 6px; border-right: 2px solid; border-bottom: 2px solid; transform: rotate(45deg); }
    .download-icon::after { content: ""; position: absolute; inset: 11px 1px 1px; border: 1.5px solid; border-top: 0; border-radius: 0 0 3px 3px; }
    .report-tabs { background: #fff; border-bottom: 1px solid var(--line); box-shadow: 0 2px 8px #1424460d; }
    .report-tabs .wrap { display: flex; gap: 10px; padding-block: 9px; }
    .report-tabs button { justify-content: flex-start; min-width: 0; padding: 12px 16px; gap: 9px; border-radius: 9px; font-size: var(--type-label); font-weight: 700; color: var(--muted); }
    .report-tabs button[aria-selected="true"] { border-color: #32685d; background: #32685d; color: #fff; }
    .tab-mark { width: 8px; height: 8px; flex: 0 0 8px; border: 1px solid #8c7aa6; border-radius: 50%; }
    .report-tabs button[aria-selected="true"] .tab-mark { background: #fff; border-color: #fff; }
    .report-view { scroll-margin-top: calc(var(--header-offset) + 10px); }
    .report-nav { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-bottom: 14px; padding-block: 6px; position: sticky; z-index: 2; top: var(--header-offset); background: var(--canvas); border-bottom: 1px solid var(--line); }
    .report-nav a { display: inline-flex; align-items: center; min-height: 36px; color: var(--muted); text-decoration: none; font-size: var(--type-small); font-weight: 650; padding: 6px 10px; border-radius: 6px; }
    .report-nav a:hover, .report-nav a[aria-current] { color: var(--accent-hover); background: var(--accent-soft); }
    main.wrap { padding-block: 22px 35px; }
    .section + .section { margin-top: 23px; }
    #technical-report :is(.section, #commands) { scroll-margin-top: calc(var(--header-offset) + var(--technical-nav-height) + 12px); }
    .business-heading { display: flex; align-items: end; justify-content: space-between; flex-wrap: wrap; gap: 9px 16px; margin-bottom: 15px; }
    .business-heading h1 { margin-top: 0; }
    .business-scope { display: flex; align-items: center; gap: 7px; color: var(--muted); font-size: var(--type-small); padding-bottom: 2px; }
    .business-scope strong { color: var(--ink); }
    .business-signal { padding: clamp(15px, 2.2vw, 23px); margin-bottom: 14px; border-radius: 12px; border: 1px solid #ecd8cc; border-inline-start: 4px solid #c68762; background: linear-gradient(112deg,#fff5ed,#fffaf5); color: #603622; }
    .signal-label { display: flex; align-items: center; gap: 7px; color: #854126; font-size: var(--type-small); font-weight: 700; }
    .signal-label span { width: 8px; height: 8px; border-radius: 50%; background: #ab603c; }
    .business-signal h2 { font-size: var(--type-section); letter-spacing: -.04em; line-height: 1.15; margin-block: 5px; }
    .business-signal p { color: #6e4d3e; }
    .business-signal[data-tone="clean"] { border-color: #c6e6dc; border-inline-start-color: #177e67; background: linear-gradient(112deg,#eefaf6,#f7fcfa); color: #124c3e; }
    .business-signal[data-tone="clean"] .signal-label { color: #136851; }
    .business-signal[data-tone="clean"] .signal-label span { background: #177e67; }
    .business-signal[data-tone="clean"] p { color: #2b5c50; }
    .business-signal[data-tone="caution"] { border-color: #eedeb9; border-inline-start-color: #b78016; background: linear-gradient(112deg,#fffaf0,#fffdf7); color: #5d4209; }
    .business-signal[data-tone="caution"] .signal-label { color: #805609; }
    .business-signal[data-tone="caution"] .signal-label span { background: #b78016; }
    .business-signal[data-tone="caution"] p { color: #6c5522; }
    .business-signal[data-tone="danger"] { border-color: #f0cbc4; border-inline-start-color: #ad432f; background: linear-gradient(112deg,#fff3f1,#fff9f8); color: #68251a; }
    .business-signal[data-tone="danger"] .signal-label { color: #962f1e; }
    .business-signal[data-tone="danger"] .signal-label span { background: #ad432f; }
    .business-signal[data-tone="danger"] p { color: #723b32; }
    .business-signal[data-tone="neutral"] { border-color: var(--line); border-inline-start-color: var(--accent); background: linear-gradient(112deg,#f7f3ff,#fbf9ff); color: var(--ink); }
    .business-signal[data-tone="neutral"] .signal-label { color: var(--accent-hover); }
    .business-signal[data-tone="neutral"] .signal-label span { background: var(--accent); }
    .business-signal[data-tone="neutral"] p { color: var(--muted); }
    .metrics.business-metrics { grid-template-columns: repeat(4, minmax(0,1fr)); }
    .business-section { margin-top: 23px; }
    .business-section .overview-grid { margin-top: 0; }
    .section-count { color: var(--muted); font-size: var(--type-small); white-space: nowrap; }
    .review-heading { display: flex; align-items: baseline; justify-content: space-between; gap: 3px 12px; flex-wrap: wrap; margin-bottom: 8px; }
    .review-heading p, .review-baseline, .review-empty { color: var(--muted); font-size: var(--type-small); }
    .review-empty { padding-block: 4px; }
    .review-filters { margin-bottom: 10px; }
    .review-filter-field { display: grid; gap: 3px; }
    .review-filters .search-field { max-width: 340px; }
    .review-filters select { min-width: 145px; }
    .count-link { font-weight: 700; text-underline-offset: 3px; font-variant-numeric: tabular-nums; }
    .count-link:hover { color: var(--accent); }
    #business-review { scroll-margin-top: calc(var(--header-offset) + 14px); }
    .review-cases { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 20px; list-style: none; padding: 0; }
    .review-cases > li { min-width: 0; border-top: 1px solid var(--line); padding: 6px 0; }
    .review-cases > li:has(> details[open]) { grid-column: 1 / -1; border-top-color: #c4afe8; background: #fcf9ff; padding-inline: 8px; }
    .review-name { display: block; color: var(--ink); font-size: var(--type-small); font-weight: 650; }
    .review-name code { display: inline-block; margin-right: 6px; color: var(--accent-hover); font-size: var(--type-small); }
    .review-status { display: block; font-size: var(--type-small); color: #75520d; }
    .review-status[data-status="Failed"] { color: #9d392c; font-weight: 650; }
    .review-status[data-status="Skipped"] { color: var(--muted); }
    .review-baseline { margin-top: 8px; border-top: 1px solid var(--line); padding-top: 7px; }
    .business-bottom { margin-top: 11px; display: flex; justify-content: flex-end; }
    .business-bottom a { font-size: var(--type-body); font-weight: 650; text-decoration: none; }
    .business-bottom a:hover { text-decoration: underline; }
    :is(.review-cases, .runner-case-details) summary { list-style: none; display: grid; grid-template-columns: minmax(0,1fr) 9px; gap: 9px; align-items: center; }
    :is(.review-cases, .runner-case-details) summary::-webkit-details-marker { display: none; }
    :is(.review-cases, .runner-case-details) summary::after { content: ""; width: 7px; height: 7px; border-right: 1.5px solid; border-bottom: 1.5px solid; color: var(--accent); transform: rotate(45deg); }
    :is(.review-cases details, .runner-case-details)[open] > summary::after { transform: rotate(225deg); }
    .review-cases summary { padding: 2px; }
    .review-cases summary:hover .review-name { color: var(--accent-hover); }
    .review-detail { display: grid; grid-template-columns: minmax(0,1.3fr) minmax(0,1fr); align-items: start; gap: 8px 16px; margin-block: 7px 3px; }
    .review-executions { padding: 0; list-style: none; color: var(--muted); font-size: var(--type-small); }
    .review-executions strong { color: var(--ink); }
    .review-executions p { margin-top: 2px; overflow-wrap: anywhere; }
    .review-executions li + li { margin-top: 5px; padding-top: 5px; border-top: 1px solid var(--line); }
    #coverage > #accessibility { margin-top: 15px; }
    .intro, .section-heading, .panel-heading { display: flex; justify-content: space-between; align-items: flex-start; gap: 8px 16px; }
    .intro { align-items: end; margin-bottom: 16px; }
    .eyebrow { color: var(--accent-hover); font-size: var(--type-small); font-weight: 700; }
    .eyebrow span { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: #6288e4; margin-right: 6px; }
    h1 { font-size: var(--type-title); font-weight: 700; line-height: 1.06; letter-spacing: -.05em; margin-block: 4px 5px; }
    .context, .section-heading p, .panel-heading p, .subtle { color: var(--muted); font-size: var(--type-body); }
    .context span { margin-inline: 3px; }
    .triage { display: flex; align-items: flex-start; gap: 9px; padding: 10px 13px; border: 1px solid #efd9cf; border-radius: 10px; background: #fff6f0; min-width: 285px; }
    .triage-icon { display: grid; place-items: center; width: 23px; height: 23px; border-radius: 8px; background: #f9e3d8; color: #883825; font-weight: 750; }
    .triage strong { display: block; color: #783925; font-size: var(--type-body); }
    .triage p { color: #6f4939; font-size: var(--type-small); }
    .text-button { border: 0; min-height: 0; padding: 4px 0; background: none; color: var(--accent-hover); text-align: left; justify-content: start; font-size: var(--type-body); }
    .text-button:hover { text-decoration: underline; }
    .triage .text-button { color: #823924; margin-left: 4px; font-size: inherit; }
    .metrics { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); border: 1px solid var(--line); border-radius: 12px; background: var(--paper); box-shadow: var(--shadow); }
    .metrics > div { padding: 13px clamp(11px, 1.5vw, 20px) 12px; }
    .metrics > div + div { border-left: 1px solid var(--line); }
    .metrics dt, .metrics dd span { color: var(--muted); font-size: var(--type-small); font-weight: 600; letter-spacing: 0; line-height: 1.35; }
    .metrics dd { font-size: var(--type-metric); font-weight: 720; line-height: 1.08; letter-spacing: -.065em; margin-top: 4px; font-variant-numeric: tabular-nums; }
    .metrics dd small { font-size: .56em; letter-spacing: -.02em; margin-left: 1px; }
    .metrics dd span { display: block; font-weight: 400; margin-top: 4px; }
    .grid { display: grid; gap: 14px; align-items: start; }
    .overview-grid { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); margin-top: 14px; align-items: stretch; }
    .coverage-grid { grid-template-columns: minmax(0, 1.65fr) minmax(0, 1fr); }
    .side-stack { display: grid; gap: 14px; }
    .panel { background: var(--paper); border: 1px solid var(--line); border-radius: 12px; padding: 14px 16px; box-shadow: var(--shadow); min-inline-size: 0; }
    .section-heading { align-items: end; margin-bottom: 10px; }
    .section-heading h2 { font-size: var(--type-section); font-weight: 700; letter-spacing: -.04em; line-height: 1.15; margin-bottom: 3px; }
    .panel-heading { margin-bottom: 9px; }
    .panel-heading :is(h2,h3) { font-size: var(--type-panel); letter-spacing: -.025em; line-height: 1.25; }
    .legend-key { display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; color: var(--muted); font-size: var(--type-small); }
    .legend-key i { width: 9px; height: 9px; border-radius: 50%; background: var(--accent); }
    .exception-figure { display: block; width: 100%; height: 115px; overflow: visible; }
    .exception-review { fill: var(--failed); }
    .exception-environment { fill: #c46a3a; }
    .exception-flaky { fill: #cb9425; }
    .exception-skipped { fill: var(--skipped); }
    .exception-legend i.exception-review { background: var(--failed); }
    .exception-legend i.exception-environment { background: #c46a3a; }
    .exception-legend i.exception-flaky { background: #cb9425; }
    .exception-legend i.exception-skipped { background: var(--skipped); }
    .exception-clean { fill: var(--passed); }
    .exception-legend { flex-wrap: wrap; justify-content: flex-end; gap: 4px 12px; white-space: normal; }
    .exception-legend span { display: inline-flex; align-items: center; gap: 5px; white-space: nowrap; }
    .exception-legend i { border-radius: 2px; }
    .metrics dd.status-value { font-size: calc(var(--type-metric) * .72); letter-spacing: -.035em; line-height: 1.2; }
    .metrics [data-health="healthy"] .status-value { color: #136851; }
    .metrics [data-health="watch"] .status-value { color: #805609; }
    .metrics :is([data-health="attention"], [data-health="at-risk"]) .status-value { color: #962f1e; }
    .chart-axis { display: flex; justify-content: space-between; gap: 10px; color: var(--muted); font-size: var(--type-small); margin: 2px 0 10px 30px; }
    .chart-label { position: absolute; left: 0; font-size: var(--type-small); color: var(--muted); transform: translateY(-50%); }
    .chart-plot { position: relative; padding-left: 30px; }
    .trend-empty { padding: 16px 0 12px; color: var(--muted); font-size: var(--type-small); }
    .trend-facts { display: flex; flex-wrap: wrap; gap: 4px 16px; padding-top: 8px; border-top: 1px solid var(--line); font-size: var(--type-small); color: var(--muted); }
    .trend-facts strong { color: var(--ink); font-variant-numeric: tabular-nums; }
    .methodology { margin-top: 6px; color: var(--muted); font-size: var(--type-small); }
    .methodology summary { width: fit-content; color: var(--accent-hover); font-size: var(--type-label); font-weight: 700; }
    .disclosure-hint { display: inline-block; margin-inline-start: 7px; color: var(--muted); font-size: var(--type-small); font-weight: 500; }
    details > summary .disclosure-hint::after { content: "Click to expand"; }
    details[open] > summary .disclosure-hint::after { content: "Click to collapse"; }
    @media (hover: none) {
      details > summary .disclosure-hint::after { content: "Tap to expand"; }
      details[open] > summary .disclosure-hint::after { content: "Tap to collapse"; }
    }
    .methodology .status-chart { display: grid; gap: 8px; padding-top: 8px; }
    .methodology .status-row { display: grid; grid-template-columns: minmax(0, 1fr) 62px; gap: 8px; }
    .methodology .status-row .bar { display: none; }
    .scoring-method { margin-top: 10px; }
    .area-list { list-style: none; padding: 0; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 24px; }
    .area-list li:nth-child(n+3) { border-top: 1px solid var(--line); }
    .area-list li { padding: 8px 1px; min-width: 0; }
    .area-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
    .area-list p { color: var(--muted); font-size: var(--type-small); margin-top: 2px; }
    .area-status { flex: none; border-radius: 999px; padding: 2px 9px; font-size: var(--type-small); font-weight: 650; color: #136851; background: #eefaf6; }
    [data-area-status="attention"] .area-status { color: #962f1e; background: #fff3f1; }
    [data-area-status="outage"] .area-status { color: #854126; background: #fdf1ea; }
    :is([data-area-status="unverified"], [data-area-status="retried"]) .area-status { color: #805609; background: #fffaf0; }
    .area-list p.area-change { color: var(--ink); font-weight: 600; }
    .run-chip { display: inline-block; border-radius: 999px; padding: 2px 9px; font-size: var(--type-small); font-weight: 650; white-space: nowrap; color: #136851; background: #eefaf6; }
    [data-health="watch"] .run-chip { color: #805609; background: #fffaf0; }
    :is([data-health="attention"], [data-health="at-risk"]) .run-chip { color: #962f1e; background: #fff3f1; }
    [data-health="no-data"] .run-chip { color: var(--muted); background: var(--accent-soft); }
    .recent-change { font-weight: 600; margin-bottom: 6px; }
    .recent-list { list-style: none; padding: 0; }
    .recent-list li { display: grid; grid-template-columns: 170px 150px minmax(0, 1fr); align-items: center; gap: 12px; padding: 7px 1px; font-size: var(--type-small); }
    .recent-list li + li { border-top: 1px solid var(--line); }
    .recent-list .run-chip { justify-self: start; }
    .recent-list .run-note { color: var(--muted); }
    .history-panel table { min-width: 760px; }
    .history-panel th[scope="row"], .history-panel td { white-space: nowrap; }
    .history-panel .changes-title { font-size: var(--type-panel); margin: 16px 0 8px; }
    .change-groups { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 16px; }
    .change-groups h4 { font-size: var(--type-label); margin-bottom: 6px; }
    .change-groups h4 span { color: var(--muted); font-weight: 500; margin-inline-start: 4px; }
    .change-groups ul { list-style: none; padding: 0; display: grid; gap: 4px; font-size: var(--type-small); }
    .change-groups li { display: flex; flex-wrap: wrap; align-items: baseline; gap: 4px 8px; }
    .change-cause { color: var(--muted); }
    .outcome-track { display: flex; gap: 2px; height: 11px; border-radius: 5px; overflow: hidden; margin-block: 15px 9px; background: #ede8f6; }
    .outcome-track > span { min-width: 4px; }
    .mark-passed { background-color: var(--passed); }
    .mark-flaky { background-color: #cb9425; }
    .mark-failed { background-color: var(--failed); }
    .mark-skipped { background-color: var(--skipped); }
    .outcome-list { list-style: none; padding: 0; }
    .outcome-list li + li { border-top: 1px solid var(--line); }
    .outcome-action { display: grid; grid-template-columns: 8px 1fr auto; width: 100%; text-align: left; gap: 8px; align-items: center; background: none; border: 0; border-radius: 0; padding: 7px 1px; font-weight: 500; }
    .outcome-action strong { font-variant-numeric: tabular-nums; }
    .swatch { width: 8px; height: 8px; border-radius: 2px; }
    .outcome-note { margin-top: 8px; color: var(--muted); font-size: var(--type-small); }
    .table-wrap { overflow-x: auto; }
    table { width: 100%; border-collapse: collapse; font-size: var(--type-body); text-align: left; font-variant-numeric: tabular-nums; }
    th, td { padding: 8px 6px; vertical-align: middle; }
    th:first-child, td:first-child { padding-left: 0; }
    th:last-child, td:last-child { padding-right: 0; }
    thead th { color: var(--muted); font-size: var(--type-small); white-space: nowrap; font-weight: 650; }
    tbody tr { border-top: 1px solid var(--line); }
    .browser-total { background: var(--accent-soft); font-weight: 700; }
    .browser-total th:first-child { padding-inline-start: 6px; }
    .browser-total td:last-child { padding-inline-end: 6px; }
    .num { text-align: right; }
    .zero { color: #63718a; }
    .bad { color: var(--failed); font-weight: 700; }
    .slow-panel summary { font-size: var(--type-label); font-weight: 650; }
    .slow-panel summary small { margin-left: 6px; color: var(--muted); font-size: var(--type-small); font-weight: 500; }
    #slow-tests { margin-top: 8px; }
    .duration-row { display: grid; grid-template-columns: minmax(112px, 1.2fr) minmax(40px, 1fr) 54px; align-items: center; gap: 8px; font-size: var(--type-small); padding-block: 4px; }
    .duration-row strong { font-weight: 600; }
    .duration-row > span { text-align: right; font-variant-numeric: tabular-nums; }
    .bar { height: 6px; background: #e8eef7; overflow: hidden; border-radius: 5px; }
    .bar span { display: block; height: 100%; background: #5479ca; border-radius: inherit; }
    #accessibility-data h2 { display: none; }
    .a11y-summary { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 5px 11px; align-items: baseline; margin-bottom: 6px; }
    .a11y-summary span, .a11y-note { color: var(--muted); font-size: var(--type-small); }
    .a11y-note { margin-top: 11px; }
    .a11y-row { display: grid; grid-template-columns: 75px minmax(165px, 1.45fr) minmax(102px,.65fr) minmax(132px,1.3fr) minmax(55px,.65fr) minmax(55px,.65fr); gap: 9px; border-top: 1px solid var(--line); padding: 7px 0; align-items: start; font-size: var(--type-small); overflow-wrap: anywhere; }
    .a11y-header { border-top: 0; color: var(--muted); font-size: var(--type-small); font-weight: 650; }
    .a11y-row small { display: block; color: var(--muted); font-size: var(--type-small); margin-top: 2px; }
    .a11y-passed { color: #136851; font-weight: 650; }
    .a11y-regression { color: var(--failed); font-weight: 650; }
    .a11y-unavailable { color: var(--flaky); font-weight: 650; }
    .evidence-heading .actions { justify-content: flex-end; }
    .filters { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; }
    .filters label { display: grid; gap: 3px; font-size: var(--type-small); color: var(--muted); font-weight: 600; }
    #evidence-run-field { display: grid; gap: 3px; }
    .filters .search-field { flex: 1 1 240px; }
    .filters :is(input, select) { width: 100%; min-height: 39px; padding: 6px 9px; border: 1px solid #bdcada; border-radius: 7px; color: var(--ink); background: var(--paper); font-weight: 400; font-size: var(--type-body); }
    .result-line { margin-block: 10px 7px; color: var(--muted); font-size: var(--type-small); }
    .result-line, .evidence-outcomes { display: flex; align-items: baseline; flex-wrap: wrap; gap: 5px 14px; }
    .result-line { justify-content: space-between; }
    .evidence-outcomes { list-style: none; padding: 0; }
    .case-card { border-top: 1px solid var(--line); }
    .case-card summary { display: grid; grid-template-columns: minmax(0,1fr) auto 12px; gap: 10px; align-items: center; list-style: none; padding: 9px 1px; }
    .case-card summary::-webkit-details-marker { display: none; }
    .case-card summary::after { content: ""; width: 7px; height: 7px; border-right: 1.5px solid; border-bottom: 1.5px solid; transform: rotate(45deg); }
    .case-card[open] summary::after { transform: rotate(225deg); }
    .case-meta { color: var(--muted); font-size: var(--type-small); margin-bottom: 2px; }
    .case-title { font-size: var(--type-body); overflow-wrap: anywhere; }
    .status { display: inline-flex; gap: 5px; align-items: center; flex-wrap: wrap; justify-content: end; font-weight: 650; color: var(--muted); font-size: var(--type-small); }
    .status[data-status="Passed"] { color: #136851; }
    .status[data-status="Failed"] { color: var(--failed); }
    .status[data-status="Flaky"] { color: #805609; }
    .cause { padding: 2px 5px; border-radius: 5px; background: #f9ece6; color: #793f2c; font-size: var(--type-small); }
    .case-detail { background: #f6f8fc; border-radius: 8px; padding: 10px 12px; margin-bottom: 8px; }
    .case-detail pre { margin: 8px 0; white-space: pre-wrap; overflow-wrap: anywhere; padding: 9px 10px; color: #17325c; background: #ecf1fa; border-radius: 6px; font: var(--type-small)/1.5 Consolas, monospace; }
    .case-detail pre.case-error { background: #f9ece7; color: #783925; }
    .gherkin-code { margin: 0; padding: 10px 12px; border-radius: 7px; background: #f1eafa; color: #392553; font: var(--type-small)/1.5 Consolas, monospace; white-space: pre-wrap; overflow-wrap: anywhere; }
    .case-detail :is(pre[id], pre.gherkin-code) { color: #392553; background: #f1eafa; }
    .gherkin-button { color: #462383; border-color: #c8b4e9; background: #f2eafe; }
    .gherkin-button:hover { color: #38196b; border-color: #a686d3; background: #e9dcfb; }
    .gherkin-button:disabled { color: #6c637b; border-color: var(--line); background: #f2eff7; cursor: default; }
    button[data-copy-state="copied"] { box-shadow: inset 0 0 0 1px #328474; }
    button[data-copy-state="error"] { box-shadow: inset 0 0 0 1px var(--failed); }
    .copy-toast { position: fixed; z-index: 5; left: 50%; bottom: max(16px, env(safe-area-inset-bottom, 0px)); transform: translateX(-50%); width: max-content; max-width: calc(100% - 28px); padding: 9px 15px; border-radius: 8px; background: var(--navy); color: white; font-size: var(--type-small); text-align: center; box-shadow: 0 3px 10px #23163835; }
    .case-controls { display: flex; justify-content: center; padding-top: 9px; border-top: 1px solid var(--line); }
    .footer { border-top: 1px solid var(--line); color: var(--muted); font-size: var(--type-small); }
    .footer .wrap { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 4px 12px; padding-block: 12px; }
    .technical-scope { display: flex; gap: 7px; flex-wrap: wrap; color: var(--muted); font-size: var(--type-small); font-weight: 600; }
    .runner { padding: 17px 18px; }
    .runner-heading { align-items: start; }
    .runner-state { color: var(--muted); font-size: var(--type-small); font-weight: 650; white-space: nowrap; }
    .runner-state[data-state="ready"], .runner-state[data-state="passed"] { color: #136851; }
    .runner-state[data-state="running"] { color: var(--accent-hover); }
    .runner-state[data-state="failed"] { color: var(--failed); }
    #runner-help { display: grid; gap: 8px; padding: 12px 14px; border: 1px solid #eedeb9; border-inline-start: 4px solid #b78016; border-radius: 10px; background: #fffaf0; color: var(--ink); font-size: var(--type-body); }
    #runner-help[hidden] { display: none; }
    #runner-help ol { margin: 0; padding-inline-start: 20px; display: grid; gap: 6px; }
    #runner-help li button { margin-inline-start: 6px; min-height: 30px; padding: 4px 10px; }
    #runner-help code { background: var(--accent-soft); color: var(--accent-hover); border-radius: 5px; padding: 1px 6px; }
    .runner-groups { display: grid; grid-template-columns: repeat(3,minmax(0,1fr)); gap: 8px; }
    .runner-groups button { display: grid; gap: 2px; text-align: left; justify-content: stretch; border-radius: 9px; padding: 9px 11px; }
    .runner-groups button small { min-height: 14px; color: var(--muted); font-weight: 500; }
    .runner-groups button[aria-selected="true"] { border-color: #bda7e7; background: var(--accent-soft); color: var(--accent-hover); }
    .runner-groups button[data-runner-group="accessibility"][aria-selected="true"] { background: #dff5ed; border-color: #9bcdbb; color: #135943; }
    .runner-groups button[data-runner-group="api"][aria-selected="true"] { background: #e9e4ff; border-color: #bcb0e5; color: #3f2c79; }
    .runner-report-links { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 8px; }
    .runner-workspace { display: grid; grid-template-columns: minmax(0,1.45fr) minmax(0,1fr); align-items: start; gap: 14px; margin-top: 12px; }
    .runner-picker, .runner-actions { min-width: 0; padding: 13px; border-radius: 9px; border: 1px solid var(--line); }
    .runner-actions { background: #fbf8ff; }
    .runner-actions p { color: var(--muted); font-size: var(--type-small); margin-top: 3px; }
    .run-option { display: grid; gap: 9px; }
    .run-option h3 { font-size: var(--type-body); }
    .run-option + .run-option { margin-top: 13px; padding-top: 13px; border-top: 1px solid var(--line); }
    .runner-actions .run-note { margin-top: 9px; }
    .runner-picker input[type="search"] { display: block; width: 100%; padding: 7px 9px; margin: 6px 0 3px; border: 1px solid #bdcada; border-radius: 7px; background: var(--paper); color: var(--ink); }
    .runner-picker-actions { display: flex; gap: 7px 15px; flex-wrap: wrap; margin-bottom: 4px; }
    .runner-scenarios { border-top: 1px solid var(--line); }
    .runner-case { display: grid; grid-template-columns: 33px minmax(0,1fr); align-items: start; border-bottom: 1px solid var(--line); }
    .runner-case:has(input:checked) { background: #f5efff; }
    .runner-check { display: grid; min-height: 50px; place-items: center; cursor: pointer; }
    .runner-check input { accent-color: var(--accent); }
    .runner-case-details > summary { min-height: 50px; padding: 6px 9px 6px 2px; }
    .runner-case-details > summary:hover strong { color: var(--accent-hover); }
    .runner-case-meta { display: flex; align-items: center; gap: 7px; flex-wrap: wrap; margin-bottom: 1px; }
    .runner-case-meta code { color: var(--accent-hover); font-size: var(--type-small); }
    .runner-case-meta small { color: var(--muted); font-size: var(--type-small); }
    .runner-case-details > summary strong { display: block; font-size: var(--type-body); overflow-wrap: anywhere; }
    .runner-case-body { padding: 0 9px 8px 2px; }
    .runner-case-copies { margin-top: 7px; }
    .runner-list-footer { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 6px 9px; margin-top: 7px; color: var(--muted); font-size: var(--type-small); }
    .run-primary { background: #5736a9; border-color: #5736a9; color: white; }
    .run-primary:hover { background: var(--accent-hover); color: white; }
    .runner button:disabled { color: #606f84; background: #e8edf6; border-color: var(--line); cursor: default; }
    .runner .text-button:disabled { background: none; text-decoration: none; }
    .runner-feedback { margin-top: 12px; color: var(--muted); font-size: var(--type-body); }
    .runner-output, .manual-run { margin-top: 11px; color: var(--ink); font-size: var(--type-body); }
    .runner-output summary, .manual-run summary { color: var(--accent-hover); width: fit-content; font-weight: 650; }
    .command-groups { display: grid; gap: 11px; margin-top: 9px; }
    .command-groups h3 { font-size: var(--type-small); }
    .command-groups .actions { margin-top: 5px; }
    #runner-log { max-height: 260px; overflow: auto; padding: 10px 12px; border-radius: 7px; color: #e7efff; background: var(--navy); white-space: pre-wrap; overflow-wrap: anywhere; font-size: var(--type-small); }

    @media (max-width: 860px) {
      .coverage-grid { grid-template-columns: minmax(0,1fr); }
      .side-stack { grid-template-columns: repeat(2,minmax(0,1fr)); align-items: start; }
      .coverage-grid .table-wrap table { min-width: 420px; }
      .a11y-table { overflow-x: auto; }
      .a11y-row { min-width: 650px; }
    }
    @media (max-width: 650px) {
      .site-header { position: static; }
      .masthead, .intro, .evidence-heading { flex-wrap: wrap; }
      .triage { min-width: 0; width: 100%; }
      .metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
      .metrics > div { border-bottom: 1px solid var(--line); }
      .metrics > div:nth-child(odd) { border-left: 0; }
      .metrics > div:last-child { grid-column: span 2; border-bottom: 0; }
      .metrics.business-metrics { grid-template-columns: repeat(2,minmax(0,1fr)); }
      .business-metrics > div:nth-child(n+3) { border-bottom: 0; }
      .business-metrics > div:last-child { grid-column: auto; }
      .overview-grid, .side-stack { grid-template-columns: minmax(0,1fr); }
      .runner-workspace { grid-template-columns: minmax(0,1fr); }
      .review-cases { grid-template-columns: minmax(0,1fr); }
      .area-list { grid-template-columns: minmax(0,1fr); }
      .change-groups { grid-template-columns: minmax(0,1fr); }
      .recent-list li { grid-template-columns: minmax(0,1fr) auto; }
      .recent-list .run-note { grid-column: 1 / -1; }
      .area-list li + li { border-top: 1px solid var(--line); }
      .review-detail { grid-template-columns: minmax(0,1fr); }
      .report-tabs button { flex: 1; gap: 6px; padding: 10px 9px; text-align: left; }
      .runner-groups button { padding-inline: 6px; }
      .report-nav { gap: 3px 4px; }
      .report-nav a { min-height: 34px; padding-inline: 7px; }
      .evidence-heading .actions { justify-content: start; }
      .case-card summary { grid-template-columns: minmax(0,1fr) 10px; gap: 4px 8px; }
      .case-card summary .status { grid-column: 1; justify-content: start; }
      .case-card summary::after { grid-column: 2; grid-row: 1 / span 2; }
    }

    @page { size: A4; margin: 12mm; }
    @media print {
      * { print-color-adjust: exact; -webkit-print-color-adjust: exact; }
      .print-only { display: block; }
      :root { background: white; --type-small: 10.5px; --type-body: 11px; --type-label: 13px; --type-panel: 15px; --type-section: 18px; --type-title: 27px; --type-metric: 28px; }
      .site-header { position: static; background: white; color: var(--ink); border-bottom: 1px solid var(--line); }
      .identity strong { font-size: 16px; }
      .wrap { max-width: none; padding-inline: 0; }
      .masthead { min-height: 0; padding-block: 0 7px; }
      .masthead .brand { flex-basis: 32px; padding-bottom: 7px; }
      main.wrap { padding-block: 10px; }
      body[data-print-mode="business"] main.wrap { padding-block: 6px; }
      body[data-print-mode="business"] .footer { display: none; }
      .section + .section { margin-top: 12px; }
      .intro { margin-bottom: 9px; }
      .panel { padding: 9px 10px; }
      .metrics > div { padding-block: 8px; }
      .duration-row { padding-block: 2px; }
      th, td { padding-block: 5px; }
      .report-nav, .report-tabs, .header-actions, .filters, .actions, .case-controls, .skip-link, .business-bottom, #run-tests, .evidence-outcomes, .disclosure-hint, .methodology, #business-review-count { display: none !important; }
      .outcome-action { color: var(--ink); border: 0; }
      .panel, .metrics { box-shadow: none; }
      .panel, .metrics, tr, .case-card, .section-heading { break-inside: avoid; }
      .section-heading { break-after: avoid; }
      .overview-grid, .coverage-grid { grid-template-columns: minmax(0,1.45fr) minmax(0,1fr); gap: 8px; }
      .coverage-grid .side-stack { grid-template-columns: minmax(0,1fr); gap: 8px; }
      .coverage-grid .table-wrap table, .history-panel table { min-width: 0; }
      .history-panel th[scope="row"], .history-panel td { white-space: normal; }
      .metrics { grid-template-columns: repeat(5,minmax(0,1fr)); }
      .metrics.business-metrics { grid-template-columns: repeat(4,minmax(0,1fr)); }
      .metrics > div { border-bottom: 0; }
      .metrics > div:last-child { grid-column: auto; }
      .metrics dt, .metrics dd span { font-size: 10px; }
      .business-signal { padding: 8px 10px; margin-bottom: 8px; }
      .business-section { margin-top: 8px; }
      .business-heading { margin-bottom: 8px; }
      .business-content { line-height: 1.29; }
      .business-content .metrics > div { padding-block: 6px; }
      .business-content .metrics dd { font-size: 25px; }
      .metrics dd.status-value, .business-content .metrics dd.status-value { font-size: 18px; }
      .business-content .overview-grid { margin-top: 8px; }
      .business-content .overview-grid .panel { padding-block: 6px; }
      .business-content .outcome-action { padding-block: 3px; }
      .business-content .outcome-track { margin-top: 8px; }
      .print-trend { margin-top: 8px; padding: 7px 10px; border: 1px solid var(--line); border-radius: 8px; break-inside: avoid; }
      .print-trend h2 { font-size: var(--type-panel); }
      .print-trend .status-chart { display: grid; grid-template-columns: repeat(2,minmax(0,1fr)); gap: 3px 12px; margin-top: 3px; }
      .print-trend .status-row { display: flex; justify-content: space-between; gap: 6px; }
      .print-trend .status-row .bar { display: none; }
      .print-trend .status-chart .subtle:last-child { grid-column: 1 / -1; }
      .review-heading { margin-bottom: 5px; }
      .review-cases { grid-template-columns: repeat(2,minmax(0,1fr)); gap: 0 13px; }
      .review-cases > li, .review-cases > li:has(> details[open]) { grid-column: auto; background: white; border-top-color: var(--line); padding: 2px 0; }
      .review-cases > li[hidden] { display: list-item !important; }
      .review-cases .review-status[hidden] { display: block !important; }
      .review-name, .review-status { font-size: 10px; }
      .review-name code { font-size: 9px; }
      .review-cases summary { padding: 0; }
      .review-cases summary::after, .review-detail, .copy-toast { display: none !important; }
      .a11y-row { min-width: 0; grid-template-columns: 53px minmax(0,1.4fr) minmax(64px,.65fr) minmax(0,1.2fr) minmax(0,.65fr) minmax(0,.65fr); gap: 6px; padding-block: 4px; font-size: 10px; }
      .a11y-row small { font-size: 9px; }
      .a11y-table, .table-wrap { overflow: visible; }
      #evidence { break-before: page; }
      #evidence .panel { break-inside: auto; }
      .print-evidence-scope { color: var(--muted); font-size: 11px; }
      .case-card summary { grid-template-columns: minmax(0,1fr) auto; padding: 4px 0; }
      .case-meta { display: inline; margin-right: 8px; }
      .case-title, .case-card .status { font-size: 11px; }
      .case-card summary::after { display: none; }
      .case-detail { background: white; }
      .case-detail pre { font-size: 10px; }
      .print-run-command { overflow-wrap: anywhere; font-size: 10px; }
    }
`;
