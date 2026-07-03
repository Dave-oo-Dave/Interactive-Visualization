// ============================================================
// The Salary Spread — box plot dashboard logic
// ============================================================

// ── Palette (matches the theme's design tokens) ─────────────
const DEPT_ORDER = [
  'Production', 'IT/IS', 'Sales',
  'Software Engineering', 'Admin Offices', 'Executive Office'
];
const DEPT_COLOR = {
  'Production':           '#4f46e5', // primary indigo
  'IT/IS':                '#0d9488', // secondary teal
  'Sales':                '#f59e0b', // amber
  'Software Engineering': '#7c3aed', // purple
  'Admin Offices':        '#06b6d4', // cyan
  'Executive Office':     '#e11d48', // accent rose
};
const PERF_COLOR = {
  'Exceeds':            '#0d9488',
  'Fully Meets':        '#4f46e5',
  'Needs Improvement':  '#f59e0b',
  'PIP':                '#e11d48',
};
const SEX_LABEL = { 'M': 'Male', 'F': 'Female' };
const STATUS_LIST = ['Active', 'Voluntarily Terminated', 'Terminated for Cause'];
const PERF_LIST = ['Exceeds', 'Fully Meets', 'Needs Improvement', 'PIP'];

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

// ── State ─────────────────────────────────────────────────────
let ALL_DATA     = (typeof HR_DATA !== 'undefined') ? HR_DATA : [];
let filters      = { dept: '', perf: '', gender: '', status: '' };
let showDots     = false;   // "Individual Employees" view toggles this on
let selectedDept = null;
let sortMode     = 'default';   // 'default' | 'desc' | 'asc' — controls box order by median salary

function filtered() {
  return ALL_DATA.filter(d => {
    if (filters.dept   && d.dept   !== filters.dept)   return false;
    if (filters.perf   && d.perf   !== filters.perf)   return false;
    if (filters.gender && d.sex    !== filters.gender) return false;
    if (filters.status && d.status !== filters.status) return false;
    return true;
  });
}

// ── Filter dropdown wiring ───────────────────────────────────
function populateFilterOptions() {
  const deptSel = document.getElementById('filter-dept');
  const depts = DEPT_ORDER.filter(d => ALL_DATA.some(r => r.dept === d));
  deptSel.innerHTML = '<option value="">All Departments</option>' +
    depts.map(d => `<option value="${d}">${d}</option>`).join('');

  const perfSel = document.getElementById('filter-performance');
  perfSel.innerHTML = '<option value="">All Scores</option>' +
    PERF_LIST.map(p => `<option value="${p}">${p}</option>`).join('');

  const genderSel = document.getElementById('filter-gender');
  genderSel.innerHTML = '<option value="">All Genders</option>' +
    `<option value="F">Female</option><option value="M">Male</option>`;

  const statusSel = document.getElementById('filter-status');
  statusSel.innerHTML = '<option value="">All Statuses</option>' +
    STATUS_LIST.map(s => `<option value="${s}">${s === 'Voluntarily Terminated' ? 'Vol. Terminated' : s}</option>`).join('');
}

function wireFilterEvents() {
  document.getElementById('filter-dept').addEventListener('change', e => {
    filters.dept = e.target.value; selectedDept = null; onFiltersChanged();
  });
  document.getElementById('filter-performance').addEventListener('change', e => {
    filters.perf = e.target.value; onFiltersChanged();
  });
  document.getElementById('filter-gender').addEventListener('change', e => {
    filters.gender = e.target.value; onFiltersChanged();
  });
  document.getElementById('filter-status').addEventListener('change', e => {
    filters.status = e.target.value; onFiltersChanged();
  });
  document.getElementById('btn-reset-filters').addEventListener('click', () => {
    filters = { dept: '', perf: '', gender: '', status: '' };
    selectedDept = null;
    ['filter-dept', 'filter-performance', 'filter-gender', 'filter-status'].forEach(id => {
      document.getElementById(id).value = '';
    });
    onFiltersChanged();
  });
}

function onFiltersChanged() {
  updateCount();
  drawChart1();
}

function updateCount() {
  const n = filtered().length;
  document.getElementById('showing-count').innerHTML =
    `Showing <strong>${n}</strong> of ${ALL_DATA.length} employees`;
}

// ── View toggle: Box Plot vs Individual Employees ────────────
document.querySelectorAll('#view-toggle-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#view-toggle-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    showDots = btn.dataset.view === 'individual';
    drawChart1();
  });
});

// ── Sort toggle: Department order vs. median salary high→low / low→high ──
document.querySelectorAll('#sort-toggle-group .metric-toggle-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('#sort-toggle-group .metric-toggle-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    sortMode = btn.dataset.sort;
    drawChart1();
  });
});

// ── Legend ────────────────────────────────────────────────────
function buildLegend() {
  const depts = DEPT_ORDER.filter(d => ALL_DATA.some(r => r.dept === d));
  document.getElementById('legend1').innerHTML = depts.map(d =>
    `<span class="legend-item">
       <span class="leg-swatch" style="background:${DEPT_COLOR[d]}"></span>${d}
     </span>`
  ).join('');
}

