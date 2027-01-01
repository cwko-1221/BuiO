'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const vm = require('node:vm');
const { randomUUID } = require('node:crypto');
const { createRequire } = require('node:module');
const { execFile } = require('node:child_process');
const { promisify } = require('node:util');
const { PGlite } = require('@electric-sql/pglite');
const run = promisify(execFile);
const teacher = { studentId:'T001',role:'teacher' };
const student = { studentId:'S001',role:'student' };
const other = { studentId:'S002',role:'student' };
const root = path.resolve(__dirname,'..');

async function fixture(t,mode) {
  const data = { scienceInquiryVideos:[],scienceInquiryLikes:[] };
  let failSave = false;
  let db;
  let transaction = Promise.resolve();
  if (mode === 'postgres') {
    db = new PGlite();
    t.after(()=>db.close());
    await db.exec(`CREATE TABLE Users(StudentID VARCHAR(20) PRIMARY KEY);
      INSERT INTO Users VALUES('S001'),('S002'),('T001'); CREATE ROLE anon; CREATE ROLE authenticated;`);
  }
  const query = async(target,text,values=[]) => values.length ? target.query(text,values) : (await target.exec(text)).at(-1);
  const database = { getPool:()=>({query:(text,values)=>query(db,text,values)}),withTransaction:fn=>{
    const work=transaction.then(()=>db.transaction(tx=>fn({query:(text,values)=>query(tx,text,values)})));
    transaction=work.catch(()=>{});return work;
  } };
  let pets,repository;
  function load(file) {
    const filename=path.join(root,file),native=createRequire(filename),module={exports:{}};
    vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,exports:module.exports,__dirname:path.dirname(filename),
      require:id=>id.endsWith('/config')?{db:{mode}}:id.endsWith('/db/jsonStore')?{load:()=>data,save:()=>{
        if(failSave){failSave=false;throw Error('Injected JSON persistence failure');}
      }}:id.endsWith('/db/database')?database:id==='../pet-app/repositories/pet.repo'?pets:id==='./repository'?repository
        :id==='../math-app/repositories/users.repo'?{findByIdSummary:async studentId=>({name:`學生${studentId}`})}:native(id),
      console,Date,structuredClone,process,Buffer},{filename});
    return module.exports;
  }
  pets=load('pet-app/repositories/pet.repo.js');
  repository=load('science-inquiry-app/repository.js');
  return { repo:repository,reports:load('science-inquiry-app/reports.js'),pets,data,db,failNextSave:()=>{failSave=true;} };
}
const input = (overrides={}) => {const id=randomUUID();return {id,authorName:'科學同學',title:'杯外的水珠',description:'水是從哪裡來的？',kind:'question',
  storageKey:`${id}/video.mp4`,posterKey:`${id}/poster.jpg`,duration:2,originalBytes:1000,videoBytes:500,width:640,height:360,...overrides};};

