(() => {
  'use strict';
  let loading;
  // Range cannot select the live value of an input. Measure it in a temporary
  // mirror with the same font, wrapping, padding and scroll position.
  function workAnchor(el,quote,x,y) {
    const norm=s=>s.replace(/[−–]/g,'-').replace(/\s/g,'');
    const q=norm(quote);
    if(!q) return;
    let best, distance=Infinity;
    for(const field of el.querySelectorAll('textarea,input:not([type=password]):not([type=file])')){
      if(!field.offsetWidth || !norm(field.value).includes(q)) continue;
      const div=document.createElement('div'), style=getComputedStyle(field);
      for(const key of ['font','padding','border','lineHeight','textAlign','letterSpacing','boxSizing']) div.style[key]=style[key];
      Object.assign(div.style,{position:'fixed',left:'0',top:'0',visibility:'hidden',width:field.offsetWidth+'px',
        whiteSpace:field.matches('textarea')?'pre-wrap':'pre',overflowWrap:'anywhere'});
      div.textContent=field.value;
      document.body.append(div);
      const value=norm(field.value), offsets=[];
      for(let i=0;i<field.value.length;i++) if(norm(field.value[i])) offsets.push(i);
      for(let i=value.indexOf(q);i>=0;i=value.indexOf(q,i+1)){
        const range=new Range();
        range.setStart(div.firstChild,offsets[i]);
        range.setEnd(div.firstChild,offsets[i+q.length-1]+1);
        const r=range.getBoundingClientRect();
        const anchor={getBoundingClientRect(){
          const f=field.getBoundingClientRect();
          return new DOMRect(f.left+r.left-field.scrollLeft,field.matches('input')?f.top+(f.height-r.height)/2:f.top+r.top-field.scrollTop,r.width,r.height);
        }};
        const a=anchor.getBoundingClientRect();
        const d=Math.hypot(a.left+a.width/2-x,a.top+a.height/2-y);
        if(d<distance){best=anchor;distance=d;}
      }
      div.remove();
    }
    return best;
  }
  async function capture(root,subject) {
    if (!window.html2canvas) {
      loading ||= new Promise((resolve,reject)=>{
        const s=document.createElement('script');
        s.src='/vendor/html2canvas/1.4.1/html2canvas.min.js';
        s.onload=resolve;
        s.onerror=()=>{loading=null;reject(new Error('Renderer unavailable'));};
        document.head.append(s);
      });
      await loading;
    }
    const parts=[];
    const add=async el=>{
      if (!el?.offsetWidth || !el.offsetHeight) return;
      const rect=el.getBoundingClientRect();
      const scale=Math.min(2,1400/rect.width,1800/rect.height);
      const image=await html2canvas(el,{scale,logging:false,backgroundColor:'#fff',imageTimeout:4000,
        onclone(doc,copy){
          // Keep spacing so returned coordinates still point at the original page.
          copy.querySelectorAll('.qhead,.actions,.paper-actions,.workpaper small,.photos,[data-photo],audio,video,iframe,input[type=file],input[type=password],.recbtn').forEach(n=>n.style.visibility='hidden');
          copy.querySelectorAll('details:not([open])').forEach(n=>n.style.visibility='hidden');
          copy.querySelectorAll('details:not([open]) textarea').forEach(n=>n.remove());
          copy.querySelectorAll('textarea').forEach(t=>{
            const div=doc.createElement('div'), style=doc.defaultView.getComputedStyle(t);
            for(const k of ['font','lineHeight','padding','color','border','borderRadius','backgroundColor','boxSizing','letterSpacing']) div.style[k]=style[k];
            Object.assign(div.style,{whiteSpace:'pre-wrap',overflowWrap:'anywhere',width:t.offsetWidth+'px',height:t.offsetHeight+'px',overflow:'hidden'});
            const value=doc.createElement('div');
            value.textContent=t.value;
            value.style.marginTop=-t.scrollTop+'px';
            div.append(value);
            t.replaceWith(div);
          });
        }});
      parts.push({el,image,width:rect.width,height:rect.height,offset:0});
    };
    if(subject==='homework') await add(document.querySelector('.passagetext'));
    await add(root);
    if(subject==='math'){
      await add(document.querySelector('.answer-input-wrapper'));
      const el=document.querySelector('#scratchpad');
      if(el?.offsetWidth && el.width && el.height){
        const {width:w,height:h}=el;
        const pixels=el.getContext('2d').getImageData(0,0,w,h).data;
        let a=0,b=w*h-1;
        while(a<=b && !pixels[4*a+3]) a++;
        while(b>=a && !pixels[4*b+3]) b--;
        if(a<=b){
          const offset=Math.max(0,Math.floor(a/w)-12),height=Math.min(h,Math.floor(b/w)+13)-offset;
          parts.push({el,image:el,width:el.offsetWidth,height:height*el.offsetHeight/h,offset:offset/h});
        }
      }
    }
    const width=Math.max(...parts.map(p=>p.width));
    let height=0;
    for(const p of parts){p.top=height;height+=p.height+8;}
    const scale=Math.min(2,1400/width,1800/height);
    const canvas=document.createElement('canvas');
    canvas.width=width*scale;canvas.height=height*scale;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
    ctx.scale(scale,scale);
    for(const p of parts) {
      const img=p.image;
      ctx.drawImage(img,0,p.offset*img.height,img.width,img===p.el?p.height*img.height/p.el.offsetHeight:img.height,0,p.top,p.width,p.height);
    }
    return {snapshot:canvas.toDataURL('image/jpeg',.9),target(step,locate){
      const [l,t,r,b]=step.box;
      const y=(t+b)*height/2000;
      const p=parts.find(part=>y<=part.top+part.height)||parts.at(-1);
      if(step.quote){
        const rect=p.el.getBoundingClientRect();
        const work=workAnchor(p.el,step.quote,rect.left+(l+r)*width/2000,rect.top+y-p.top);
        if(work) return {el:p.el,anchor:work};
        for(const {el} of [p,...parts.filter(x=>x!==p)]){
          const match=locate(el,step.quote);
          if(match!==el && match.getBoundingClientRect().width) return {el,anchor:match};
        }
      }
      return {el:p.el,anchor:{getBoundingClientRect(){
        const rect=p.el.getBoundingClientRect();
        const sx=rect.width/p.width,sy=p.image===p.el?rect.height/p.el.offsetHeight:rect.height/p.height;
        return new DOMRect(rect.left+l*width*sx/1000,rect.top+p.offset*rect.height+(t*height/1000-p.top)*sy,
          (r-l)*width*sx/1000,(b-t)*height*sy/1000);
      }}};
    }};
  }
  window.captureRescueScreen=capture;
})();
