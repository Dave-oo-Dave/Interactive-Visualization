// ============================================================
// The Salary Spread — box plot dashboard logic
// ============================================================

// theme match //
const DEPT_ORDER = [
  'Production', 'IT/IS', 'Sales',
  'Software Engineering', 'Admin Offices', 'Executive Office'
];
// Okabe-Ito palette — the standard colorblind-safe qualitative set,
// distinguishable under all common forms of color vision deficiency.
const DEPT_COLOR = {
  'Production':           '#0072B2', // blue
  'IT/IS':                '#009E73', // bluish green
  'Sales':                '#E69F00', // orange
  'Software Engineering': '#CC79A7', // reddish purple
  'Admin Offices':        '#56B4E9', // sky blue
  'Executive Office':     '#D55E00', // vermillion
};
const PERF_COLOR = {
  'Exceeds':            '#009E73',
  'Fully Meets':        '#0072B2',
  'Needs Improvement':  '#E69F00',
  'PIP':                '#D55E00',
};
const STATUS_COLOR = {
  'Active':                 '#009E73', // bluish green = still here
  'Voluntarily Terminated': '#D55E00', // vermillion = left
};
const STATUS_GROUPS = ['Active', 'Voluntarily Terminated'];
const SEX_LABEL = { 'M': 'Male', 'F': 'Female' };

// ── Tooltip ───────────────────────────────────────────────────
const TT = document.getElementById('tooltip');
function showTip(html, evt) { TT.innerHTML = html; TT.style.opacity = 1; moveTip(evt); }
function moveTip(evt) {
  let x = evt.clientX + 16, y = evt.clientY - 18;
  if (x + 250 > window.innerWidth)  x = evt.clientX - 258;
  if (y + 160 > window.innerHeight) y = evt.clientY - 165;
  TT.style.left = x + 'px'; TT.style.top = y + 'px';
}
function hideTip() { TT.style.opacity = 0; }
document.addEventListener('mousemove', evt => { if (TT.style.opacity === '1') moveTip(evt); });

// ── Box stats ─────────────────────────────────────────────────
function boxStats(arr) {
  const s   = [...arr].sort(d3.ascending);
  const q1  = d3.quantile(s, .25);
  const med = d3.quantile(s, .5);
  const q3  = d3.quantile(s, .75);
  const iqr = q3 - q1;
  const wlo = d3.min(s.filter(v => v >= q1 - 1.5 * iqr));
  const whi = d3.max(s.filter(v => v <= q3 + 1.5 * iqr));
  return { q1, med, q3, wlo, whi, outliers: s.filter(v => v < wlo || v > whi) };
}
const fmt = v => '$' + Math.round(v).toLocaleString();

// Full box breakdown shown on hover, no matter which feature (whisker,
// quartile line, or box) triggered it.
function statsTooltip(title, bs, n) {
  const rows = [
    ['Upper Whisker',    bs.whi],
    ['Q3 (75th pctile)', bs.q3],
    ['Median',           bs.med],
    ['Q1 (25th pctile)', bs.q1],
    ['Lower Whisker',    bs.wlo],
  ];
  const rowsHtml = rows.map(([label, val]) =>
    `<div class="tt-row"><span>${label}</span><span class="tt-val">${fmt(val)}</span></div>`
  ).join('');
  return `
    <strong>${title}</strong>
    ${rowsHtml}
    <div class="tt-row"><span>IQR (Q3 − Q1)</span><span class="tt-val">${fmt(bs.q3 - bs.q1)}</span></div>
    <div class="tt-row"><span>Employees</span><span class="tt-val">${n}</span></div>
  `;
}

// ── State ─────────────────────────────────────────────────────
let ALL_DATA      = [];
let showDots      = false;   // "Individual Employees" view toggles this on
let groupBy       = 'dept';  // 'dept' | 'status' — what the boxes are grouped by
// 'all' | 'Active' | 'Voluntarily Terminated' — restricts every box to one
// employment status, so a department's boxes can be read for leavers alone
// and compared against the same department's stayers.
let statusFilter  = 'all';
let selectedGroup = null;

// ── View toggle: Box Plot vs Individual Employees ────────────
document.querySelectorAll('#view-toggle-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#view-toggle-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    showDots = btn.dataset.view === 'individual';
    drawChart1();
  });
});

