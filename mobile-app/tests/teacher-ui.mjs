// App-only teacher regressions, using a separate synthetic JSON database.
import { createRequire } from 'node:module';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createServer } from 'node:net';
import { once } from 'node:events';
import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
const root = fileURLToPath(new URL('../../', import.meta.url));
const require = createRequire(path.join(root, 'package.json'));
const { webkit } = require('playwright');
const bcrypt = require('bcryptjs');
const out = path.join(root, 'mobile-app/test-results/teacher-build12');
await mkdir(out, { recursive: true });
const users = [
  { studentid: 'MOBILETEACHER', name: '版面測試老師', role: 'teacher' },
  ...Array.from({ length: 12 }, (_, i) => ({ studentid: 'MOBILE' + String(i).padStart(3, '0'),
    name: i === 1 ? '版面測試 Demo Long Student ExampleName' : '測試學生 ' + (i + 1),
    role: 'student', classname: i < 6 ? 'P4' : 'P5', classno: i + 1,
    chinesegroup: 'A組', englishgroup: 'B組', mathgroup: 'A組' }))
].map(user => ({ ...user, passwordhash: bcrypt.hashSync('pilot-fixture-only', 4), language: 'zh-HK' }));
const fixture = path.join(out, 'fixture.json');
await writeFile(fixture, JSON.stringify({ users, studentStats: [], questionLogs: [], _logId: 0,
  platformSettings: { currentAcademicYear: '2025-26' } }));
const reservation = createServer().listen(0, '127.0.0.1'); await once(reservation, 'listening');
const port = reservation.address().port; await new Promise(resolve => reservation.close(resolve));
const backend = 'http://127.0.0.1:' + port;
let logs = '', browser;
const child = spawn(process.execPath, ['server.js'], { cwd: root,
  env: { ...process.env, PORT: String(port), NODE_ENV: 'development', BUIO_JSON_DB_FILE: fixture,
    SUPABASE_DB_URL: '', SUPABASE_URL: '', SUPABASE_SECRET_KEY: '', SUPABASE_SERVICE_ROLE_KEY: '', MOCK_AUTH: '0', REQUEST_METRICS_SAMPLE_RATE: '0' },
  stdio: ['ignore', 'pipe', 'pipe'] });
