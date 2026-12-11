/**
 * Quiz Page Logic
 * 處理出題、計時、作答、提交、結果顯示
 */

(function() {
    'use strict';

    // The shared runtime loads blocking in <head>, so the dictionary is ready.
    const t = window.BuiI18n.t;

    // ========================================
    // State
    // ========================================
    let questions = [];
    let quizId = null;
    let currentIndex = 0;
    let answers = []; // { index, userAnswer, timeTaken }
    let timer = null;
    let questionStartTime = 0;
    let totalQuizTime = 0;
    let studentInfo = null;
    let isSubmittingQuiz = false;
    let batchSubmissionPending = false;
    let answerLocked = false;
    let fractionAnswerMode = false;
    let fractionAnswerType = 'fraction';
    let fractionPart = 0;
    let decimalAnswerMode = false;
    let gradeSocket = null;
    let socketLibrary = null;
    let pageLeaving = false;
    let feedbackOpen = false;
    let pendingFeedback = null;

    function stopFeedbackSocket() {
        const socket = gradeSocket;
        gradeSocket = null;
        socket?.disconnect();
    }

    function connectFeedback() {
        if (!feedbackOpen || pageLeaving || document.hidden || gradeSocket) return;
        const expectedQuiz = quizId;
        // Progressive enhancement: questions and HTTP feedback do not wait for
        // this library or handshake. Every answer is still graded by the server.
        if (!socketLibrary) socketLibrary = new Promise((resolve, reject) => {
            if (typeof window.io === 'function') { resolve(); return; }
            const script = document.createElement('script');
            script.dataset.buiOptional = '';
            script.src = '/socket.io/socket.io.min.js'; script.async = true;
            script.onload = resolve;
            script.onerror = () => { script.remove(); socketLibrary = null; reject(Error('Socket unavailable')); };
            document.head.append(script);
        });
        socketLibrary.then(() => {
            if (!feedbackOpen || pageLeaving || document.hidden || quizId !== expectedQuiz || gradeSocket) return;
            const socket = window.io('/math-quiz', {
                auth: { quizId: expectedQuiz, transportRevision: 1 }, withCredentials: true, forceNew: true,
                transports: ['polling', 'websocket'], tryAllTransports: true,
                autoConnect: false, timeout: 4000, reconnectionAttempts: 2,
            });
            gradeSocket = socket;
            socket.on('connect', () => {
                if (gradeSocket !== socket) return;
                socket.emit('transport:visibility', 'visible');
                pendingFeedback?.sendSocket(socket);
            });
            socket.on('disconnect', () => {
                if (gradeSocket === socket) pendingFeedback?.startHttp();
            });
            socket.io.on('reconnect_failed', () => {
                if (gradeSocket === socket) stopFeedbackSocket();
            });
            socket.connect();
        }).catch(() => {});
    }

    async function gradeFeedback(attempt) {
        const request = () => new Promise((resolve, reject) => {
            const payload = { ...attempt, quizId };
            const controllers = new Set(), timers = new Set();
            let settled = false, paused = true, generation = 0, httpCount = 0, socketCount = 0, lastSocketId;
            const active = () => !settled && !paused && !pageLeaving && !document.hidden;
            const later = (fn, ms) => {
                const timer = setTimeout(() => { timers.delete(timer); if (active()) fn(); }, ms);
                timers.add(timer);
            };
            const clearPendingRequests = () => {
                generation++;
                for (const timer of timers) clearTimeout(timer);
                timers.clear();
                for (const controller of controllers) controller.abort();
                controllers.clear();
            };
            const finish = (data, error) => {
                if (settled) return;
                settled = true;
                clearPendingRequests();
                if (pendingFeedback === operation) pendingFeedback = null;
                error ? reject(error) : resolve(data);
            };
            const accept = (data, status) => {
                if (settled) return true;
                if (data?.success && data.result?.index === payload.index && typeof data.result.isCorrect === 'boolean') {
                    finish(data); return true;
                }
                if (data?.success === false && ![408,425,429,500,502,503,504].includes(status)) {
                    finish({ ...data, status }); return true;
                }
                return false;
            };
            const sendHttp = async () => {
                if (!active() || httpCount >= 2) return;
                const requestGeneration = generation;
                httpCount++;
                const controller = new AbortController(); controllers.add(controller);
                // This is pure feedback, never the final marks submission. A
                // backup can run without cancelling a slow valid first reply.
                if (httpCount === 1) later(sendHttp, 2500);
                try {
                    const response = await fetch('/api/quiz/grade', {
                        method: 'POST', headers: { 'Content-Type': 'application/json' },
                        credentials: 'include', signal: controller.signal, body: JSON.stringify(payload),
                    });
                    const data = await response.json();
                    if (requestGeneration === generation && active() && !accept(data, response.status)) void sendHttp();
                } catch { if (requestGeneration === generation && active()) void sendHttp(); }
                finally { controllers.delete(controller); }
            };
            const startHttp = () => { if (httpCount === 0) void sendHttp(); };
            const sendSocket = socket => {
                if (!active() || !socket?.connected || !socket.id || socket.id === lastSocketId
                    || socketCount >= 2 || socket.auth?.quizId !== payload.quizId) return;
                const requestGeneration = generation;
                lastSocketId = socket.id;
                socketCount++;
                // Keep late acknowledgements eligible until the shared budget
                // ends. HTTP fallback must not discard a valid server answer.
                socket.timeout(15000).emit('quiz:grade', payload, (error, data) => {
                    if (requestGeneration !== generation || !active()) return;
                    if (!error && !accept(data, data?.status)) void sendHttp();
                });
            };
            const operation = {
                sendSocket,
                startHttp,
                pause() {
                    if (paused || settled) return;
                    paused = true;
                    clearPendingRequests();
                },
                resume() {
                    if (!paused || settled || pageLeaving || document.hidden) return;
                    paused = false;
                    httpCount = 0;
                    socketCount = 0;
                    lastSocketId = null;
                    later(() => finish(null, Object.assign(Error('Feedback unavailable'), { code: 'FEEDBACK_UNAVAILABLE' })), 15000);
                    later(() => showGradeNotice(t('m.feedbackWaiting')), 2000);
                    if (gradeSocket?.connected) sendSocket(gradeSocket);
                    // Polling starts the first namespace connection while HTTP
                    // keeps feedback independent of that handshake.
                    later(startHttp, gradeSocket?.connected ? 900 : 0);
                    connectFeedback();
                },
                cancel() { finish(null, new DOMException('Navigation cancelled feedback', 'AbortError')); }
            };
            pendingFeedback = operation;
            operation.resume();
        });
        return window.BuiLoading ? window.BuiLoading.run(request) : request();
    }

    function syncFeedbackVisibility() {
        if (pageLeaving || document.hidden) {
            pendingFeedback?.pause();
            stopFeedbackSocket();
        } else {
            connectFeedback();
            pendingFeedback?.resume();
        }
    }

    document.addEventListener('visibilitychange', syncFeedbackVisibility);
    window.addEventListener('online', syncFeedbackVisibility);
    window.addEventListener('pagehide', event => {
        pageLeaving = true;
        if (event.persisted) pendingFeedback?.pause();
        else pendingFeedback?.cancel();
        stopFeedbackSocket();
    });
    window.addEventListener('pageshow', event => {
        if (!event.persisted) return;
        pageLeaving = false;
        syncFeedbackVisibility();
    });

    // ========================================
    // DOM Elements  
    // ========================================
    const loadingState = document.getElementById('loading-state');
    const quizState = document.getElementById('quiz-state');
    const resultsState = document.getElementById('results-state');

    const studentNameEl = document.getElementById('student-name');
    const studentAvatarEl = document.getElementById('student-avatar');
    const progressText = document.getElementById('progress-text');
    const progressBar = document.getElementById('progress-bar');
    const timerValue = document.getElementById('timer-value');

    const quizDotsEl = document.getElementById('quiz-dots');
    const questionNumber = document.getElementById('question-number');
    const questionTag = document.getElementById('question-tag-text');
    const questionCategory = document.getElementById('question-category');
    const questionText = document.getElementById('question-text');
    const answerInput = document.getElementById('answer-input');
    const fractionAnswerFields = document.getElementById('fraction-answer-fields');
    const fractionWholeField = document.getElementById('fraction-whole-field');
    const fractionWholeInput = document.getElementById('fraction-whole-input');
    const fractionNumeratorInput = document.getElementById('fraction-numerator-input');
    const fractionDenominatorInput = document.getElementById('fraction-denominator-input');
    const submitBtn = document.getElementById('submit-answer-btn');
    const gradeNotice = document.getElementById('grade-status');
    function showGradeNotice(message = '') {
        gradeNotice.textContent = message;
        gradeNotice.hidden = !message;
    }
    const numberKeypad = document.getElementById('number-keypad');
    const keypadButtons = numberKeypad
        ? [...numberKeypad.querySelectorAll('button[data-key]')]
        : [];
    const decimalKey = numberKeypad?.querySelector('[data-key="decimal"]');

    // Canvas Element
    const canvas = document.getElementById('scratchpad');
    const ctx = canvas ? canvas.getContext('2d') : null;
    const clearCanvasBtn = document.getElementById('clear-canvas-btn');

    // The grid and the 直式 hint are printed on a layer of their own beneath the
    // ink, so 清除草稿 takes away the child's working without taking away the paper.
    const guideCanvas = document.getElementById('scratchpad-guide');
    const guideCtx = guideCanvas ? guideCanvas.getContext('2d') : null;
    const gridToggleBtn = document.getElementById('grid-toggle-btn');
    const hintBtn = document.getElementById('hint-btn');
    let gridOn = false;
    let hintPlan = null;
    let isDrawing = false;
    let lastX = 0;
    let lastY = 0;

    const feedbackOverlay = document.getElementById('feedback-overlay');
    const feedbackIcon = document.getElementById('feedback-icon');

    // Results
    const resultsScore = document.getElementById('results-score');
    const resultsLabel = document.getElementById('results-label');
    const statCorrect = document.getElementById('stat-correct');
    const statIncorrect = document.getElementById('stat-incorrect');
    const statTime = document.getElementById('stat-time');
    const resultsDetail = document.getElementById('results-detail');
    const retryBtn = document.getElementById('retry-btn');

    // Category icons
    // Categories arrive from the server already translated, so the icon table
    // is keyed off the same dictionary rather than Chinese literals.
    const categoryIcons = {
        [t('m.catAdd')]: '➕',
        [t('m.catSub')]: '➖',
        [t('m.catMul')]: '✖️',
        [t('m.catDiv')]: '➗',
        [t('m.catAlgebra')]: '🧮'
    };

    // ========================================
    // Initialize
    // ========================================
    init();

    async function init() {
        // 檢查登入
        try {
            const res = await fetch('/api/auth/me', { credentials: 'include' });
            if (!res.ok) {
                window.location.href = '/';
                return;
            }
            const data = await res.json();
            studentInfo = data.student;
            window.BuiReliable?.remember(studentInfo.id);
            await window.BuiReliable?.resume().catch(() => {});
            studentNameEl.textContent = studentInfo.name;
            studentAvatarEl.textContent = studentInfo.name[0];
        } catch {
            window.location.href = '/';
            return;
        }

        // Initialize Canvas
        if (canvas) {
            initCanvas();
        }

        // 載入題目
        await loadQuestions();
    }

    // ========================================
    // Canvas Logic
    // ========================================
    function initCanvas() {
        // Resize canvas to match display size
        window.resizeCanvas = function() {
            if (!canvas) return;
            
            // Get the actual display size from CSS
            const displayWidth = canvas.clientWidth;
            const displayHeight = canvas.clientHeight;
            
            // Only resize if the internal resolution doesn't match the display size
            // This also handles the fallback if clientWidth/Height is 0
            if (displayWidth > 0 && displayHeight > 0) {
                if (canvas.width !== displayWidth || canvas.height !== displayHeight) {
                    canvas.width = displayWidth;
                    canvas.height = displayHeight;
                    
                    // Reset drawing styles as resizing clears the context
                    if (ctx) {
                        ctx.lineJoin = 'round';
                        ctx.lineCap = 'round';
                        ctx.lineWidth = 3;
                        ctx.strokeStyle = '#f1f5f9';
                    }
                    resizeGuide(displayWidth, displayHeight);
                }
            } else {
                // Fallback for initial state or if hidden
                const rect = canvas.parentElement.getBoundingClientRect();
                canvas.width = rect.width || 800;
                canvas.height = 600; // Fallback until the responsive CSS height can be measured
                
                if (ctx) {
                    ctx.lineJoin = 'round';
                    ctx.lineCap = 'round';
                    ctx.lineWidth = 3;
                    ctx.strokeStyle = '#f1f5f9';
                }
                resizeGuide(canvas.width, canvas.height);
            }
        };
        
        window.addEventListener('resize', window.resizeCanvas);
        window.addEventListener('resize', () => redrawGuide());
        window.resizeCanvas();

        function startDrawing(e) {
            isDrawing = true;
            const pos = getPos(e);
            [lastX, lastY] = [pos.x, pos.y];
            e.preventDefault();
        }

        function draw(e) {
            if (!isDrawing) return;
            const pos = getPos(e);
            ctx.beginPath();
            ctx.moveTo(lastX, lastY);
            ctx.lineTo(pos.x, pos.y);
            ctx.stroke();
            [lastX, lastY] = [pos.x, pos.y];
            e.preventDefault();
        }

        function stopDrawing() {
            isDrawing = false;
        }

        function getPos(e) {
            const rect = canvas.getBoundingClientRect();
            
            // Map the client coordinates to canvas internal coordinates
            // This accounts for any CSS scaling applied to the canvas element
            const scaleX = canvas.width / rect.width;
            const scaleY = canvas.height / rect.height;
            
            let clientX, clientY;
            
            if (e.touches && e.touches.length > 0) {
                clientX = e.touches[0].clientX;
                clientY = e.touches[0].clientY;
            } else {
                clientX = e.clientX;
                clientY = e.clientY;
            }
            
            return {
                x: (clientX - rect.left) * scaleX,
                y: (clientY - rect.top) * scaleY
            };
        }

        // Mouse events
        canvas.addEventListener('mousedown', startDrawing);
        canvas.addEventListener('mousemove', draw);
        canvas.addEventListener('mouseup', stopDrawing);
        canvas.addEventListener('mouseout', stopDrawing);

        // Touch events
        canvas.addEventListener('touchstart', startDrawing, { passive: false });
        canvas.addEventListener('touchmove', draw, { passive: false });
        canvas.addEventListener('touchend', stopDrawing);
        canvas.addEventListener('touchcancel', stopDrawing);

        // Clear button
        if (clearCanvasBtn) {
            clearCanvasBtn.addEventListener('click', clearCanvas);
        }

        if (gridToggleBtn) {
            gridToggleBtn.addEventListener('click', () => setGrid(!gridOn));
        }
        if (hintBtn) {
            hintBtn.addEventListener('click', toggleHint);
        }
    }

    // ========================================
    // Guide layer: squared paper + 直式 hint
    // ========================================
    // Roomy enough to write a digit into with a finger without aiming. The floor
    // is what a phone can still fit a division form into: divisor, bar and a
    // three-digit dividend need six columns of a 341px sketchpad.
    function cellSize() {
        const min = 56;
        const max = 88;
        const columns = 10;
        if (!guideCanvas) return min;
        return Math.max(min, Math.min(max, Math.round(guideCanvas.width / columns)));
    }

    // The column a form this wide starts in to sit across the middle of the paper,
    // snapped to the ruling so every digit still lands inside a square.
    function centreColumn(cols, cell) {
        const across = Math.floor(guideCanvas.width / cell);
        return Math.max(0, Math.floor((across - cols) / 2));
    }

    // Vertically the form is not centred: the working goes underneath it — the
    // subtractions of a long division, a second row of partial products — and
    // there is never enough of the page left if the form starts halfway down. It
    // sits one row from the top instead, that row being where the carries go.
    const HINT_TOP_ROW = 1;

    function resizeGuide(width, height) {
        if (!guideCanvas) return;
        if (guideCanvas.width !== width || guideCanvas.height !== height) {
            guideCanvas.width = width;
            guideCanvas.height = height;
        }
        redrawGuide();
    }

    // A square only looks square when the bitmap matches the box it is painted
    // into. resizeCanvas can leave the two apart — the sketchpad is laid out only
    // once the quiz state is shown, and the single frame that switch schedules can
    // still measure a hidden, zero-sized box and fall back to 800x600 — so the guide
    // measures itself every time it is drawn.
    function syncGuideToBox() {
        const width = guideCanvas.clientWidth;
        const height = guideCanvas.clientHeight;
        if (width > 0 && height > 0 && (guideCanvas.width !== width || guideCanvas.height !== height)) {
            guideCanvas.width = width;
            guideCanvas.height = height;
        }
    }

    function redrawGuide(retriesLeft) {
        if (!guideCtx || !guideCanvas) return;
        // The sketchpad can be measured mid-layout, before it has been given a
        // width; drawing then would stretch every square. Come back on a later
        // frame, but only a few times — on the results screen the pad is hidden
        // for good and there is nothing to wait for.
        if (guideCanvas.clientWidth === 0) {
            const left = retriesLeft === undefined ? 5 : retriesLeft;
            if (left > 0) requestAnimationFrame(() => redrawGuide(left - 1));
            return;
        }
        syncGuideToBox();
        guideCtx.clearRect(0, 0, guideCanvas.width, guideCanvas.height);
        const cell = cellSize();
        if (gridOn) drawGrid(cell);
        if (hintPlan) drawHint(hintPlan, cell);
    }

    function drawGrid(cell) {
        const g = guideCtx;
        g.save();
        g.lineWidth = 1;
        g.strokeStyle = 'rgba(148, 163, 184, 0.28)';
        g.beginPath();
        // Half-pixel offsets keep the 1px rules crisp instead of blurring across two rows.
        for (let x = cell; x < guideCanvas.width; x += cell) {
            g.moveTo(Math.round(x) + 0.5, 0);
            g.lineTo(Math.round(x) + 0.5, guideCanvas.height);
        }
        for (let y = cell; y < guideCanvas.height; y += cell) {
            g.moveTo(0, Math.round(y) + 0.5);
            g.lineTo(guideCanvas.width, Math.round(y) + 0.5);
        }
        g.stroke();
        g.restore();
    }

    function setGrid(on) {
        gridOn = on;
        if (gridToggleBtn) gridToggleBtn.setAttribute('aria-pressed', String(on));
        redrawGuide();
    }

    // ---- Reading the question back as a 直式 ----
    // Question text is plain infix — "23 + 45", "(5 + 3) × 4", "247 ÷ 3 (只寫商)".
    function tokenizeQuestion(text) {
        const cleaned = String(text || '')
            .replace(/[（(]\s*只寫商\s*[)）]/g, ' ')
            .replace(/\(\s*quotient only\s*\)/gi, ' ')
            .replace(/×/g, '*')
            .replace(/÷/g, '/')
            .replace(/[−－]/g, '-')
            .replace(/[（]/g, '(')
            .replace(/[）]/g, ')');
        const tokens = [];
        const re = /\s*(\d+|[+\-*/()])/g;
        let m;
        let consumed = 0;
        while ((m = re.exec(cleaned)) !== null) {
            if (m.index !== consumed) return null;   // something we don't understand
            tokens.push(m[1]);
            consumed = re.lastIndex;
        }
        if (cleaned.slice(consumed).trim() !== '') return null;
        return tokens.length ? tokens : null;
    }

    // The one operation a child performs first, given a flat run of numbers.
    // A chain of additions stays whole because that is how column addition is
    // taught; everything else collapses to the leftmost highest-precedence pair.
    function firstStepOfRun(tokens) {
        const nums = [];
        const ops = [];
        for (let i = 0; i < tokens.length; i++) {
            if (i % 2 === 0) {
                if (!/^\d+$/.test(tokens[i])) return null;
                nums.push(tokens[i]);
            } else {
                if (!/^[+\-*/]$/.test(tokens[i])) return null;
                ops.push(tokens[i]);
            }
        }
        if (nums.length < 2 || nums.length !== ops.length + 1) return null;
        if (ops.every(op => op === '+')) return { op: '+', operands: nums, coversRun: true };
        let at = ops.findIndex(op => op === '*' || op === '/');
        if (at < 0) at = 0;
        return { op: ops[at], operands: [nums[at], nums[at + 1]], coversRun: ops.length === 1 };
    }

    function firstStep(tokens) {
        // Innermost bracket first — that is the part the child has to reach for.
        let open = -1;
        for (let i = 0; i < tokens.length; i++) {
            if (tokens[i] === '(') open = i;
            else if (tokens[i] === ')' && open >= 0) {
                const step = firstStepOfRun(tokens.slice(open + 1, i));
                return step && Object.assign(step, { coversRun: false });
            }
        }
        return firstStepOfRun(tokens);
    }

    const OP_GLYPH = { '+': '+', '-': '−', '*': '×', '/': '÷' };

    function planVerticalForm(text) {
        const tokens = tokenizeQuestion(text);
        const step = tokens && firstStep(tokens);
        if (!step) return null;
        const glyph = OP_GLYPH[step.op];
        const caption = step.coversRun ? '' : t('m.workFirst') + step.operands.join(' ' + glyph + ' ');
        if (step.op === '/') {
            return { kind: 'division', dividend: step.operands[0], divisor: step.operands[1], caption };
        }
        return { kind: 'column', operands: step.operands, glyph, caption };
    }

    // ---- Printing the 直式 into the squares ----
    const HINT_INK = '#fbbf24';

    function hintFont(cell) { return `700 ${Math.round(cell * 0.6)}px "Segoe UI", system-ui, sans-serif`; }

    function digitAt(g, ch, col, row, cell) {
        g.fillText(ch, col * cell + cell / 2, row * cell + cell / 2);
    }

    function drawCaption(g, caption, cell, col, row, cols) {
        if (!caption) return;
        g.save();
        g.font = `600 ${Math.round(cell * 0.32)}px "Segoe UI", system-ui, sans-serif`;
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        g.fillText(caption, (col + cols / 2) * cell, row * cell + cell / 2);
        g.restore();
    }

    function drawHint(plan, cell) {
        const g = guideCtx;
        g.save();
        g.fillStyle = HINT_INK;
        g.strokeStyle = HINT_INK;
        g.lineWidth = 2;
        g.font = hintFont(cell);
        g.textAlign = 'center';
        g.textBaseline = 'middle';
        if (plan.kind === 'division') drawDivisionForm(g, plan, cell);
        else drawColumnForm(g, plan, cell);
        g.restore();
    }

    function drawColumnForm(g, plan, cell) {
        const widest = Math.max.apply(null, plan.operands.map(n => n.length));
        const cols = widest + 1;                                  // one column for the operator
        const startCol = centreColumn(cols, cell);
        const firstRow = HINT_TOP_ROW + (plan.caption ? 1 : 0);
        const digitCol = startCol + 1;

        drawCaption(g, plan.caption, cell, startCol, 0, cols);

        plan.operands.forEach((n, i) => {
            const row = firstRow + i;
            const offset = digitCol + widest - n.length;
            for (let d = 0; d < n.length; d++) digitAt(g, n[d], offset + d, row, cell);
            if (i === plan.operands.length - 1) digitAt(g, plan.glyph, startCol, row, cell);
        });

        const ruleY = (firstRow + plan.operands.length) * cell;
        g.beginPath();
        g.moveTo(startCol * cell, ruleY);
        g.lineTo((digitCol + widest) * cell, ruleY);
        g.stroke();
    }

    function drawDivisionForm(g, plan, cell) {
        const cols = plan.divisor.length + plan.dividend.length;
        const startCol = centreColumn(cols, cell);
        // The row above the bar carries the quotient, so the top row is spent here
        // rather than on carries. Everything below is the child's working.
        const row = HINT_TOP_ROW + (plan.caption ? 1 : 0);
        const barCol = startCol + plan.divisor.length;

        drawCaption(g, plan.caption, cell, startCol, 0, cols);

        for (let d = 0; d < plan.divisor.length; d++) {
            digitAt(g, plan.divisor[d], startCol + d, row, cell);
        }
        for (let d = 0; d < plan.dividend.length; d++) {
            digitAt(g, plan.dividend[d], barCol + d, row, cell);
        }

        g.beginPath();
        g.moveTo(barCol * cell, row * cell);
        g.lineTo(barCol * cell, (row + 1) * cell);
        g.moveTo(barCol * cell, row * cell);
        g.lineTo((barCol + plan.dividend.length) * cell, row * cell);
        g.stroke();
    }

    function toggleHint() {
        if (hintPlan) { clearHint(); return; }
        const q = questions[currentIndex];
        const plan = q && planVerticalForm(q.questionText);
        if (!plan) {
            if (hintBtn) {
                const was = hintBtn.textContent;
                hintBtn.textContent = t('m.noColumnForm');
                setTimeout(() => { hintBtn.textContent = was; }, 1600);
            }
            return;
        }
        hintPlan = plan;
        if (hintBtn) hintBtn.setAttribute('aria-pressed', 'true');
        // The hint is written in squares, so bring the squares out with it.
        if (!gridOn) setGrid(true);
        else redrawGuide();
    }

    function clearHint() {
        hintPlan = null;
        if (hintBtn) hintBtn.setAttribute('aria-pressed', 'false');
        redrawGuide();
    }

    function clearCanvas() {
        if (ctx && canvas) {
            ctx.clearRect(0, 0, canvas.width, canvas.height);
        }
    }

    async function loadQuestions() {
        showState('loading');

        try {
            const params = new URLSearchParams(location.search);
            const tag = params.get('tag');
            const paramCount = parseInt(params.get('count'), 10);
            const count = Number.isFinite(paramCount) && paramCount > 0
                ? Math.min(paramCount, 20) : 6;
            const url = tag
                ? `/api/quiz/questions?count=${count}&tag=${encodeURIComponent(tag)}`
                : `/api/quiz/questions?count=${count}`;
            const res = await fetch(url, { credentials: 'include' });
            const data = await res.json();

            if (!data.success) {
                throw Object.assign(new Error(data.message || t('m.loadQFailed')), { status: res.status });
            }

            questions = data.questions;
            stopFeedbackSocket();
            quizId = data.quizId || null;
            feedbackOpen = !!quizId;
            connectFeedback();
            answers = new Array(questions.length).fill(null);
            currentIndex = 0;
            totalQuizTime = 0;
            isSubmittingQuiz = false;
            batchSubmissionPending = false;

            buildDots();
            showQuestion(0);
            showState('quiz');
            startTimer();

        } catch (error) {
            window.BuiLoading.recover(error, loadQuestions, loadingState);
        }
    }

    // ========================================
    // State Management
    // ========================================
    function showState(state) {
        loadingState.style.display = state === 'loading' ? 'block' : 'none';
        quizState.style.display = state === 'quiz' ? 'block' : 'none';
        resultsState.style.display = state === 'results' ? 'block' : 'none';

        // 當 quiz-state 顯示時，重新計算 Canvas 尺寸
        // （因為 display:none 時 getBoundingClientRect() 會回傳 0）
        if (state === 'quiz' && canvas) {
            requestAnimationFrame(() => {
                if (window.resizeCanvas) {
                    window.resizeCanvas();
                }
            });
        }
    }

    // ========================================
    // Quiz Dots
    // ========================================
    function buildDots() {
        quizDotsEl.innerHTML = '';
        questions.forEach((_, i) => {
            const dot = document.createElement('div');
            dot.className = 'quiz-dot' + (i === 0 ? ' current' : '');
            dot.title = t('m.questionNo', { n: i + 1 });
            quizDotsEl.appendChild(dot);
        });
    }

    function updateDots() {
        const dots = quizDotsEl.children;
        for (let i = 0; i < dots.length; i++) {
            dots[i].className = 'quiz-dot';
            if (i === currentIndex) dots[i].classList.add('current');
            if (answers[i] !== null) {
                if (answers[i].isCorrect === true) dots[i].classList.add('correct');
                else if (answers[i].isCorrect === false) dots[i].classList.add('incorrect');
                else dots[i].classList.add('answered');
            }
        }
    }

    // ========================================
    // Timer
    // ========================================
    function startTimer(elapsed = 0) {
        questionStartTime = Date.now() - elapsed * 1000;
        clearInterval(timer);
        timer = setInterval(() => {
            const elapsed = Math.floor((Date.now() - questionStartTime) / 1000);
            timerValue.textContent = elapsed;
        }, 100);
    }

    function stopTimer() {
        clearInterval(timer);
        return (Date.now() - questionStartTime) / 1000;
    }

    // ========================================
    // Show Question
    // ========================================
    function isFractionQuestion(q) {
        return Boolean(q && (
            q.answerFormat?.type === 'fraction'
            || q.answerFormat?.type === 'mixed'
            || q.answerType === 'fraction'
            || q.answerType === 'mixed'
            || (q.tag && q.tag.startsWith('frac_'))
        ));
    }

    function isDecimalArithmeticQuestion(q) {
        return Boolean(q && [
            'add_up_to_3n', 'sub_up_to_3n', 'mix_3n_4d',
            'mul_by_powers10', 'mul_by_decimal_scales', 'mul_decimal_or_integer',
            'div_by_powers10', 'div_by_decimal_scales', 'div_decimal_general',
            'mix_decimal_or_integer_up_to_4',
            'convert_decimal_fraction', 'convert_decimal_percent', 'convert_percent_fraction',
            'linear_equation_easy_2',
        ].includes(q.tag));
    }

    function fractionInputs() {
        return fractionAnswerType === 'mixed'
            ? [fractionWholeInput, fractionNumeratorInput, fractionDenominatorInput]
            : [fractionNumeratorInput, fractionDenominatorInput];
    }

    function fractionFormatFor(q) {
        if (!isFractionQuestion(q)) return null;
        return q.answerFormat || {
            type: 'fraction',
            fields: [
                { name: 'numerator', maxLength: 1 },
                { name: 'denominator', maxLength: 1 },
            ],
        };
    }

    function appendFormattedMathText(element, value) {
        element.replaceChildren();
        const text = String(value ?? '');
        const fractionPattern = /(\d+|\?)\s*\/\s*(\d+|\?)/g;
        let cursor = 0;
        let match;

        while ((match = fractionPattern.exec(text)) !== null) {
            if (match.index > cursor) {
                element.appendChild(document.createTextNode(text.slice(cursor, match.index)));
            }
            const fraction = document.createElement('span');
            fraction.className = 'display-fraction';
            fraction.setAttribute('role', 'img');
            fraction.setAttribute('aria-label', t('m.fractionAria', { n: match[1], d: match[2] }));
            const numerator = document.createElement('span');
            numerator.textContent = match[1];
            const line = document.createElement('span');
            line.className = 'display-fraction-line';
            line.setAttribute('aria-hidden', 'true');
            const denominator = document.createElement('span');
            denominator.textContent = match[2];
            fraction.append(numerator, line, denominator);
            element.appendChild(fraction);
            cursor = fractionPattern.lastIndex;
        }

        if (cursor < text.length) {
            element.appendChild(document.createTextNode(text.slice(cursor)));
        }
    }

    function showQuestion(idx) {
        const q = questions[idx];
        currentIndex = idx;

        // Update progress
        const answeredCount = answers.filter(a => a !== null).length;
        progressText.textContent = t('m.progress', { n: answeredCount + 1, total: questions.length });
        progressBar.style.width = `${(answeredCount / questions.length) * 100}%`;

        // Update question display
        questionNumber.textContent = t('m.questionNo', { n: idx + 1 });
        questionTag.textContent = q.category;
        questionCategory.textContent = q.tagName;
        appendFormattedMathText(questionText, q.questionText);

        // Update tag icon
        const tagEl = document.getElementById('question-tag');
        tagEl.querySelector('span:first-child').textContent = categoryIcons[q.category] || '📐';

        // Clear input
        const fractionFormat = fractionFormatFor(q);
        fractionAnswerMode = Boolean(fractionFormat);
        fractionAnswerType = fractionFormat?.type || 'fraction';
        decimalAnswerMode = isDecimalArithmeticQuestion(q)
            && !fractionAnswerMode
            && q.answerType !== 'number';
        fractionPart = 0;
        answerLocked = false;
        answerInput.value = '';
        answerInput.className = 'answer-input';
        answerInput.style.borderColor = '';
        answerInput.hidden = fractionAnswerMode;
        answerInput.disabled = false;
        if (decimalAnswerMode) answerInput.maxLength = 16;
        else answerInput.removeAttribute('maxlength');
        if (decimalKey) decimalKey.hidden = !decimalAnswerMode;
        if (numberKeypad) numberKeypad.classList.toggle('decimal-mode', decimalAnswerMode);
        if (fractionAnswerFields) fractionAnswerFields.hidden = !fractionAnswerMode;
        if (fractionWholeField) fractionWholeField.hidden = fractionAnswerType !== 'mixed';
        const fractionFieldConfig = new Map(
            (fractionFormat?.fields || []).map(field => [field.name, field]),
        );
        if (fractionWholeInput) {
            fractionWholeInput.value = '';
            fractionWholeInput.className = 'answer-input fraction-part';
            fractionWholeInput.style.borderColor = '';
            fractionWholeInput.disabled = !fractionAnswerMode || fractionAnswerType !== 'mixed';
            fractionWholeInput.maxLength = fractionFieldConfig.get('whole')?.maxLength || 1;
        }
        if (fractionNumeratorInput) {
            fractionNumeratorInput.value = '';
            fractionNumeratorInput.className = 'answer-input fraction-part';
            fractionNumeratorInput.style.borderColor = '';
            fractionNumeratorInput.disabled = !fractionAnswerMode;
            fractionNumeratorInput.maxLength = fractionFieldConfig.get('numerator')?.maxLength || 1;
        }
        if (fractionDenominatorInput) {
            fractionDenominatorInput.value = '';
            fractionDenominatorInput.className = 'answer-input fraction-part';
            fractionDenominatorInput.style.borderColor = '';
            fractionDenominatorInput.disabled = !fractionAnswerMode;
            fractionDenominatorInput.maxLength = fractionFieldConfig.get('denominator')?.maxLength || 1;
        }
        submitBtn.disabled = false;
        setKeypadDisabled(false);
        submitBtn.textContent = t('m.confirm');
        submitBtn.setAttribute('aria-label', submitBtn.textContent);
        submitBtn.removeAttribute('aria-busy');
        showGradeNotice();

        // Focus input
        setTimeout(() => {
            const firstInput = fractionAnswerMode ? fractionInputs()[0] : answerInput;
            firstInput.focus();
        }, 100);

        // Clear canvas for new question. The grid is a preference and stays put;
        // the hint belongs to the question that has just gone.
        clearCanvas();
        clearHint();

        // Restart timer
        startTimer();
        updateDots();
    }

    // ========================================
    // Submit Answer
    // ========================================
    async function submitAnswer() {
        if (batchSubmissionPending) {
            await submitQuizAnswers();
            return;
        }
        const q = questions[currentIndex];
        if (isSubmittingQuiz || answerLocked) return;

        const userAnswer = answerInput.value.trim();
        const userWhole = fractionAnswerMode && fractionAnswerType === 'mixed'
            ? fractionWholeInput.value.trim() : null;
        const userNumerator = fractionAnswerMode ? fractionNumeratorInput.value.trim() : null;
        const userDenominator = fractionAnswerMode ? fractionDenominatorInput.value.trim() : null;
        const fractionIncomplete = fractionAnswerMode
            && (userNumerator === '' || userDenominator === ''
                || (fractionAnswerType === 'mixed' && userWhole === ''));
        const invalidDecimal = decimalAnswerMode && !/^\d+(?:\.\d{1,6})?$/.test(userAnswer);
        if (fractionIncomplete || (!fractionAnswerMode && (userAnswer === '' || invalidDecimal))) {
            if (fractionAnswerMode) {
                if (fractionAnswerType === 'mixed' && userWhole === '') {
                    fractionWholeInput.style.borderColor = 'var(--accent-amber)';
                    fractionWholeInput.focus();
                } else if (userNumerator === '') {
                    fractionNumeratorInput.style.borderColor = 'var(--accent-amber)';
                    fractionNumeratorInput.focus();
                } else {
                    fractionDenominatorInput.style.borderColor = 'var(--accent-amber)';
                    fractionDenominatorInput.focus();
                }
            } else {
                answerInput.style.borderColor = 'var(--accent-amber)';
                answerInput.focus();
            }
            return;
        }

        const timeTaken = stopTimer();
        const roundedTime = Math.round(timeTaken * 10) / 10;
        submitBtn.disabled = true;
        setKeypadDisabled(true);
        answerLocked = true;
        showGradeNotice();
        submitBtn.textContent = '⏳';
        submitBtn.setAttribute('aria-busy', 'true');
        const attempt = {
            index: q.index,
            userAnswer: fractionAnswerMode
                ? (fractionAnswerType === 'mixed'
                    ? `${userWhole} ${userNumerator}/${userDenominator}`
                    : `${userNumerator}/${userDenominator}`)
                : parseFloat(userAnswer),
            userWhole: fractionAnswerMode && fractionAnswerType === 'mixed' ? parseInt(userWhole, 10) : null,
            userNumerator: fractionAnswerMode ? parseInt(userNumerator, 10) : null,
            userDenominator: fractionAnswerMode ? parseInt(userDenominator, 10) : null,
            timeTaken: roundedTime,
        };

        try {
            const data = await gradeFeedback(attempt);
            if (!data.success) {
                throw Object.assign(new Error(data.message || t('m.gradeFailed')), { status: data.status });
            }
            showGradeNotice();

            answers[currentIndex] = {
                ...attempt,
                ...data.result,
                timeTaken: roundedTime,
                questionText: q.questionText,
                tag: q.tag,
            };
            totalQuizTime += roundedTime;
            answerInput.disabled = true;
            if (fractionWholeInput) fractionWholeInput.disabled = true;
            if (fractionNumeratorInput) fractionNumeratorInput.disabled = true;
            if (fractionDenominatorInput) fractionDenominatorInput.disabled = true;
            updateDots();
            showFeedback(data.result.isCorrect ? '✅' : '❌');
            await new Promise(resolve => setTimeout(resolve, 550));

            const nextUnanswered = answers.findIndex(answer => answer === null);
            if (nextUnanswered !== -1) {
                showQuestion(nextUnanswered);
            } else {
                await submitQuizAnswers();
            }
        } catch (error) {
            answerLocked = false;
            submitBtn.disabled = false;
            setKeypadDisabled(false);
            submitBtn.removeAttribute('aria-busy');
            submitBtn.textContent = t('m.retryGrade');
            submitBtn.setAttribute('aria-label', submitBtn.textContent);
            startTimer(timeTaken);
            if (!pageLeaving) showGradeNotice([401,403].includes(error.status) ? t('m.feedbackSignIn') : [400,409].includes(error.status) ? error.message : t('m.feedbackRetry'));
        }
    }

    function finishSubmission(data) {
        const resultsByIndex = new Map(data.results.map(result => [result.index, result]));
        answers = answers.map(answer => {
            if (!answer) return answer;
            const result = resultsByIndex.get(answer.index);
            return result ? { ...answer, ...result } : answer;
        });
        isSubmittingQuiz = false;
        batchSubmissionPending = false;
        showGradeNotice();
        showResults();
    }

    window.addEventListener('buio:quiz-synced', ({ detail }) => {
        if (!batchSubmissionPending || !quizId || detail?.quizId !== quizId) return;
        finishSubmission(detail.result);
    });

    async function submitQuizAnswers() {
        if (isSubmittingQuiz) return;
        const submittingId = quizId;
        feedbackOpen = false;
        stopFeedbackSocket();
        isSubmittingQuiz = true;
        submitBtn.disabled = true;
        setKeypadDisabled(true);
        submitBtn.textContent = '⏳';
        submitBtn.setAttribute('aria-busy', 'true');
        showGradeNotice();

        try {
            const res = await (window.BuiReliable?.request || fetch)('/api/quiz/submit', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', ...(quizId ? { 'Idempotency-Key': quizId } : {}) },
                credentials: 'include',
                body: JSON.stringify({
                    answers: answers.filter(Boolean).map(answer => ({
                        index: answer.index,
                        userAnswer: answer.userAnswer,
                        userWhole: answer.userWhole,
                        userNumerator: answer.userNumerator,
                        userDenominator: answer.userDenominator,
                        timeTaken: answer.timeTaken
                    }))
                })
            });
            // A proxy 502/503 during a deploy returns HTML, not JSON.
            const data = await res.json().catch(() => ({}));
            if (!isSubmittingQuiz || quizId !== submittingId) return;
            if (!res.ok || !data.success || !Array.isArray(data.results)) {
                const requestRef = data.requestId ? `（參考編號：${data.requestId}）` : '';
                throw Object.assign(new Error(`${data.message || t('m.submitFailed')}${requestRef}`), { status: res.status, queued: res.buioQueued === true });
            }
            finishSubmission(data);
        } catch (error) {
            if (!isSubmittingQuiz || quizId !== submittingId) return;
            isSubmittingQuiz = false;
            batchSubmissionPending = true;
            setKeypadDisabled(true);
            submitBtn.disabled = false;
            submitBtn.textContent = t('m.retrySubmit');
            submitBtn.setAttribute('aria-label', submitBtn.textContent);
            submitBtn.removeAttribute('aria-busy');
            const rejected = error.status >= 400 && error.status < 500 && ![408, 429].includes(error.status);
            // Only promise automatic results when a replay is actually stored and
            // its receipt can be matched back to this quiz.
            const willSync = error.queued === true && Boolean(submittingId);
            showGradeNotice(rejected ? error.message : willSync ? t('m.submitUnconfirmed') : t('m.submitRetryNeeded'));
        }
    }

    function setKeypadDisabled(disabled) {
        keypadButtons.forEach(button => {
            button.disabled = disabled;
        });
    }

    function updateAnswerFromKey(key) {
        if (key === 'submit') {
            submitAnswer();
            return;
        }
        if (answerLocked) return;

        if (fractionAnswerMode) {
            const inputs = fractionInputs();
            const currentInput = inputs[fractionPart];

            if (key === 'clear') {
                inputs.forEach(input => { input.value = ''; });
                fractionPart = 0;
                inputs[0].focus();
            } else if (key === 'backspace') {
                if (currentInput.value !== '') {
                    currentInput.value = currentInput.value.slice(0, -1);
                } else if (fractionPart > 0) {
                    fractionPart -= 1;
                    const previousInput = inputs[fractionPart];
                    previousInput.value = previousInput.value.slice(0, -1);
                    previousInput.focus();
                }
            } else if (/^\d$/.test(key)) {
                const maxLength = Number(currentInput.maxLength) || 1;
                currentInput.value = currentInput.value === '0'
                    ? key
                    : currentInput.value + key;
                if (currentInput.value.length >= maxLength && fractionPart < inputs.length - 1) {
                    fractionPart += 1;
                    inputs[fractionPart].focus();
                }
            }

            if (fractionWholeInput) fractionWholeInput.style.borderColor = '';
            fractionNumeratorInput.style.borderColor = '';
            fractionDenominatorInput.style.borderColor = '';
            return;
        }

        if (key === 'clear') {
            answerInput.value = '';
        } else if (key === 'backspace') {
            answerInput.value = answerInput.value.slice(0, -1);
        } else if (key === 'decimal' && decimalAnswerMode) {
            if (!answerInput.value) {
                answerInput.value = '0.';
            } else if (!answerInput.value.includes('.')) {
                answerInput.value += '.';
            }
        } else if (/^\d$/.test(key)) {
            if (decimalAnswerMode && answerInput.value.includes('.')) {
                const decimalDigits = answerInput.value.split('.')[1].length;
                if (decimalDigits >= 6) return;
            }
            // Avoid leading zeroes while still allowing 0 as an answer.
            answerInput.value = answerInput.value === '0'
                ? key
                : answerInput.value + key;
        }

        answerInput.style.borderColor = '';
        answerInput.focus();
    }

    function findNextUnanswered() {
        // 先找當前之後的
        for (let i = currentIndex + 1; i < questions.length; i++) {
            if (answers[i] === null) return i;
        }
        // 再從頭找
        for (let i = 0; i < currentIndex; i++) {
            if (answers[i] === null) return i;
        }
        return -1;
    }

    // Skip Question Logic (Removed for Phase 6 enforcement)

    // ========================================
    // Feedback Overlay
    // ========================================
    function showFeedback(icon) {
        feedbackIcon.textContent = icon;
        feedbackOverlay.classList.add('visible');
        setTimeout(() => {
            feedbackOverlay.classList.remove('visible');
        }, 500);
    }

    // ========================================
    // Show Results
    // ========================================
    function showResults() {
        stopTimer();
        showState('results');

        const validAnswers = answers.filter(a => a !== null);
        const correctCount = validAnswers.filter(a => a.isCorrect).length;
        const incorrectCount = validAnswers.length - correctCount;
        const accuracy = validAnswers.length > 0 
            ? Math.round(correctCount / validAnswers.length * 100) 
            : 0;
        const avgTime = validAnswers.length > 0
            ? (totalQuizTime / validAnswers.length).toFixed(1)
            : 0;

        // Animate score
        animateNumber(resultsScore, accuracy, '%');
        
        if (accuracy >= 80) {
            resultsLabel.textContent = t('m.praiseHigh');
        } else if (accuracy >= 60) {
            resultsLabel.textContent = t('m.praiseMid');
        } else {
            resultsLabel.textContent = t('m.praiseLow');
        }

        statCorrect.textContent = correctCount;
        statIncorrect.textContent = incorrectCount;
        statTime.textContent = avgTime + 's';

        // Build result details
        resultsDetail.innerHTML = '';
        for (const ans of validAnswers) {
            const item = document.createElement('div');
            item.className = 'result-item';

            const icon = ans.isCorrect ? '✅' : '❌';
            const iconClass = ans.isCorrect ? 'correct' : 'incorrect';
            const userAnsText = ans.skipped ? t('m.skipped') : ans.userAnswer;
            const correctAnsText = ans.correctAnswer !== null ? ans.correctAnswer : '?';

            const left = document.createElement('div');
            left.className = 'result-item-left';
            const resultIcon = document.createElement('div');
            resultIcon.className = `result-item-icon ${iconClass}`;
            resultIcon.textContent = icon;
            const question = document.createElement('div');
            question.className = 'result-item-question';
            appendFormattedMathText(question, ans.questionText);
            left.append(resultIcon, question);

            const answer = document.createElement('div');
            answer.className = 'result-item-answer';
            const user = document.createElement('span');
            user.className = ans.isCorrect ? 'correct-answer' : 'your-answer';
            appendFormattedMathText(user, userAnsText);
            answer.appendChild(user);
            if (!ans.isCorrect) {
                answer.appendChild(document.createTextNode(' → '));
                const correct = document.createElement('span');
                correct.className = 'correct-answer';
                appendFormattedMathText(correct, correctAnsText);
                answer.appendChild(correct);
            }
            item.append(left, answer);
            resultsDetail.appendChild(item);
        }
    }

    function animateNumber(el, target, suffix = '') {
        let current = 0;
        const step = Math.ceil(target / 30);
        const interval = setInterval(() => {
            current += step;
            if (current >= target) {
                current = target;
                clearInterval(interval);
            }
            el.textContent = current + suffix;
        }, 30);
    }

    // ========================================
    // Event Listeners
    // ========================================
    if (numberKeypad) {
        numberKeypad.addEventListener('click', (event) => {
            const button = event.target.closest('button[data-key]');
            if (button) updateAnswerFromKey(button.dataset.key);
        });
    }

    [fractionWholeInput, fractionNumeratorInput, fractionDenominatorInput]
        .filter(Boolean)
        .forEach((input, index) => {
            input.addEventListener('focus', () => {
                if (fractionAnswerMode) {
                    fractionPart = fractionAnswerType === 'mixed' ? index : Math.max(0, index - 1);
                }
            });
        });


    retryBtn.addEventListener('click', () => {
        loadQuestions();
    });

    window.logout = async function() {
        try {
            await fetch('/api/auth/logout', { method: 'POST' });
            window.location.href = '/';
        } catch (e) {
            console.error('Logout failed', e);
        }
    };
})();
