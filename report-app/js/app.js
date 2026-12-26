/* ========================================
   app.js — 主程式（路由、初始化、首頁）
   ======================================== */

// Global chart colors
const CHART_COLORS = [
    '#6366F1', '#06B6D4', '#F59E0B', '#EF4444', '#10B981',
    '#8B5CF6', '#EC4899', '#F97316', '#14B8A6', '#84CC16',
    '#A855F7', '#0EA5E9', '#D946EF', '#22D3EE', '#FB923C',
];

// Global Chart settings
if (window.Chart) {
    Chart.defaults.font.family = "'Inter', 'Noto Sans TC', sans-serif";
    if (window.ChartDataLabels) {
        Chart.register(ChartDataLabels);
        Chart.defaults.plugins.datalabels.display = false;
    }
}

function reportLibrary(src, globalName) {
    let pending;
    let failed = false;
    return () => {
        if (window[globalName]) return Promise.resolve(window[globalName]);
        if (!pending) {
            pending = new Promise((resolve, reject) => {
                const script = document.createElement('script');
                script.src = failed ? src + '?retry=' + Date.now() : src;
                script.dataset.buiOptional = '';
                const fail = () => {
                    failed = true;
                    clearTimeout(timer);
                    script.remove();
                    reject(new Error(`Failed to load ${globalName}`));
                };
                const timer = setTimeout(fail, 20000);
                script.onload = () => {
                    clearTimeout(timer);
                    if (window[globalName]) resolve(window[globalName]);
                    else fail();
                };
                script.onerror = fail;
                document.head.appendChild(script);
            }).catch(error => {
                pending = null;
                throw error;
            });
        }
        return pending;
    };
}

const loadReportXlsx = reportLibrary('https://cdn.sheetjs.com/xlsx-0.20.0/package/dist/xlsx.full.min.js', 'XLSX');
const loadReportPdf = reportLibrary('https://cdnjs.cloudflare.com/ajax/libs/html2pdf.js/0.10.1/html2pdf.bundle.min.js', 'html2pdf');

/* ---------- Navigation ---------- */
function initNavigation() {
    const navItems = document.querySelectorAll('.nav-item');
    navItems.forEach(item => {
        item.addEventListener('click', () => {
            const viewId = item.dataset.view;
            switchView(viewId);
        });
    });
}

function switchView(viewId) {
    // Update nav active state
    document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
    document.querySelector(`.nav-item[data-view="${viewId}"]`)?.classList.add('active');

    // Show/hide views
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(`view-${viewId}`)?.classList.add('active');

    // Trigger view refresh
    if (DataManager.records.length > 0) {
        switch (viewId) {
            case 'student': StudentView.refreshSelectors(); break;
            case 'class': ClassView.refreshSelectors(); break;
            case 'subject': SubjectView.refreshSelectors(); break;
            case 'bell': BellCurveView.refreshSelectors(); break;
            case 'compare': CompareView.refreshSelectors(); break;
        }
    }
}

/* ---------- File Upload ---------- */
function initUpload() {
    const uploadArea = document.getElementById('upload-area');
    const fileInput = document.getElementById('file-input');
    const btnChoose = document.getElementById('btn-choose-files');

    btnChoose.addEventListener('click', (e) => {
        e.stopPropagation();
        fileInput.click();
    });

    uploadArea.addEventListener('click', () => fileInput.click());

    // Drag & drop
    uploadArea.addEventListener('dragover', (e) => {
        e.preventDefault();
        uploadArea.classList.add('drag-over');
    });
    uploadArea.addEventListener('dragleave', () => {
        uploadArea.classList.remove('drag-over');
    });
    uploadArea.addEventListener('drop', (e) => {
        e.preventDefault();
        uploadArea.classList.remove('drag-over');
        if (e.dataTransfer.files.length > 0) {
            handleFiles(e.dataTransfer.files);
        }
    });

    fileInput.addEventListener('change', () => {
        const files = Array.from(fileInput.files);
        fileInput.value = '';
        if (files.length) handleFiles(files);
    });

    // Clear data button
    document.getElementById('btn-clear-data')?.addEventListener('click', async () => {
        if (!confirm(t('r.confirmClear'))) return;
        try {
            const payload = await ReportAPI.clearAll();
            DataManager.setServerData(payload);
            refreshHomeView();
            showToast(t('r.cleared'), 'info');
        } catch (error) {
            showToast(error.message || t('r.clearFailed'), 'error');
        }
    });
}

