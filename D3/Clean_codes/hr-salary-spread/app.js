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
const SEX_ORDER = ['F', 'M'];
// Okabe-Ito's blue/orange pair — the most reliably distinguishable two colors
// in the set under every common color vision deficiency. Used only in Compare
// mode, where gender (not department) is what the box color has to encode.
const SEX_COLOR = { 'F': '#E69F00', 'M': '#0072B2' };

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
function statsTooltip(title, bs, n, extraHtml) {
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
    ${extraHtml || ''}
  `;
}

// In Compare mode the whole point is the difference between the two boxes,
// so the median gap against the other gender in the same group is stated
// outright rather than left to be eyeballed off the axis.
function medianGapRow(sex, bs, siblingBs) {
  if (!siblingBs) return '';
  const diff  = bs.med - siblingBs.med;
  const other = SEX_LABEL[sex === 'F' ? 'M' : 'F'];
  const sign  = diff >= 0 ? '+' : '−';
  const color = diff >= 0 ? '#009E73' : '#D55E00';
  return `<div class="tt-row"><span>Median vs ${other}</span>
    <span class="tt-val" style="color:${color}">${sign}${fmt(Math.abs(diff))}</span></div>`;
}

// ── State ─────────────────────────────────────────────────────
let ALL_DATA      = [];
let showDots      = false;   // "Individual Employees" view toggles this on
let groupBy       = 'dept';  // 'dept' | 'status' — what the boxes are grouped by
let genderFilter  = 'all';   // 'all' | 'F' | 'M' — restricts every box to one gender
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
    updateHeadline();
    drawChart1();
  });
});

// ── Gender filter: All / Female / Male ────────────────────────
document.querySelectorAll('#gender-toggle-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#gender-toggle-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    genderFilter = btn.dataset.gender;
    // The isolated group may not survive the new filter, so clear it rather
    // than leave every box dimmed with nothing highlighted.
    selectedGroup = null;
    updateHeadline();
    drawChart1();
  });
});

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
  if (genderFilter === 'compare') {
    question.textContent += ' · female vs male shown side by side within each group';
  } else if (genderFilter !== 'all') {
    question.textContent += ` · showing ${SEX_LABEL[genderFilter].toLowerCase()} employees only`;
  }
}

// ── Chart ─────────────────────────────────────────────────────
function drawChart1() {
  const wrap    = document.querySelector('.chart-card');
  const svgEl   = document.getElementById('svg1');
  const isStatus = groupBy === 'status';

  const isCompare = genderFilter === 'compare';

  let data = ALL_DATA;
  if (!isCompare && genderFilter !== 'all') data = data.filter(d => d.sex === genderFilter);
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
  // Compare mode fits two boxes per band, so the bands are given more of the
  // width to spend and an inner scale splits each one.
  const x = d3.scaleBand().domain(groups).range([0, iW]).padding(isCompare ? 0.22 : 0.38);
  const bw = x.bandwidth();
  const xSex = d3.scaleBand().domain(SEX_ORDER).range([0, bw]).padding(0.14);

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
    // In Compare mode the box color already means gender, so the tick labels
    // drop their department colors rather than encode a second thing at once.
    .style('fill', gName => isCompare ? '#334155' : colorOf(gName));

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

    // One series per band normally; in Compare mode, one per gender. Every
    // series carries its own slot so the drawing code below is identical
    // either way — it never has to ask which mode it's in.
    const series = isCompare
      ? SEX_ORDER
          .map(sex => ({
            sex,
            title: `${group} · ${SEX_LABEL[sex]}`,
            rows:  gData.filter(d => d.sex === sex),
            col:   SEX_COLOR[sex],
            slotX: x(group) + xSex(sex),
            slotW: xSex.bandwidth(),
          }))
          .filter(s => s.rows.length)
      : [{
          sex: null,
          title: group,
          rows:  gData,
          col:   colorOf(group),
          slotX: x(group),
          slotW: bw,
        }];

    // Precomputed so each box can name its median gap against the other gender.
    const statsBySex = {};
    if (isCompare) series.forEach(s => { statsBySex[s.sex] = boxStats(s.rows.map(d => d.salary)); });

    series.forEach(s => {
    const col  = s.col;
    const cx   = s.slotX + s.slotW / 2;
    const bs   = isCompare ? statsBySex[s.sex] : boxStats(s.rows.map(d => d.salary));
    const gapHtml = isCompare
      ? medianGapRow(s.sex, bs, statsBySex[s.sex === 'F' ? 'M' : 'F'])
      : '';
    const tipHtml = () => statsTooltip(s.title, bs, s.rows.length, gapHtml);

    // ── Individual dots ─────────────────────────────────────
    if (showDots) {
      s.rows.forEach((d, i) => {
        const seed   = (i * 0.6180339887 * 7.3) % 1;
        const jitter = (seed - 0.5) * Math.min(12, s.slotW * 0.5);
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

    const CAP_W  = s.slotW * 0.28;
    const BOX_HW = s.slotW * 0.28;
    const HIT    = isCompare ? 5 : 8;   // narrower slots — keep hit areas from overlapping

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
        .on('mousemove', evt => showTip(tipHtml(), evt))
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
        .on('mousemove', evt => showTip(tipHtml(), evt))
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
        .on('mousemove', evt => showTip(tipHtml(), evt))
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
      .on('mousemove', evt => showTip(tipHtml(), evt))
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
          <strong>Outlier · ${s.title}</strong>
          <div class="tt-row"><span>Salary</span><span class="tt-val">${fmt(v)}</span></div>
        `, evt))
        .on('mouseleave', hideTip);
    });
    });
  });

  // ── Gender legend (Compare mode only) ───────────────────────
  if (isCompare) {
    const legend = g.append('g').attr('transform', 'translate(4,2)');
    SEX_ORDER.forEach((sex, i) => {
      const row = legend.append('g').attr('transform', `translate(0,${i * 19})`);
      row.append('rect')
        .attr('width', 12).attr('height', 12).attr('rx', 3)
        .attr('fill', SEX_COLOR[sex]).attr('fill-opacity', 0.18)
        .attr('stroke', SEX_COLOR[sex]).attr('stroke-width', 1.8);
      row.append('text')
        .attr('x', 18).attr('y', 10)
        .style('font-size', '12px').style('font-weight', 600)
        .style('fill', SEX_COLOR[sex])
        .text(SEX_LABEL[sex]);
    });
  }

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
