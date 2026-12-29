  // 纯双面图。支持未启用服装宏展开、容错解析与酒馆图床直存。
  const Chatu8DoubleImageRuntime = (() => {
    const css=__INJECTED_DOUBLE_IMAGE_CSS__,hash=s=>Chatu8SnsProtocol.fnv1aHex(s);
    const validSize=s=>typeof s==='string'&&/^\d{3,4}x\d{3,4}$/.test(s)&&s.split('x').every(n=>n>=128&&n<=4096);
    const validPath=s=>typeof s==='string'&&s.length<512&&!s.includes('..')&&/^(?:\/?[\w%-]+\/)*images\/fanwork_double_back\/[\w.-]+\.(?:png|webp|jpe?g)(?:\?v=[\w-]+)?$/i.test(s);
    const fits=s=>typeof s==='string'&&s.length&&s.length<=16384&&new Blob([s]).size<=16384;
    const normCenter=v=>{
      const t=String(v||'').trim();if(!t)return '{0.5,0.5}';
      const x=t.replace(/^[\w\s:]*[\[{(]+|[\]})]+$/g,'').replace(/，/g,',').replace(/(^|,)\s*\./g,'$10.').trim();
      return /^(?:0(?:\.\d+)?|1(?:\.0+)?)\s*,\s*(?:0(?:\.\d+)?|1(?:\.0+)?)$/.test(x)?'{'+x.replace(/\s+/g,'')+'}':'';
    };
    function parseXml(xml,size){
      if(typeof xml!=='string')return null;
      const st=typeof size==='string'?size.trim().toLowerCase():'',sz=!st||!/^\d+x\d+$/.test(st)?(/横|land/i.test(st)?'1216x832':'832x1216'):st;
      const first=xml.replace(/<!--[\s\S]*?-->/g,'').replace(/^\s*<image\b[^>]*>/i,'').split(/<\/?image\b/i)[0];
      let tail='';
      if(/<\/prompts>/i.test(first))tail=first.split(/<\/prompts>/i)[1]||'';
      else if(/<prompts\b/i.test(first)){
        let e=-1;for(const m of first.matchAll(/<\/(?:character_\d+|scene_composition)>/gi))e=m.index+m[0].length;
        if(e>=0)tail=first.slice(e);
      }
      const body=tail?.match(/<double_back\b[^>]*>([\s\S]*?)(?:<\/double[-_]back>|(?=<(?:sns_replies|polaroid_back|folio_note)\b)|$)/i)?.[1];
      if(!fits(body)||!validSize(sz)||/<\/?(?:prompts|scene_composition|character_\d+|size|regex|title_styled|double_back|sns_replies|folio_note|polaroid_back)\b/i.test(body))return null;
      const fld=(s,k,nl)=>{
        const v=(s.match(new RegExp('<'+k+'>([\\s\\S]*?)</'+k+'>','i'))?.[1]||'').replace(/;/g,',');
        return nl&&typeof NAI_HAS_T!=='undefined'&&NAI_HAS_T.test(v)?normalizeNovelAIPrompt(v):v.replace(/\s+/g,' ').trim();
      };
      const scene=fld(body,'back_scene',1);
      if(!scene||(body.match(/<back_scene>/gi)||[]).length!==1)return null;
      const lines=['Scene Composition: '+scene+';'],seen=new Set();
      for(const[,n,part]of body.matchAll(/<back_char(?:acter)?_(\d+)\s*>([\s\S]*?)<\/back_char(?:acter)?_\1\s*>/gi)){
        const p=fld(part,'(?:back_)?prompt',1),hc=(part.match(/<(?:back_)?centers>/gi)||[]).length;
        if((part.match(/<(?:back_)?prompt>/gi)||[]).length!==1||hc>1)return null;
        const c=normCenter(hc?fld(part,'(?:back_)?centers'):''),u=fld(part,'(?:back_)?uc');
        if(!p||!/^[1-9]\d?$/.test(n)||seen.has(n)||!c)return null;
        seen.add(n);lines.push('Character '+seen.size+' Prompt: '+p+' | centers: '+c+';');
        if(u)lines.push('Character '+seen.size+' UC: '+u+';');
      }
      if(seen.size*2!==(body.match(/<\/?back_char(?:acter)?_/gi)||[]).length)return null;
      return unpack([1,lines.join('\n'),sz]);
    }
    const decoded=new WeakMap();
    function unpack(raw){
      if(!Array.isArray(raw))return null;
      const[v,p,size,path]=raw;if(v!==1)return null;
      let hit=decoded.get(raw);
      if(!hit||hit.backRequestPrompt!==p||hit.size!==size){
        if(!validSize(size)||!fits(p)||!/^Scene Composition: [^;]+;(?:\nCharacter \d+ Prompt: [^;]+ \| centers: \{[^;]+\};(?:\nCharacter \d+ UC: [^;]+;)?)*$/.test(p))return null;
        hit={backRequestPrompt:p,size,backRevision:hash(size+'|'+p)+'-'+p.length};decoded.set(raw,hit);
      }
      return{...hit,imgPath:validPath(path)?path:''};
    }
    function pack(d){const raw=[1,d.backRequestPrompt,d.size,validPath(d.imgPath)?d.imgPath:''];return unpack(raw)?raw:null;}

    const macroHint=/\$\s*\{|\}\s*\$|\{\s*"name"\s*:/;
    function expandOutfit(pr,o){
      if(!pr||typeof pr!=='object')return null;
      const u=String(pr.upperBody??pr.upper??'').trim(),l=String(pr.lowerBody??pr.lower??'').trim(),f=String(pr.prompt??pr.tags??'').trim();
      if(!u&&!l&&!f)return null;
      const a=[],vis=x=>/^visible$/i.test(x);
      if(vis(o.upperBody)&&u)a.push(u);if(vis(o.lowerBody)&&l)a.push(l);
      if(!a.length&&!u&&!l&&f&&(vis(o.upperBody)||vis(o.lowerBody)))a.push(f);
      return a.join(', ').replace(/;/g,',').trim();
    }
    function preflight(p,ctx){
      if(!macroHint.test(p))return p;
      const cf=findChatu8Config(ctx)?.conf||ctx?.extensionSettings?.['st-chatu8']||{};
      const ch=cf.characterPresets||{},of=cf.outfitPresets||{};
      const act=cf.characterEnablePresets?.[cf.characterEnablePresetId]?.characters||[];
      const com=cf.characterCommonPresets?.[cf.characterCommonPresetId]?.characters||[];
      const ena=cf.outfitEnablePresets?.[cf.outfitEnablePresetId]?.outfits||[];
      const nm=x=>x.toLowerCase().replace(/-/g,' ').replace(/[`´]/g,"'").replace(/\s+/g,' ').trim();
      const bad=()=>{throw Error('历史宏格式错误，请检查角色与服装');};
      return p.split(';').map(ln=>{
        if(!macroHint.test(ln))return ln;
        if(!/^\s*Character \d+ Prompt:/.test(ln))bad();
        let left=ln;
        const rw=ln.replace(/\$(\{[^$]*?\})\$/g,(full,js)=>{
          let o;try{o=JSON.parse(js);}catch{bad();}
          const rl='angle'in o;
          if(typeof o.name!=='string'||!nm(o.name)||(rl?typeof o.angle!=='string':!('upperBody'in o||'lowerBody'in o)))bad();
          for(const k of['upperBody','lowerBody'])if(k in o&&(typeof o[k]!=='string'||!(rl?/^(?:sfw|nsfw|hidden)$/i:/^(?:visible|hidden)$/i).test(o[k])))bad();
          left=left.replace(full,'');
          const dict=rl?ch:of,name=nm(o.name);
          const pools=[...(rl?[act,com]:[[...ena,...act.flatMap(k=>ch[k?.characterPresetName||k]?.outfits||[])]]),Object.keys(dict)];
          for(let gi=0;gi<pools.length;gi++){
            let best=0,ties=0,bid='';
            for(const id of new Set(pools[gi].map(i=>i?.characterPresetName||i))){
              let sc=0;
              for(const n of[dict[id]?.nameCN,dict[id]?.nameEN])if(typeof n==='string')
                for(const a of n.split('|').map(nm).filter(Boolean))
                  sc=Math.max(sc,a===name?1000+a.length:name.includes(a)?100+a.length:a.includes(name)?80+name.length-Math.min(30,a.length-name.length):0);
              if(sc>best){best=sc;ties=1;bid=id;}else if(sc&&sc===best)ties++;
            }
            if(best&&ties>1)throw Error('预设重名，无法确定 '+o.name);
            if(best){
              if(!rl&&gi===pools.length-1){const ex=expandOutfit(dict[bid],o);if(ex!==null)return ex;}
              return full;
            }
          }
          throw Error('找不到'+(rl?'角色':'服装')+'预设 '+o.name);
        });
        if(macroHint.test(left))bad();
        return rw.replace(/,\s*,+/g,', ').replace(/:\s*,/g,': ').replace(/,\s*(\|\s*centers:)/g,' $1');
      }).join(';');
    }

    const images='back_images',meta='back_meta',limit=28*1024*1024,memory=new Map(),reads=new Map();
    let opening,last=0;
    function openDb(){
      return opening||=new Promise(res=>{
        const fail=()=>res(null);
        try{
          const r=topWin.indexedDB.open('ST_Fanwork_DoubleBack_DB',1);
          r.onupgradeneeded=()=>{const db=r.result;db.createObjectStore(images);db.createObjectStore('meta_cache');db.createObjectStore(meta,{keyPath:'key'}).createIndex('lastAccess','lastAccess');};
          r.onblocked=r.onerror=fail;
          r.onsuccess=()=>{const db=r.result;db.onversionchange=()=>{db.close();opening=null;};res(db);};
        }catch{fail();}
      });
    }
    async function transaction(names,fn,mode='readwrite'){
      const db=await openDb();if(!db)return;
      return new Promise(res=>{try{const tx=db.transaction(names,mode),get=fn(tx);tx.oncomplete=()=>res(get?get.result:true);tx.onabort=tx.onerror=()=>res();}catch{res();}});
    }
    const access=(key,blob)=>({key,bytes:blob.size,lastAccess:(last=Math.max(Date.now(),last+1))});
    function prune(rows,drop){
      let bytes=rows.reduce((s,r)=>s+r.bytes,0);
      while(rows.length>120||bytes>limit){const r=rows.shift();bytes-=r.bytes;drop(r.key);}
    }
    async function putBackImage(key,blob){
      if(!blob?.size||blob.size>limit)throw Error('背面图片过大或无效');
      memory.delete(key);
      const ok=await transaction([images,meta],tx=>{
        const m=tx.objectStore(meta),s=tx.objectStore(images);s.put(blob,key);m.put(access(key,blob));
        const r=m.index('lastAccess').getAll();r.onsuccess=()=>prune(r.result,k=>{s.delete(k);m.delete(k);});
      });
      if(!ok){memory.set(key,blob);prune(Array.from(memory,([k,b])=>access(k,b)),k=>memory.delete(k));}
    }
    function getBackImage(key){
      const b=memory.get(key);
      if(b){memory.delete(key);memory.set(key,b);return Promise.resolve(b);}
      if(!reads.has(key))reads.set(key,transaction([images,meta],tx=>{
        const r=tx.objectStore(images).get(key);r.onsuccess=()=>{if(r.result)tx.objectStore(meta).put(access(key,r.result));};return r;
      }).finally(()=>reads.delete(key)));
      return reads.get(key);
    }
    const dataUrl=blob=>new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(r.result);r.onerror=rej;r.readAsDataURL(blob);});
    async function upload(src,key,ctx,signal){
      const f=typeof topWin?.fetch === 'function'?topWin.fetch.bind(topWin):fetch;
      const u=String(src.startsWith('blob:')?await dataUrl(await(await f(src,{signal})).blob()):src);
      const i=u.indexOf(','),hd=i>5?u.slice(0,i):'';
      if(!/^data:/i.test(hd)||!/;base64$/i.test(hd))throw Error('非 Base64 图片数据');
      const tp=hd.slice(5).split(';')[0].trim(),image=u.slice(i+1);
      if(!image)throw Error('图片数据为空');
      const rf=tp.match(/^image\/(png|webp|jpe?g)$/i)?.[1].toLowerCase()||'png',format=rf==='jpg'?'jpeg':rf;
      const rh=ctx.getRequestHeaders?.()||topWin.getRequestHeaders?.()||{};
      const headers=Object.keys(rh).some(k=>k.toLowerCase()==='content-type')?rh:{'Content-Type':'application/json',...rh};
      const res=await f('/api/images/upload',{method:'POST',headers,signal,body:JSON.stringify({image,format,ch_name:'fanwork_double_back',filename:'db_'+hash(key)})});
      const path=res.ok&&(await res.json()).path;
      if(!validPath(path))throw Error('图床不可用');
      return path.split('?')[0]+'?v='+Date.now().toString(36);
    }
    async function compress(src){
      const img=topDoc.createElement('img');img.src=src;await img.decode();
      const cv=topDoc.createElement('canvas'),w=img.naturalWidth,h=img.naturalHeight,sc=Math.min(1,1600/Math.max(w,h));
      cv.width=Math.round(w*sc);cv.height=Math.round(h*sc);cv.getContext('2d').drawImage(img,0,0,cv.width,cv.height);
      for(const type of['image/webp','image/jpeg']){
        const b=await new Promise(res=>cv.toBlob(res,type,.92)).catch(()=>null);
        if(b?.type===type&&b.size)return b;
      }
      throw Error('背面图片压缩失败');
    }

    const queue=[];let serial=0;
    function finish(j,err){
      const i=queue.indexOf(j);if(i<0)return;
      queue.splice(i,1);clearTimeout(j.timer);j.abort.abort();
      try{j.sub?.stop();}catch{}
      j.status('',err?.message||err);if(!i)queueMicrotask(pump);
    }
    const cancelAll=()=>{for(const j of queue.slice())finish(j);};
    function pump(){
      const j=queue[0];if(!j||j.started)return;
      if(!j.live())return finish(j);
      if(moyutaiRuntime.sandboxBorrowed){clearTimeout(j.timer);j.timer=setTimeout(pump,500);return;}
      j.started=true;
      const ctx=stAdapter.getContext(),es=ctx?.eventSource,id='fg_db_'+Date.now()+'_'+ ++serial;
      const fail=e=>finish(j,e||'背面生图失败'),{backRequestPrompt:prompt,size}=j.d,cur=()=>queue[0]===j&&j.live();
      try{
        const out=preflight(prompt,ctx)||prompt;j.status('绘制中…');
        j.sub=stAdapter.eventOn('generate-image-response',async r=>{
          if(r?.id!==id||j.received)return;j.received=true;
          try{
            j.sub.stop();if(!cur())return finish(j);
            const src=r.imageData;if(!r.success||!/^(data:image\/|blob:)/i.test(src))return fail(r.error);
            let path='',blob;
            try{path=await upload(src,j.key,ctx,j.abort.signal);}
            catch{if(!cur())return finish(j);blob=await compress(src);if(cur())await putBackImage(j.key,blob);}
            if(cur()){j.d.imgPath=path;Chatu8SnsStore.writeMessageCard(ctx,j.floor,j.card);j.display(path||blob);Chatu8BoundVault.syncDoubleBack?.(j.key,path,blob);}
            finish(j);
          }catch(e){fail(e);}
        },es);
        if(!j.sub||!es?.emit)return fail('智绘姬未连接');
        j.timer=setTimeout(()=>fail('等待超过 180 秒，请重试'),180000);
        const[width,height]=size.split('x').map(Number),payload={id,prompt:out,width,height};
        Object.defineProperty(payload,'__fgBackImageReq',{value:true});
        Promise.resolve(es.emit('generate-image-request',payload)).catch(e=>{if(!j.received)fail(e);});
      }catch(e){fail(e);}
    }

    function mount(back,card,api,ctx,floor){
      const doc=back.ownerDocument||topDoc,d=card.doubleBack,S=Chatu8SnsStore,V=Chatu8BoundVault;
      if(!doc.getElementById('fg_db_css')){const s=doc.createElement('style');s.id='fg_db_css';s.textContent=css;doc.head.appendChild(s);}
      const msg=ctx?.chat?.[floor],chat=S.getCurrentChatKey(ctx),uid=S.boxOf(msg)?.uid,swipe=S.getSwipeId(msg),epoch=chatSessionEpoch;
      const key=JSON.stringify([chat,uid,swipe,card.id,d.backRevision]);d.key=key;
      const el=(t,c,txt='')=>{const n=doc.createElement(t);if(c)n.classList.add(c);n.textContent=txt;if(t==='button')n.type=t;return n;};
      back.setAttribute('data-back-kind','double');
      const art=el('img','fg-pb-back-art'),empty=el('div','fg-db-empty'),info=el('div','fg-db-info','双面盲盒 · 点击生成才消耗额度');
      const dock=el('div','fg-db-dock'),dockBack=el('div','fg-db-dock-back'),dockErr=el('div','fg-db-dock-err');
      const flipFront=el('button','fg-db-flip-btn','↺ 翻看背面'),ret=el('button','fg-db-ret-btn','↩ 正面');
      const gen=el('button','fg-db-gen-btn','生成背面画面'),star=el('button','fg-db-star-btn','☆ 收藏'),album=el('button','fg-db-album-btn','相册');
      let dead,revealed,url,objUrl,ver=0,job,sv=false,hy,onBack=false,extBtn,busySave=false;
      const sync=x=>{if(x==null)return;sv=Boolean(x);for(const b of extBtn?[star,extBtn]:[star]){b.classList.toggle('is-saved',sv);b.textContent=sv?'⭐ 已藏':'☆ 收藏';}};
      const hyd=()=>hy||=(async()=>{try{if(!dead&&await V.hasDouble?.(key)&&!dead)sync(true);}catch{}return sv;})();
      const stop=e=>e.stopPropagation();
      const tog=async(b,e)=>{if(e)stop(e);if(busySave)return;busySave=true;try{await hyd();const r=await(V.toggleCollectDouble||V.collectDouble)(card,api.img,b,sv);if(r!==null)sync(Boolean(r));}finally{busySave=false;}};
      const placeGen=()=>{
        const hasArt=Boolean(url);
        empty.hidden=hasArt;
        if(hasArt){if(gen.parentNode!==dockBack)dockBack.insertBefore?dockBack.insertBefore(gen,star):dockBack.appendChild(gen);}
        else if(gen.parentNode!==empty)empty.appendChild(gen);
      };
      const onFaceChange=b=>{
        onBack=Boolean(b);dock.dataset.face=onBack?'back':'front';
        flipFront.hidden=onBack;dockBack.hidden=!onBack;if(!onBack)dockErr.hidden=true;
      };
      art.hidden=true;art.alt='背面插画';dockErr.hidden=true;
      empty.append(info,gen);back.append(art,empty);
      dockBack.append(ret,star,album);dock.append(flipFront,dockBack,dockErr);
      const host=api.stage?.parentNode;
      if(host){if(host.insertBefore&&api.stage.nextSibling)host.insertBefore(dock,api.stage.nextSibling);else host.appendChild(dock);}
      onFaceChange(false);
      dock.addEventListener('click',stop);
      (api.stage||dock).addEventListener('pointerenter',()=>{hyd();},{once:true});
      star.addEventListener('pointerenter',()=>{hyd();},{once:true});
      flipFront.addEventListener('click',e=>{stop(e);api.flipToBack?.();});
      ret.addEventListener('click',e=>{stop(e);api.returnFront?.();});
      album.addEventListener('click',e=>{stop(e);Chatu8FolioRuntime.openBoundAlbumModal();});
      const live=()=>{
        const now=stAdapter.getContext(),m=now?.chat?.[floor];
        return !dead&&back.isConnected&&!isDestroyed&&epoch===chatSessionEpoch&&S.getCurrentChatKey(now)===chat&&m===msg&&
          S.getSwipeId(m)===swipe&&S.boxOf(m)?.uid===uid&&S.boxOf(m)?.cards?.some(c=>c.id===card.id&&c.db?.[1]===d.backRequestPrompt&&c.db[2]===d.size);
      };
      const status=(busy,err)=>{
        gen.disabled=!!busy;gen.textContent=busy||(url?'重画背面':'生成背面画面');
        const msgTxt=err||busy||(url?'':'双面盲盒 · 点击生成才消耗额度');
        info.textContent=msgTxt;info.hidden=!msgTxt;
        dockErr.textContent=url&&err?err:'';dockErr.hidden=!dockErr.textContent;
        placeGen();
      };
      const clear=()=>{if(objUrl)URL.revokeObjectURL(objUrl);url=objUrl='';art.hidden=true;};
      async function lookup(){const id=++ver;status('读取中…');const b=await getBackImage(key);if(id===ver&&live())display(b);}
      function display(src){
        const id=++ver;clear();
        if(src){
          const disk=typeof src==='string';url=disk?src:(objUrl=URL.createObjectURL(src));
          art.onerror=()=>{if(dead||id!==ver)return;clear();if(disk){d.imgPath='';lookup();}else status('','图片加载失败，请重试');};
          art.hidden=false;art.src=url;
        }
        status();
      }
      function reveal(){if(revealed||dead)return;revealed=true;return d.imgPath?display(d.imgPath):lookup();}
      for(const ev of['pointerdown','touchstart','mousedown','click'])back.addEventListener(ev,stop);
      for(const ev of['dblclick','contextmenu','dragstart'])back.addEventListener(ev,e=>{stop(e);e.preventDefault();});
      art.addEventListener('click',()=>{if(url)moyutaiOpenLightbox(art.src,'背面插画');});
      star.addEventListener('click',e=>tog(star,e));
      gen.addEventListener('click',e=>{
        stop(e);
        if(gen.disabled||queue.some(j=>j.key===key))return;
        if(!live())return status('','楼层已变化，请重新打开');
        ver++;job={key,card,d,floor,live,status,display,abort:new AbortController()};queue.push(job);status('排队中…');pump();
      });
      return{reveal,onFaceChange,key,live,bindSave(b){extBtn=b||null;sync(sv);return{hyd,tog:e=>tog(b,e)};},destroy(){dead=true;extBtn=null;art.onerror=null;if(job)finish(job);clear();dock.remove?.();}};
    }
    function accept(req,payload,blocks,query,unmount){
      const floor=req?.targetFloorId;if(!Number.isInteger(floor)||floor<0)return true;
      const S=Chatu8SnsStore,msg=stAdapter.getContext()?.chat?.[floor],box=S.boxOf(msg);
      if(req.invalid||req.backSwipe!==S.getSwipeId(msg)||(payload.floorId!=null&&+payload.floorId!==floor))return false;
      if(!Array.isArray(box?.cards)||!box.cards.some(c=>c.db))return true;
      const kept=box.cards.filter(c=>!c.db||blocks.some(b=>!b.ambiguous&&(b.looseDigest===c.ld||(c.bd&&b.looseDigest===c.bd)||(c.kd&&b.skeletonDigest===c.kd))&&b.doubleBack?.backRequestPrompt===c.db[1]&&b.doubleBack?.size===c.db[2]));
      if(kept.length!==box.cards.length){
        box.cards=kept;const sw=msg.swipe_info?.[S.getSwipeId(msg)]?.extra;if(sw)sw.fg_sns_replies=box;
        S.scheduleChatSave(req.chatKey);
        const root=topDoc.querySelector('.mes[mesid="'+floor+'"]');
        for(const c of query(root,'.fg-polaroid-back-bound')){const d=Chatu8PolaroidBackRuntime.getStage(c)?.double;if(d&&!d.live())unmount(c);}
      }
      return true;
    }
    function releaseDetached(el){
      if(el.isConnected)return;const sel='.fg-polaroid-back-bound';
      for(const c of el.matches?.(sel)?[el]:(el.querySelectorAll?.(sel)||[])){const a=Chatu8PolaroidBackRuntime.getStage(c);if(a?.double)a.destroy();}
    }
    function report(blocks){
      const n=topDoc.getElementById?.('fg_db_actual');
      if(n){const k=blocks.filter(b=>b.doubleBack&&!b.ambiguous).length;n.textContent=k?'上轮实际写入 '+blocks.length+' 张正面、'+k+' 张背面提示词':'';}
    }
    return{accept,releaseDetached,report,parseXml,pack,unpack,preflight,transaction,putBackImage,getBackImage,upload,compress,dataUrl,mount,cancelAll,
      close(){cancelAll();opening?.then(db=>db?.close());opening=null;}
    };
  })();