// ── Group-by toggle: Department vs. Employment Status ────────
document.querySelectorAll('#groupby-toggle-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#groupby-toggle-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    groupBy = btn.dataset.group;
    selectedGroup = null;
    syncStatusFilterAvailability();
    updateHeadline();
    drawChart1();
  });
});

// ── Status filter: All / Active / Voluntarily Terminated ──────
document.querySelectorAll('#status-filter-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    if (btn.disabled) return;
    document.querySelectorAll('#status-filter-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    statusFilter = btn.dataset.status;
    // The isolated group may not survive the new filter, so clear it rather
    // than leave every box dimmed with nothing highlighted.
    selectedGroup = null;
    updateHeadline();
    drawChart1();
  });
});

// Grouping by status already splits the chart by status, so filtering to one
// as well would collapse it to a single box. The filter is switched off and
// reset to All whenever that grouping is active.
function syncStatusFilterAvailability() {
  const off = groupBy === 'status';
  if (off) statusFilter = 'all';
  document.querySelectorAll('#status-filter-group .metric-toggle-btn').forEach(b => {
    b.disabled = off;
    b.classList.toggle('active', !off && b.dataset.status === statusFilter);
  });
  document.getElementById('status-filter-group').classList.toggle('is-disabled', off);
}

// ── Headline text (swaps with the group-by toggle) ────────────
function updateHeadline() {
  const headline = document.querySelector('.chart-headline');
  const question  = document.querySelector('.chart-question');
  if (groupBy === 'status') {
    headline.textContent = 'Does leaving cost you? Active vs. Voluntarily Terminated pay';
    question.textContent = 'Comparing salary spread for current employees against those who chose to leave · hover any box feature for its exact value';
  } else {
    headline.textContent = 'Which department pays the most — and is it fair?';
    question.textContent = 'Salary spread reveals not just averages, but inequality within each team · hover any box feature for its exact value';
  }
  if (statusFilter === 'Voluntarily Terminated') {
    question.textContent += ' · showing only employees who left voluntarily — compare against Active to see whether leavers were the lower-paid half of their department';
  } else if (statusFilter === 'Active') {
    question.textContent += ' · showing only current employees';
  }
}

