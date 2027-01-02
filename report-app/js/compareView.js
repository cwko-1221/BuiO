/* ========================================
   compareView.js — 趨勢對比模組
   ======================================== */

const CompareView = {
    charts: {},

    init() {
        document.getElementById('compare-mode').addEventListener('change', () => this._onModeChange());
        document.getElementById('compare-student-select').addEventListener('change', () => this.render());
        document.getElementById('compare-subject-select').addEventListener('change', () => this.render());
    },

    refreshSelectors() {
        // Student multi-select
        const studentSel = document.getElementById('compare-student-select');
        const selected = new Set([...studentSel.selectedOptions].map(o => o.value));
        DataManager.populateStudentSelect(studentSel, { selectedValues: selected });

        // Subject select (including Chinese & English sub-papers)
        this._populateSubjectOptions();

        this._onModeChange();
    },

    _populateSubjectOptions() {
        const subjSel = document.getElementById('compare-subject-select');
        const subjects = DataManager.getAllSubjects();
        let html = '';
        for (const s of subjects) {
            html += `<option value="${s}">${subjectLabel(s)}</option>`;
            if (DataManager.isSubPaperSubject(s)) {
                for (const item of DataManager.getSubItems(s)) {
                    const key = DataManager.makeSubjectKey(s, item.name);
                    const label = DataManager.formatSubItemLabel(s, item.name);
                    html += `<option value="${key.replace(/"/g, '&quot;')}">　└ ${label}</option>`;
                }
            }
        }
        subjSel.innerHTML = html;
    },

    // Words set here must not be put back by the page's own translation pass.
    _say(el, words) {
        el.removeAttribute('data-i18n');
        el.textContent = words;
    },

    _onModeChange() {
        const mode = document.getElementById('compare-mode').value;
        const studentsFilter = document.getElementById('compare-students-filters');
        const subjectFilter = document.getElementById('compare-subject-filter');

        if (mode === 'students') {
            studentsFilter.style.display = '';
            this._say(subjectFilter.querySelector('label'), t('r.compareSubject'));
        } else {
            studentsFilter.style.display = 'none';
            this._say(subjectFilter.querySelector('label'), t('r.pickStudent'));
            // Replace subject select with student select for subject-vs-subject mode
            const subjSel = document.getElementById('compare-subject-select');
            const current = subjSel.value;
            DataManager.populateStudentSelect(subjSel, { selectedValues: current ? [current] : [] });
        }

        this.render();
    },

    render() {
        const mode = document.getElementById('compare-mode').value;
        const content = document.getElementById('compare-content');

        if (mode === 'students') {
            this._renderStudentComparison();
        } else {
            this._renderSubjectComparison();
        }

        content.classList.remove('hidden');
    },

    _renderStudentComparison() {
        const ctx = document.getElementById('chart-compare');
        if (this.charts.compare) this.charts.compare.destroy();

        const studentSel = document.getElementById('compare-student-select');
        const selectedStudents = [...studentSel.selectedOptions].map(o => o.value);
        const subjSel = document.getElementById('compare-subject-select');

        // For student comparison, ensure subject select shows subjects
        const subjects = DataManager.getAllSubjects();
        const firstParsed = DataManager.parseSubjectKey(subjSel.options[0]?.value || '');
        if (subjSel.options.length === 0 || !subjects.includes(firstParsed.subject)) {
            this._populateSubjectOptions();
        }

        const rawKey = subjSel.value;
        if (selectedStudents.length === 0 || !rawKey) return;
        const { subject: subjectName, subItem } = DataManager.parseSubjectKey(rawKey);
        const dispLabel = subItem ? DataManager.formatSubItemLabel(subjectName, subItem) : subjectLabel(subjectName);

        this._say(document.getElementById('compare-chart-title'), t('r.studentCompare', { subject: dispLabel }));

        // Collect all time points
        const allRecords = DataManager.records
            .filter(r => r.subjects.some(s => s.name === subjectName && (!subItem || (s.subItems || []).some(it => it.name === subItem))))
            .sort((a, b) => a.gradeNum !== b.gradeNum ? a.gradeNum - b.gradeNum : a.termCode.localeCompare(b.termCode));

        const labels = allRecords.map(r => `${r.grade} ${r.termLabel}`);
        // Deduplicate labels
        const uniqueLabels = [...new Set(labels)];

        const datasets = selectedStudents.map((name, i) => {
            const color = CHART_COLORS[i % CHART_COLORS.length];
            const studentRecords = DataManager.getStudentRecords(name)
                .filter(r => r.subjects.some(s => s.name === subjectName));

            const data = uniqueLabels.map(label => {
                const rec = studentRecords.find(r => `${r.grade} ${r.termLabel}` === label);
                if (!rec) return null;
                const max = DataManager.getEntryMaxScore(rec, subjectName, subItem);
                return DataManager.getPercentage(DataManager.getEntryScore(rec.student, subjectName, subItem), max);
            });

            return {
                label: name,
                data,
                borderColor: color,
                backgroundColor: color + '20',
                tension: 0.3,
                borderWidth: 2.5,
                pointRadius: 5,
                pointHoverRadius: 7,
                spanGaps: true,
            };
        });

        this.charts.compare = new Chart(ctx, {
            type: 'line',
            data: { labels: uniqueLabels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#5a4d3f', font: { size: 12 } } },
                    tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(1)}%` } }
                },
                scales: {
                    x: { ticks: { color: '#5a4d3f', font: { size: 10 } }, grid: { color: 'rgba(107,76,38,0.12)' } },
                    y: { min: 0, max: 100, ticks: { color: '#5a4d3f', callback: v => v + '%' }, grid: { color: 'rgba(107,76,38,0.12)' } }
                }
            }
        });
    },

    _renderSubjectComparison() {
        const ctx = document.getElementById('chart-compare');
        if (this.charts.compare) this.charts.compare.destroy();

        const studentName = document.getElementById('compare-subject-select').value;
        if (!studentName) return;

        this._say(document.getElementById('compare-chart-title'), t('r.subjectCompare', { student: studentName }));

        const records = DataManager.getStudentRecords(studentName);
        if (!records.length) return;

        const labels = records.map(r => `${r.grade} ${r.termLabel}`);

        const subjectNames = [...new Set(records.flatMap(r => r.subjects.filter(s => !s.isGrade).map(s => s.name)))];

        const datasets = subjectNames.map((sn, i) => {
            const color = CHART_COLORS[i % CHART_COLORS.length];
            const data = records.map(r => {
                const subj = r.subjects.find(s => s.name === sn);
                const num = DataManager.getNumericScore(r.student.scores[sn]?.total);
                return num !== null && subj?.maxScore ? (num / subj.maxScore * 100) : null;
            });
            return {
                label: subjectLabel(sn),
                data,
                borderColor: color,
                backgroundColor: color + '20',
                tension: 0.3,
                borderWidth: 2.5,
                pointRadius: 4,
                spanGaps: true,
            };
        });

        this.charts.compare = new Chart(ctx, {
            type: 'line',
            data: { labels, datasets },
            options: {
                responsive: true, maintainAspectRatio: false,
                plugins: {
                    legend: { labels: { color: '#5a4d3f', font: { size: 12 } } },
                    tooltip: { callbacks: { label: ctx => `${ctx.dataset.label}: ${ctx.parsed.y?.toFixed(1)}%` } }
                },
                scales: {
                    x: { ticks: { color: '#5a4d3f', font: { size: 10 } }, grid: { color: 'rgba(107,76,38,0.12)' } },
                    y: { min: 0, max: 100, ticks: { color: '#5a4d3f', callback: v => v + '%' }, grid: { color: 'rgba(107,76,38,0.12)' } }
                }
            }
        });
    }
};
