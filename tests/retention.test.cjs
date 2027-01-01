const {test}=require('node:test');
const assert=require('node:assert/strict');
const {PGlite}=require('@electric-sql/pglite');
const {readFileSync}=require('node:fs');
const {preview,record}=require('../legal/retention.cjs');

test('explicit departures, anniversary boundaries, corrections and re-enrolment never delete an account',async t=>{
  const db=new PGlite();
  t.after(()=>db.close());
  await db.exec(`CREATE TABLE users(studentid varchar(20) PRIMARY KEY,name text,role text,classname text);
    INSERT INTO users VALUES ('G','Example','student','Graduated'),('S','Test','student','P6'),('T','Test','teacher','Graduated');`);
  await db.exec(readFileSync(require.resolve('../db/migrations/20270101_student_retention.sql'),'utf8'));
  const change=(departure,revision='0',studentid='G')=>db.transaction(tx=>record(tx,{departure,revision,studentid},'T'));
  const check=async(status,deadline)=>{
    const rows=await preview(db);
    assert.equal(rows.length,1);
    assert.equal(rows[0].status,status);
    assert.equal(rows[0].deadline,deadline);
  };
  await check('unknown',null);
  for(const bad of ['2026-02-29','2025-11-31','2099-01-01','',true])assert.equal(await change(bad),400);
  for(const id of ['S','T','X'])assert.equal(await change('2024-02-29','0',id),409);
  assert.equal(await change('2024-02-29'),200);
  await check('due','2025-02-28');
  assert.equal(await change(null),409);
  const now=(await db.query("SELECT (now() AT TIME ZONE 'Asia/Hong_Kong')::date::text AS d")).rows[0].d;
  assert.equal(await change(now,'1'),200);
  assert.equal((await preview(db))[0].status,'waiting');
  assert.equal(await change(null,'2'),200);
  await check('unknown',null);
  assert.equal(await change('2024-05-01','3'),200);
  await db.exec("UPDATE users SET classname='P6' WHERE studentid='G'");
  assert.deepEqual(await preview(db),[]);
  await db.exec("UPDATE users SET classname='Graduated' WHERE studentid='G'");
  await check('unknown',null);
  assert.equal(await change('2024-06-01','4'),409);
  assert.equal((await db.query('SELECT * FROM users')).rows.length,3);
});
test('preview and changes are private to unlocked teachers',async t=>{
  const app=require('express')();
  app.use((req,res,next)=>{req.session={role:req.get('X-Fixture')};next()});
  require('../legal/retention.cjs').mount(app);
  const server=app.listen(0,'127.0.0.1');
  t.after(()=>server.close());
  await require('node:events').once(server,'listening');
  for(const role of ['student','teacher'])for(const method of ['GET','PUT']){
    const r=await fetch('http://127.0.0.1:'+server.address().port+'/admin/retention/records',{method,headers:{'X-Fixture':role}});
    assert.equal(r.status,403);
  }
});
