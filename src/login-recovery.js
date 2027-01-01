export async function requestAuth(path, timeoutMs, init) {
  const controller = new AbortController();
  const requestId = window.BuiNetwork?.makeId();
  let timer;
  const deadline = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const error = new DOMException('Authentication request timed out', 'TimeoutError');
      controller.abort(error);
      reject(error);
    }, timeoutMs);
  });
  const request = (async () => {
    const headers = new Headers(init?.headers);
    if (requestId) headers.set('X-BuiO-Request-ID', requestId);
    const options = { ...init, headers, credentials: 'same-origin', cache: 'no-store', signal: controller.signal };
    const response = window.BuiLoading
      ? await window.BuiLoading.fetch(path, options, { retries: 0, showStatus: false })
      : await fetch(path, options);
    const credentialError = response.status === 400 || response.status === 401;
    if ((!response.ok && !credentialError) || !response.headers.get('Content-Type')?.includes('application/json')) {
      throw new Error('Authentication service unavailable');
    }
    const data = await response.json();
    return response.ok ? data : { success: false, message: data?.message };
  })();
  try { return await Promise.race([request, deadline]); }
  catch (error) {
    if (requestId) {
      const traced = new Error(error.message);
      traced.name = error.name;
      traced.requestId = requestId;
      throw traced;
    }
    throw error;
  }
  finally { clearTimeout(timer); controller.abort(); }
}

// Keep only an opaque attempt reference in this document. A signed session
// produced by the exact credential submission must corroborate a lost reply.
let pending;
export function resetLoginRecovery() { pending = undefined; }
async function confirm(attempt) {
  const data = await requestAuth('/api/auth/me', 3000, { headers: { 'X-BuiO-Login-Attempt': attempt.token } });
  return data?.loginConfirmed && data.student?.id === attempt.id ? data : null;
}
/** An App Review account signs in at the demonstration school: show the message, then open it there. */
export function followToReviewSite(data) {
  if (data?.code !== 'REVIEW_SITE' || !/^https:\/\//.test(data.url || '')) return false;
  setTimeout(() => { window.location.href = data.url; }, 1800);
  return true;
}
export async function loginApi(studentId, password) {
  const id = studentId.trim().toUpperCase();
  if (pending?.id === id) {
    const recovered = await confirm(pending).catch(() => null);
    if (recovered) { resetLoginRecovery(); return recovered; }
  }
  const attempt = { id, token: window.BuiNetwork?.makeId() || globalThis.crypto?.randomUUID?.() };
  pending = attempt;
  try {
    const result = await requestAuth('/api/auth/login', 12000, { method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(attempt.token && { 'X-BuiO-Login-Attempt': attempt.token }) },
      body: JSON.stringify({ studentId: id, password }) });
    resetLoginRecovery();
    return result;
  } catch (error) {
    if (attempt.token && navigator.onLine && pending === attempt) {
      const recovered = await confirm(attempt).catch(() => null);
      if (recovered) { resetLoginRecovery(); return recovered; }
    }
    if (!attempt.token) resetLoginRecovery();
    throw error;
  }
}