for (const mode of ['json','postgres']) {
  test(`${mode}: public teacher replies appear with published videos, stay distinct from private feedback and cannot duplicate rewards`,async t=>{
    const {repo,pets,db}=await fixture(t,mode);
    const author={...teacher,studentName:'科學老師'};
    const video=await repo.create(student,input());
    const draftId=randomUUID();
    await assert.rejects(repo.addComment(video.id,student,{message:'學生假扮老師',commentId:draftId}),error=>error.status===403);
    await assert.rejects(repo.addComment(video.id,author,{message:' ',commentId:draftId}),error=>error.status===400);
    await assert.rejects(repo.addComment(video.id,author,{message:'字'.repeat(2001),commentId:draftId}),error=>error.status===400);
    await repo.addComment(video.id,author,{message:'這是一個有趣的觀察。',commentId:draftId});
    assert.equal((await repo.list(other)).items.length,0);
    assert.equal((await repo.list(student,{scope:'mine'})).items[0].comments.length,1);
    assert.equal((await pets.walletBalances([student.studentId])).get(student.studentId)||0,0);
    const approved=await repo.review(video.id,author,{status:'published',revision:0,note:'只供上傳者查看的審核意見',
      publicComment:'空氣中的水蒸氣遇冷會凝結成水珠。',commentId:randomUUID()});
    assert.equal(approved.rewardGranted,1000);assert.equal(approved.comments.length,2);
    const feed=(await repo.list(other)).items[0];
    assert.equal(feed.comments[1].teacherName,'科學老師');assert.equal(feed.reviewNote,undefined);
    assert.equal(feed.comments[1].message,'空氣中的水蒸氣遇冷會凝結成水珠。');
    const reply={message:'可以比較室溫水和冰水。',commentId:randomUUID()};
    await Promise.all(Array.from({length:8},()=>repo.addComment(video.id,author,reply)));
    assert.equal((await repo.list(other)).items[0].comments.length,3);
    await assert.rejects(repo.addComment(video.id,author,{...reply,message:'同一編號不能改寫另一則回應'}),error=>error.status===409);
    assert.equal((await pets.walletBalances([student.studentId])).get(student.studentId),1000);
    assert.equal((await repo.list(student,{scope:'mine'})).items[0].reviewNote,'只供上傳者查看的審核意見');
    const second=await repo.create(student,input());
    await assert.rejects(repo.review(second.id,author,{status:'published',revision:0,publicComment:'重用已存在的回應編號',commentId:draftId}),error=>error.status===409);
    assert.equal((await repo.accessible(second.id,student)).status,'pending');
    assert.equal((await pets.walletBalances([student.studentId])).get(student.studentId),1000,'a failed reply must roll back the approval payment');
    await repo.review(video.id,author,{status:'rejected',revision:1,note:'暫時下架'});
    assert.equal((await repo.list(other)).items.length,0);
    assert.equal((await repo.list(student,{scope:'mine'})).items.find(row=>row.id===video.id).comments.length,3);
    if(db)assert.equal((await db.query("SELECT has_table_privilege('anon','scienceinquirycomments','SELECT') AS allowed")).rows[0].allowed,false);
  });
  test(`${mode}: a pupil tells the teachers about a video or a reply; teachers keep it or hide it`,async t=>{
    const {repo,reports,db}=await fixture(t,mode);
    const status=code=>error=>error.status===code;
    const video=await repo.create(student,input());
    await assert.rejects(reports.add(video.id,other,{reason:'unkind'}),status(404),'a video that is not public cannot be reported');
    const comment=randomUUID();
    await repo.review(video.id,{...teacher,studentName:'科學老師'},{status:'published',revision:0,publicComment:'很好的觀察。',commentId:comment});
    if(db){
      await assert.rejects(reports.add(video.id,other,{reason:'unkind'}),error=>error.status===503&&error.expose===true&&/直接告訴老師/.test(error.message),'polite until the table exists');
      assert.equal((await reports.open(teacher)).ready,false);
      await assert.rejects(reports.resolve(video.id,teacher,'hide'),status(503));
      assert.equal((await repo.accessible(video.id,other)).status,'published','nothing is half done without the table');
      const sql=fs.readFileSync(path.join(root,'db/migrations/20261229_science_inquiry_reports.sql'),'utf8');
      await db.exec(sql);await db.exec(sql);
      assert.equal((await db.query("SELECT has_table_privilege('anon','scienceinquiryreports','SELECT') AS allowed")).rows[0].allowed,false);
    }
    await assert.rejects(reports.add(video.id,teacher,{reason:'unkind'}),status(403));
    await assert.rejects(reports.add(video.id,other,{reason:'boring'}),status(400));
    await assert.rejects(reports.add(video.id,other,{reason:'unkind',commentId:randomUUID()}),status(404));
    await assert.rejects(reports.open(other),status(403));
    await assert.rejects(reports.resolve(video.id,other,'hide'),status(403));
    await assert.rejects(reports.resolve(video.id,teacher,'delete'),status(400));
    assert.equal((await repo.list(teacher,{scope:'review',status:'reported'})).items.length,0);
    await Promise.all(Array.from({length:5},()=>reports.add(video.id,other,{reason:'unkind'})));
    await reports.add(video.id,other,{reason:'other',commentId:comment});
    const waiting=await reports.open(teacher);
    assert.equal(waiting.ready,true);assert.equal(waiting.reports.length,2,'pressing again does not add another');
    assert.equal(waiting.reports.find(row=>row.commentId===comment).reason,'other');assert.equal(waiting.reports[0].reporterName,'學生S002');
    assert.equal((await repo.list(teacher,{scope:'review',status:'reported'})).items.length,1);
    await assert.rejects(repo.list(other,{scope:'review',status:'reported'}),status(403));
    // The video and a reply under it are settled one by one.
    await reports.resolve(video.id,teacher,'keep');
    assert.equal((await reports.open(teacher)).reports.length,1,'the reply still waits');
    await assert.rejects(reports.resolve(video.id,teacher,'hide',randomUUID()),status(404));
    assert.equal((await repo.list(other)).items[0].comments.some(row=>row.id===comment),true);
    // One teacher keeps the reply; another, on a page opened earlier, hides it: it is hidden.
    await reports.resolve(video.id,teacher,'keep',comment);
    await reports.resolve(video.id,teacher,'hide',comment);
    await assert.rejects(reports.resolve(video.id,teacher,'keep',comment),status(409));
    for(const [who,scope] of [[other,'published'],[student,'mine'],[teacher,'review']]){
      const shown=(await repo.list(who,{scope,status:'published'})).items[0];
      assert.equal(shown.status,'published','the video stays');assert.equal(shown.comments.some(row=>row.id===comment),false,'the reply is gone');
      assert.doesNotMatch(JSON.stringify(shown),/反映/,'nobody is told of a report');
    }
    assert.equal((await reports.open(teacher)).reports.length,0);assert.equal((await repo.list(other)).items.length,1);
    await reports.add(video.id,other,{reason:'person'});
    await reports.resolve(video.id,teacher,'keep');
    await reports.resolve(video.id,teacher,'hide');
    await assert.rejects(reports.resolve(video.id,teacher,'keep'),status(409));
    assert.equal((await reports.open(teacher)).reports.length,0);assert.equal((await repo.list(other)).items.length,0);
    await assert.rejects(repo.accessible(video.id,other),status(404));
    const own=(await repo.list(student,{scope:'mine'})).items[0];
    assert.equal(own.status,'rejected');assert.ok(own.reviewNote);assert.equal(own.revision,2);
    assert.equal(JSON.stringify(own).includes('S002'),false,'the author is never told who said it');
    await repo.review(video.id,teacher,{status:'published',revision:2});
    await reports.add(video.id,other,{reason:'unsafe'});
    await repo.review(video.id,teacher,{status:'rejected',revision:3,note:'請重新拍攝。'});
    await new Promise(done=>setTimeout(done,5));
    await repo.review(video.id,teacher,{status:'published',revision:4});
    assert.equal((await reports.open(teacher)).reports.length,0,'published again after a look: dealt with');
    await reports.add(video.id,other,{reason:'unsafe'});
    assert.equal((await reports.open(teacher)).reports.length,1,'and it can be said again');
  });
  test(`${mode}: first approval pays the uploader 1000 pet coins once, including concurrent reviews and republishing`,async t=>{
    const {repo,pets,data,db}=await fixture(t,mode);
    // Exercise the additive reward migration against the previous module schema.
    if(db) await db.exec(fs.readFileSync(path.join(root,'db/migrations/20261026_science_inquiry.sql'),'utf8'));
    await pets.ensureStudent(student.studentId);
    if(db) await db.query('UPDATE PetWallets SET Balance=17 WHERE StudentID=$1',[student.studentId]);
    else data.petWallets.find(row=>row.studentId===student.studentId).balance=17;
    const balance=async id=>(await pets.walletBalances([id])).get(id)||0;
    const count=async()=>db ? Number((await db.query('SELECT count(*) AS n FROM PetCurrencyLedger')).rows[0].n) : data.petCurrencyLedger.length;
    const pending=await repo.create(student,input({rewardedAt:new Date().toISOString()}));
    assert.equal(pending.rewardAmount,0);assert.equal(pending.rewardedAt,null);assert.equal(await balance(student.studentId),17);
    await assert.rejects(repo.review(pending.id,other,{status:'published',revision:0}),error=>error.status===403);
    const approvals=await Promise.allSettled(Array.from({length:12},()=>repo.review(pending.id,teacher,{status:'published',revision:0,rewardAmount:999999})));
    assert.equal(approvals.filter(item=>item.status==='fulfilled').length,1);
    assert.equal(approvals.filter(item=>item.status==='rejected'&&item.reason.status===409).length,11);
    const first=approvals.find(item=>item.status==='fulfilled').value;
    assert.equal(first.rewardGranted,1000);assert.equal(first.rewardAmount,1000);assert.ok(first.rewardedAt);
    assert.equal(await balance(student.studentId),1017);assert.equal(await balance(other.studentId),0);assert.equal(await count(),1);
    assert.equal((await pets.listUnseenTeacherGrants(student.studentId))[0].amount,1000);
    assert.ok((await pets.listUnseenTeacherGrants(student.studentId))[0].reason.includes('科學探究閣'));
    assert.equal((await repo.list(other)).items[0].rewardAmount,undefined);
    await repo.review(pending.id,teacher,{status:'rejected',revision:1,note:'請重新確認拍攝內容。'});
    const again=await repo.review(pending.id,teacher,{status:'published',revision:2});
    assert.equal(again.rewardGranted,0);assert.equal(again.rewardAmount,1000);assert.equal(new Date(again.rewardedAt).getTime(),new Date(first.rewardedAt).getTime());
    assert.equal(await balance(student.studentId),1017);assert.equal(await count(),1);
    const second=await repo.create(student,input());await repo.review(second.id,teacher,{status:'published',revision:0});
    assert.equal(await balance(student.studentId),2017);assert.equal(await count(),2);
    const third=await repo.create(other,input());await repo.review(third.id,teacher,{status:'published',revision:0});
    assert.equal(await balance(other.studentId),1000);assert.equal(await balance(student.studentId),2017);assert.equal(await balance(teacher.studentId),0);
  });
  test(`${mode}: failed coin payment rolls back publication, reward marker and ledger, then retries safely`,async t=>{
    const {repo,pets,data,db,failNextSave}=await fixture(t,mode);
    await pets.ensureStudent(student.studentId);
    const pending=await repo.create(student,input());
    if(db) await db.query('UPDATE PetWallets SET Balance=2147483647 WHERE StudentID=$1',[student.studentId]);
    else failNextSave();
    const approval={status:'published',revision:0,publicComment:'回應與審核一同儲存',commentId:randomUUID()};
    await assert.rejects(repo.review(pending.id,teacher,approval));
    const unchanged=await repo.accessible(pending.id,student);
    assert.equal(unchanged.status,'pending');assert.equal(unchanged.revision,0);assert.equal(unchanged.rewardedAt,null);
    assert.equal((await repo.list(student,{scope:'mine'})).items[0].comments.length,0);
    const ledgerCount=db ? Number((await db.query('SELECT count(*) AS n FROM PetCurrencyLedger')).rows[0].n) : data.petCurrencyLedger.length;
    assert.equal(ledgerCount,0);
    assert.equal((await pets.walletBalances([student.studentId])).get(student.studentId),db?2147483647:0);
    if(db) await db.query('UPDATE PetWallets SET Balance=0 WHERE StudentID=$1',[student.studentId]);
    const retry=await repo.review(pending.id,teacher,approval);
    assert.equal(retry.rewardGranted,1000);assert.equal(retry.status,'published');
    assert.equal(retry.comments.length,1);
    assert.equal((await pets.walletBalances([student.studentId])).get(student.studentId),1000);
  });
  test(`${mode}: student upload text is optional, including missing and whitespace-only fields`,async t=>{
    const {repo}=await fixture(t,mode);
    for(const fields of [{title:undefined,description:undefined},{title:null,description:null},{title:'  ',description:'\n\t'}]) {
      const item=await repo.create(student,input(fields));
      assert.equal(item.title,'');assert.equal(item.description,'');assert.equal(item.status,'pending');
    }
    const item=await repo.create(student,input({title:'  留心觀察  ',description:'  我想知道原因。  '}));
    assert.equal(item.title,'留心觀察');assert.equal(item.description,'我想知道原因。');
    assert.equal((await repo.list(student,{scope:'mine'})).items.length,4);
  });
  test(`${mode}: moderation, private media, atomic likes, stale reviews and pagination`,async t=>{
    const {repo,db}=await fixture(t,mode);
    await assert.rejects(repo.create(teacher,input()),error=>error.status===403);
    await assert.rejects(repo.create(student,input({title:'字'.repeat(101)})),error=>error.status===400);
    await assert.rejects(repo.create(student,input({description:'字'.repeat(2001)})),error=>error.status===400);
    await assert.rejects(repo.create(student,input({kind:'invalid'})),error=>error.status===400);
    const pending=await repo.create(student,input({status:'published'}));
    assert.equal(pending.status,'pending');
    assert.equal((await repo.list(other)).items.length,0);
    assert.equal((await repo.list(student,{scope:'mine'})).items.length,1);
    assert.equal((await repo.list(teacher,{scope:'review'})).items.length,1);
    assert.ok(await repo.accessible(pending.id,student));
    assert.ok(await repo.accessible(pending.id,teacher));
    await assert.rejects(repo.accessible(pending.id,other),error=>error.status===404);
    await assert.rejects(repo.accessible('../private',teacher),error=>error.status===404);
    await assert.rejects(repo.list(student,{scope:'review'}),error=>error.status===403);
    await assert.rejects(repo.list(student,{page:'1 OR 1=1'}),error=>error.status===400);
    await assert.rejects(repo.like(pending.id,other,true),error=>error.status===404);
    await assert.rejects(repo.review(pending.id,student,{status:'published',revision:0}),error=>error.status===403);
    await assert.rejects(repo.review(pending.id,teacher,{status:'rejected',revision:0}),error=>error.status===400);
    const published=await repo.review(pending.id,teacher,{status:'published',revision:0,note:'很好奇的觀察'});
    assert.equal(published.status,'published');assert.equal(published.revision,1);
    assert.ok((await repo.accessible(pending.id,other)).publishedAt);
    const feed=(await repo.list(other)).items[0];
    assert.equal(feed.reviewNote,undefined);assert.equal(feed.storageKey,undefined);assert.equal(feed.authorId,undefined);
    await assert.rejects(repo.review(pending.id,teacher,{status:'rejected',revision:0,note:'舊的決定'}),error=>error.status===409);
    await assert.rejects(repo.like(pending.id,teacher,true),error=>error.status===403);
    await assert.rejects(repo.like(pending.id,other,'true'),error=>error.status===400);
    await Promise.all(Array.from({length:12},()=>repo.like(pending.id,other,true)));
    assert.equal((await repo.list(other)).items[0].likeCount,1);
    assert.equal((await repo.list(other)).items[0].liked,true);
    await repo.like(pending.id,student,true);assert.equal((await repo.list(student)).items[0].likeCount,2);
    await repo.like(pending.id,other,false);await repo.like(pending.id,other,false);
    assert.equal((await repo.list(other)).items[0].likeCount,1);
    await repo.review(pending.id,teacher,{status:'rejected',revision:1,note:'請遮蓋個人資料再拍攝。'});
    assert.equal((await repo.list(other)).items.length,0);
    await assert.rejects(repo.accessible(pending.id,other),error=>error.status===404);
    await assert.rejects(repo.like(pending.id,other,true),error=>error.status===404);
    assert.equal((await repo.list(student,{scope:'mine'})).items[0].reviewNote,'請遮蓋個人資料再拍攝。');
    await repo.review(pending.id,teacher,{status:'pending',revision:2,note:''});
    assert.equal((await repo.list(teacher,{scope:'review'})).items.length,1);
    for(let i=0;i<13;i++)await repo.create(student,input({title:`發現 ${i}`}));
    const first=await repo.list(student,{scope:'mine'}),second=await repo.list(student,{scope:'mine',page:2});
    assert.equal(first.items.length,12);assert.equal(first.hasMore,true);assert.equal(second.items.length,2);assert.equal(second.hasMore,false);
    assert.equal(new Set([...first.items,...second.items].map(item=>item.id)).size,14);
    if(db){
      assert.equal((await db.query("SELECT relrowsecurity FROM pg_class WHERE relname='scienceinquiryvideos'")).rows[0].relrowsecurity,true);
      assert.equal((await db.query("SELECT has_table_privilege('anon','scienceinquiryvideos','SELECT') AS allowed")).rows[0].allowed,false);
      assert.equal((await db.query("SELECT has_table_privilege('authenticated','scienceinquirylikes','INSERT') AS allowed")).rows[0].allowed,false);
    }
  });
}

