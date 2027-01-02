'use strict';

// Preview only. Never guess from promotion time, account age or last activity.
const today = "(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Hong_Kong')::date";
const eligible = "u.role='student' AND u.classname='Graduated'";
async function preview(db) {
  const {rows} = await db.query(`
    SELECT u.studentid, u.name, r.lefton::text AS departure,
      (r.lefton + interval '1 year')::date::text AS deadline,
      COALESCE(r.revision,0)::text AS revision,
      CASE WHEN r.lefton IS NULL THEN 'unknown'
           WHEN (r.lefton + interval '1 year')::date <= ${today} THEN 'due'
           ELSE 'waiting' END AS status
    FROM public.users u LEFT JOIN public.studentretention r USING(studentid)
    WHERE ${eligible} ORDER BY r.lefton NULLS LAST, u.studentid`);
  return rows;
}
async function record(db, input, actor) {
  const {studentid,departure,revision}=input||{};
  if(typeof studentid!=='string'||!studentid||studentid.length>20||
    typeof revision!=='string'||!/^\d{1,18}$/.test(revision))return 400;
  if(departure!==null){
    if(typeof departure!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(departure)||departure.startsWith('0000'))return 400;
    const date=new Date(departure+'T00:00:00Z');
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==departure)return 400;
  }
  const student=await db.query(`SELECT u.studentid, $2::date > ${today} AS future FROM public.users u
    WHERE ${eligible} AND u.studentid=$1 FOR UPDATE`,[studentid,departure]);
  if(!student.rows.length)return 409;
  if(student.rows[0].future)return 400;
  const args=[studentid,departure,actor];
  const result=revision==='0'
    ?await db.query('INSERT INTO public.studentretention(studentid,lefton,recordedby) VALUES($1,$2,$3) ON CONFLICT DO NOTHING RETURNING revision',args)
    :await db.query(`UPDATE public.studentretention SET lefton=$2,recordedby=$3,changedat=now(),revision=revision+1
      WHERE studentid=$1 AND revision=$4 RETURNING revision`,[...args,revision]);
  return result.rows.length?200:409;
}
function mount(app) {
  const {requireTeacher,requireAdminUnlocked}=require('../math-app/middleware/auth');
  const {getPool,withTransaction}=require('../math-app/db/database');
  const path=require('node:path');
  app.use('/admin/retention',requireTeacher,requireAdminUnlocked,(req,res,next)=>{
    res.set('Cache-Control','private, no-store');
    next();
  });
  app.get('/admin/retention',(_req,res)=>res.sendFile(path.join(__dirname,'retention.html')));
  app.get('/admin/retention/ui.js',(_req,res)=>res.sendFile(path.join(__dirname,'retention-ui.js')));
  app.get('/admin/retention/records',async(_req,res,next)=>{
    try{
      if(require('../config').db.mode!=='postgres')return res.sendStatus(503);
      res.json(await preview(getPool()));
    }catch(e){next(e)}
  });
  app.put('/admin/retention/records',async(req,res,next)=>{
    try{
      if(require('../config').db.mode!=='postgres')return res.sendStatus(503);
      if(!req.is('application/json')||req.get('X-Retention-Edit')!=='1'||(req.get('Sec-Fetch-Site')&&req.get('Sec-Fetch-Site')!=='same-origin'))return res.sendStatus(403);
      const code=await withTransaction(db=>record(db,req.body,req.session.studentId));
      res.sendStatus(code);
    }catch(e){next(e)}
  });
}
module.exports={preview,record,mount};
