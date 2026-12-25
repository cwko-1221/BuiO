/**
 * 適性派題引擎 (Adaptive Engine)
 * 
 * 核心邏輯：
 * 1. 讀取學生的 StudentStats，計算各標籤正確率
 * 2. 累積作答未滿 50 題前，全部隨機出題，不啟用弱點分析
 * 3. 累積滿 50 題後，若某標籤正確率 < 70%，標記為「弱點標籤」
 * 4. 出題權重分配：
 *    - 50% 題目從弱點標籤中抽取（正確率越低越常出現）
 *    - 其餘題目優先從非弱點標籤中抽取
 * 5. 本級比例：每組約三分之二是學生本級題目；若弱點集中在低年級，
 *    先照顧弱點，但本級題目仍不少於一半
 * 6. 每次練習出 6 題
 */

const statsRepo = require('../repositories/stats.repo');
const { generateQuestion, ALL_TAGS } = require('./questionGenerator');
const { ownTagsForClass } = require('./classTags');

const WEAKNESS_THRESHOLD = 70;  // 正確率低於此值視為弱點
const MIN_ATTEMPTS_FOR_ADAPTIVE = 50; // 累積作答滿 50 題後才啟用弱點分析
const WEAK_RATIO = 0.5;         // 弱點標籤佔比 50%
const OWN_GRADE_RATIO = 2 / 3;  // 本級題目佔比
const DEFAULT_QUIZ_SIZE = 6;    // 每次練習題數

/**
 * 取得學生各標籤的統計資料
 * @param {string} studentId
 * @returns {Array} 各標籤統計
 */
async function getStudentStats(studentId) {
    const rows = await statsRepo.tagBreakdown(studentId, ALL_TAGS);
    return rows.map(r => ({
        tag: r.tag,
        totalAttempted: parseInt(r.totalattempted) || 0,
        totalCorrect: parseInt(r.totalcorrect) || 0,
        accuracyRate: parseFloat(r.accuracyrate) || 0,
    }));
}

/**
 * 分析弱點標籤
 * @param {string} studentId
 * @returns {{ weakTags: string[], strongTags: string[], stats: Object }}
 */
async function analyzeWeaknesses(studentId, allowedTags = ALL_TAGS) {
    const allowSet = new Set(allowedTags);
    const stats = await getStudentStats(studentId);

    const weakTags = [];
    const strongTags = [];
    const statsMap = {};

    for (const s of stats) {
        if (!allowSet.has(s.tag)) continue;    // outside this student's grade
        statsMap[s.tag] = s;

        if (s.totalAttempted > 0 && s.accuracyRate < WEAKNESS_THRESHOLD) {
            weakTags.push(s.tag);
        } else {
            strongTags.push(s.tag);
        }
    }

    for (const tag of allowedTags) {
        if (!statsMap[tag]) {
            strongTags.push(tag);
            statsMap[tag] = { tag, totalAttempted: 0, totalCorrect: 0, accuracyRate: 0 };
        }
    }

    const totalAttempted = stats
        .filter(s => allowSet.has(s.tag))
        .reduce((sum, s) => sum + s.totalAttempted, 0);

    return {
        weakTags,
        strongTags,
        stats: statsMap,
        totalAttempted,
        adaptiveReady: totalAttempted >= MIN_ATTEMPTS_FOR_ADAPTIVE,
    };
}

/**
 * 從標籤陣列中隨機選取一個
 * @param {string[]} tags
 * @returns {string}
 */
function randomPick(tags) {
    return tags[Math.floor(Math.random() * tags.length)];
}

/**
 * 根據正確率進行加權隨機選取（正確率越低，被選中機率越高）
 * @param {string[]} tags
 * @param {Object} statsMap
 * @returns {string}
 */
function weightedPick(tags, statsMap) {
    if (tags.length === 0) return null;
    if (tags.length === 1) return tags[0];

    // 計算權重：正確率越低，權重越高
    // 權重 = (100 - accuracyRate) + 1 (避免為零)
    const weights = tags.map(tag => {
        const accuracy = statsMap[tag]?.accuracyRate || 0;
        return (100 - accuracy) + 1;
    });

    const totalWeight = weights.reduce((sum, w) => sum + w, 0);
    let random = Math.random() * totalWeight;

    for (let i = 0; i < tags.length; i++) {
        random -= weights[i];
        if (random <= 0) return tags[i];
    }

    return tags[tags.length - 1];
}

