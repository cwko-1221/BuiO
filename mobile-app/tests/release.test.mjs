import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { parse } from 'yaml';
import { validationSummary } from '../scripts/release-parts.mjs';

test('structured Apple validation reports safe details and blocks errors', () => {
  const data = {warnings: [{message:'Missing TEAM123456 asset', account:'private'}], errors:[]};
  assert.deepEqual(validationSummary(JSON.stringify(data), ['TEAM123456']), {failed:false,messages:['message: Missing *** asset']});
  assert.equal(validationSummary('{"product-errors":[{"code":42}]}').failed,true);
});
import { releaseInputs, exportOptions, publicPages, telling } from '../scripts/release-parts.mjs';

const root = new URL('../', import.meta.url), read = file => readFile(new URL(file, root), 'utf8');
// Made up for this test.
const good = { ASC_KEY_ID: 'ABCDE12345', ASC_ISSUER_ID: '00000000-1111-2222-3333-444444444444', APPLE_TEAM_ID: 'TEAM123456', ASC_APP_ID: '1234567890',
  ASC_KEY_P8: '-----BEGIN PRIVATE KEY-----\r\nTk9UQUtFWQ==\r\n-----END PRIVATE KEY-----\r\n', BUILD_NUMBER: '7.1' };

test('the secrets are checked by shape and never repeated', () => {
  const inputs = releaseInputs(good); assert.equal(inputs.key, '-----BEGIN PRIVATE KEY-----\nTk9UQUtFWQ==\n-----END PRIVATE KEY-----\n'); assert.equal(inputs.teamId, 'TEAM123456');
  assert.throws(() => releaseInputs({ BUILD_NUMBER: '1' }), /ASC_KEY_ID, ASC_ISSUER_ID, APPLE_TEAM_ID, ASC_APP_ID, ASC_KEY_P8/);
  assert.throws(() => releaseInputs({ ...good, ASC_KEY_P8: 'my-secret-words' }), error => /ASC_KEY_P8/.test(error.message) && !/my-secret/.test(error.message));
  for (const BUILD_NUMBER of ['', '0', '1.2.3.4', '1; rm', '1.x']) assert.throws(() => releaseInputs({ ...good, BUILD_NUMBER }));
  assert.ok(exportOptions('TEAM123456').includes('<key>method</key><string>app-store-connect</string>'));
});

test('the printed log leaves out the account and keeps the error', () => {
  const lines = telling('Compiling a\nerror: No profiles for TEAM123456 were found\n** EXPORT FAILED **\nerror: No profiles for TEAM123456 were found', ['TEAM123456', '']);
  assert.deepEqual(lines, ['error: No profiles for *** were found', '** EXPORT FAILED **']);
});

test('nothing is sent while a public page is missing, asks for a sign-in or has blanks', async () => {
  const answer = (status, text, headers = new Headers()) => async () => ({ status, headers, text: async () => text });
  assert.deepEqual(await publicPages('https://example.test', answer(200, '<main>x</main>')), []);
  assert.equal((await publicPages('https://example.test', answer(302, ''))).length, 4);
  assert.match((await publicPages('https://example.test', answer(200, '<main><mark class="blank">x</mark></main>')))[0], /blanks/);
  assert.equal((await publicPages('https://example.test', async () => { throw Error('offline'); })).length, 4);
  const cfHeaders = new Headers({ 'cf-ray': '123', 'cf-mitigated': 'challenge' });
  const cfThenOk = async url => url.startsWith('https://primary.test') ? { status: 403, headers: cfHeaders, text: async () => '' } : { status: 200, headers: new Headers(), text: async () => '<main>ok</main>' };
  assert.deepEqual(await publicPages('https://primary.test', cfThenOk, { fallbackOrigin: 'https://backup.test' }), []);
  const cfThenFail = async url => url.startsWith('https://primary.test') ? { status: 403, headers: cfHeaders, text: async () => '' } : { status: 500, headers: new Headers(), text: async () => '' };
  assert.ok((await publicPages('https://primary.test', cfThenFail, { fallbackOrigin: 'https://backup.test' })).length >= 4);
  const plain403 = async url => url.startsWith('https://primary.test') ? { status: 403, headers: new Headers(), text: async () => '' } : { status: 200, headers: new Headers(), text: async () => '<main>ok</main>' };
  assert.equal((await publicPages('https://primary.test', plain403, { fallbackOrigin: 'https://backup.test' })).length, 4);
});

test('the workflows: by hand only, protected, pinned, read-only, and the same in both places', async t => {
  const release = await read('ci/buio-ios-release.yml'), pilot = await read('ci/buio-ios-pilot.yml'), flow = parse(release), job = flow.jobs.release;
  assert.deepEqual(Object.keys(flow.on), ['workflow_dispatch']); assert.deepEqual(flow.permissions, { contents: 'read' });
  assert.equal(job.environment, 'app-store'); assert.equal(job.if, "github.ref == 'refs/heads/main'");
  for (const source of [release, pilot]) for (const [, action] of source.matchAll(/uses: (\S+)/g)) assert.match(action, /@[0-9a-f]{40}$/);
  const withSecrets = job.steps.filter(step => JSON.stringify(step).includes('secrets.')); assert.equal(withSecrets.length, 1, 'one step sees the key');
  assert.doesNotMatch(withSecrets[0].run, /\$\{\{/); assert.doesNotMatch(release, /upload-artifact/, 'the signed app is not left on a public page');
  assert.match(flow.on.workflow_dispatch.inputs.action.description, /Apple signing and online validation/);
  assert.equal(flow.on.workflow_dispatch.inputs.action.default, 'check');
  const gate = job.steps.findIndex(step => step.run === 'npm run check:services');
  assert.ok(gate >= 0 && gate < job.steps.indexOf(withSecrets[0]));
  assert.equal(job.steps[gate].id, 'services');
  assert.equal(job.steps[gate]['continue-on-error'], "${{ inputs.action == 'check' }}");
  assert.equal(job.steps.at(-1).if, "always() && steps.services.outcome == 'failure'");
  assert.match(job.steps.at(-1).run, /exit 1/);
  assert.equal(job.steps[0].with['persist-credentials'], false);
  const folders = job.steps[0].with['sparse-checkout'].trim().split(/\s+/);
  const consent = await read('tests/consent.test.mjs');
  for (const [, file] of consent.matchAll(/(?:read|urlOf)\('([^']+)'\)/g)) {
    assert.ok(folders.some(dir => file.startsWith(dir + '/')), 'Missing consent test input in release checkout: ' + file);
  }
  for (const step of [...job.steps, ...parse(pilot).jobs.simulator.steps]) for (const [, file] of (step.run || '').matchAll(/node ((?:scripts|ci)\/[\w-]+\.mjs)/g)) assert.ok(existsSync(new URL(file, root)), file);
  for (const name of ['buio-ios-release.yml', 'buio-ios-pilot.yml']) {
    const used = new URL('../.github/workflows/' + name, root);
    if (!existsSync(used)) { t.diagnostic('checked in the full repository'); continue; }
    assert.equal((await readFile(used, 'utf8')).replace(/\r/g, ''), (await read('ci/' + name)).replace(/\r/g, ''), name);
  }
});

test('Apple warnings are visible without account identifiers or bearer credentials', () => {
  assert.deepEqual(telling('WARNING ITMS-90000 TEAM123456 Bearer token', ['TEAM123456']), ['WARNING ITMS-90000 *** Bearer ***']);
});
