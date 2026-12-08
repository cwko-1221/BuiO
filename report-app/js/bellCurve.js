/* ========================================
   bellCurve.js — 常態分佈鐘形曲線分析模組
   ======================================== */

(function (global) {
    'use strict';

    const SQRT_2PI = Math.sqrt(2 * Math.PI);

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

    /**
     * Pure math & aggregation helpers for Bell Curve generation.
     * Works identically in browser and Node.js tests.
     */
    const BellCurveMath = {
        normalPdf(x, mean, stdDev) {
            if (!Number.isFinite(stdDev) || stdDev <= 0) return 0;
            const z = (x - mean) / stdDev;
            return Math.exp(-0.5 * z * z) / (stdDev * SQRT_2PI);
        },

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
                    within1Sigma: 0,
                    within1SigmaPct: 0,
                    within2Sigma: 0,
                    within2SigmaPct: 0,
                    scores: [],
                    unit: options.unit || '%',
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
            const min = sorted[0];
            const max = sorted[n - 1];

            let within1Sigma = 0;
            let within2Sigma = 0;
            if (stdDev > 0) {
                for (const v of sorted) {
                    const dist = Math.abs(v - mean);
                    if (dist <= stdDev) within1Sigma++;
                    if (dist <= 2 * stdDev) within2Sigma++;
                }
            } else {
                within1Sigma = n;
                within2Sigma = n;
            }

            return {
                n,
                mean,
                stdDev,
                variance,
                min,
                max,
                median,
                within1Sigma,
                within1SigmaPct: (within1Sigma / n) * 100,
                within2Sigma,
                within2SigmaPct: (within2Sigma / n) * 100,
                scores: sorted,
                unit: options.unit || '%',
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
         * Group records into (schoolYear, grade, termLabel/termCode, subject) cohorts
         * so multiple classes in the same grade combine into one grade-level bell curve.
         */
        buildSeries(records, filters = {}) {
            const list = Array.isArray(records) ? records : [];
            const subjectFilter = filters.subject || '';
            const gradeFilter = filters.grade || '';
            const yearFilter = filters.schoolYear || '';
            const termFilter = filters.termLabel || '';

            const groups = new Map();

            for (const rec of list) {
                if (!rec || !Array.isArray(rec.subjects) || !Array.isArray(rec.students)) continue;
                if (gradeFilter && rec.grade !== gradeFilter) continue;
                if (yearFilter && rec.schoolYear !== yearFilter) continue;
                if (termFilter && rec.termLabel !== termFilter) continue;

                for (const subj of rec.subjects) {
                    if (subjectFilter && subj.name !== subjectFilter) continue;

                    const key = [
                        rec.schoolYear || '',
                        rec.grade || '',
                        rec.termCode || rec.termLabel || '',
                        subj.name || ''
                    ].join('\u001f');

                    if (!groups.has(key)) {
                        groups.set(key, {
                            key,
                            subject: subj.name,
                            schoolYear: rec.schoolYear || '',
                            grade: rec.grade || '',
                            gradeNum: Number.isFinite(rec.gradeNum)
                                ? rec.gradeNum
                                : parseInt(String(rec.grade || '').replace(/\D/g, ''), 10) || 0,
                            termCode: rec.termCode || '',
                            termLabel: rec.termLabel || rec.termCode || '',
                            classes: new Set(),
                            maxScores: new Set(),
                            isGrade: Boolean(subj.isGrade),
                            pctScores: [],
                            rawScores: []
                        });
                    }

                    const group = groups.get(key);
                    if (rec.className) group.classes.add(rec.className);
                    if (subj.maxScore) group.maxScores.add(subj.maxScore);

                    for (const student of rec.students) {
                        const raw = this.getNumericScore(student.scores?.[subj.name]?.total);
                        if (raw === null) continue;
                        const effectiveMax = subj.maxScore || 100;
                        const pct = (raw / effectiveMax) * 100;
                        group.pctScores.push(pct);
                        group.rawScores.push(raw);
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
                const stats = this.computeStats(g.pctScores, {
                    unit: '%',
                    maxScore: consistentMaxScore || 100
                });
                const rawStats = consistentMaxScore
                    ? this.computeStats(g.rawScores, { unit: '', maxScore: consistentMaxScore })
                    : null;

                result.push({
                    key: g.key,
                    subject: g.subject,
                    schoolYear: g.schoolYear,
                    grade: g.grade,
                    gradeNum: g.gradeNum,
                    termCode: g.termCode,
                    termLabel: g.termLabel,
                    classes: [...g.classes].sort(),
                    isGrade: g.isGrade,
                    consistentMaxScore,
                    stats,
                    rawStats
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
                return a.subject.localeCompare(b.subject, 'zh-Hant');
            });

            return result;
        },

        buildHistogram(scores, xMin, xMax, binCount) {
            const n = scores.length;
            if (n === 0 || xMax <= xMin) return [];
            const count = Math.max(5, Math.min(20, binCount || 10));
            const binWidth = (xMax - xMin) / count;
            const bins = Array.from({ length: count }, (_, i) => ({
                start: xMin + i * binWidth,
                end: xMin + (i + 1) * binWidth,
                count: 0,
                density: 0
            }));

            for (const v of scores) {
                if (v < xMin || v > xMax) continue;
                let idx = Math.floor((v - xMin) / binWidth);
                if (idx >= count) idx = count - 1;
                if (idx < 0) idx = 0;
                bins[idx].count++;
            }

            for (const b of bins) {
                b.density = b.count / (n * binWidth);
            }
            return bins;
        }
    };

    /**
     * High-DPI Canvas renderer for classic Bell Curve charts.
     */
    const BellCurveRenderer = {
        getPalette(theme) {
            if (theme === 'dark') {
                return {
                    bg: '#131D31',
                    curveStroke: '#60A5FA',
                    curveFillTop: 'rgba(96, 165, 250, 0.36)',
                    curveFillBottom: 'rgba(56, 189, 248, 0.08)',
                    meanLine: '#93C5FD',
                    sigmaLine: 'rgba(148, 163, 184, 0.25)',
                    axis: '#CBD5E1',
                    tickText: '#F8FAFC',
                    subText: '#94A3B8',
                    mutedText: '#64748B',
                    titleText: '#F8FAFC',
                    histFill: 'rgba(99, 102, 241, 0.28)',
                    histStroke: 'rgba(129, 140, 248, 0.7)',
                    badgeBg: 'rgba(56, 189, 248, 0.14)',
                    badgeText: '#BAE6FD',
                    grid: 'rgba(255, 255, 255, 0.06)'
                };
            }
            // Light / report paper style — matches the classic blue bell-curve reference image
            return {
                bg: '#FFFFFF',
                curveStroke: '#1E40AF',
                curveFillTop: 'rgba(147, 197, 253, 0.62)',
                curveFillBottom: 'rgba(191, 219, 254, 0.32)',
                meanLine: '#1E40AF',
                sigmaLine: 'rgba(30, 64, 175, 0.16)',
                axis: '#0F172A',
                tickText: '#0F172A',
                subText: '#475569',
                mutedText: '#94A3B8',
                titleText: '#0F172A',
                histFill: 'rgba(37, 99, 235, 0.16)',
                histStroke: 'rgba(30, 64, 175, 0.45)',
                badgeBg: '#EFF6FF',
                badgeText: '#1E40AF',
                grid: 'rgba(15, 23, 42, 0.06)'
            };
        },

        formatScoreValue(pct, series) {
            const pctStr = pct.toFixed(1) + '%';
            if (series.consistentMaxScore && series.consistentMaxScore !== 100 && !series.isGrade) {
                const raw = (pct / 100) * series.consistentMaxScore;
                return `${pctStr} (${raw.toFixed(1)})`;
            }
            return pctStr;
        },

        formatCompactScore(pct, series) {
            if (series.consistentMaxScore && series.consistentMaxScore !== 100 && !series.isGrade) {
                return ((pct / 100) * series.consistentMaxScore).toFixed(0);
            }
            return pct.toFixed(1) + '%';
        },

        /**
         * Draw a bell curve onto a canvas element.
         * @param {HTMLCanvasElement} canvas
         * @param {object} series - Item from BellCurveMath.buildSeries
         * @param {object} options
         *   - scaleMode: 'standard' (μ ± 3.5σ) | 'fixed' (0–100%)
         *   - theme: 'light' | 'dark'
         *   - showHistogram: boolean
         *   - sharedMaxDensity: number | null (for fixed-scale cross-card comparison)
         *   - includeHeader: boolean (true when exporting standalone PNG)
         *   - width: number (CSS px, optional)
         *   - height: number (CSS px, optional)
         */
        draw(canvas, series, options = {}) {
            if (!canvas || !series) return;
            const scaleMode = options.scaleMode || 'standard';
            const theme = options.theme || 'light';
            const showHistogram = Boolean(options.showHistogram);
            const includeHeader = Boolean(options.includeHeader);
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
            const { stats } = series;
            const { mean, stdDev, n } = stats;

            // Background
            ctx.fillStyle = palette.bg;
            ctx.fillRect(0, 0, cssWidth, cssHeight);

            const headerHeight = includeHeader ? 64 : 0;
            if (includeHeader) {
                const subjLabel = formatSubject(series.subject);
                const classNote = series.classes.length ? ` (${series.classes.join(', ')})` : '';
                const title = `${subjLabel} · ${series.grade}${classNote} · ${series.schoolYear} · ${series.termLabel}`;
                ctx.fillStyle = palette.titleText;
                ctx.font = `700 18px ${fontSans}`;
                ctx.textAlign = 'left';
                ctx.textBaseline = 'top';
                ctx.fillText(title, 28, 18);

                const sub = `n = ${n}   |   μ = ${this.formatScoreValue(mean, series)}   |   σ = ${stdDev.toFixed(1)}%` +
                    (series.rawStats && series.consistentMaxScore !== 100 && !series.isGrade
                        ? ` (${series.rawStats.stdDev.toFixed(1)})` : '') +
                    `   |   ±1σ: ${stats.within1SigmaPct.toFixed(1)}% (${stats.within1Sigma})`;
                ctx.fillStyle = palette.subText;
                ctx.font = `500 12px ${fontSans}`;
                ctx.fillText(sub, 28, 43);
            }

            const padLeft = Math.max(24, Math.round(cssWidth * 0.055));
            const padRight = Math.max(24, Math.round(cssWidth * 0.055));
            const padTop = headerHeight + (cssHeight < 300 ? 52 : 62);
            const padBottom = scaleMode === 'fixed' ? 58 : 64;

            const plotX = padLeft;
            const plotY = padTop;
            const plotW = Math.max(120, cssWidth - padLeft - padRight);
            const plotH = Math.max(100, cssHeight - padTop - padBottom);
            const baseY = plotY + plotH;

            // Zero-variance edge case (all students have the same score or n < 2)
            if (n === 0 || stdDev <= 1e-6) {
                this._drawZeroVariance(ctx, {
                    plotX, plotY, plotW, plotH, baseY, palette, fontSans, series
                });
                ctx.restore();
                return;
            }

            // Domain along X
            let xMin, xMax;
            if (scaleMode === 'fixed') {
                xMin = 0;
                xMax = 100;
            } else {
                const span = 3.55 * stdDev;
                xMin = mean - span;
                xMax = mean + span;
            }

            const toX = x => plotX + ((x - xMin) / (xMax - xMin)) * plotW;

            // Compute density max
            const curvePeak = BellCurveMath.normalPdf(mean, mean, stdDev);
            let maxDensity = (scaleMode === 'fixed' && options.sharedMaxDensity)
                ? Math.max(options.sharedMaxDensity, curvePeak)
                : curvePeak;

            let histBins = [];
            if (showHistogram) {
                const histMin = scaleMode === 'fixed' ? 0 : Math.max(0, Math.floor((mean - 3.5 * stdDev) / 5) * 5);
                const histMax = scaleMode === 'fixed' ? 100 : Math.min(100, Math.ceil((mean + 3.5 * stdDev) / 5) * 5);
                const desiredBins = scaleMode === 'fixed' ? 20 : Math.max(8, Math.min(14, Math.round(Math.sqrt(n) * 1.8)));
                histBins = BellCurveMath.buildHistogram(stats.scores, histMin, Math.max(histMin + 5, histMax), desiredBins);
                for (const b of histBins) {
                    if (b.density > maxDensity) maxDensity = b.density;
                }
            }

            const yScale = (plotH * 0.94) / maxDensity;
            const toY = density => baseY - density * yScale;

            // Subtle horizontal guide lines
            ctx.strokeStyle = palette.grid;
            ctx.lineWidth = 1;
            for (let g = 1; g <= 3; g++) {
                const gy = baseY - (plotH * g) / 3.5;
                ctx.beginPath();
                ctx.moveTo(plotX, gy);
                ctx.lineTo(plotX + plotW, gy);
                ctx.stroke();
            }

            // Optional actual-score histogram behind the curve
            if (showHistogram && histBins.length > 0) {
                ctx.save();
                ctx.beginPath();
                ctx.rect(plotX, plotY - 4, plotW, plotH + 4);
                ctx.clip();
                for (const bin of histBins) {
                    if (bin.count <= 0) continue;
                    const bx1 = toX(bin.start);
                    const bx2 = toX(bin.end);
                    const bw = Math.max(2, bx2 - bx1 - 1.5);
                    const by = toY(bin.density);
                    const bh = Math.max(0, baseY - by);
                    ctx.fillStyle = palette.histFill;
                    ctx.strokeStyle = palette.histStroke;
                    ctx.lineWidth = 1;
                    ctx.fillRect(bx1 + 0.75, by, bw, bh);
                    ctx.strokeRect(bx1 + 0.75, by, bw, bh);
                }
                ctx.restore();
            }

            // Sample dense points for smooth bell curve (extra dense near mean for small sigma)
            const samples = 280;
            const points = [];
            for (let i = 0; i <= samples; i++) {
                const x = xMin + (i / samples) * (xMax - xMin);
                const y = toY(BellCurveMath.normalPdf(x, mean, stdDev));
                points.push({ x: toX(x), y });
            }

            // Shaded fill under curve
            const grad = ctx.createLinearGradient(0, toY(curvePeak), 0, baseY);
            grad.addColorStop(0, palette.curveFillTop);
            grad.addColorStop(1, palette.curveFillBottom);

            ctx.save();
            ctx.beginPath();
            ctx.rect(plotX, plotY - 6, plotW, plotH + 6);
            ctx.clip();

            ctx.beginPath();
            ctx.moveTo(points[0].x, baseY);
            for (const pt of points) {
                ctx.lineTo(pt.x, pt.y);
            }
            ctx.lineTo(points[points.length - 1].x, baseY);
            ctx.closePath();
            ctx.fillStyle = grad;
            ctx.fill();

            // Subtle vertical guides at ±1σ, ±2σ, ±3σ inside shaded region
            const sigmaOffsets = [-3, -2, -1, 1, 2, 3];
            ctx.strokeStyle = palette.sigmaLine;
            ctx.lineWidth = 1;
            ctx.setLineDash([3, 4]);
            for (const k of sigmaOffsets) {
                const sxVal = mean + k * stdDev;
                if (sxVal < xMin || sxVal > xMax) continue;
                const sx = toX(sxVal);
                const sy = toY(BellCurveMath.normalPdf(sxVal, mean, stdDev));
                ctx.beginPath();
                ctx.moveTo(sx, baseY);
                ctx.lineTo(sx, sy);
                ctx.stroke();
            }
            ctx.setLineDash([]);

            // Dashed vertical mean line from baseline up to the peak
            const meanX = toX(mean);
            const peakY = toY(curvePeak);
            if (meanX >= plotX && meanX <= plotX + plotW) {
                ctx.beginPath();
                ctx.strokeStyle = palette.meanLine;
                ctx.lineWidth = 2;
                ctx.setLineDash([6, 6]);
                ctx.moveTo(meanX, baseY);
                ctx.lineTo(meanX, peakY);
                ctx.stroke();
                ctx.setLineDash([]);
            }

            // Bell curve outline stroke
            ctx.beginPath();
            for (let i = 0; i < points.length; i++) {
                if (i === 0) ctx.moveTo(points[i].x, points[i].y);
                else ctx.lineTo(points[i].x, points[i].y);
            }
            ctx.strokeStyle = palette.curveStroke;
            ctx.lineWidth = 2.6;
            ctx.lineJoin = 'round';
            ctx.lineCap = 'round';
            ctx.stroke();

            ctx.restore();

            // Peak callout arrow & label ("Mean - peak of the curve")
            if (meanX >= plotX && meanX <= plotX + plotW) {
                const arrowTipY = Math.max(headerHeight + 34, peakY - 4);
                const arrowTopY = Math.max(headerHeight + 20, arrowTipY - 16);

                ctx.strokeStyle = palette.axis;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.moveTo(meanX, arrowTopY);
                ctx.lineTo(meanX, arrowTipY);
                // Arrowhead
                ctx.moveTo(meanX - 4.5, arrowTipY - 6);
                ctx.lineTo(meanX, arrowTipY);
                ctx.lineTo(meanX + 4.5, arrowTipY - 6);
                ctx.stroke();

                const meanLabel = translate('r.bellMeanPeak', {
                    mean: this.formatScoreValue(mean, series)
                });
                ctx.font = `600 ${cssWidth < 460 ? 11.5 : 13}px ${fontSans}`;
                const textW = ctx.measureText(meanLabel).width;
                const clampedLabelX = Math.max(
                    plotX + textW / 2,
                    Math.min(plotX + plotW - textW / 2, meanX)
                );
                ctx.fillStyle = palette.tickText;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'bottom';
                ctx.fillText(meanLabel, clampedLabelX, arrowTopY - 4);
            }

            // Horizontal baseline axis
            ctx.strokeStyle = palette.axis;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(plotX, baseY);
            ctx.lineTo(plotX + plotW, baseY);
            ctx.stroke();

            // X-axis ticks & labels
            if (scaleMode === 'standard') {
                const ticks = [
                    { k: -3, label: '−3σ' },
                    { k: -2, label: '−2σ' },
                    { k: -1, label: '−1σ' },
                    { k: 0,  label: 'μ'   },
                    { k: 1,  label: '+1σ' },
                    { k: 2,  label: '+2σ' },
                    { k: 3,  label: '+3σ' }
                ];
                const compact = cssWidth < 460;
                for (const tk of ticks) {
                    const val = mean + tk.k * stdDev;
                    const tx = toX(val);
                    // Tick mark crossing baseline (matches reference image)
                    ctx.strokeStyle = palette.axis;
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.moveTo(tx, baseY - 5);
                    ctx.lineTo(tx, baseY + 5);
                    ctx.stroke();

                    // Sigma label
                    ctx.fillStyle = tk.k === 0 ? palette.curveStroke : palette.tickText;
                    ctx.font = `${tk.k === 0 ? '700' : '600'} ${compact ? 11.5 : 13}px ${fontSans}`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillText(tk.label, tx, baseY + 10);

                    // Corresponding actual score underneath
                    const outOfBounds = val < 0 || val > 100;
                    ctx.fillStyle = outOfBounds ? palette.mutedText : palette.subText;
                    ctx.font = `500 ${compact ? 9.5 : 11}px ${fontSans}`;
                    ctx.fillText(this.formatCompactScore(val, series), tx, baseY + (compact ? 26 : 29));
                }
            } else {
                // Fixed 0–100% scale: draw percentage ticks along the bottom,
                // plus highlight μ and non-overlapping ±σ markers
                const step = cssWidth < 420 ? 20 : 10;
                for (let pct = 0; pct <= 100; pct += step) {
                    const tx = toX(pct);
                    ctx.strokeStyle = palette.axis;
                    ctx.lineWidth = 1.2;
                    ctx.beginPath();
                    ctx.moveTo(tx, baseY - 4);
                    ctx.lineTo(tx, baseY + 4);
                    ctx.stroke();

                    ctx.fillStyle = palette.subText;
                    ctx.font = `500 11px ${fontSans}`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillText(`${pct}%`, tx, baseY + 9);
                }

                // Place μ and ±1σ/±2σ markers below percentage labels when spacing permits
                const sigmaMarks = [
                    { k: 0, label: 'μ' },
                    { k: -1, label: '−1σ' },
                    { k: 1, label: '+1σ' },
                    { k: -2, label: '−2σ' },
                    { k: 2, label: '+2σ' },
                    { k: -3, label: '−3σ' },
                    { k: 3, label: '+3σ' }
                ];
                const placedXs = [];
                for (const mk of sigmaMarks) {
                    const val = mean + mk.k * stdDev;
                    if (val < 0 || val > 100) continue;
                    const tx = toX(val);
                    if (placedXs.some(px => Math.abs(px - tx) < 34)) continue;
                    placedXs.push(tx);

                    ctx.strokeStyle = mk.k === 0 ? palette.curveStroke : palette.subText;
                    ctx.lineWidth = mk.k === 0 ? 2 : 1.2;
                    ctx.beginPath();
                    ctx.moveTo(tx, baseY - 6);
                    ctx.lineTo(tx, baseY + 6);
                    ctx.stroke();

                    ctx.fillStyle = mk.k === 0 ? palette.curveStroke : palette.tickText;
                    ctx.font = `${mk.k === 0 ? '700' : '600'} 11px ${fontSans}`;
                    ctx.textAlign = 'center';
                    ctx.textBaseline = 'top';
                    ctx.fillText(mk.label, tx, baseY + 26);
                }
            }

            // Corner SD badge in fixed mode so teachers immediately see σ
            if (scaleMode === 'fixed') {
                const badgeText = `σ = ${stdDev.toFixed(1)}%`;
                ctx.font = `600 11px ${fontSans}`;
                const bw = ctx.measureText(badgeText).width + 16;
                const bx = plotX + plotW - bw;
                const by = headerHeight + 12;
                ctx.fillStyle = palette.badgeBg;
                this._roundRect(ctx, bx, by, bw, 24, 6);
                ctx.fill();
                ctx.fillStyle = palette.badgeText;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'middle';
                ctx.fillText(badgeText, bx + bw / 2, by + 12);
            }

            ctx.restore();
        },

        _drawZeroVariance(ctx, { plotX, plotY, plotW, plotH, baseY, palette, fontSans, series }) {
            const centerX = plotX + plotW / 2;

            ctx.strokeStyle = palette.axis;
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.moveTo(plotX, baseY);
            ctx.lineTo(plotX + plotW, baseY);
            ctx.stroke();

            if (series.stats.n > 0) {
                ctx.strokeStyle = palette.curveStroke;
                ctx.lineWidth = 3;
                ctx.setLineDash([6, 5]);
                ctx.beginPath();
                ctx.moveTo(centerX, baseY);
                ctx.lineTo(centerX, plotY + 20);
                ctx.stroke();
                ctx.setLineDash([]);

                ctx.fillStyle = palette.tickText;
                ctx.font = `700 13px ${fontSans}`;
                ctx.textAlign = 'center';
                ctx.textBaseline = 'top';
                ctx.fillText(`μ = ${this.formatScoreValue(series.stats.mean, series)}`, centerX, baseY + 10);
            }

            ctx.fillStyle = palette.subText;
            ctx.font = `500 13px ${fontSans}`;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(
                series.stats.n === 0 ? translate('r.bellNoData') : translate('r.bellZeroStd'),
                centerX,
                plotY + plotH / 2
            );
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
            const theme = options.theme || 'light';
            this.draw(exportCanvas, series, {
                scaleMode: options.scaleMode || 'standard',
                theme,
                showHistogram: Boolean(options.showHistogram),
                sharedMaxDensity: options.sharedMaxDensity || null,
                includeHeader: true,
                width: 1100,
                height: 620,
                dpr: 2
            });

            const safe = s => String(s || '').replace(/[\\/:*?"<>|\s]+/g, '_');
            const filename = `BellCurve_${safe(series.subject)}_${safe(series.grade)}_${safe(series.schoolYear)}_${safe(series.termLabel)}.png`;

            const link = document.createElement('a');
            link.download = filename;
            link.href = exportCanvas.toDataURL('image/png');
            document.body.appendChild(link);
            link.click();
            link.remove();
        }
    };

    /**
     * Dedicated sidebar view: 「常態分佈」Bell Curve gallery & generator.
     * Supports filtering by any combination of 學年, 年級, 學段, 科目.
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
                'bell-scale-select',
                'bell-theme-select',
                'bell-hist-toggle'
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
            subjSel.innerHTML = `<option value="">${translate('r.allSubjects')}</option>`;
            for (const s of subjects) {
                subjSel.innerHTML += `<option value="${escapeHtml(s)}">${escapeHtml(formatSubject(s))}</option>`;
            }
            if (curSubj && subjects.includes(curSubj)) {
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
                scaleMode: document.getElementById('bell-scale-select')?.value || 'standard',
                theme: document.getElementById('bell-theme-select')?.value || 'light',
                showHistogram: Boolean(document.getElementById('bell-hist-toggle')?.checked)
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
                subject: document.getElementById('bell-subject-select')?.value || ''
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
                const subjLabel = formatSubject(item.subject);
                const classNote = item.classes.length ? ` · ${item.classes.join(', ')}` : '';
                const meanText = BellCurveRenderer.formatScoreValue(item.stats.mean, item);
                const sdText = item.stats.stdDev.toFixed(1) + '%' +
                    (item.rawStats && item.consistentMaxScore !== 100 && !item.isGrade
                        ? ` (${item.rawStats.stdDev.toFixed(1)})` : '');
                const rangeText = `${item.stats.min.toFixed(1)}% – ${item.stats.max.toFixed(1)}%`;

                return `
                    <div class="card bell-card ${opts.theme === 'light' ? 'bell-card-light' : ''}" data-bell-index="${idx}">
                        <div class="card-header bell-card-header">
                            <div class="bell-card-title-group">
                                <h3>${escapeHtml(subjLabel)} · ${escapeHtml(item.grade)} · ${escapeHtml(item.termLabel)}</h3>
                                <span class="bell-card-meta">${escapeHtml(item.schoolYear)}${escapeHtml(classNote)} · ${translate('r.bellStudentN', { count: item.stats.n })}</span>
                            </div>
                            <button type="button" class="btn-bell-download" data-bell-download="${idx}" title="${escapeHtml(translate('r.bellDownloadPng'))}">
                                ⬇️ <span>PNG</span>
                            </button>
                        </div>
                        <div class="bell-canvas-wrap ${singleMode ? 'single' : ''}">
                            <canvas class="bell-canvas" data-bell-canvas="${idx}"></canvas>
                        </div>
                        <div class="bell-metrics-row">
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.bellMeanLabel')}</span>
                                <span class="bell-metric-val">${escapeHtml(meanText)}</span>
                            </div>
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.bellStdLabel')}</span>
                                <span class="bell-metric-val">${escapeHtml(sdText)}</span>
                            </div>
                            <div class="bell-metric">
                                <span class="bell-metric-label">${translate('r.bellWithin1Sigma')}</span>
                                <span class="bell-metric-val">${item.stats.within1SigmaPct.toFixed(1)}% (${item.stats.within1Sigma})</span>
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
                    const sharedMaxDensity = this._computeSharedMaxDensity(this._lastSeries);
                    BellCurveRenderer.downloadPng(item, {
                        ...this._getDisplayOptions(),
                        sharedMaxDensity: this._getDisplayOptions().scaleMode === 'fixed' ? sharedMaxDensity : null
                    });
                });
            });

            this._redrawCanvases();
        },

        _computeSharedMaxDensity(seriesList) {
            let maxD = 0;
            for (const item of seriesList) {
                if (item.stats.stdDev > 0) {
                    const d = BellCurveMath.normalPdf(item.stats.mean, item.stats.mean, Math.max(item.stats.stdDev, 3));
                    if (d > maxD) maxD = d;
                }
            }
            return maxD || null;
        },

        _redrawCanvases() {
            const container = document.getElementById('bell-cards-grid');
            if (!container || !this._lastSeries.length) return;

            const opts = this._getDisplayOptions();
            const sharedMaxDensity = opts.scaleMode === 'fixed'
                ? this._computeSharedMaxDensity(this._lastSeries)
                : null;
            const singleMode = this._lastSeries.length === 1;

            container.querySelectorAll('canvas[data-bell-canvas]').forEach(canvas => {
                const idx = Number(canvas.dataset.bellCanvas);
                const item = this._lastSeries[idx];
                if (!item) return;
                const wrap = canvas.parentElement;
                const width = wrap ? Math.max(300, wrap.clientWidth) : (singleMode ? 880 : 480);
                const height = singleMode ? 390 : 300;
                BellCurveRenderer.draw(canvas, item, {
                    ...opts,
                    sharedMaxDensity,
                    width,
                    height
                });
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