test('real video processing compresses, preserves portrait shape, handles durationless WebM and rejects invalid/long files',async t=>{
  const directory=await fsp.mkdtemp(path.join(os.tmpdir(),'buio-inquiry-video-test-'));
  t.after(()=>fsp.rm(directory,{recursive:true,force:true}));
  const video=require('../science-inquiry-app/video');
  const ffmpeg=video.ffmpegPath();
  const generate=(args)=>run(ffmpeg,['-hide_banner','-loglevel','error','-nostdin',...args],{timeout:60000,maxBuffer:16*1024*1024,windowsHide:true});
  const landscape=path.join(directory,'landscape.mp4');
  await generate(['-f','lavfi','-i','testsrc2=size=1280x720:rate=30:duration=2','-f','lavfi','-i','sine=frequency=440:duration=2',
    '-c:v','libx264','-preset','ultrafast','-crf','0','-threads','2','-c:a','aac','-metadata','location=+22.000+114.000/',landscape]);
  const result=await video.processVideo(landscape,directory);
  assert.ok(result.videoBytes<result.originalBytes*.6,'a high-bitrate input should be substantially smaller');
  assert.equal(result.width,1280);assert.equal(result.height,720);assert.ok(result.duration>=1.9);
  const info=await video.probe(result.output);assert.equal(info.stream.codec_name,'h264');assert.equal(info.stream.pix_fmt,'yuv420p');
  assert.equal(info.format.tags?.location,undefined);assert.ok((await fsp.stat(result.poster)).size>1000);
  const invalid=path.join(directory,'invalid.mp4');await fsp.writeFile(invalid,'not a video');
  await assert.rejects(video.processVideo(invalid,directory),error=>error.status===400);
  const portrait=path.join(directory,'portrait.mp4');
  await generate(['-f','lavfi','-i','testsrc2=size=720x1280:rate=30:duration=1','-c:v','libx264','-preset','ultrafast','-crf','18','-threads','2',portrait]);
  const portraitResult=await video.processVideo(portrait,directory);assert.equal(portraitResult.width,720);assert.equal(portraitResult.height,1280);
  const webm=path.join(directory,'camera.webm');
  const camera=await run(ffmpeg,['-hide_banner','-loglevel','error','-f','lavfi','-i','testsrc2=size=320x240:rate=15:duration=1',
    '-c:v','libvpx','-threads','2','-f','webm','pipe:1'],{encoding:'buffer',timeout:30000,maxBuffer:4*1024*1024,windowsHide:true});
  await fsp.writeFile(webm,camera.stdout);
  assert.ok((await video.probe(webm)).duration>=.9);
  const cameraResult=await video.processVideo(webm,directory);
  assert.ok(cameraResult.duration>=.9);
  assert.equal((await video.probe(cameraResult.output)).stream.avg_frame_rate,'15/1',
    'lower-rate recordings keep their original frame rate');
  const highRate=path.join(directory,'high-rate.mp4');
  await generate(['-f','lavfi','-i','testsrc2=size=320x240:rate=60:duration=2','-c:v','libx264',
    '-preset','fast','-crf','38','-threads','2',highRate]);
  const highRateResult=await video.processVideo(highRate,directory);
  assert.equal((await video.probe(highRateResult.output)).stream.avg_frame_rate,'30/1',
    'a low-bitrate 60 fps MP4 cannot bypass the frame-rate cap through remuxing');
  const boundary=path.join(directory,'one-minute.mp4');
  await generate(['-f','lavfi','-i','color=c=green:size=160x90:rate=1:duration=60','-c:v','libx264','-preset','ultrafast','-threads','1',boundary]);
  assert.equal((await video.processVideo(boundary,directory)).duration,60);
  const long=path.join(directory,'long.mp4');
  await generate(['-f','lavfi','-i','color=c=green:size=160x90:rate=1:duration=61','-c:v','libx264','-preset','ultrafast','-threads','1',long]);
  await assert.rejects(video.processVideo(long,directory),error=>error.status===400&&/1 分鐘/.test(error.message));
});

