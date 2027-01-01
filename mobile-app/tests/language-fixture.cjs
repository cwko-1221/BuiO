// Isolate the language repositories in an in-memory PostgreSQL instance.
// Sessions and the other modules still use the temporary JSON layout fixture.
const fs = require('node:fs');
const path = require('node:path');
const { PGlite } = require('@electric-sql/pglite');
const root = path.resolve(__dirname,'../..');
if (process.env.NODE_ENV !== 'development' || process.env.SUPABASE_DB_URL ||
    !path.basename(path.dirname(process.env.BUIO_JSON_DB_FILE || '')).startsWith('buio-layout-')) {
  throw Error('Requires a temporary local layout fixture');
}
const db = new PGlite();
const ready = (async () => {
  await db.exec(`CREATE TABLE users(studentid text primary key, name text, role text, classname text,
    classno integer, chinesegroup text, englishgroup text);
    INSERT INTO users VALUES ('T1','試用老師','teacher','',null,'',''),('S1','試用學生','student','P4',1,'A組','A組');`);
  for (const sql of ['chinese-app/db/schema.sql','chinese-app/db/question_bank.sql','english-app/db/schema.sql']) {
    await db.exec(fs.readFileSync(path.join(root,sql),'utf8').replace(/create extension if not exists "pgcrypto";/ig,''));
  }
  for(const prefix of ['ncs','eng']){
    await db.query(`INSERT INTO ${prefix}_assignments(target_classname,target_group,title,created_by)
      VALUES ('P4','A組',$1,'T1')`,[prefix==='eng'?'School objects':'學校用品']);
  }
})();
const query = async (...args) => { await ready; return db.query(...args); };
const config = require('../../config');
const database = require('../../math-app/db/database');
const cfg = require.cache[require.resolve('../../config')], sql = require.cache[require.resolve('../../math-app/db/database')];
try {
  cfg.exports = {...config,db:{mode:'postgres'}};
  sql.exports = {...database,getPool:()=>({query}),withTransaction:async fn=>{await ready;return db.transaction(fn)}};
  for(const moduleName of ['chinese-app','english-app']){
    for(const name of ['assignments','attempts','questionBank']){
      require(path.join(root,moduleName,'repositories',name+'.repo.js'));
    }
  }
} finally {
  cfg.exports = config;
  sql.exports = database;
}
