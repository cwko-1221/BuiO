// The parts of a release that can be tested on any computer.
const SECRETS = { ASC_KEY_ID: /^[A-Z0-9]{8,14}$/, ASC_ISSUER_ID: /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i, APPLE_TEAM_ID: /^[A-Z0-9]{10}$/, ASC_APP_ID: /^\d{8,12}$/ };

/** Says which secret is missing or looks wrong, never what it holds. */
export function releaseInputs(env) {
  const wrong = Object.entries(SECRETS).filter(([name, shape]) => !shape.test((env[name] || '').trim())).map(([name]) => name);
  const key = (env.ASC_KEY_P8 || '').replace(/\r/g, '').trim();
  if (!/^-----BEGIN PRIVATE KEY-----\n[A-Za-z0-9+/=\n]+\n-----END PRIVATE KEY-----$/.test(key)) wrong.push('ASC_KEY_P8');
  if (wrong.length) throw new Error('Missing or in the wrong form in the "app-store" environment: ' + wrong.join(', '));
  const buildNumber = env.BUILD_NUMBER || '';
  if (!/^[1-9]\d*(?:\.\d+){0,2}$/.test(buildNumber)) throw new Error('BUILD_NUMBER must be one to three whole numbers.');
  return { key: key + '\n', keyId: env.ASC_KEY_ID.trim(), issuerId: env.ASC_ISSUER_ID.trim(), teamId: env.APPLE_TEAM_ID.trim(), appleId: env.ASC_APP_ID.trim(), buildNumber };
}

export const exportOptions = teamId => `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
	<key>method</key><string>app-store-connect</string>
	<key>destination</key><string>export</string>
	<key>signingStyle</key><string>automatic</string>
	<key>teamID</key><string>${teamId}</string>
	<key>manageAppVersionAndBuildNumber</key><false/>
	<key>uploadSymbols</key><true/>
	<key>stripSwiftSymbols</key><true/>
</dict>
</plist>
`;

export const isCloudflareChallenge = response => response?.status === 403
  && Boolean(response.headers?.has?.('cf-ray'))
  && response.headers?.get?.('cf-mitigated') === 'challenge';

/** The two addresses Apple opens must answer without signing in and have no blanks left. */
export async function publicPages(origin, get = fetch, { fallbackOrigin = '' } = {}) {
  const faults = [];
  let challenged = 0;
  for (const page of ['/privacy', '/support']) for (const language of ['zh', 'en']) {
    const address = `${origin}${page}?lang=${language}`;
    try {
      const answer = await get(address, { redirect: 'manual', signal: AbortSignal.timeout(20000) }), text = await answer.text();
      if (isCloudflareChallenge(answer)) { challenged++; faults.push(`${address} answers 403 (Cloudflare runner challenge)`); }
      else if (answer.status !== 200) faults.push(`${address} answers ${answer.status}`);
      else if (/class="blank"/.test(text)) faults.push(`${address} still has blanks to fill in (legal/school.json)`);
      else if (!text.includes('<main>')) faults.push(`${address} is not the expected page`);
    } catch (error) { faults.push(`${address}: ${error.message}`); }
  }
  if (faults.length && challenged === faults.length && fallbackOrigin && fallbackOrigin !== origin) {
    const backupFaults = await publicPages(fallbackOrigin, get);
    if (!backupFaults.length) return [];
    return [...faults, ...backupFaults];
  }
  return faults;
}

/** Errors, warnings about signing and results, without the account's own numbers. */
export function validationSummary(raw, hide = []) {
  const doc = JSON.parse(raw);
  const messages = new Set();
  let failed = false;
  function visit(value, key = '', issue = false) {
    if (value == null) return;
    const field = key.toLowerCase().replace(/[-_]/g, '');
    if (/^(?:product|validation)?errors?$/.test(field) && (typeof value === 'object' ? Object.keys(value).length : value)) failed = true;
    if (typeof value === 'object') {
      for (const [name, child] of Object.entries(value)) visit(child, name, issue || /warnings?|errors?|issues?/.test(field));
    } else if (/^(?:message|description|localizeddescription|nslocalizeddescription|failureReason|nslocalizedfailurereason|detail|title|code|severity|status|result)$/i.test(field)
      || (issue && (/^\d+$/.test(field) || /warnings?|errors?/.test(field)))) {
      const safe = hide.filter(Boolean).reduce((s, id) => s.replaceAll(id, '***'), String(value))
        .replace(/Bearer\s+\S+|[\w.+-]+@[\w.-]+|\S{80,}/gi,'***').replace(/[\r\n]+/g,' ').slice(0,600);
      messages.add(field + ': ' + safe);
    }
  }
  visit(doc);
  return { failed, messages: [...messages].slice(0,25) };
}

export function telling(output, hide = []) {
  const lines = output.replace(/-----BEGIN [^-]*PRIVATE KEY-----[\s\S]*?-----END [^-]*PRIVATE KEY-----/g, '***').replace(/Bearer\s+\S+/gi, 'Bearer ***').split('\n').filter(line => /(?:^|\s)(?:fatal )?error:|\bwarning\b|ITMS-\d+|asset validation|validation with warnings|\*\* .* \*\*|ERROR|No errors|UPLOAD SUCCEEDED|VERIFY SUCCEEDED|Validation (?:failed|errors)|"?message"?\s*[:=]|exportArchive/i.test(line));
  return [...new Set(lines)].slice(-60).map(line => hide.filter(Boolean).reduce((text, value) => text.replaceAll(value, '***'), line.trim()).slice(0, 600));
}