/**
 * 決定一組練習的題型：先放弱點題，再以本級與低年級題目補滿。
 * 沒有本級題型可用時（老師已關閉，或帳戶沒有年級）從所有可用題型抽取。
 * @returns {{ tag: string, weak: boolean }[]}
 */
function pickQuizTags({ count, allowedTags, ownTags = [], weakTags = [], stats = {} }) {
    const allowed = new Set(allowedTags);
    const own = ownTags.filter(tag => allowed.has(tag));
    const ownSet = new Set(own);
    const lower = allowedTags.filter(tag => !ownSet.has(tag));
    const lowerTarget = !own.length ? count
        : lower.length ? count - Math.round(count * OWN_GRADE_RATIO) : 0;

    const weakSet = new Set(weakTags);
    const picks = [];
    const weakCount = weakTags.length ? Math.round(count * WEAK_RATIO) : 0;
    for (let i = 0; i < weakCount; i++) {
        picks.push({ tag: weightedPick(weakTags, stats), weak: true });
    }

    const used = new Set(picks.map(pick => pick.tag));
    let lowerCount = picks.filter(pick => !ownSet.has(pick.tag)).length;
    while (picks.length < count) {
        const useLower = lowerCount < lowerTarget;
        const pool = useLower ? lower : own;
        // Prefer topics that are not weak spots and not already in this set.
        const steady = pool.filter(tag => !weakSet.has(tag));
        const base = steady.length ? steady : pool;
        const fresh = base.filter(tag => !used.has(tag));
        const tag = randomPick(fresh.length ? fresh : base);
        picks.push({ tag, weak: weakSet.has(tag) });
        used.add(tag);
        if (useLower) lowerCount++;
    }
    return picks;
}

/**
 * 適性派題：生成一組題目
 * 
 * @param {string} studentId - 學生 ID
 * @param {number} count - 題目數量 (預設 6)
 * @param {{ allowedTags?: string[], classname?: string }} opts
 * @returns {{ questions: Array, distribution: Object }}
 */
async function generateAdaptiveQuiz(studentId, count = DEFAULT_QUIZ_SIZE, opts = {}) {
    // The caller resolves the tag pool: a bare classname would rebuild the grade
    // curriculum without the teacher's tier switches and quietly undo them. The
    // classname here only says which of the allowed tags are the student's own.
    const allowedTags = opts.allowedTags || ALL_TAGS;
    const { weakTags, strongTags, stats, totalAttempted, adaptiveReady } =
        await analyzeWeaknesses(studentId, allowedTags);
    const effectiveWeakTags = adaptiveReady ? weakTags : [];
    const picks = pickQuizTags({
        count,
        allowedTags,
        ownTags: ownTagsForClass(opts.classname),
        weakTags: effectiveWeakTags,
        stats,
    });

    const weakCount = picks.filter(pick => pick.weak).length;
    const distribution = {
        weakTags: effectiveWeakTags,
        strongTags: adaptiveReady ? strongTags : allowedTags,
        totalAttempted,
        adaptiveReady,
        weakCount,
        strongCount: count - weakCount,
        tagCounts: {},
    };
    for (const { tag } of picks) {
        distribution.tagCounts[tag] = (distribution.tagCounts[tag] || 0) + 1;
    }
    const questions = picks.map(({ tag }) => generateQuestion(tag));

    // 洗牌 (Fisher-Yates)
    for (let i = questions.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [questions[i], questions[j]] = [questions[j], questions[i]];
    }

    return { questions, distribution };
}

module.exports = {
    generateAdaptiveQuiz,
    analyzeWeaknesses,
    getStudentStats,
    WEAKNESS_THRESHOLD,
    MIN_ATTEMPTS_FOR_ADAPTIVE,
    WEAK_RATIO,
    OWN_GRADE_RATIO,
    pickQuizTags,
    DEFAULT_QUIZ_SIZE,
};
