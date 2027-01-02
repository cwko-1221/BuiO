// Never follow redirects with a demo password or session. No production requests.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const site = 'https://buio-review.onrender.com';
const password = readFileSync(0,'utf8').trim();
assert.ok(password.length >= 10, 'Supply demo password via stdin');
const get = (path, options = {}) => fetch(site + path, {...options, headers:{origin:site,...options.headers}, redirect:'error',signal:AbortSignal.timeout(90000)});
assert.equal((await get('/')).status,200);
assert.equal((await get('/api/offline-practice')).status,401);
for (const [studentId,role] of [['REVIEW-TEACHER','teacher'],['REVIEW-PUPIL','student']]) {
  const response = await get('/api/auth/login', { method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({studentId,password}) });
  assert.equal(response.status,200);
  assert.equal((await response.json()).student.role,role);
  const token = response.headers.getSetCookie().find(x=>x.startsWith('session='));
  assert.ok(token && !/;\s*domain=/i.test(token) && /;\s*secure/i.test(token) && /;\s*httponly/i.test(token),'Expected private host cookie');
  const call = path => get(path,{headers:{cookie: response.headers.getSetCookie().filter(x=>/^session(?:\.sig)?=/.test(x)).map(x=>x.split(';')[0]).join('; '),'user-agent':'BuiOApp/1.0.0'}});
  const read = async path => {
    const r = await call(path);
    assert.equal(r.status,200,path);
    return r.json();
  };
  assert.equal((await read('/api/science-inquiry/videos')).items.filter(x=>x.status==='published').length,1);
  if (role === 'teacher') {
    assert.ok(JSON.stringify(await read('/api/homework/teacher-classes')).includes('P4'));
    assert.ok(JSON.stringify(await read('/api/report/data')).includes('示範'));
    assert.equal((await read('/api/online-homework')).homeworks.length,2);
  } else {
    assert.ok([401,403].includes((await call('/api/report/data')).status));
    assert.equal((await read('/api/online-homework/mine')).homeworks.length,2);
    assert.equal((await read('/api/pet/bootstrap')).success,true);
  }
  console.log(role,'OK');
}
