/* ========================================
   bellCurve.js — 分數人數平滑分佈曲線模組
   (X軸：分數，Y軸：人數，平滑曲線)
   ======================================== */

(function (global) {
    'use strict';

    function escapeHtml(value) {
        return String(value ?? '').replace(/[&<>"']/g, char => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            '"': '&quot;',
            "'": '&#039;'
        })[char]);
    }

    function translate(key, vars) {
        if (typeof global.t === 'function') return global.t(key, vars);
        if (global.BuiI18n && typeof global.BuiI18n.t === 'function') return global.BuiI18n.t(key, vars);
        return key;
    }

    function formatSubject(name) {
        if (typeof global.subjectLabel === 'function') return global.subjectLabel(name);
        return name;
    }

    const SUBPAPER_SUBJECTS = ['中文', '英文'];

    function formatSeriesSubjectTitle(series) {
        const base = formatSubject(series.subject);
        if (!series.subItem) return base;
        if (series.subItem === series.subject) {
            return `${base}（${translate('r.subPaperMain')}）`;
        }
        return `${base} · ${series.subItem}`;
    }

    /**
     * Pure math, binning, and monotone cubic spline helpers.
     * Works identically in browser and Node.js unit tests.
     */
    const BellCurveMath = {
        computeStats(values, options = {}) {
            const clean = (Array.isArray(values) ? values : [])
                .map(Number)
                .filter(v => Number.isFinite(v));

            const n = clean.length;
            if (n === 0) {
                return {
                    n: 0,
                    mean: 0,
                    stdDev: 0,
                    variance: 0,
                    min: 0,
                    max: 0,
                    median: 0,
                    scores: [],
                    unit: options.unit || '',
                    maxScore: options.maxScore || 100
                };
            }

            const sorted = [...clean].sort((a, b) => a - b);
            const sum = sorted.reduce((acc, v) => acc + v, 0);
            const mean = sum / n;
            const variance = sorted.reduce((acc, v) => acc + Math.pow(v - mean, 2), 0) / n;
            const stdDev = Math.sqrt(variance);
            const mid = Math.floor(n / 2);
            const median = n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];

            return {
                n,
                mean,
                stdDev,
                variance,
                min: sorted[0],
                max: sorted[n - 1],
                median,
                scores: sorted,
                unit: options.unit || '',
                maxScore: options.maxScore || 100
            };
        },

        getNumericScore(score) {
            if (score === null || score === undefined) return null;
            if (typeof score === 'number') return Number.isFinite(score) ? score : null;
            if (typeof score === 'object' && score.numeric !== undefined) {
                return Number.isFinite(score.numeric) ? score.numeric : null;
            }
            return null;
        },

        /**
         * Group records into (schoolYear, grade, termLabel/termCode, subject[, subItem]) cohorts
         * so multiple classes in the same grade combine into one grade-level curve.
         * When includeSubPapers is true (default false unless requested), Chinese & English
         * sub-papers (分卷) are also emitted right after their parent subject total.
         */
        buildSeries(records, filters = {}) {
            const list = Array.isArray(records) ? records : [];
            let subjectFilter = filters.subject || '';
            let subItemFilter = filters.subItem || '';
            if (!subItemFilter && subjectFilter.includes('::')) {
                const idx = subjectFilter.indexOf('::');
                subItemFilter = subjectFilter.slice(idx + 2);
                subjectFilter = subjectFilter.slice(0, idx);
            }
            const gradeFilter = filters.grade || '';
            const yearFilter = filters.schoolYear || '';
            const termFilter = filters.termLabel || '';
            const includeSubPapers = Boolean(filters.includeSubPapers);

            const groups = new Map();
            const subItemOrder = new Map(); // subject -> [subItemName, ...]

            const ensureGroup = (rec, subj, subItem) => {
                const subName = subItem ? subItem.name : '';
                const key = [
                    rec.schoolYear || '',
                    rec.grade || '',
                    rec.termCode || rec.termLabel || '',
                    subj.name || '',
                    subName
                ].join('\u001f');

                if (!groups.has(key)) {
                    groups.set(key, {
                        key,
                        subject: subj.name,
                        subItem: subName,
                        isSubPaper: Boolean(subName),
                        schoolYear: rec.schoolYear || '',
                        grade: rec.grade || '',
                        gradeNum: Number.isFinite(rec.gradeNum)
                            ? rec.gradeNum
                            : parseInt(String(rec.grade || '').replace(/\D/g, ''), 10) || 0,
                        termCode: rec.termCode || '',
                        termLabel: rec.termLabel || rec.termCode || '',
                        classes: new Set(),
                        maxScores: new Set(),
                        isGrade: subItem ? (!subItem.maxScore && Boolean(subj.isGrade)) : Boolean(subj.isGrade),
                        pctScores: [],
                        rawScores: []
                    });
                }
                return groups.get(key);
            };

            for (const rec of list) {
                if (!rec || !Array.isArray(rec.subjects) || !Array.isArray(rec.students)) continue;
                if (gradeFilter && rec.grade !== gradeFilter) continue;
                if (yearFilter && rec.schoolYear !== yearFilter) continue;
                if (termFilter && rec.termLabel !== termFilter) continue;

                for (const subj of rec.subjects) {
                    if (subjectFilter && subj.name !== subjectFilter) continue;

                    if (Array.isArray(subj.subItems)) {
                        if (!subItemOrder.has(subj.name)) subItemOrder.set(subj.name, []);
                        const orderArr = subItemOrder.get(subj.name);
                        for (const item of subj.subItems) {
                            if (item?.name && !orderArr.includes(item.name)) orderArr.push(item.name);
                        }
                    }

                    // Main subject total (skip if filtering for a specific sub-paper only)
                    if (!subItemFilter) {
                        const group = ensureGroup(rec, subj, null);
                        if (rec.className) group.classes.add(rec.className);
                        if (subj.maxScore) group.maxScores.add(subj.maxScore);

                        for (const student of rec.students) {
                            const rawVal = student.scores?.[subj.name]?.total;
                            const raw = this.getNumericScore(rawVal);
                            if (raw === null) continue;
                            const effectiveMax = rawVal?.grade ? 100 : subj.maxScore;
                            if (!Number.isFinite(effectiveMax) || effectiveMax <= 0) continue;
                            group.pctScores.push((raw / effectiveMax) * 100);
                            group.rawScores.push(raw);
                        }
                    }

                    // Sub-papers (分卷) for Chinese & English (or explicitly requested subItem)
                    const wantSubs = Boolean(subItemFilter) ||
                        (includeSubPapers && SUBPAPER_SUBJECTS.includes(subj.name));
                    if (wantSubs && Array.isArray(subj.subItems) && subj.subItems.length > 0) {
                        for (const item of subj.subItems) {
                            if (!item?.name) continue;
                            if (subItemFilter && item.name !== subItemFilter) continue;

                            const subGroup = ensureGroup(rec, subj, item);
                            if (rec.className) subGroup.classes.add(rec.className);
                            if (item.maxScore) subGroup.maxScores.add(item.maxScore);

                            for (const student of rec.students) {
                                const rawVal = student.scores?.[subj.name]?.items?.[item.name];
                                if (rawVal && typeof rawVal === 'object' && rawVal.grade) {
                                    subGroup.isGrade = true;
                                }
                                const raw = this.getNumericScore(rawVal);
                                if (raw === null) continue;
                                const effectiveMax = rawVal?.grade ? 100 : item.maxScore;
                                if (!Number.isFinite(effectiveMax) || effectiveMax <= 0) continue;
                                subGroup.pctScores.push((raw / effectiveMax) * 100);
                                subGroup.rawScores.push(raw);
                            }
                        }
                    }
                }
            }

            const subjectOrder = [];
            for (const rec of list) {
                for (const subj of (rec?.subjects || [])) {
                    if (!subjectOrder.includes(subj.name)) subjectOrder.push(subj.name);
                }
            }

            const result = [];
            for (const g of groups.values()) {
                if (g.pctScores.length === 0) continue;
                const uniqueMax = [...g.maxScores];
                const consistentMaxScore = uniqueMax.length === 1 ? uniqueMax[0] : null;
                const useRaw = Boolean(consistentMaxScore && !g.isGrade);
                const plotMax = useRaw ? consistentMaxScore : 100;
                const plotScores = useRaw ? g.rawScores : g.pctScores;
                const unit = useRaw ? '' : '%';

                const stats = this.computeStats(plotScores, { unit, maxScore: plotMax });
                const pctStats = this.computeStats(g.pctScores, { unit: '%', maxScore: 100 });

                result.push({
                    key: g.key,
                    subject: g.subject,
                    subItem: g.subItem,
                    isSubPaper: g.isSubPaper,
                    schoolYear: g.schoolYear,
                    grade: g.grade,
                    gradeNum: g.gradeNum,
                    termCode: g.termCode,
                    termLabel: g.termLabel,
                    classes: [...g.classes].sort(),
                    isGrade: g.isGrade,
                    useRaw,
                    maxScore: plotMax,
                    consistentMaxScore,
                    stats,
                    pctStats
                });
            }

            result.sort((a, b) => {
                if (a.schoolYear !== b.schoolYear) return a.schoolYear.localeCompare(b.schoolYear);
                if (a.gradeNum !== b.gradeNum) return a.gradeNum - b.gradeNum;
                const termCmp = (a.termCode || a.termLabel).localeCompare(b.termCode || b.termLabel);
                if (termCmp !== 0) return termCmp;
                const ai = subjectOrder.indexOf(a.subject);
                const bi = subjectOrder.indexOf(b.subject);
                if (ai !== bi) return ai - bi;
                const subjCmp = a.subject.localeCompare(b.subject, 'zh-Hant');
                if (subjCmp !== 0) return subjCmp;
                if (a.isSubPaper !== b.isSubPaper) return a.isSubPaper ? 1 : -1;
                const order = subItemOrder.get(a.subject) || [];
                const asi = order.indexOf(a.subItem);
                const bsi = order.indexOf(b.subItem);
                if (asi !== bsi) return asi - bsi;
                return a.subItem.localeCompare(b.subItem, 'zh-Hant');
            });

            return result;
        },

        /**
         * Resolve score interval (bin size) in plot-axis units.
         * mode: 'auto' | '5' (5% of maxScore) | '10' (10% of maxScore)
         */
        resolveBinSize(series, binMode = 'auto') {
            const maxScore = series?.maxScore || 100;
            let pctStep;
            if (binMode === '5') {
                pctStep = 5;
            } else if (binMode === '10') {
                pctStep = 10;
            } else {
                const sdPct = series?.pctStats?.stdDev ?? 12;
                pctStep = sdPct <= 11 ? 5 : 10;
            }
            return (maxScore * pctStep) / 100;
        },

        /**
         * Bin student scores into exact headcounts per score interval.
         * The last bin includes maxScore cleanly (e.g. 90-100).
         */
        buildScoreBins(scores, maxScore = 100, binSize = 10) {
            const safeMax = maxScore > 0 ? maxScore : 100;
            const safeStep = binSize > 0 ? binSize : 10;
            const count = Math.max(2, Math.round(safeMax / safeStep));
            const step = safeMax / count;

            const bins = Array.from({ length: count }, (_, i) => {
                const start = i * step;
                const end = i === count - 1 ? safeMax : (i + 1) * step;
                return {
                    index: i,
                    start,
                    end,
                    mid: (start + end) / 2,
                    count: 0,
                    isLast: i === count - 1
                };
            });

            for (const raw of (scores || [])) {
                const v = Number(raw);
                if (!Number.isFinite(v)) continue;
                const clamped = Math.max(0, Math.min(safeMax, v));
                let idx = Math.floor(clamped / step);
                if (idx >= count) idx = count - 1;
                if (idx < 0) idx = 0;
                bins[idx].count++;
            }

            return bins;
        },

        /**
         * Fritsch-Carlson monotone cubic Hermite spline evaluator.
         * Smooth (C1), passes through every exact (x, y) bin count,
         * never dips below 0, and never overshoots peaks.
         */
        createMonotoneSpline(points) {
            const pts = (Array.isArray(points) ? points : [])
                .filter(p => Number.isFinite(p.x) && Number.isFinite(p.y))
                .sort((a, b) => a.x - b.x);
            const n = pts.length;
            if (n === 0) return () => 0;
            if (n === 1) return () => Math.max(0, pts[0].y);

            const xs = pts.map(p => p.x);
            const ys = pts.map(p => p.y);
            const dx = new Array(n - 1);
            const dy = new Array(n - 1);
            const slopes = new Array(n - 1);

            for (let i = 0; i < n - 1; i++) {
                dx[i] = xs[i + 1] - xs[i];
                dy[i] = ys[i + 1] - ys[i];
                slopes[i] = dx[i] > 0 ? dy[i] / dx[i] : 0;
            }

            const tangents = new Array(n);
            tangents[0] = slopes[0];
            tangents[n - 1] = slopes[n - 2];

            for (let i = 1; i < n - 1; i++) {
                if (slopes[i - 1] * slopes[i] <= 0) {
                    tangents[i] = 0;
                } else {
                    const w1 = 2 * dx[i] + dx[i - 1];
                    const w2 = dx[i] + 2 * dx[i - 1];
                    tangents[i] = (w1 + w2) / (w1 / slopes[i - 1] + w2 / slopes[i]);
                }
            }

            // Fritsch-Carlson monotonicity limiter
            for (let i = 0; i < n - 1; i++) {
                if (Math.abs(slopes[i]) < 1e-12) {
                    tangents[i] = 0;
                    tangents[i + 1] = 0;
                } else {
                    const a = tangents[i] / slopes[i];
                    const b = tangents[i + 1] / slopes[i];
                    const sumSq = a * a + b * b;
                    if (sumSq > 9) {
                        const tau = 3 / Math.sqrt(sumSq);
                        tangents[i] = tau * a * slopes[i];
                        tangents[i + 1] = tau * b * slopes[i];
                    }
                }
            }

            return function evaluate(x) {
                if (x <= xs[0]) return Math.max(0, ys[0]);
                if (x >= xs[n - 1]) return Math.max(0, ys[n - 1]);

                // Binary search segment
                let lo = 0;
                let hi = n - 2;
                while (lo <= hi) {
                    const mid = (lo + hi) >> 1;
                    if (x < xs[mid]) hi = mid - 1;
                    else if (x > xs[mid + 1]) lo = mid + 1;
                    else { lo = mid; break; }
                }
                const i = Math.max(0, Math.min(n - 2, lo));
                const h = dx[i];
                if (h <= 0) return Math.max(0, ys[i]);

                const t = (x - xs[i]) / h;
                const t2 = t * t;
                const t3 = t2 * t;
                const h00 = 2 * t3 - 3 * t2 + 1;
                const h10 = t3 - 2 * t2 + t;
                const h01 = -2 * t3 + 3 * t2;
                const h11 = t3 - t2;

                const val = h00 * ys[i] + h10 * h * tangents[i] + h01 * ys[i + 1] + h11 * h * tangents[i + 1];
                return Math.max(0, val);
            };
        },

        /**
         * Compute nice integer Y-axis ticks (always whole student counts).
         */
        computeIntegerYTicks(maxCount) {
            const peak = Math.max(1, Math.ceil(Number(maxCount) || 1));
            const padded = Math.max(2, Math.ceil(peak * 1.18));
            const rawStep = padded / 5;
            const magnitude = Math.pow(10, Math.floor(Math.log10(Math.max(1, rawStep))));
            const normalized = rawStep / magnitude;
            let step;
            if (normalized <= 1) step = 1 * magnitude;
            else if (normalized <= 2) step = 2 * magnitude;
            else if (normalized <= 5) step = 5 * magnitude;
            else step = 10 * magnitude;
            step = Math.max(1, Math.round(step));

            const yMax = Math.ceil(padded / step) * step;
            const ticks = [];
            for (let v = 0; v <= yMax; v += step) {
                ticks.push(v);
            }
            return { yMax, step, ticks };
        }
    };

    /**
     * High-DPI Canvas renderer for smooth Score (X) vs Headcount (Y) curves.
     */
    const BellCurveRenderer = {
        getPalette(theme) {
            if (theme === 'dark') {
                return {
                    bg: '#131D31',
                    curveStroke: '#60A5FA',
                    curveFillTop: 'rgba(96, 165, 250, 0.36)',
                    curveFillBottom: 'rgba(56, 189, 248, 0.06)',
                    meanLine: '#F59E0B',
                    meanLabel: '#FDE68A',
                    dotFill: '#1D4ED8',
                    dotStroke: '#E0F2FE',
                    axis: '#CBD5E1',
                    tickText: '#E2E8F0',
                    subText: '#94A3B8',
                    titleText: '#F8FAFC',
                    histFill: 'rgba(99, 102, 241, 0.24)',
                    histStroke: 'rgba(129, 140, 248, 0.55)',
                    grid: 'rgba(255, 255, 255, 0.08)',
                    hoverLine: 'rgba(148, 163, 184, 0.45)',
                    tooltipBg: 'rgba(15, 23, 42, 0.94)',
                    tooltipBorder: 'rgba(96, 165, 250, 0.45)',
                    tooltipText: '#F8FAFC'
                };
            }
            // Light report style — crisp blue smooth curve on white paper
            return {
                bg: '#FFFFFF',
                curveStroke: '#1E40AF',
                curveFillTop: 'rgba(147, 197, 253, 0.62)',
                curveFillBottom: 'rgba(191, 219, 254, 0.24)',
                meanLine: '#1D4ED8',
                meanLabel: '#0F172A',
                dotFill: '#1E40AF',
                dotStroke: '#FFFFFF',
                axis: '#0F172A',
                tickText: '#1E293B',
                subText: '#475569',
                titleText: '#0F172A',
                histFill: 'rgba(59, 130, 246, 0.14)',
                histStroke: 'rgba(37, 99, 235, 0.35)',
                grid: 'rgba(15, 23, 42, 0.08)',
                hoverLine: 'rgba(30, 64, 175, 0.32)',
                tooltipBg: 'rgba(15, 23, 42, 0.92)',
                tooltipBorder: 'rgba(148, 163, 184, 0.35)',
                tooltipText: '#F8FAFC'
            };
        },

        formatScore(val, series) {
            const num = Number(val);
            if (!Number.isFinite(num)) return '---';
            const rounded = Math.abs(num % 1) < 0.05 ? num.toFixed(0) : num.toFixed(1);
            if (!series.useRaw) return `${rounded}%`;
            return `${rounded}`;
        },

        formatScoreWithUnit(val, series) {
            const num = Number(val);
            if (!Number.isFinite(num)) return '---';
            if (!series.useRaw) return `${num.toFixed(1)}%`;
            if (series.maxScore !== 100) {
                return `${num.toFixed(1)} / ${series.maxScore}`;
            }
            return translate('r.scorePoints', { score: num.toFixed(1) });
        },

        formatBinRange(bin, series) {
            const fmt = v => (Math.abs(v % 1) < 0.05 ? Math.round(v) : v.toFixed(1));
            const hi = bin.isLast ? bin.end : Math.max(bin.start, bin.end - (series.maxScore > 100 ? 1 : 1));
            const suffix = series.useRaw ? '' : '%';
            return `${fmt(bin.start)}–${fmt(hi)}${suffix}`;
        },

        /**
         * Draw smooth Score (X) vs Headcount (Y) curve onto canvas.
         * Returns layout metadata used for interactive hover tooltips.
         */
        draw(canvas, series, options = {}) {
            if (!canvas || !series) return null;
            const binMode = options.binMode || 'auto';
            const rangeMode = options.rangeMode || 'full'; // 'full' | 'focused'
            const theme = options.theme || 'light';
            const showHistogram = Boolean(options.showHistogram);
            const showLabels = options.showLabels !== false;
            const includeHeader = Boolean(options.includeHeader);
            const hoverBinIndex = Number.isInteger(options.hoverBinIndex) ? options.hoverBinIndex : -1;
            const palette = this.getPalette(theme);

            const dpr = options.dpr || Math.max(window.devicePixelRatio || 1, 2);
            const cssWidth = options.width || canvas.clientWidth || 640;
            const cssHeight = options.height || canvas.clientHeight || 340;

            canvas.width = Math.round(cssWidth * dpr);
            canvas.height = Math.round(cssHeight * dpr);

            const ctx = canvas.getContext('2d');
            ctx.save();
            ctx.scale(dpr, dpr);

            const fontSans = "'Inter', 'Noto Sans TC', -apple-system, sans-serif";
            const { stats, maxScore } = series;

            // Background
            ctx.fillStyle = palette.bg;
            ctx.fillRect(0, 0, cssWidth, cssHeight);

            const binSize = BellCurveMath.resolveBinSize(series, binMode);
            const bins = BellCurveMath.buildScoreBins(stats.scores, maxScore, binSize);
            const maxBinCount = bins.reduce((m, b) => Math.max(m, b.count), 0);

            const headerHeight = includeHeader ? 64 : 0;
            if (includeHeader) {
                const subjLabel = formatSeriesSubjectTitle(series);
                const classNote = series.classes.length ? ` (${series.classes.join(', ')})` : '';
                const title = `${subjLabel} · ${series.grade}${classNote} · ${series.schoolYear} · ${series.termLabel}`;
                ctx.fillStyle = palette.titleText;
                ctx.font = `700 18px ${fontSans}`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.fillText(title, 28, 18);

                const sub = `${translate('r.bellStudentN', { count: stats.n })}   |   ` +
                    `${translate('r.average')} ${this.formatScoreWithUnit(stats.mean, series)}   |   ` +
                    `${translate('r.bellMedianLabel')} ${this.formatScoreWithUnit(stats.median, series)}   |   ` +
                    `${translate('r.bellRangeLabel')} ${this.formatScore(stats.min, series)}–${this.formatScore(stats.max, series)}`;
                ctx.fillStyle = palette.subText;
                ctx.font = `500 12px ${fontSans}`;
                ctx.fillText(sub, 28, 43);
            }

            const padLeft = 56;
            const padRight = 26;
            const padTop = headerHeight + 52;
            const padBottom = 50;

            const plotX = padLeft;
            const plotY = padTop;
            const plotW = Math.max(120, cssWidth - padLeft - padRight);
            const plotH = Math.max(100, cssHeight - padTop - padBottom);
            const baseY = plotY + plotH;

            if (stats.n === 0) {
                ctx.fillStyle = palette.subText;
                ctx.font = `500 14px ${fontSans}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(translate('r.bellNoData'), plotX + plotW / 2, plotY + plotH / 2);
                ctx.restore();
                return null;
            }

            // Determine X domain
            let xMin = 0;
            let xMax = maxScore;
            if (rangeMode === 'focused') {
                const pad = Math.max(binSize * 2, maxScore * 0.1);
                xMin = Math.max(0, Math.floor((stats.min - pad) / binSize) * binSize);
                xMax = Math.min(maxScore, Math.ceil((stats.max + pad) / binSize) * binSize);
                if (xMax - xMin < binSize * 4) {
                    xMin = Math.max(0, xMin - binSize * 2);
                    xMax = Math.min(maxScore, xMax + binSize * 2);
                }
            }

            const { yMax, ticks: yTicks } = BellCurveMath.computeIntegerYTicks(maxBinCount);

            const toX = score => plotX + ((score - xMin) / (xMax - xMin)) * plotW;
            const toY = count => baseY - (count / yMax) * plotH;

            // Y-axis title ("人數")
            ctx.fillStyle = palette.subText;
            ctx.font = `600 11.5px ${fontSans}`;
            ctx.textAlign = 'left';
            ctx.textBaseline = 'bottom';
            ctx.fillText(translate('r.headcount'), 14, plotY - 12);

            // Horizontal gridlines & Y-axis integer ticks (人數)
            for (const yVal of yTicks) {
                const gy = toY(yVal);
                if (yVal > 0) {
                    ctx.strokeStyle = palette.grid;
                    ctx.lineWidth = 1;
                    ctx.beginPath();
                    ctx.moveTo(plotX, gy);
                    ctx.lineTo(plotX + plotW, gy);
                    ctx.stroke();
                }

                // Y tick mark
                ctx.strokeStyle = palette.axis;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(plotX - 5, gy);
                ctx.lineTo(plotX, gy);
                ctx.stroke();

                ctx.fillStyle = palette.subText;
                ctx.font = `500 11px ${fontSans}`;
                ctx.textAlign = 'right';
                ctx.textBaseline = 'middle';
                ctx.fillText(String(yVal), plotX - 9, gy);
            }

            // Build spline control points anchored smoothly at both ends
            const controlPoints = [];
            const firstBin = bins[0];
            const lastBin = bins[bins.length - 1];
            controlPoints.push({ x: firstBin.start - binSize * 0.5, y: 0 });
            for (const b of bins) {
                controlPoints.push({ x: b.mid, y: b.count });
            }
            controlPoints.push({ x: lastBin.end + binSize * 0.5, y: 0 });

            const spline = BellCurveMath.createMonotoneSpline(controlPoints);

            // Optional translucent bar histogram behind the smooth curve
            if (showHistogram) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(plotX, plotY, plotW, plotH);
                ctx.clip();
                for (const b of bins) {
                    if (b.count <= 0) continue;
                    const bx1 = toX(b.start);
                    const bx2 = toX(b.end);
                    const bw = Math.max(2, bx2 - bx1 - 2);
                    const by = toY(b.count);
                    const bh = Math.max(0, baseY - by);
                    ctx.fillStyle = b.index === hoverBinIndex ? palette.curveFillTop : palette.histFill;
                    ctx.strokeStyle = palette.histStroke;
                    ctx.lineWidth = 1;
                    ctx.fillRect(bx1 + 1, by, bw, bh);
                    ctx.strokeRect(bx1 + 1, by, bw, bh);
                }
                ctx.restore();
            }

            // Sample smooth curve across [xMin, xMax]
            const samples = 260;
            const curvePts = [];
            for (let i = 0; i <= samples; i++) {
                const sx = xMin + (i / samples) * (xMax - xMin);
                const sy = spline(sx);
                curvePts.push({ x: toX(sx), y: toY(sy) });
            }

            ctx.save();
            ctx.beginPath();
            ctx.rect(plotX, plotY - 4, plotW, plotH + 4);
            ctx.clip();

            // Shaded fill under the smooth curve
            const grad = ctx.createLinearGradient(0, toY(maxBinCount), 0, baseY);
            grad.addColorStop(0, palette.curveFillTop);
            grad.addColorStop(1, palette.curveFillBottom);

            ctx.beginPath();
            ctx.moveTo(curvePts[0].x, baseY);
            for (const pt of curvePts) {
                ctx.lineTo(pt.x, pt.y);
            }
            ctx.lineTo(curvePts[curvePts.length - 1].x, baseY);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();

            // Dashed vertical mean line from X-axis up to the curve
            const meanX = toX(stats.mean);
            const meanCurveY = toY(spline(stats.mean));
            if (meanX >= plotX && meanX <= plotX + plotW) {
                ctx.strokeStyle = palette.meanLine;
                ctx.lineWidth = 1.8;
                ctx.setLineDash([5, 5]);
                ctx.beginPath();
                ctx.moveTo(meanX, baseY);
                ctx.lineTo(meanX, meanCurveY);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // Smooth curve outline stroke
            ctx.beginPath();
            for (let i = 0; i < curvePts.length; i++) {
                if (i === 0) ctx.moveTo(curvePts[i].x, curvePts[i].y);
                else ctx.lineTo(curvePts[i].x, curvePts[i].y);
            }
            ctx.strokeStyle = palette.curveStroke;
            ctx.lineWidth = 2.8;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.restore();

            // Mean callout with arrow pointing to the mean position on the curve
            if (meanX >= plotX && meanX <= plotX + plotW) {
                const arrowTipY = Math.max(plotY + 8, Math.min(baseY - 18, meanCurveY - (showLabels ? 20 : 8)));
                const arrowTopY = Math.max(headerHeight + 20, arrowTipY - 16);
                ctx.strokeStyle = palette.meanLine;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(meanX, arrowTopY);
                ctx.lineTo(meanX, arrowTipY);
                ctx.moveTo(meanX - 4, arrowTipY - 5);
                ctx.lineTo(meanX, arrowTipY);
                ctx.lineTo(meanX + 4, arrowTipY - 5);
                ctx.stroke();

                const meanText = translate('r.bellMeanCallout', {
                    mean: this.formatScoreWithUnit(stats.mean, series)
                });
                ctx.font = `600 ${cssWidth < 460 ? 11 : 12.5}px ${fontSans}`;
                const tw = ctx.measureText(meanText).width;
                const labelX = Math.max(plotX + tw / 2, Math.min(plotX + plotW - tw / 2, meanX));
                ctx.fillStyle = palette.meanLabel;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(meanText, labelX, arrowTopY - 3);
            }

            // Data dots & optional exact headcount labels at non-zero bins
            const placedLabels = [];
            for (const b of bins) {
                if (b.count <= 0) continue;
                if (b.mid < xMin || b.mid > xMax) continue;
                const px = toX(b.mid);
                const py = toY(b.count);
                const isHover = b.index === hoverBinIndex;

                // Subtle point dot on the curve
                ctx.beginPath();
                ctx.arc(px, py, isHover ? 5.5 : 3.5, 0, Math.PI * 2);
                ctx.fillStyle = palette.dotFill;
                ctx.fill();
                ctx.strokeStyle = palette.dotStroke;
                ctx.lineWidth = isHover ? 2 : 1.5;
                ctx.stroke();

                if (showLabels) {
                    const tooClose = placedLabels.some(pl => Math.abs(pl.x - px) < 22 && Math.abs(pl.y - py) < 16);
                    if (!tooClose || isHover) {
                        placedLabels.push({ x: px, y: py });
                        ctx.font = `700 ${isHover ? 12 : 11}px ${fontSans}`;
                        ctx.textAlign = 'center';
                        ctx.textBaseline = 'bottom';
                        ctx.lineJoin = 'round';
                        ctx.strokeStyle = palette.bg;
                        ctx.lineWidth = 3.5;
                        ctx.strokeText(String(b.count), px, py - 7);
                        ctx.fillStyle = palette.tickText;
                        ctx.fillText(String(b.count), px, py - 7);
                    }
                }
            }

            // Axes lines (L-shape: Y-axis + X-axis)
            ctx.strokeStyle = palette.axis;
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.moveTo(plotX, plotY);
            ctx.lineTo(plotX, baseY);
            ctx.lineTo(plotX + plotW, baseY);
            ctx.stroke();

            // X-axis score ticks
            const span = xMax - xMin;
            const desiredTicks = cssWidth < 440 ? 5 : 10;
            const rawXStep = span / desiredTicks;
            const xCandidates = maxScore === 100
                ? [5, 10, 20, 25]
                : [5, 10, 15, 20, 25, 30, 50, 60, 100];
            const xStep = xCandidates.find(c => c >= rawXStep) || Math.ceil(rawXStep / 10) * 10;
            const firstTick = Math.ceil(xMin / xStep) * xStep;

            for (let xVal = firstTick; xVal <= xMax + 1e-6; xVal += xStep) {
                const tx = toX(xVal);
                ctx.strokeStyle = palette.axis;
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.moveTo(tx, baseY);
                ctx.lineTo(tx, baseY + 5);
                ctx.stroke();

                ctx.fillStyle = palette.tickText;
                ctx.font = `500 11px ${fontSans}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText(this.formatScore(xVal, series), tx, baseY + 9);
            }

            // X-axis title ("分數")
            ctx.fillStyle = palette.subText;
            ctx.font = `600 11.5px ${fontSans}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'bottom';
            ctx.fillText(
                series.useRaw ? translate('r.scoreAxisLabel') : `${translate('r.scoreAxisLabel')} (%)`,
                plotX + plotW / 2,
                cssHeight - 4
            );

            // Interactive hover guide & tooltip
            if (hoverBinIndex >= 0 && hoverBinIndex < bins.length) {
                const hb = bins[hoverBinIndex];
                const hx = toX(hb.mid);
                const hy = toY(hb.count);

                ctx.strokeStyle = palette.hoverLine;
                ctx.lineWidth = 1;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(hx, plotY);
                ctx.lineTo(hx, baseY);
                ctx.stroke();
                ctx.setLineDash([]);

                const pctOfClass = stats.n > 0 ? ((hb.count / stats.n) * 100).toFixed(1) : '0.0';
                const line1 = `${translate('r.scoreAxisLabel')} ${this.formatBinRange(hb, series)}`;
                const line2 = `${translate('r.bellTooltipCount', { count: hb.count, pct: pctOfClass })}`;

                ctx.font = `600 11.5px ${fontSans}`;
                const w1 = ctx.measureText(line1).width;
                ctx.font = `500 11px ${fontSans}`;
                const w2 = ctx.measureText(line2).width;
                const boxW = Math.max(w1, w2) + 20;
                const boxH = 44;

                let bx = hx + 12;
                if (bx + boxW > plotX + plotW) bx = hx - boxW - 12;
                bx = Math.max(plotX + 4, bx);
                const by = Math.max(plotY + 4, Math.min(baseY - boxH - 4, hy - boxH / 2));

                ctx.fillStyle = palette.tooltipBg;
                this._roundRect(ctx, bx, by, boxW, boxH, 7);
                ctx.fill();
                ctx.strokeStyle = palette.tooltipBorder;
                ctx.lineWidth = 1;
                ctx.stroke();

                ctx.fillStyle = palette.tooltipText;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.font = `600 11.5px ${fontSans}`;
                ctx.fillText(line1, bx + 10, by + 7);
                ctx.font = `500 11px ${fontSans}`;
                ctx.fillText(line2, bx + 10, by + 24);
            }

            ctx.restore();

            return { plotX, plotY, plotW, plotH, xMin, xMax, bins };
        },

        /**
         * Attach interactive hover tooltip handlers to a rendered bell curve canvas.
         */
        bindInteractive(canvas, series, getOptions) {
            if (!canvas || !series) return;
            let layout = this.draw(canvas, series, getOptions());
            let activeHover = -1;

            const onMove = event => {
                if (!layout) return;
                const rect = canvas.getBoundingClientRect();
                const mx = event.clientX - rect.left;
                const my = event.clientY - rect.top;

                if (mx < layout.plotX || mx > layout.plotX + layout.plotW || my < layout.plotY || my > layout.plotY + layout.plotH) {
                    if (activeHover !== -1) {
                        activeHover = -1;
                        layout = this.draw(canvas, series, { ...getOptions(), hoverBinIndex: -1 });
                    }
                    return;
                }

                const scoreAtCursor = layout.xMin + ((mx - layout.plotX) / layout.plotW) * (layout.xMax - layout.xMin);
                let bestIdx = -1;
                let bestDist = Infinity;
                for (const b of layout.bins) {
                    const d = Math.abs(b.mid - scoreAtCursor);
                    if (d < bestDist) {
                        bestDist = d;
                        bestIdx = b.index;
                    }
                }
                if (bestIdx !== activeHover) {
                    activeHover = bestIdx;
                    layout = this.draw(canvas, series, { ...getOptions(), hoverBinIndex: activeHover });
                }
            };

            const onLeave = () => {
                if (activeHover !== -1) {
                    activeHover = -1;
                    layout = this.draw(canvas, series, { ...getOptions(), hoverBinIndex: -1 });
                }
            };

            if (canvas._bellMoveHandler) canvas.removeEventListener('mousemove', canvas._bellMoveHandler);
            if (canvas._bellLeaveHandler) canvas.removeEventListener('mouseleave', canvas._bellLeaveHandler);
            canvas._bellMoveHandler = onMove;
            canvas._bellLeaveHandler = onLeave;
            canvas.addEventListener('mousemove', onMove);
            canvas.addEventListener('mouseleave', onLeave);
        },

        _roundRect(ctx, x, y, w, h, r) {
            ctx.beginPath();
            ctx.moveTo(x + r, y);
            ctx.lineTo(x + w - r, y);
            ctx.quadraticCurveTo(x + w, y, x + w, y + r);
            ctx.lineTo(x + w, y + h - r);
            ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
            ctx.lineTo(x + r, y + h);
            ctx.quadraticCurveTo(x, y + h, x, y + h - r);
            ctx.lineTo(x, y + r);
            ctx.quadraticCurveTo(x, y, x + r, y);
            ctx.closePath();
        },

        downloadPng(series, options = {}) {
            const exportCanvas = document.createElement('canvas');
            this.draw(exportCanvas, series, {
                binMode: options.binMode || 'auto',
                rangeMode: options.rangeMode || 'full',
                theme: options.theme || 'light',
                showHistogram: Boolean(options.showHistogram),
                showLabels: options.showLabels !== false,
                includeHeader: true,
                width: 1100,
                height: 620,
                dpr: 2
            });

            const safe = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_');
            const subSuffix = series.subItem ? `_${safe(series.subItem)}` : '';
            const filename = `ScoreCurve_${safe(series.subject)}${subSuffix}_${safe(series.grade)}_${safe(series.schoolYear)}_${safe(series.termLabel)}.png`;

            const link = document.createElement('a');
            link.download = filename;
            link.href = exportCanvas.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            link.remove();
        }
    };

    /**
     * Dedicated sidebar view: 「分佈曲線」Score (X) vs Headcount (Y) smooth curve gallery.
     */
    const BellCurveView = {
        _lastSeries: [],
        _resizeTimer: null,

        init() {
            const ids = [
                'bell-year-select',
                'bell-grade-select',
                'bell-term-select',
                'bell-subject-select',
                'bell-bin-select',
                'bell-range-select',
                'bell-theme-select',
                'bell-subpapers-toggle',
                'bell-hist-toggle',
                'bell-labels-toggle'
            ];

            document.getElementById('bell-year-select')?.addEventListener('change', () => {
                this._updateDependentSelectors();
                this.render();
            });
            document.getElementById('bell-grade-select')?.addEventListener('change', () => {
                this._updateTermSelector();
                this.render();
            });
            for (const id of ids.slice(2)) {
                document.getElementById(id)?.addEventListener('change', () => this.render());
            }

            window.addEventListener('resize', () => {
                if (!document.getElementById('view-bell')?.classList.contains('active')) return;
                clearTimeout(this._resizeTimer);
                this._resizeTimer = setTimeout(() => this._redrawCanvases(), 120);
            });
        },

        refreshSelectors() {
            const yearSel = document.getElementById('bell-year-select');
            if (!yearSel) return;

            const years = DataManager.getSchoolYears();
            const curYear = yearSel.value;
            yearSel.innerHTML = `<option value="">${translate('r.allYears')}</option>`;
            for (const y of years) {
                yearSel.innerHTML += `<option value="${escapeHtml(y)}">${escapeHtml(y)}</option>`;
            }
            if (curYear && years.includes(curYear)) {
                yearSel.value = curYear;
            } else if (years.length > 0) {
                yearSel.value = years[years.length - 1];
            }

            const subjSel = document.getElementById('bell-subject-select');
            const subjects = DataManager.getAllSubjects();
            const curSubj = subjSel.value;
            const validValues = new Set(['']);
            let subjHtml = `<option value="">${translate('r.allSubjects')}</option>`;
            for (const s of subjects) {
                validValues.add(s);
                subjHtml += `<option value="${escapeHtml(s)}">${escapeHtml(formatSubject(s))}</option>`;
                if (DataManager.isSubPaperSubject(s)) {
                    const subItems = DataManager.getSubItems(s);
                    for (const item of subItems) {
                        const key = DataManager.makeSubjectKey(s, item.name);
                        validValues.add(key);
                        const subLabel = DataManager.formatSubItemLabel(s, item.name);
                        const maxNote = item.maxScore ? ` (${item.maxScore})` : '';
                        subjHtml += `<option value="${escapeHtml(key)}">　└ ${escapeHtml(subLabel)}${escapeHtml(maxNote)}</option>`;
                    }
                }
            }
            subjSel.innerHTML = subjHtml;
            if (curSubj && validValues.has(curSubj)) {
                subjSel.value = curSubj;
            } else if (subjects.length > 0) {
                subjSel.value = subjects.includes('中文') ? '中文' : subjects[0];
            }

            this._updateDependentSelectors();
            this.render();
        },

        _updateDependentSelectors() {
            const year = document.getElementById('bell-year-select')?.value || '';
            const gradeSel = document.getElementById('bell-grade-select');
            if (!gradeSel) return;

            const records = DataManager.getRecords({ schoolYear: year || undefined });
            const grades = [...new Set(records.map(r => r.grade))].sort((a, b) =>
                (parseInt(a.replace(/\D/g, ''), 10) || 0) - (parseInt(b.replace(/\D/g, ''), 10) || 0)
            );
            const curGrade = gradeSel.value;
            gradeSel.innerHTML = `<option value="">${translate('r.allGrades')}</option>`;
            for (const g of grades) {
                gradeSel.innerHTML += `<option value="${escapeHtml(g)}">${escapeHtml(g)}</option>`;
            }
            if (curGrade && grades.includes(curGrade)) {
                gradeSel.value = curGrade;
            } else if (grades.length === 1) {
                gradeSel.value = grades[0];
            }

            this._updateTermSelector();
        },

        _updateTermSelector() {
            const year = document.getElementById('bell-year-select')?.value || '';
            const grade = document.getElementById('bell-grade-select')?.value || '';
            const termSel = document.getElementById('bell-term-select');
            if (!termSel) return;

            const terms = DataManager.getTerms(grade || undefined, year || undefined);
            const curTerm = termSel.value;
            termSel.innerHTML = `<option value="">${translate('r.allTerms')}</option>`;
            for (const term of terms) {
                termSel.innerHTML += `<option value="${escapeHtml(term)}">${escapeHtml(term)}</option>`;
            }
            if (curTerm && terms.includes(curTerm)) {
                termSel.value = curTerm;
            }
        },

        _getDisplayOptions() {
            return {
                binMode: document.getElementById('bell-bin-select')?.value || 'auto',
                rangeMode: document.getElementById('bell-range-select')?.value || 'full',
                theme: document.getElementById('bell-theme-select')?.value || 'light',
                showHistogram: Boolean(document.getElementById('bell-hist-toggle')?.checked),
                showLabels: document.getElementById('bell-labels-toggle')?.checked !== false
            };
        },

        render() {
            const container = document.getElementById('bell-cards-grid');
            const summaryBar = document.getElementById('bell-summary-bar');
            const emptyBox = document.getElementById('bell-empty');
            if (!container) return;

            const filters = {
                schoolYear: document.getElementById('bell-year-select')?.value || '',
                grade: document.getElementById('bell-grade-select')?.value || '',
                termLabel: document.getElementById('bell-term-select')?.value || '',
                subject: document.getElementById('bell-subject-select')?.value || '',
                includeSubPapers: document.getElementById('bell-subpapers-toggle')?.checked !== false
            };

            const seriesList = BellCurveMath.buildSeries(DataManager.records, filters);
            this._lastSeries = seriesList;

            if (seriesList.length === 0) {
                container.innerHTML = '';
                if (summaryBar) summaryBar.classList.add('hidden');
                if (emptyBox) emptyBox.classList.remove('hidden');
                return;
            }

            if (emptyBox) emptyBox.classList.add('hidden');
            if (summaryBar) {
                summaryBar.classList.remove('hidden');
                summaryBar.innerHTML = `
                    <span>${translate('r.bellCountSummary', { count: seriesList.length })}</span>
                    <span class="bell-summary-hint">${translate('r.bellScaleHint')}</span>
                `;
            }

            const opts = this._getDisplayOptions();
            const singleMode = seriesList.length === 1;
            container.classList.toggle('single', singleMode);

            container.innerHTML = seriesList.map((item, idx) => {
                const subjLabel = formatSeriesSubjectTitle(item);
                const subBadge = item.isSubPaper
                    ? `<span class="bell-subpaper-badge">${escapeHtml(translate('r.subPaperBadge'))}</span>`
                    : (SUBPAPER_SUBJECTS.includes(item.subject)
                        ? `<span class="bell-total-badge">${escapeHtml(translate('r.totalBadge'))}</span>`
                        : '');
                const classNote = item.classes.length ? ` · ${item.classes.join(', ')}` : '';
                const meanText = BellCurveRenderer.formatScoreWithUnit(item.stats.mean, item);
                const medianText = BellCurveRenderer.formatScoreWithUnit(item.stats.median, item);
                const rangeText = `${BellCurveRenderer.formatScore(item.stats.min, item)} – ${BellCurveRenderer.formatScore(item.stats.max, item)}`;

                return `
                    <div class="card bell-card ${opts.theme === 'light' ? 'bell-card-light' : ''} ${item.isSubPaper ? 'bell-card-subpaper' : ''}" data-bell-index="${idx}">
                        <div class="card-header bell-card-header">
                            <div class="bell-card-title-group">
                                <h3>${escapeHtml(subjLabel)} ${subBadge} · ${escapeHtml(item.grade)} · ${escapeHtml(item.termLabel)}</h3>
                                <span class="bell-card-meta">${escapeHtml(item.schoolYear)}${escapeHtml(classNote)} · ${translate('r.bellStudentN', { count: item.stats.n })}</span>
                            </div>
                            <button type="button" class="btn-bell-download" data-bell-download="${idx}" title="${escapeHtml(translate('r.bellDownloadPng'))}">
                                <i data-icon="download"></i><span>PNG</span>
                            </button>
                        </div>
                        <div class="bell-canvas-wrap ${singleMode ? 'single' : ''}">
                            <canvas class="bell-canvas" data-bell-canvas="${idx}"></canvas>
                        </div>
                        <div class="bell-metrics-row">
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.studentCount')}</span>
                                <span class="bell-metric-val">${item.stats.n}</span>
                            </div>
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.average')}</span>
                                <span class="bell-metric-val">${escapeHtml(meanText)}</span>
                            </div>
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.bellMedianLabel')}</span>
                                <span class="bell-metric-val">${escapeHtml(medianText)}</span>
                            </div>
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.bellRangeLabel')}</span>
                                <span class="bell-metric-val">${escapeHtml(rangeText)}</span>
                            </div>
                        </div>
                    </div>
                `;
            }).join('');

            // Wire download buttons
            container.querySelectorAll('[data-bell-download]').forEach(btn => {
                btn.addEventListener('click', () => {
                    const idx = Number(btn.dataset.bellDownload);
                    const item = this._lastSeries[idx];
                    if (!item) return;
                    BellCurveRenderer.downloadPng(item, this._getDisplayOptions());
                });
            });

            this._redrawCanvases();
        },

        _redrawCanvases() {
            const container = document.getElementById('bell-cards-grid');
            if (!container || !this._lastSeries.length) return;

            const singleMode = this._lastSeries.length === 1;

            container.querySelectorAll('canvas[data-bell-canvas]').forEach(canvas => {
                const idx = Number(canvas.dataset.bellCanvas);
                const item = this._lastSeries[idx];
                if (!item) return;
                const wrap = canvas.parentElement;
                const width = wrap ? Math.max(300, wrap.clientWidth) : (singleMode ? 880 : 480);
                const height = singleMode ? 390 : 310;
                BellCurveRenderer.bindInteractive(canvas, item, () => ({
                    ...this._getDisplayOptions(),
                    width,
                    height
                }));
            });
        }
    };

    global.BellCurveMath = BellCurveMath;
    global.BellCurveRenderer = BellCurveRenderer;
    global.BellCurveView = BellCurveView;

    if (typeof module !== 'undefined' && module.exports) {
        module.exports = { BellCurveMath, BellCurveRenderer, BellCurveView };
    }
})(typeof window !== 'undefined' ? window : globalThis);