child.stdout.on('data', data => { logs += data; }); child.stderr.on('data', data => { logs += data; });
const reports = [];
try {
  let ready = false;
  for (let i = 0; i < 120; i++) {
    try { if ((await fetch(backend + '/health/live')).ok) { ready = true; break; } } catch {}
    await new Promise(resolve => setTimeout(resolve, 250));
  }
  assert.ok(ready, logs.slice(-1500)); browser = await webkit.launch({ headless: true });
  for (const scenario of [{ width: 320, height: 568 }, { width: 375, height: 667 }, { width: 402, height: 874 }, { width: 600, height: 900 }, { width: 768, height: 1024 }, { width: 1376, height: 1032 }, { width: 402, height: 874, language: 'en-US' }]) {
    const { language = 'zh-HK', ...viewport } = scenario;
    const screenName = viewport.width + (language.startsWith('en') ? '-en' : '');
    const context = await browser.newContext({ viewport, hasTouch: true });
    await context.addInitScript({ path: path.join(root, 'mobile-app/www/runtime.js') });
    await context.addInitScript(({ tablet }) => {
      document.addEventListener('DOMContentLoaded', () => window.BuiOApplyInsets({ top: tablet ? 24 : 62, bottom: tablet ? 20 : 34, left: 0, right: 0 }));
    }, { tablet: viewport.width > 600 });
    const login = await context.request.post(backend + '/api/auth/login', { data: { studentId: 'MOBILETEACHER', password: 'pilot-fixture-only' } });
    assert.equal(login.status(), 200);
    if (language.startsWith('en')) assert.equal((await context.request.put(backend + '/api/auth/language', { data: { language } })).status(), 200);
    // Every page-level API interaction in this review must be read-only.
    const writes = [];
    context.on('request', request => { if (request.url().includes('/api/') && !['GET', 'HEAD'].includes(request.method())) writes.push(request.method() + ' ' + request.url()); });
    const page = await context.newPage(); await page.goto(backend + '/');
    await page.locator('[data-buio-workbench] .buio-teacher-stat strong').filter({ hasText: '12' }).waitFor();
    assert.equal(await page.locator('.buio-quick-tools > .module-card').count(), 4);
    assert.equal(await page.locator('#openBuzzerBtn,#openBoardBtn,#rejoinBoardBtn,#endSessionBtn').count(), 0);
    const fit = async () => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    await fit(); await page.screenshot({ path: path.join(out, 'home-' + screenName + '.png'), fullPage: true });
    await page.locator('.buio-text-action').click();
    await page.locator('.module-grid.modules-page').waitFor();
    const moduleIds = await page.locator('[data-open-module]').evaluateAll(nodes => nodes.map(node => node.dataset.openModule));
    for (const id of ['buzzer', 'whiteboard', 'science-lab', 'chinese', 'game', 'english', 'phonics']) assert.ok(!moduleIds.includes(id), id);
    for (const id of ['math', 'homework', 'multiplication-checklist', 'pet', 'report']) assert.ok(moduleIds.includes(id), id);
    await page.locator('.side-nav [data-view=dashboard]').click();
    await page.locator('.buio-student-tool button').click();
    await page.locator('[data-buio-students] .management-student-row').first().waitFor();
    assert.equal(await page.locator('.management-student-row').count(), 12);
    assert.equal(await page.locator('#addStudentForm').isVisible(), false);
    await page.screenshot({ path: path.join(out, 'students-' + screenName + '.png'), fullPage: true });
    const first = page.locator('.management-student-row').first(); await first.locator('summary').click();
    assert.equal(await first.locator('.inline-edit:visible').count(), 5);
    const layout = await first.locator('.student-edit-fields').evaluate(fields => {
      const box = fields.getBoundingClientRect();
      return [...fields.querySelectorAll('label')].map(label => {
        const input = label.querySelector('input,select'); const bounds = input.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(label.firstChild);
        return { labelLines: range.getClientRects().length, inputWidth: bounds.width, height: bounds.height,
          fits: bounds.left >= box.left - 1 && bounds.right <= box.right + 1 };
      });
    });
    assert.ok(layout.every(item => item.labelLines === 1 && item.height >= 44 && item.fits), JSON.stringify(layout));
    await fit(); await page.screenshot({ path: path.join(out, 'student-edit-' + screenName + '.png'), fullPage: true });
    const search = page.locator('.buio-directory-controls input'); await search.fill('ExampleName');
    assert.equal(await page.locator('.management-student-row:visible').count(), 1);
    await search.fill(''); await page.locator('.buio-directory-controls select').selectOption('P5');
    assert.equal(await page.locator('.management-student-row:visible').count(), 6);
    await page.goto(backend + '/multiplication-checklist');
    await page.locator('.hero h1').waitFor(); await page.waitForTimeout(300);
    const heading = await page.locator('.hero h1').boundingBox(); const header = await page.locator('.topbar').boundingBox();
    assert.ok(heading.y >= header.y + header.height, JSON.stringify({ heading, header }));
    await fit(); await page.screenshot({ path: path.join(out, 'checklist-' + screenName + '.png') });
    await page.evaluate(() => scrollTo(0, 300));
    const sticky = await page.locator('.topbar').boundingBox(); assert.ok(sticky.y >= (viewport.width > 600 ? 24 : 62) - 1);
    const { SUBJECTS } = require(path.join(root, 'homework-app/lib/domain.js'));
    await context.route(url => url.origin === backend && url.pathname.startsWith('/api/homework/'), route => {
      assert.equal(route.request().method(), 'GET');
      const name = new URL(route.request().url()).pathname.split('/').pop();
      const data = name === 'meta' ? { success: true, role: 'teacher', canAccess: true, subjects: SUBJECTS, academicYears: ['2025-26'], currentAcademicYear: '2025-26', assignments: [], teacherAssignments: [] } :
        name === 'class-analysis' ? { success: true, totalMissing: 3, rows: [{ id: 'MOBILE000', name: '版面測試 Example Long Student Display Name', missingCount: 3,
          missingRecords: Array.from({ length: 3 }, (_, i) => ({ date: '2026-10-29', subject: 'chinese-a', subjectName: '中文 A 組', homework: i === 0 ? 'CB' : '中文閱讀理解第二十課及詞語練習', madeUp: i === 1 })) }] } :
        name === 'teacher-classes' ? { success: true, totalMissing: 6, assignments: [{ className: 'P4', subject: 'chinese-a', subjectName: '中文 A 組', missingCount: 6,
          rows: Array.from({ length: 6 }, (_, i) => ({ date: '2026-10-31', studentName: '版面測試 Demo Long Student Name ' + i, classNo: i + 1, studentId: 'MOBILE' + i,
            homework: i === 0 ? 'WB p.14–15' : '中文閱讀理解及詞語練習第二十課 WB p.14–15', homeworkId: 'test' + i, className: 'P4', subject: 'chinese-a', madeUp: i === 1 })) }] } : { success: true, students: [], monitors: [] };
      return route.fulfill({ json: data });
    });
    await page.goto(backend + '/homework'); await page.locator('.nav [data-view=classes]').click();
    await page.locator('.teacher-class-made-up').first().waitFor();
    assert.equal(await page.locator('.teacher-class-made-up').count(), 6);
    const cards = await page.locator('.missing-record-row:not(.missing-record-heading)').evaluateAll(rows => rows.map(row => {
      const student = row.children[1].getBoundingClientRect(); const work = row.children[2].getBoundingClientRect(); const date = row.children[0].getBoundingClientRect();
      return { height: row.getBoundingClientRect().height, width: row.clientWidth, scroll: row.scrollWidth, nameWidth: student.width, assignmentWidth: work.width, dateHeight: date.height, font: parseFloat(getComputedStyle(row.children[1]).fontSize) };
    }));
    if (viewport.width <= 1100) {
      assert.ok(cards.every(card => card.scroll <= card.width + 1 && card.nameWidth >= 140 && card.assignmentWidth >= 140 && card.dateHeight < 20 && card.font >= 14), JSON.stringify(cards));
      assert.ok(cards[0].height <= 120, 'A short assignment with a long student name should fit in a compact row: ' + JSON.stringify(cards[0]));
    }
    await page.locator('[data-buio-homework-filter=pending]').click();
    assert.equal(await page.locator('.missing-record-row:not(.missing-record-heading):visible').count(), 5);
    await page.locator('.teacher-class-made-up').first().check();
    assert.equal(await page.locator('.teacher-class-made-up:checked').count(), 2, 'The original draft controls still work without submitting records');
    assert.equal(await page.locator('.missing-record-row:not(.missing-record-heading):visible').count(), 4, 'The active pending filter follows draft checkbox changes');
    await page.locator('[data-buio-homework-filter=done]').click();
    assert.equal(await page.locator('.missing-record-row:not(.missing-record-heading):visible').count(), 2);
    assert.equal(await page.locator('.missing-record-status > .status-tag:visible').count(), 0, 'One clear state instead of simultaneous missing/made-up badges');
    await page.locator('[data-buio-homework-filter=all]').click();
    assert.equal(await page.locator('.teacher-class-made-up').count(), 6, 'Filtering never drops records from the original Save handler');
    const dateCell = page.locator('.missing-record-row:not(.missing-record-heading)').first().locator(':scope > span').first();
    assert.ok((await dateCell.innerText()).includes('2026-10-31'));
    assert.ok((await dateCell.locator('small').innerText()).includes('1'));
    await fit(); await page.screenshot({ path: path.join(out, 'homework-' + screenName + '.png'), fullPage: true });
    await page.locator('.nav [data-view="class-analysis"]').click();
    await page.locator('#classAnalysisClass').selectOption('P4');
    const dates = await page.locator('input[type="date"]').evaluateAll(inputs => inputs.map(input => {
      const box = input.getBoundingClientRect(); const field = input.closest('.field').getBoundingClientRect();
      return { value: input.value, width: box.width, inside: box.left >= field.left - 1 && box.right <= field.right + 1, font: parseFloat(getComputedStyle(input).fontSize) };
    }));
    assert.equal(dates.length, 2); assert.ok(dates.every(date => date.inside && date.value && date.font >= 16), JSON.stringify(dates));
    if (viewport.width < 700) assert.ok(dates.every(date => date.width >= viewport.width - 90), 'Phone dates use full-width rows for localized iOS date text');
    await page.locator('#runClassAnalysis').click(); await page.locator('.class-analysis-student').first().waitFor();
    assert.equal(await page.locator('.class-analysis-student-count strong').first().innerText(), '3', 'Made-up history remains in the original statistics');
    await page.locator('.class-analysis-student > summary').first().click();
    assert.equal(await page.locator('.class-analysis-record-status .status-tag:visible').count(), 3);
    assert.equal(await page.locator('.class-analysis-record-status .made-up:visible').count(), 1);
    const recordOverflow = await page.locator('.class-analysis-record-list,.class-analysis-record-row,.filters').evaluateAll(nodes => nodes.map(node => ({ name: node.className, width: node.clientWidth, scroll: node.scrollWidth })));
    assert.ok(recordOverflow.every(node => node.scroll <= node.width + 1), JSON.stringify(recordOverflow));
    await fit(); await page.screenshot({ path: path.join(out, 'class-analysis-' + screenName + '.png'), fullPage: true });
    await context.route(url => url.origin === backend && url.pathname === '/api/pet/teacher/roster', async route => {
      const response = await route.fetch(); const data = await response.json();
      data.students = Array.from({ length: 157 }, (_, i) => ({ ...data.students[i % data.students.length], id: 'ROSTER' + i }));
      data.classes = ['P1', 'P2', 'P3', 'P4', 'P5', 'P6']; await route.fulfill({ json: data });
    });
    await page.goto(backend + '/pet'); await page.locator('.teacher-shell').waitFor();
    assert.deepEqual(await page.locator('.teacher-summary b').allTextContents(), ['157', '6']);
    const stats = await page.locator('.teacher-summary small').evaluateAll(nodes => nodes.map(node => ({ display: getComputedStyle(node).display, height: node.getBoundingClientRect().height, scroll: node.scrollWidth, width: node.clientWidth })));
    assert.ok(stats.every(item => item.display !== 'none' && item.height > 10 && item.scroll <= item.width + 1), JSON.stringify(stats));
    const alignment = await page.locator('.teacher-tool-tabs').evaluate(nav => {
      const rows = new Map(); for (const button of nav.querySelectorAll('button')) {
        const box = button.getBoundingClientRect(); const key = Math.round(box.top); const row = rows.get(key) || []; row.push(box); rows.set(key, row);
      }
      const center = (nav.getBoundingClientRect().left + nav.getBoundingClientRect().right) / 2;
      return [...rows.values()].map(boxes => ({ error: Math.abs((Math.min(...boxes.map(box => box.left)) + Math.max(...boxes.map(box => box.right))) / 2 - center), heights: boxes.map(box => box.height) }));
    });
    assert.ok(alignment.every(row => row.error < 2 && row.heights.every(height => height >= 44)), JSON.stringify(alignment));
    assert.equal(await page.locator('.teacher-tool-tabs button').count(), 5);
    await fit(); await page.screenshot({ path: path.join(out, 'pet-teacher-' + screenName + '.png') });
    const scrolling = await page.locator('.grant-head').evaluate(head => {
      const before = head.getBoundingClientRect().top;
      const panel = head.closest('.grant-panel'); const main = head.closest('.teacher-main');
      const scroller = /auto|scroll/.test(getComputedStyle(panel).overflowY) && panel.scrollHeight > panel.clientHeight + 1 ? panel : main;
      scroller.scrollTop = 350;
      return { position: getComputedStyle(head).position, distance: before - head.getBoundingClientRect().top, scroll: scroller.scrollTop,
        availableScroll: Math.max(panel.scrollHeight - panel.clientHeight, main.scrollHeight - main.clientHeight),
        ancestors: [panel, main, main.parentElement, document.body, document.documentElement].map(node => ({ name: node.className, height: node.clientHeight, scroll: node.scrollHeight, overflow: getComputedStyle(node).overflowY })) };
    });
    assert.equal(scrolling.position, 'static');
    if (scrolling.availableScroll > 100) assert.ok(scrolling.scroll > 100 && scrolling.distance > 100, JSON.stringify(scrolling));
    await page.screenshot({ path: path.join(out, 'pet-teacher-scroll-' + screenName + '.png') });
    assert.deepEqual(writes, [], 'The layout review must not change school data');
    reports.push({ viewport, language, quickTools: 4, hiddenTeacherModules: 7, directory: 'search, class filter, edit disclosure, five fitting fields passed', checklist: 'title clear of sticky header', homework: 'compact rows, live filters, original draft checkboxes, date bounds and class analysis passed', petTeacher: '157/6 labels, five centered tabs and scrolling title passed', writes: 0 });
    await context.close();
  }
  // The plain website and student App follow the shared language module visibility.
  const hiddenLanguageModules = '[data-open-module="chinese"], [data-open-module="english"], [data-open-module="phonics"]';
  const website = await browser.newContext(); await website.request.post(backend + '/api/auth/login', { data: { studentId: 'MOBILETEACHER', password: 'pilot-fixture-only' } });
  const webPage = await website.newPage(); await webPage.goto(backend + '/'); await webPage.locator('#openBuzzerBtn').waitFor();
  assert.ok(await webPage.locator('[data-open-module="science-lab"]').count());
  assert.equal(await webPage.locator(hiddenLanguageModules).count(), 0); await website.close();
  const student = await browser.newContext(); await student.addInitScript({ path: path.join(root, 'mobile-app/www/runtime.js') });
  await student.request.post(backend + '/api/auth/login', { data: { studentId: 'MOBILE000', password: 'pilot-fixture-only' } });
  const studentPage = await student.newPage(); await studentPage.goto(backend + '/'); await studentPage.locator('.side-nav [data-view=modules]').click();
  for (const id of ['science-lab', 'game']) await studentPage.locator('[data-open-module="' + id + '"]').waitFor();
  assert.equal(await studentPage.locator(hiddenLanguageModules).count(), 0);
  assert.equal(await studentPage.locator('html[data-buio-teacher]').count(), 0); await student.close();
  await writeFile(path.join(out, 'report.json'), JSON.stringify({ reports, languageModuleEntrances: 'hidden on the teacher website and student App' }, null, 2));
  console.log(JSON.stringify(reports));
} catch (error) { process.exitCode = 1; throw error; }
finally {
  setTimeout(() => process.exit(process.exitCode ?? 0), 15000).unref();
  if (browser) await Promise.race([browser.close(), new Promise(resolve => setTimeout(resolve, 5000))]);
  child.kill('SIGTERM'); await writeFile(path.join(out, 'server.log'), logs);
}
