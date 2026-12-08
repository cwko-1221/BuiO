/* ========================================
   subjectView.js — 按科目分析模組
   ======================================== */

const SubjectView = {
    charts: {},
    bellSeries: [],
    _resizeTimer: null,

    init() {
        document.getElementById('subject-select').addEventListener('change', () => { this._updateSubItems(); this.render(); });
        document.getElementById('subject-subitem-select')?.addEventListener('change', () => this.render());
        document.getElementById('subject-grade-select').addEventListener('change', () => { this._updateYears(); this._updateSubItems(); this.render(); });
        document.getElementById('subject-year-select').addEventListener('change', () => { this._updateSubItems(); this.render(); });
        document.getElementById('subject-bell-cohort-select')?.addEventListener('change', () => this._drawSelectedBellCurve());
        document.getElementById('subject-bell-bin-select')?.addEventListener('change', () => this._drawSelectedBellCurve());
        document.getElementById('subject-bell-labels-toggle')?.addEventListener('change', () => this._drawSelectedBellCurve());
        document.getElementById('subject-bell-hist-toggle')?.addEventListener('change', () => this._drawSelectedBellCurve());
        document.getElementById('btn-subject-bell-download')?.addEventListener('click', () => this._downloadSelectedBellCurve());

        window.addEventListener('resize', () => {
            if (!document.getElementById('view-subject')?.classList.contains('active')) return;
            clearTimeout(this._resizeTimer);
            this._resizeTimer = setTimeout(() => this._drawSelectedBellCurve(), 120);
        });
    },

    refreshSelectors() {
        const sel = document.getElementById('subject-select');
        const subjects = DataManager.getAllSubjects();
        const current = sel.value;
        sel.innerHTML = `<option value="">${t('r.pickSubjectOpt')}</option>`;
        for (const s of subjects) sel.innerHTML += `<option value="${s}">${subjectLabel(s)}</option>`;
        if (current && subjects.includes(current)) sel.value = current;

        const gradeSel = document.getElementById('subject-grade-select');
        const grades = DataManager.getGrades();
        gradeSel.innerHTML = `<option value="">${t('r.allGrades')}</option>`;
        for (const g of grades) gradeSel.innerHTML += `<option value="${g}">${g}</option>`;

        this._updateYears();
        this._updateSubItems();
    },

    _updateSubItems() {
        const subjectName = document.getElementById('subject-select')?.value || '';
        const group = document.getElementById('subject-subitem-group');
        const sel = document.getElementById('subject-subitem-select');
        if (!group || !sel) return;

        if (!subjectName || !DataManager.isSubPaperSubject(subjectName)) {
            group.classList.add('hidden');
            sel.innerHTML = `<option value="">${t('r.totalScoreOpt')}</option>`;
            sel.value = '';
            return;
        }

        const grade = document.getElementById('subject-grade-select')?.value || '';
        const year = document.getElementById('subject-year-select')?.value || '';
        const records = DataManager.getRecords({ grade: grade || undefined, schoolYear: year || undefined });
        const subItems = DataManager.getSubItems(subjectName, records);

        if (!subItems.length) {
            group.classList.add('hidden');
            sel.innerHTML = `<option value="">${t('r.totalScoreOpt')}</option>`;
            sel.value = '';
            return;
        }

        const prev = sel.value;
        let html = `<option value="">${t('r.totalScoreOpt')}</option>`;
        for (const item of subItems) {
            const label = DataManager.formatSubItemLabel(subjectName, item.name);
            const maxNote = item.maxScore ? ` (${item.maxScore})` : '';
            html += `<option value="${item.name.replace(/"/g, '&quot;')}">${label}${maxNote}</option>`;
        }
        sel.innerHTML = html;
        if (prev && subItems.some(it => it.name === prev)) {
            sel.value = prev;
        } else {
            sel.value = '';
        }
        group.classList.remove('hidden');
    },

    _updateYears() {
        const grade = document.getElementById('subject-grade-select').value;
        const sel = document.getElementById('subject-year-select');
        const years = DataManager.getSchoolYears(grade);
        const currentYear = sel.value;

        sel.innerHTML = '';
        if (grade) {
            // Allow selecting all years ONLY if a specific grade is selected
            sel.innerHTML += `<option value="">${t('r.allYears')}</option>`;
        }
        
        for (const y of years) sel.innerHTML += `<option value="${y}">${y}</option>`;

        // Restore previous selection if valid
        if (currentYear && years.includes(currentYear)) {
            sel.value = currentYear;
        } else {
            // Default: if class is specific, default to all years; else default to the latest year available
            if (grade) sel.value = '';
            else if (years.length > 0) sel.value = years[years.length - 1];
        }
    },

    render() {
        const subjectName = document.getElementById('subject-select').value;
        const content = document.getElementById('subject-content');
        if (!subjectName) { content.classList.add('hidden'); return; }
        content.classList.remove('hidden');

        const grade = document.getElementById('subject-grade-select').value;
        const year = document.getElementById('subject-year-select').value;
        const subItemName = document.getElementById('subject-subitem-select')?.value || '';

        const records = DataManager.getRecords({ grade: grade || undefined, schoolYear: year || undefined })
            .filter(r => r.subjects.some(s => s.name === subjectName && (!subItemName || (s.subItems || []).some(it => it.name === subItemName))));

        if (!records.length) { content.classList.add('hidden'); return; }

        records.sort((a, b) => {
            if (a.gradeNum !== b.gradeNum) return a.gradeNum - b.gradeNum;
            return a.termCode.localeCompare(b.termCode);
        });

        this._renderStats(records, subjectName, subItemName);
        this._renderBellCurveSection(records, subjectName, subItemName);
        this._renderDistChart(records, subjectName, subItemName);
        this._renderAvgTrendChart(records, subjectName, subItemName);
    },

    _renderBellCurveSection(records, subjectName, subItemName = '') {
        const card = document.getElementById('subject-bell-card');
        const cohortSel = document.getElementById('subject-bell-cohort-select');
        if (!card || !cohortSel || !window.BellCurveMath || !window.BellCurveRenderer) return;

        const seriesList = BellCurveMath.buildSeries(records, {
            subject: subjectName,
            subItem: subItemName || '',
            includeSubPapers: false
        });
        this.bellSeries = seriesList;

        if (!seriesList.length) {
            card.classList.add('hidden');
            return;
        }
        card.classList.remove('hidden');

        const prevKey = cohortSel.value;
        cohortSel.innerHTML = seriesList.map(item => {
            const label = `${item.grade} · ${item.schoolYear} · ${item.termLabel}`;
            return `<option value="${item.key.replace(/"/g, '&quot;')}">${label}</option>`;
        }).join('');

        if (prevKey && seriesList.some(item => item.key === prevKey)) {
            cohortSel.value = prevKey;
        } else {
            // Default to the latest grade/term record
            cohortSel.value = seriesList[seriesList.length - 1].key;
        }

        this._drawSelectedBellCurve();
    },

    _getSelectedBellSeries() {
        const cohortSel = document.getElementById('subject-bell-cohort-select');
        if (!cohortSel || !this.bellSeries.length) return null;
        return this.bellSeries.find(item => item.key === cohortSel.value) || this.bellSeries[this.bellSeries.length - 1];
    },

    _drawSelectedBellCurve() {
        const item = this._getSelectedBellSeries();
        const canvas = document.getElementById('chart-subject-bell');
        const metaEl = document.getElementById('subject-bell-meta');
        const metricsEl = document.getElementById('subject-bell-metrics');
        if (!item || !canvas || !window.BellCurveRenderer) return;

        const binMode = document.getElementById('subject-bell-bin-select')?.value || 'auto';
        const showHistogram = Boolean(document.getElementById('subject-bell-hist-toggle')?.checked);
        const showLabels = document.getElementById('subject-bell-labels-toggle')?.checked !== false;
        const classNote = item.classes.length ? ` · ${item.classes.join(', ')}` : '';
        const dispSubject = item.subItem
            ? DataManager.formatSubItemLabel(item.subject, item.subItem)
            : subjectLabel(item.subject);

        if (metaEl) {
            metaEl.textContent = `${dispSubject} · ${item.grade}${classNote} · ${item.schoolYear} · ${item.termLabel} · ${t('r.bellStudentN', { count: item.stats.n })}`;
        }

        const wrap = canvas.parentElement;
        const width = wrap ? Math.max(320, wrap.clientWidth) : 820;
        const height = 360;

        BellCurveRenderer.bindInteractive(canvas, item, () => ({
            binMode,
            rangeMode: 'full',
            theme: 'light',
            showHistogram,
            showLabels,
            width,
            height
        }));

        if (metricsEl) {
            const meanText = BellCurveRenderer.formatScoreWithUnit(item.stats.mean, item);
            const medianText = BellCurveRenderer.formatScoreWithUnit(item.stats.median, item);
            const rangeText = `${BellCurveRenderer.formatScore(item.stats.min, item)} – ${BellCurveRenderer.formatScore(item.stats.max, item)}`;

            metricsEl.innerHTML = `
                <div class="bell-metric">
                    <span class="bell-metric-label">${t('r.studentCount')}</span>
                    <span class="bell-metric-val">${item.stats.n}</span>
                </div>
                <div class="bell-metric">
                    <span class="bell-metric-label">${t('r.average')}</span>
                    <span class="bell-metric-val">${meanText}</span>
                </div>
                <div class="bell-metric">
                    <span class="bell-metric-label">${t('r.bellMedianLabel')}</span>
                    <span class="bell-metric-val">${medianText}</span>
                </div>
                <div class="bell-metric">
                    <span class="bell-metric-label">${t('r.bellRangeLabel')}</span>
                    <span class="bell-metric-val">${rangeText}</span>
                </div>
            `;
        }
    },

    _downloadSelectedBellCurve() {
        const item = this._getSelectedBellSeries();
        if (!item || !window.BellCurveRenderer) return;
        const binMode = document.getElementById('subject-bell-bin-select')?.value || 'auto';
        const showHistogram = Boolean(document.getElementById('subject-bell-hist-toggle')?.checked);
        const showLabels = document.getElementById('subject-bell-labels-toggle')?.checked !== false;
        BellCurveRenderer.downloadPng(item, {
            binMode,
            rangeMode: 'full',
            theme: 'light',
            showHistogram,
            showLabels
        });
    },

    _renderStats(records, subjectName, subItemName = '') {
        const container = document.getElementById('subject-stats');

        let allScores = [];
        let maxScore = null;
        for (const rec of records) {
            const entryMax = DataManager.getEntryMaxScore(rec, subjectName, subItemName);
            if (entryMax) maxScore = entryMax;
            for (const student of rec.students) {
                const num = DataManager.getNumericScore(DataManager.getEntryScore(student, subjectName, subItemName));
                if (num !== null) allScores.push(num);
            }
        }

        const avg = allScores.length > 0 ? allScores.reduce((a, b) => a + b, 0) / allScores.length : 0;
        const max = allScores.length > 0 ? Math.max(...allScores) : 0;
        const min = allScores.length > 0 ? Math.min(...allScores) : 0;
        const stdDev = allScores.length > 0 ? Math.sqrt(allScores.reduce((sum, v) => sum + Math.pow(v - avg, 2), 0) / allScores.length) : 0;

        const avgPct = maxScore ? (avg / maxScore * 100).toFixed(1) + '%' : avg.toFixed(1);
        const maxPct = maxScore ? (max / maxScore * 100).toFixed(1) + '%' : max.toFixed(1);
        const minPct = maxScore ? (min / maxScore * 100).toFixed(1) + '%' : min.toFixed(1);

        container.innerHTML = `
            <div class="stat-card green">
                <div class="stat-value">${maxPct}</div>
                <div class="stat-label">${t('r.highest')}</div>
                <div class="stat-sub">${max.toFixed(1)} / ${maxScore || '---'}</div>
            </div>
            <div class="stat-card">
                <div class="stat-value">${avgPct}</div>
                <div class="stat-label">${t('r.average')}</div>
                <div class="stat-sub">${avg.toFixed(1)} / ${maxScore || '---'}</div>
            </div>
            <div class="stat-card red">
                <div class="stat-value">${minPct}</div>
                <div class="stat-label">${t('r.lowest')}</div>
                <div class="stat-sub">${min.toFixed(1)} / ${maxScore || '---'}</div>
            </div>
            <div class="stat-card amber">
                <div class="stat-value">${stdDev.toFixed(1)}</div>
                <div class="stat-label">${t('r.stdDev')}</div>
                <div class="stat-sub">${t('r.recordTotal', { count: allScores.length })}</div>
            </div>
        `;
    },

    _renderAllStudentsChart(records, subjectName) {
        const ctx = document.getElementById('chart-subject-all');
        if (this.charts.all) this.charts.all.destroy();

        const labels = records.map(r => `${r.grade} ${r.termLabel}`);

        // Collect unique students across these records
        const studentNames = new Set();
        for (const rec of records) {
            for (const s of rec.students) {
                if (s.hasScores && s.scores[subjectName]) studentNames.add(s.name);
            }
        }

        const datasets = [];
        let i = 0;
        for (const name of studentNames) {
            const color = CHART_COLORS[i % CHART_COLORS.length];
            const data = records.map(rec => {
                const student = rec.students.find(s => s.name === name);
                if (!student) return null;
                const num = DataManager.getNumericScore(student.scores[subjectName]?.total);
                const subj = rec.subjects.find(s => s.name === subjectName);
                return num !== null && subj?.maxScore ? (num / subj.maxScore * 100) : null;
            });

            datasets.push({
                label: name,
                data,
                borderColor: color + '90',
                backgroundColor: 'transparent',
                tension: 0.3,
                borderWidth: 1.5,
                pointRadius: 2,
                pointHoverRadius: 5,
                spanGaps: true,
            });
            i++;
        }

        this.charts.all = new Chart(ctx, {
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: {
                        display: datasets.length <= 15,
                        labels: { color: '#94A3B8', font: { size: 10 }, boxWidth: 12 }
                    }
                },
                interaction: { mode: 'nearest', intersect: false },
                scales: {
                    x: { ticks: { color: '#64748B', font: { size: 10 } }, grid: { color: 'rgba(255,255,255,0.05)' } },
                    y: { min: 0, max: 100, ticks: { color: '#64748B', callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    },

    _renderDistChart(records, subjectName, subItemName = '') {
        const ctx = document.getElementById('chart-subject-dist');
        if (this.charts.dist) this.charts.dist.destroy();

        const gradeVal = document.getElementById('subject-grade-select').value;
        const isAllGrades = !gradeVal;

        const brackets = ['90-100%', '80-89%', '70-79%', '60-69%', '50-59%', '<50%'];
        const bracketRanges = [[90, 101], [80, 90], [70, 80], [60, 70], [50, 60], [0, 50]];
        const colors = [CHART_COLORS[4], CHART_COLORS[0], CHART_COLORS[1], CHART_COLORS[2], CHART_COLORS[7], CHART_COLORS[3]];

        const labels = records.map(r => `${r.grade} ${r.termLabel}`);
        const datasets = brackets.map((bracket, bi) => ({
            label: bracket,
            data: records.map(rec => {
                const entryMax = DataManager.getEntryMaxScore(rec, subjectName, subItemName) || 100;
                let count = 0;
                for (const student of rec.students) {
                    const num = DataManager.getNumericScore(DataManager.getEntryScore(student, subjectName, subItemName));
                    if (num === null) continue;
                    const pct = (num / entryMax) * 100;
                    if (pct >= bracketRanges[bi][0] && pct < bracketRanges[bi][1]) count++;
                }
                return count;
            }),
            backgroundColor: colors[bi] + 'CC',
            borderColor: colors[bi],
            borderWidth: 1,
        }));

        this.charts.dist = new Chart(ctx, {
            type: 'bar',
            data: { labels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#94A3B8', font: { size: 10 } } },
                    datalabels: {
                        display: true,
                        color: '#F8FAFC',
                        font: { weight: 'bold', size: 13 },
                        formatter: val => val > 0 ? val : ''
                    }
                },
                scales: {
                    x: {
                        stacked: true,
                        ticks: { color: '#64748B', font: { size: 10 }, maxRotation: isAllGrades ? 90 : undefined, minRotation: isAllGrades ? 90 : undefined },
                        grid: { color: 'rgba(255,255,255,0.05)' }
                    },
                    y: { stacked: true, ticks: { color: '#64748B' }, grid: { color: 'rgba(255,255,255,0.05)' }, title: { display: true, text: t('r.headcount'), color: '#64748B' } }
                }
            }
        });
    },

    _renderAvgTrendChart(records, subjectName, subItemName = '') {
        const ctx = document.getElementById('chart-subject-avg');
        if (this.charts.avgTrend) this.charts.avgTrend.destroy();

        const gradeVal = document.getElementById('subject-grade-select').value;
        const isAllGrades = !gradeVal;

        const labels = records.map(r => `${r.grade} ${r.termLabel}`);
        const calcRecordStats = rec => {
            const entryMax = DataManager.getEntryMaxScore(rec, subjectName, subItemName) || 100;
            if (!subItemName) {
                const avg = DataManager.getNumericScore(rec.classAverage[subjectName]);
                const max = DataManager.getNumericScore(rec.classMax[subjectName]);
                const min = DataManager.getNumericScore(rec.classMin[subjectName]);
                return {
                    avg: avg !== null ? (avg / entryMax) * 100 : null,
                    max: max !== null ? (max / entryMax) * 100 : null,
                    min: min !== null ? (min / entryMax) * 100 : null,
                };
            }
            const vals = [];
            for (const student of rec.students) {
                const num = DataManager.getNumericScore(DataManager.getEntryScore(student, subjectName, subItemName));
                if (num !== null) vals.push((num / entryMax) * 100);
            }
            if (!vals.length) return { avg: null, max: null, min: null };
            return {
                avg: vals.reduce((a, b) => a + b, 0) / vals.length,
                max: Math.max(...vals),
                min: Math.min(...vals),
            };
        };

        const statsPerRec = records.map(calcRecordStats);
        const avgData = statsPerRec.map(s => s.avg);
        const maxData = statsPerRec.map(s => s.max);
        const minData = statsPerRec.map(s => s.min);

        this.charts.avgTrend = new Chart(ctx, {
            type: 'line',
            data: {
                labels,
                datasets: [
                    {
                        label: t('r.highest'),
                        data: maxData,
                        borderColor: CHART_COLORS[4],
                        backgroundColor: CHART_COLORS[4] + '15',
                        borderWidth: 1.5,
                        borderDash: [4, 4],
                        pointRadius: 3,
                        tension: 0.3,
                        fill: false,
                        spanGaps: true,
                    },
                    {
                        label: t('r.average'),
                        data: avgData,
                        borderColor: CHART_COLORS[0],
                        backgroundColor: CHART_COLORS[0] + '20',
                        borderWidth: 2.5,
                        pointRadius: 4,
                        tension: 0.3,
                        fill: true,
                        spanGaps: true,
                    },
                    {
                        label: t('r.lowest'),
                        data: minData,
                        borderColor: CHART_COLORS[3],
                        backgroundColor: CHART_COLORS[3] + '15',
                        borderWidth: 1.5,
                        borderDash: [4, 4],
                        pointRadius: 3,
                        tension: 0.3,
                        fill: false,
                        spanGaps: true,
                    }
                ]
            },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: { legend: { labels: { color: '#94A3B8', font: { size: 11 } } } },
                scales: {
                    x: {
                        ticks: { color: '#64748B', font: { size: 10 }, maxRotation: isAllGrades ? 90 : undefined, minRotation: isAllGrades ? 90 : undefined },
                        grid: { color: 'rgba(255,255,255,0.05)' }
                    },
                    y: { min: 0, max: 100, ticks: { color: '#64748B', callback: v => v + '%' }, grid: { color: 'rgba(255,255,255,0.05)' } }
                }
            }
        });
    }
};