// ── Chart ─────────────────────────────────────────────────────
function drawChart1() {
  const wrap    = document.querySelector('.chart-card');
  const svgEl   = document.getElementById('svg1');
  const isStatus = groupBy === 'status';

  let data = ALL_DATA;
  if (statusFilter !== 'all') data = data.filter(d => d.status === statusFilter);
  if (isStatus) data = data.filter(d => d.status === 'Active' || d.status === 'Voluntarily Terminated');

  const groups = isStatus
    ? STATUS_GROUPS.filter(s => data.some(r => r.status === s))
    : DEPT_ORDER.filter(d => data.some(r => r.dept === d));
  const keyOf     = isStatus ? (d => d.status) : (d => d.dept);
  const colorOf   = isStatus ? (g => STATUS_COLOR[g]) : (g => DEPT_COLOR[g] || '#64748b');
  const axisLabel = isStatus ? 'Employment Status' : 'Department';

  const W  = Math.min(Math.max(wrap.clientWidth - 56, 480), 1000);
  const H  = 460;
  const m  = { t: 14, r: 24, b: 84, l: 88 };
  const iW = W - m.l - m.r;
  const iH = H - m.t - m.b;

  d3.select(svgEl).selectAll('*').remove();
  const svg = d3.select(svgEl).attr('width', W).attr('height', H);
  const g   = svg.append('g').attr('transform', `translate(${m.l},${m.t})`);

  if (!data.length) {
    svg.append('text')
      .attr('x', W / 2).attr('y', H / 2)
      .attr('text-anchor', 'middle')
      .attr('fill', '#94a3b8').attr('font-size', 13)
      .text('No employees in this group');
    return;
  }

  // ── Scales ────────────────────────────────────────────────
  const x = d3.scaleBand().domain(groups).range([0, iW]).padding(0.38);
  const bw = x.bandwidth();

  const allSals = data.map(d => d.salary);
  const yMin = Math.floor(d3.min(allSals) / 10000) * 10000;
  const yMax = Math.ceil(d3.max(allSals) / 10000) * 10000;
  const y = d3.scaleLinear().domain([yMin, yMax]).nice().range([iH, 0]);

  // ── Grid ──────────────────────────────────────────────────
  g.append('g').attr('class', 'grid')
    .call(d3.axisLeft(y).ticks(7).tickSize(-iW).tickFormat(''));

  // ── Axes — the tick labels here are the chart's only labeling
  // context (colored per group), so nothing above the chart repeats them ──
  const xAxis = g.append('g').attr('class', 'axis')
    .attr('transform', `translate(0,${iH})`)
    .call(d3.axisBottom(x));

  // .style() (inline) beats the .axis text CSS rule, so these sizes/colors
  // actually stick instead of being silently overridden by the stylesheet.
  xAxis.selectAll('.tick text')
    .style('font-size', '14px')
    .style('font-weight', 700)
    .attr('dy', '1.6em')
    .style('fill', gName => colorOf(gName));

  g.append('text')
    .attr('x', iW / 2).attr('y', iH + 70)
    .attr('text-anchor', 'middle')
    .style('fill', '#475569').style('font-size', '14px').style('font-weight', 600)
    .text(axisLabel);

  g.append('g').attr('class', 'axis')
    .call(d3.axisLeft(y).ticks(7).tickFormat(d => '$' + (d / 1000).toFixed(0) + 'k'))
    .selectAll('text').style('font-size', '14px').style('font-weight', 600);

  g.append('text')
    .attr('transform', 'rotate(-90)')
    .attr('x', -iH / 2).attr('y', -66)
    .attr('text-anchor', 'middle')
    .style('fill', '#475569').style('font-size', '14px').style('font-weight', 600)
    .text('Annual Salary (USD)');

  // ── Per-group (department or employment status) ─────────────
  groups.forEach(group => {
    const gData = data.filter(d => keyOf(d) === group);
    if (!gData.length) return;

    const dimmed = selectedGroup && selectedGroup !== group;
    const col    = colorOf(group);
    const cx     = x(group) + bw / 2;
    const vals   = gData.map(d => d.salary);
    const bs     = boxStats(vals);

    // ── Individual dots ─────────────────────────────────────
    if (showDots) {
      gData.forEach((d, i) => {
        const seed   = (i * 0.6180339887 * 7.3) % 1;
        const jitter = (seed - 0.5) * 12;
        g.append('circle')
          .attr('cx', cx + jitter)
          .attr('cy', y(d.salary))
          .attr('r', 2.8)
          .attr('fill', col)
          .attr('opacity', dimmed ? 0.08 : 0.45)
          .style('cursor', 'pointer')
          .on('mousemove', evt => showTip(`
            <strong>${d.name}</strong>
            <div class="tt-row"><span>Salary</span><span class="tt-val">${fmt(d.salary)}</span></div>
            <div class="tt-row"><span>Gender</span><span class="tt-val">${SEX_LABEL[d.sex] || d.sex}</span></div>
            <div class="tt-row"><span>Performance</span><span class="tt-val" style="color:${PERF_COLOR[d.perf] || '#64748b'}">${d.perf}</span></div>
            <div class="tt-row"><span>Status</span><span class="tt-val">${d.status}</span></div>
          `, evt))
          .on('mouseleave', hideTip);
      });
    }

    const CAP_W  = bw * 0.28;
    const BOX_HW = bw * 0.28;
    const HIT    = 8;

    // Every hit-area below shares this — hovering any box feature (whisker,
    // cap, quartile line, or the box itself) can also click-to-isolate,
    // not just the box, so the clickable area isn't a tiny sliver.
    function toggleIsolate() { selectedGroup = selectedGroup === group ? null : group; drawChart1(); }

    function whiskerLine(y1val, y2val) {
      g.append('line')
        .attr('x1', cx).attr('x2', cx)
        .attr('y1', y(y1val)).attr('y2', y(y2val))
        .attr('stroke', col).attr('stroke-width', 1.5)
        .attr('stroke-dasharray', '5,3')
        .attr('opacity', dimmed ? 0.1 : 0.75)
        .style('pointer-events', 'none');
      g.append('line')
        .attr('x1', cx).attr('x2', cx)
        .attr('y1', y(y1val)).attr('y2', y(y2val))
        .attr('stroke', 'transparent').attr('stroke-width', HIT * 2)
        .style('cursor', 'pointer')
        .on('click', toggleIsolate)
        .on('mousemove', evt => showTip(statsTooltip(group, bs, gData.length), evt))
        .on('mouseleave', hideTip);
    }

    function whiskerCap(val) {
      g.append('line')
        .attr('x1', cx - CAP_W).attr('x2', cx + CAP_W)
        .attr('y1', y(val)).attr('y2', y(val))
        .attr('stroke', col).attr('stroke-width', 2)
        .attr('opacity', dimmed ? 0.1 : 0.9)
        .style('pointer-events', 'none');
      g.append('rect')
        .attr('x', cx - CAP_W - HIT).attr('y', y(val) - HIT)
        .attr('width', CAP_W * 2 + HIT * 2).attr('height', HIT * 2)
        .attr('fill', 'transparent')
        .style('cursor', 'pointer')
        .on('click', toggleIsolate)
        .on('mousemove', evt => showTip(statsTooltip(group, bs, gData.length), evt))
        .on('mouseleave', hideTip);
    }

    function boxLine(val, strokeCol, strokeW) {
      g.append('line')
        .attr('x1', cx - BOX_HW).attr('x2', cx + BOX_HW)
        .attr('y1', y(val)).attr('y2', y(val))
        .attr('stroke', strokeCol).attr('stroke-width', strokeW)
        .attr('opacity', dimmed ? 0.12 : 1)
        .style('pointer-events', 'none');
      g.append('rect')
        .attr('x', cx - BOX_HW - HIT).attr('y', y(val) - HIT)
        .attr('width', BOX_HW * 2 + HIT * 2).attr('height', HIT * 2)
        .attr('fill', 'transparent')
        .style('cursor', 'pointer')
        .on('click', toggleIsolate)
        .on('mousemove', evt => showTip(statsTooltip(group, bs, gData.length), evt))
        .on('mouseleave', hideTip);
    }

    whiskerLine(bs.whi, bs.q3);
    whiskerCap(bs.whi);
    whiskerLine(bs.q1, bs.wlo);
    whiskerCap(bs.wlo);

    // ── IQR box ─────────────────────────────────────────────
    g.append('rect')
      .attr('x', cx - BOX_HW).attr('y', y(bs.q3))
      .attr('width', BOX_HW * 2).attr('height', y(bs.q1) - y(bs.q3))
      .attr('rx', 3)
      .attr('fill', col).attr('fill-opacity', dimmed ? 0.04 : 0.12)
      .attr('stroke', col).attr('stroke-width', 1.8)
      .attr('opacity', dimmed ? 0.12 : 1)
      .style('cursor', 'pointer')
      .on('click', toggleIsolate)
      .on('mousemove', evt => showTip(statsTooltip(group, bs, gData.length), evt))
      .on('mouseleave', hideTip);

    boxLine(bs.q3, col, 1.5);
    boxLine(bs.q1, col, 1.5);
    boxLine(bs.med, '#0f172a', 2.5);

    // ── Outliers ─────────────────────────────────────────────
    bs.outliers.forEach(v => {
      g.append('circle')
        .attr('cx', cx).attr('cy', y(v))
        .attr('r', 4.5)
        .attr('fill', '#ffffff').attr('stroke', col).attr('stroke-width', 1.8)
        .attr('opacity', dimmed ? 0.1 : 0.9)
        .style('cursor', 'pointer')
        .on('mousemove', evt => showTip(`
          <strong>Outlier · ${group}</strong>
          <div class="tt-row"><span>Salary</span><span class="tt-val">${fmt(v)}</span></div>
        `, evt))
        .on('mouseleave', hideTip);
    });
  });

  if (selectedGroup) {
    svg.append('text')
      .attr('x', W - 8).attr('y', 13)
      .attr('text-anchor', 'end')
      .attr('fill', '#94a3b8').attr('font-size', 11)
      .text(`Isolated: ${selectedGroup} · click box again to reset`);
  }
}

// ── Init ──────────────────────────────────────────────────────
function init(data) {
  ALL_DATA = data;
  drawChart1();
  window.addEventListener('resize', drawChart1);
}

fetch('data.json')
  .then(res => { if (!res.ok) throw new Error(res.status); return res.json(); })
  .then(data => { if (!data.length) throw new Error('empty dataset'); init(data); })
  .catch(() => { document.getElementById('load-error').style.display = 'block'; });