// ── File upload (CSV or Excel) ───────────────────────────────
function normalizeRow(d) {
  return {
    name:   (d['Employee_Name']    || '').trim(),
    dept:   (d['Department']       || '').trim(),
    sex:    (d['Sex']              || '').trim().charAt(0).toUpperCase(),
    salary: +d['Salary'],
    perf:   (d['PerformanceScore'] || '').trim(),
    status: (d['EmploymentStatus'] || '').trim(),
  };
}

document.getElementById('excel-upload').addEventListener('change', function () {
  const file = this.files && this.files[0];
  if (!file) return;

  const statusEl = document.getElementById('upload-status-text');
  const reader = new FileReader();

  const isCsv = /\.csv$/i.test(file.name);

  reader.onload = evt => {
    try {
      let rows;
      if (isCsv) {
        rows = d3.csvParse(evt.target.result);
      } else {
        const wb = XLSX.read(evt.target.result, { type: 'binary' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        rows = XLSX.utils.sheet_to_json(sheet);
      }
      const cleaned = rows.map(normalizeRow).filter(d => d.salary && !isNaN(d.salary) && d.dept);
      if (!cleaned.length) throw new Error('No valid rows found');

      ALL_DATA = cleaned;
      filters = { dept: '', perf: '', gender: '', status: '' };
      selectedDept = null;

      statusEl.innerHTML = `<span class="dataset-dot"></span><span class="dataset-name">${file.name}</span> loaded (${ALL_DATA.length} records)`;
      document.getElementById('load-error').style.display = 'none';

      populateFilterOptions();
      buildLegend();
      updateCount();
      drawChart1();
    } catch (err) {
      document.getElementById('load-error').style.display = 'block';
      console.error(err);
    }
  };

  if (isCsv) reader.readAsText(file);
  else reader.readAsBinaryString(file);
});

// ── Sort departments by median salary ───────────────────────────
// Reorders the department list before the x-scale is built, so
// 'desc'/'asc' instantly changes left-to-right box placement.
function sortDeptsByMedian(depts, data) {
  if (sortMode === 'default') return depts;

  const withMedian = depts.map(dept => {
    const salaries = data.filter(d => d.dept === dept).map(d => d.salary);
    return { dept, median: d3.median(salaries) };
  });

  withMedian.sort((a, b) =>
    sortMode === 'desc' ? b.median - a.median : a.median - b.median
  );

  return withMedian.map(d => d.dept);
}

// ── Chart ─────────────────────────────────────────────────────
function drawChart1() {
  const wrap  = document.querySelector('.chart-card');
  const svgEl = document.getElementById('svg1');
  const data  = filtered();
  let depts = DEPT_ORDER.filter(d => data.some(r => r.dept === d));
  depts = sortDeptsByMedian(depts, data);

  const W  = Math.max(wrap.clientWidth - 56, 480);
  const H  = 460;
  const m  = { t: 14, r: 150, b: 60, l: 72 };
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
      .text('No employees match the current filters');
    return;
  }

  // ── Scales ────────────────────────────────────────────────
  const x = d3.scaleBand().domain(depts).range([0, iW]).padding(0.38);
  const bw = x.bandwidth();

  const allSals = data.map(d => d.salary);
  const yMin = Math.floor(d3.min(allSals) / 10000) * 10000;
  const yMax = Math.ceil(d3.max(allSals) / 10000) * 10000;
  const y = d3.scaleLinear().domain([yMin, yMax]).nice().range([iH, 0]);

  // ── Grid ──────────────────────────────────────────────────
  g.append('g').attr('class', 'grid')
    .call(d3.axisLeft(y).ticks(7).tickSize(-iW).tickFormat(''));

  // ── Axes ──────────────────────────────────────────────────
  g.append('g').attr('class', 'axis')
    .attr('transform', `translate(0,${iH})`)
    .call(d3.axisBottom(x).tickFormat(''));

  g.append('text')
    .attr('x', iW / 2).attr('y', iH + 46)
    .attr('text-anchor', 'middle')
    .attr('fill', '#475569').attr('font-size', 12)
    .text('Department');

  g.append('g').attr('class', 'axis')
    .call(d3.axisLeft(y).ticks(7).tickFormat(d => '$' + (d / 1000).toFixed(0) + 'k'));

  g.append('text')
    .attr('transform', 'rotate(-90)')
    .attr('x', -iH / 2).attr('y', -54)
    .attr('text-anchor', 'middle')
    .attr('fill', '#475569').attr('font-size', 12)
    .text('----- Annual Salary (USD) -----> ');

  // ── Per-department ──────────────────────────────────────────
  depts.forEach(dept => {
    const dData = data.filter(d => d.dept === dept);
    if (!dData.length) return;

    const dimmed = selectedDept && selectedDept !== dept;
    const col    = DEPT_COLOR[dept] || '#64748b';
    const cx     = x(dept) + bw / 2;
    const vals   = dData.map(d => d.salary);
    const bs     = boxStats(vals);

    // ── Individual dots ─────────────────────────────────────
    if (showDots) {
      dData.forEach((d, i) => {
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

    function whiskerLine(y1val, y2val, label) {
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
        .style('cursor', 'crosshair')
        .on('mousemove', evt => showTip(`<strong>${dept}</strong><div class="tt-row"><span>${label}</span><span class="tt-val">${fmt(label === 'Upper Whisker' ? bs.whi : bs.wlo)}</span></div>`, evt))
        .on('mouseleave', hideTip);
    }

    function whiskerCap(val, label) {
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
        .style('cursor', 'crosshair')
        .on('mousemove', evt => showTip(`<strong>${dept}</strong><div class="tt-row"><span>${label}</span><span class="tt-val">${fmt(val)}</span></div>`, evt))
        .on('mouseleave', hideTip);
    }

    function boxLine(val, label, strokeCol, strokeW) {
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
        .style('cursor', 'crosshair')
        .on('mousemove', evt => showTip(`<strong>${dept}</strong><div class="tt-row"><span>${label}</span><span class="tt-val">${fmt(val)}</span></div>`, evt))
        .on('mouseleave', hideTip);
    }

    whiskerLine(bs.whi, bs.q3, 'Upper Whisker');
    whiskerCap(bs.whi, 'Upper Whisker');
    whiskerLine(bs.q1, bs.wlo, 'Lower Whisker');
    whiskerCap(bs.wlo, 'Lower Whisker');

    // ── IQR box ─────────────────────────────────────────────
    g.append('rect')
      .attr('x', cx - BOX_HW).attr('y', y(bs.q3))
      .attr('width', BOX_HW * 2).attr('height', y(bs.q1) - y(bs.q3))
      .attr('rx', 3)
      .attr('fill', col).attr('fill-opacity', dimmed ? 0.04 : 0.12)
      .attr('stroke', col).attr('stroke-width', 1.8)
      .attr('opacity', dimmed ? 0.12 : 1)
      .style('cursor', 'pointer')
      .on('click', () => { selectedDept = selectedDept === dept ? null : dept; drawChart1(); })
      .on('mousemove', evt => showTip(`
        <strong>${dept}</strong>
        <div class="tt-row"><span>IQR range</span><span class="tt-val">${fmt(bs.q1)} – ${fmt(bs.q3)}</span></div>
        <div class="tt-row"><span>Spread</span><span class="tt-val">${fmt(bs.q3 - bs.q1)}</span></div>
        <div class="tt-row"><span>Employees</span><span class="tt-val">${dData.length}</span></div>
      `, evt))
      .on('mouseleave', hideTip);

    boxLine(bs.q3, 'Q3 (75th pctile)', col, 1.5);
    boxLine(bs.q1, 'Q1 (25th pctile)', col, 1.5);
    boxLine(bs.med, 'Median salary', '#0f172a', 2.5);

    // ── Outliers ─────────────────────────────────────────────
    bs.outliers.forEach(v => {
      g.append('circle')
        .attr('cx', cx).attr('cy', y(v))
        .attr('r', 4.5)
        .attr('fill', '#ffffff').attr('stroke', col).attr('stroke-width', 1.8)
        .attr('opacity', dimmed ? 0.1 : 0.9)
        .style('cursor', 'pointer')
        .on('mousemove', evt => showTip(`
          <strong>Outlier · ${dept}</strong>
          <div class="tt-row"><span>Salary</span><span class="tt-val">${fmt(v)}</span></div>
          <div class="tt-row"><span>${v > bs.whi ? 'Above' : 'Below'} fence by</span><span class="tt-val">${fmt(Math.abs(v - (v > bs.whi ? bs.whi : bs.wlo)))}</span></div>
        `, evt))
        .on('mouseleave', hideTip);
    });

    // ── Dept label ────────────────────────────────────────────
    const medY = y(bs.med);
    svg.append('text')
      .attr('x', m.l + cx + BOX_HW + 10)
      .attr('y', medY + m.t + 4)
      .attr('fill', dimmed ? '#cbd5e1' : col)
      .attr('font-size', 8)
      .attr('font-weight', 600)
      .attr('font-family', 'Plus Jakarta Sans, sans-serif')
      .attr('dominant-baseline', 'middle')
      .text(dept);
  });

  if (selectedDept) {
    svg.append('text')
      .attr('x', W - 8).attr('y', 13)
      .attr('text-anchor', 'end')
      .attr('fill', '#94a3b8').attr('font-size', 11)
      .text(`Isolated: ${selectedDept} · click box again to reset`);
  }
}

// ── Init ──────────────────────────────────────────────────────
function init() {
  if (!ALL_DATA.length) {
    document.getElementById('load-error').style.display = 'block';
    return;
  }
  populateFilterOptions();
  wireFilterEvents();
  buildLegend();
  updateCount();
  drawChart1();
  window.addEventListener('resize', drawChart1);
}

init();