test('production storage stays private, keeps signed URLs on the server and fails closed without credentials',async()=>{
  const calls=[];
  const filename=path.join(root,'science-inquiry-app/storage.js'),native=createRequire(filename);
  const storageAPI={
    getBucket:async()=>({data:null,error:{statusCode:404,message:'not found'}}),
    createBucket:async(name,options)=>{calls.push({action:'create',name,options});return {error:null};},
    updateBucket:async(name,options)=>{calls.push({action:'update',name,options});return {error:null};},
    from:name=>({
      upload:async(key,body,options)=>{calls.push({action:'upload',name,key,options,bytes:body.length});return {error:null};},
      remove:async keys=>{calls.push({action:'remove',keys});return {error:null};},
      createSignedUrl:async(key,expires)=>{calls.push({action:'sign',key,expires});return {data:{signedUrl:'https://private.invalid/signed'},error:null};},
    }),
  };
  function load(env) {
    const module={exports:{}};
    vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,exports:module.exports,__dirname:path.dirname(filename),
      process:{env},fetch:async(url,options)=>{calls.push({action:'fetch',url,range:options.headers.Range});return new Response('video');},
      require:id=>id==='../config'?{db:{mode:'postgres'}}:id==='./repository'?{fail:(message,status)=>{throw Object.assign(new Error(message),{status});}}
        :id==='@supabase/supabase-js'?{createClient:()=>({storage:storageAPI})}:native(id),console,Buffer,Response},{filename});
    return module.exports;
  }
  await assert.rejects(load({}).ensure(),error=>error.status===503);
  const storage=load({SUPABASE_URL:'https://private.invalid',SUPABASE_SECRET_KEY:'test-only'});
  await Promise.all([storage.ensure(),storage.ensure()]);
  assert.equal(calls.filter(call=>call.action==='create').length,1);
  assert.equal(calls.find(call=>call.action==='create').options.public,false);
  assert.equal(calls.find(call=>call.action==='update').options.public,false);
  const file=path.join(root,'science-inquiry-app/public/index.html');
  await storage.put(`${randomUUID()}/poster.jpg`,file,'image/jpeg');
  assert.equal(calls.find(call=>call.action==='upload').options.upsert,false);
  const response=await storage.upstream(`${randomUUID()}/video.mp4`,'bytes=100-199',new AbortController().signal);
  assert.equal(await response.text(),'video');
  assert.equal(calls.find(call=>call.action==='sign').expires,60);
  assert.equal(calls.find(call=>call.action==='fetch').range,'bytes=100-199');
  assert.throws(()=>storage.localPath('../escape.mp4'),error=>error.status===404);
});