async function handleFiles(fileList) {
    const files = [...fileList].filter(f =>
        f.name.toLowerCase().endsWith('.xls') || f.name.toLowerCase().endsWith('.xlsx')
    );

    if (files.length === 0) {
        showToast(t('r.pickXls'), 'error');
        return;
    }
    const loadingDone = window.BuiLoading.begin(undefined, { write: true });
    let xlsx;
    try {
        xlsx = await loadReportXlsx();
    } catch (error) {
        loadingDone();
        console.error(error);
        showToast(t('r.xlsxLoadFailed'), 'error');
        return;
    }

    const progress = document.getElementById('upload-progress');
    const progressFill = document.getElementById('progress-fill');
    const progressText = document.getElementById('progress-text');
    progress.classList.remove('hidden');

    let successCount = 0;
    let errorCount = 0;

    for (let i = 0; i < files.length; i++) {
        const file = files[i];
        progressText.textContent = t('r.parsingFile', { name: file.name, n: i + 1, total: files.length });
        progressFill.style.width = ((i + 1) / files.length * 100) + '%';

        try {
            const results = await DataManager.parseFile(file, xlsx);
            if (results.length > 0) {
                const payload = await ReportAPI.uploadFile(file, results);
                DataManager.setServerData(payload);
                successCount++;
            } else {
                errorCount++;
                console.warn(`No valid data in ${file.name}`);
            }
        } catch (e) {
            errorCount++;
            console.error(`Error parsing ${file.name}:`, e);
        }

        // Small delay to allow UI update
        await new Promise(r => setTimeout(r, 50));
    }

    progress.classList.add('hidden');
    progressFill.style.width = '0%';
    loadingDone();

    if (successCount > 0) {
        showToast(t('r.uploaded', { count: successCount }) + (errorCount > 0 ? t('r.uploadedFailed', { count: errorCount }) : ''), 'success');
    } else {
        showToast(t('r.uploadFailed'), 'error');
    }

    refreshHomeView();
}

/* ---------- Home View ---------- */
function refreshHomeView() {
    const overview = document.getElementById('data-overview');
    const stats = DataManager.getOverviewStats();

    if (stats.fileCount === 0) {
        overview.classList.add('hidden');
        return;
    }

    overview.classList.remove('hidden');

    // Update stat cards
    document.querySelector('#stat-files .stat-value').textContent = stats.fileCount;
    document.querySelector('#stat-students .stat-value').textContent = stats.studentCount;
    document.querySelector('#stat-grades .stat-value').textContent = stats.gradeCount;
    document.querySelector('#stat-years .stat-value').textContent = stats.yearCount;

    // Update file table
    const tbody = document.getElementById('data-table-body');
    const files = DataManager.getFileList();

    // Group and sort
    files.sort((a, b) => {
        if (a.filename < b.filename) return -1;
        if (a.filename > b.filename) return 1;
        return a.termLabel.localeCompare(b.termLabel);
    });

    const escapeHtml = value => String(value ?? '').replace(/[&<>"']/g, char => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#039;'
    })[char]);

    tbody.innerHTML = files.map(f => `
        <tr>
            <td>
                ${escapeHtml(f.filename)}
                ${f.originalAvailable
                    ? `<a class="file-source-link" href="/api/report/imports/${encodeURIComponent(f.importId)}/file">${t('r.downloadSource')}</a>`
                    : `<span class="file-source-note">${t('r.preloadedNote')}</span>`}
            </td>
            <td>${escapeHtml(f.schoolYear)}</td>
            <td>${escapeHtml(f.grade)}</td>
            <td>${escapeHtml(f.className)}</td>
            <td>${escapeHtml(f.termLabel)}</td>
            <td class="num">${f.studentCount}</td>
            <td class="num">${f.subjectCount}</td>
        </tr>
    `).join('');
}