test('production media proxy checks moderation for every Range/HEAD request without redirecting',async t=>{
  const express=require('express');
  let published=true,upstreamCalls=0;
  const id=randomUUID(),filename=path.join(root,'science-inquiry-app/routes.js'),native=createRequire(filename),module={exports:{}};
  const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status});};
  const repo={fail,accessible:async()=>{if(!published)fail('找不到這段影片。',404);return {storageKey:`${id}/video.mp4`,posterKey:`${id}/poster.jpg`};}};
  const storage={local:()=>false,upstream:async(_key,range)=>{upstreamCalls++;assert.equal(range,'bytes=0-3');return new Response('test',{
    status:206,headers:{'Content-Range':'bytes 0-3/100','Content-Length':'4','Accept-Ranges':'bytes'}});}};
  vm.runInNewContext(fs.readFileSync(filename,'utf8'),{module,exports:module.exports,__dirname:path.dirname(filename),console,process,Buffer,AbortController,
    require:id=>id==='./repository'?repo:id==='./storage'?storage:id==='./reports'?{}:id==='../math-app/repositories/users.repo'?{}:native(id)},{filename});
  const app=express();app.use((req,_res,next)=>{req.session={studentId:'S002',role:'student'};next();});app.use('/api/science-inquiry',module.exports);
  const server=app.listen(0,'127.0.0.1');await new Promise(resolve=>server.once('listening',resolve));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const url=`http://127.0.0.1:${server.address().port}/api/science-inquiry/videos/${id}/media`;
  const response=await fetch(url,{headers:{Range:'bytes=0-3'}});
  assert.equal(response.status,206);assert.equal(response.headers.get('Content-Range'),'bytes 0-3/100');
  assert.equal(response.headers.get('Cache-Control'),'private, no-store');assert.equal(response.headers.get('Location'),null);assert.equal(await response.text(),'test');
  const head=await fetch(url,{method:'HEAD',headers:{Range:'bytes=0-3'}});assert.equal(head.status,206);assert.equal(await head.text(),'');
  published=false;
  assert.equal((await fetch(url,{headers:{Range:'bytes=0-3'}})).status,404);
  assert.equal(upstreamCalls,2,'withdrawn media must never reach private storage');
});