/* ---------- PDF Export ---------- */
function initExport() {
    const exportButton = document.getElementById('btn-export-pdf');
    exportButton?.addEventListener('click', async () => {
        const activeView = document.querySelector('.view.active');
        if (!activeView || exportButton.disabled) return;

        exportButton.disabled = true;
        showToast(t('r.generatingPdf'), 'info');

        const opt = {
            margin: [10, 10, 10, 10],
            filename: t('r.pdfName'),
            image: { type: 'jpeg', quality: 0.95 },
            html2canvas: { scale: 2, backgroundColor: '#1E293B', useCORS: true },
            jsPDF: { unit: 'mm', format: 'a4', orientation: 'landscape' }
        };

        try {
            const html2pdf = await loadReportPdf();
            await html2pdf().set(opt).from(activeView).save();
            showToast(t('r.pdfDone'), 'success');
        } catch (error) {
            console.error(error);
            showToast(t('r.pdfFailed'), 'error');
        } finally {
            exportButton.disabled = false;
        }
    });
}

/* ---------- Toast ---------- */
function showToast(message, type = 'info') {
    if (window.BuiLoading?.notify(message)) return;
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.className = `toast ${type}`;
    toast.classList.remove('hidden');

    clearTimeout(toast._timer);
    toast._timer = setTimeout(() => {
        toast.classList.add('hidden');
    }, 3000);
}

/* ---------- Initialize ---------- */
document.addEventListener('DOMContentLoaded', () => {
    initNavigation();
    initAuth();

    // Check if authenticated before fully loading data
    if (sessionStorage.getItem('authenticated') === 'true') {
        loadInitialData();
    }
});

/** Form authentication lock */
function initAuth() {
    let overlay = document.getElementById('auth-overlay');
    if (!overlay) {
        // Fallback dynamically create HTML if heavily cached
        overlay = document.createElement('div');
        overlay.id = 'auth-overlay';
        overlay.className = 'auth-overlay';
        overlay.innerHTML = `
        <div class="auth-box">
            <div class="auth-icon"><i data-icon="lock"></i></div>
            <h2 class="auth-title">${t('r.locked')}</h2>
            <p class="auth-desc">${t('r.lockedDesc')}</p>
            <form id="auth-form" class="auth-form">
                <input type="password" id="auth-password" class="auth-input" placeholder="${t('r.passwordPh')}" autocomplete="off">
                <button type="submit" class="auth-btn">${t('r.unlock')}</button>
            </form>
            <div id="auth-error" class="auth-error">${t('r.wrongPassword')}</div>
        </div>
        `;
        document.body.appendChild(overlay);

        const style = document.createElement('style');
        style.innerHTML = `
        .auth-overlay { position: fixed; top: 0; left: 0; width: 100vw; height: 100vh; background: rgba(15, 23, 42, 0.95); backdrop-filter: blur(10px); z-index: 9999; display: flex; justify-content: center; align-items: center; visibility: hidden; opacity: 0; transition: opacity 0.3s ease, visibility 0.3s ease; }
        .auth-overlay.active { visibility: visible; opacity: 1; }
        .auth-box { background: #1E293B; border: 1px solid #334155; border-radius: 16px; padding: 40px; width: 100%; max-width: 400px; text-align: center; box-shadow: 0 25px 50px -12px rgba(0,0,0,0.5); animation: slideUp 0.4s ease-out; }
        .auth-icon { font-size: 48px; margin-bottom: 16px; }
        .auth-title { font-size: 24px; font-weight: 700; color: #33291f; margin-bottom: 8px; }
        .auth-desc { color: #5a4d3f; font-size: 14px; margin-bottom: 24px; }
        .auth-form { display: flex; flex-direction: column; gap: 16px; }
        .auth-input { width: 100%; padding: 14px 16px; background: #0F172A; border: 1px solid #334155; border-radius: 8px; color: #33291f; font-size: 16px; text-align: center; letter-spacing: 2px; }
        .auth-input:focus { outline: none; border-color: #6366F1; box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.2); }
        .auth-btn { width: 100%; padding: 14px; background: #6366F1; color: white; border: none; border-radius: 8px; font-size: 16px; font-weight: 600; cursor: pointer; }
        .auth-btn:hover { background: #4F46E5; }
        .auth-error { color: #EF4444; font-size: 13px; margin-top: 16px; display: none; }
        .auth-error.show { display: block; animation: shake 0.4s; }
        @keyframes slideUp { from { transform: translateY(20px); opacity: 0; } to { transform: translateY(0); opacity: 1; } }
        @keyframes shake { 0%, 100% { transform: translateX(0); } 25%, 75% { transform: translateX(-5px); } 50% { transform: translateX(5px); } }
        `;
        document.head.appendChild(style);
    }

    // Use relative selectors to be perfectly bulletproof against cache mismatch IDs
    const form = overlay.querySelector('form') || document.getElementById('auth-form');
    const pwdInput = overlay.querySelector('input[type="password"]') || document.getElementById('auth-password');
    const errorMsg = overlay.querySelector('.auth-error') || document.getElementById('auth-error');

    if (sessionStorage.getItem('authenticated') !== 'true') {
        overlay.classList.add('active');
        pwdInput.focus();
    }

    form.addEventListener('submit', (e) => {
        e.preventDefault();
        const val = pwdInput.value.trim();
        
        if (val === '29841189') {
            sessionStorage.setItem('authenticated', 'true');
            overlay.classList.remove('active');
            errorMsg.classList.remove('show');
            loadInitialData(); // Safely bootstrap the application now
        } else {
            errorMsg.classList.add('show');
            pwdInput.value = '';
            pwdInput.focus();
            setTimeout(() => errorMsg.classList.remove('show'), 400);
            setTimeout(() => {
                if(sessionStorage.getItem('authenticated') !== 'true') errorMsg.classList.add('show');
            }, 450);
        }
    });
}

/** Preload Data & Core Startup */
let reportAppInitialized = false;

async function loadInitialData() {
    if (!reportAppInitialized) {
        reportAppInitialized = true;
        initUpload();
        initExport();
        StudentView.init();
        ClassView.init();
        SubjectView.init();
        BellCurveView.init();
        CompareView.init();
    }

    try {
        let payload = await ReportAPI.loadData();

        // One-time migration: preserve an existing browser-only import first;
        // The server database is authoritative; historical exports are retained
        // outside the source repository rather than shipped to every browser.
        if (payload.records.length === 0) {
            let legacyRecords = [];
            if (DataManager.loadFromStorage()) {
                legacyRecords = [...DataManager.records];
            }

            if (legacyRecords.length > 0) {
                const grouped = new Map();
                for (const record of legacyRecords) {
                    if (!grouped.has(record.filename)) grouped.set(record.filename, []);
                    grouped.get(record.filename).push(record);
                }
                payload = await ReportAPI.migrateBrowserData(
                    [...grouped].map(([filename, records]) => ({ filename, records }))
                );
                showToast(t('r.migrated'), 'success');
            }
        }

        DataManager.setServerData(payload);
        refreshHomeView();
    } catch (error) {
        console.error('Assessment server data load failed:', error);
        window.BuiLoading.recover(error, loadInitialData);
        return;
    }
    
    // Auto switch to student view on load exactly like the root behavior!
    switchView('student');
}
