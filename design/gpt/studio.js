/* Subtitle workspace for the local player design prototype. */
(() => {
  "use strict";

  const pages = ["Tracks", "Style", "Sync", "Lines", "Tools"];
  const initialCues = [
    [14.1, 18.4, "Before sunrise, the ridge is almost silent."],
    [82.4, 86.8, "A thin seam of light moves across the rock."],
    [274.6, 278.2, "Above the tree line, the air begins to change."],
    [506.1, 510.7, "For a moment, the entire valley holds its breath."],
    [768.2, 773.1, "Out here, distance is measured in light."],
    [1120.6, 1125.9, "By evening, the ice will be blue again."]
  ];
  const french = ["Avant le lever du soleil, la crête est presque silencieuse.", "Un mince filet de lumière traverse la roche.", "Au-dessus des arbres, l’air commence à changer.", "Un instant, la vallée entière retient son souffle.", "Ici, la distance se mesure en lumière.", "Ce soir, la glace redeviendra bleue."];
  const captions = Object.assign(Object.create(null), {
    "English": initialCues.map(c => c.slice()),
    "English · SDH": initialCues.map((c, i) => [c[0], c[1], i === 0 ? "[Wind across the ridge]" : c[2]]),
    "Français": initialCues.map((c, i) => [c[0], c[1], french[i]])
  });
  const externalTracks = new Set();
  const baseStyle = {font:"Sans serif", size:23, color:"#ffffff", outline:2, background:35, align:"Center", margin:12, bold:false, italic:false};
  const styles = {"Cinema":{...baseStyle}, "High contrast":{...baseStyle, background:92, bold:true}, "Reading":{...baseStyle, font:"Serif", size:26, background:65}};
  const makeTrack = (name,position) => ({name, position, delay:0, style:{...baseStyle}, preset:"Cinema", transform:[1,0], undo:[], redo:[]});
  const tracks = [makeTrack("English","Bottom"),makeTrack("Off","Top")];
  let tab="Tracks", target=0, line=0, marks=[[null,null],[null,null]], preview=false, clockValue=0;
  let sourceEncoding="UTF-8", override="Off", step=100, tool="Convert", model="Base", format="SRT", embed="Soft embed", searchLang="English", transLang="Auto detect", translate=false, hits=null, job=null, jobTimer=null;
  let message="", enabled=true, seriesStyle=false, previewArt="";
  const esc = value => String(value).replace(/[&<>"']/g, ch => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"})[ch]);
  const root = () => document.getElementById("subtitle-workspace");
  const tr = () => tracks[target];
  const cues = () => captions[tr().name] || [];
  const now = () => Number(window.playerTime?.()) || 0;
  const stamp = (seconds, decimals=0) => {
    const n = Math.max(0, Math.round(seconds*1000)), hours = Math.floor(n/3600000), mins=Math.floor(n/60000)%60, secs=Math.floor(n/1000)%60;
    return (hours ? hours+":"+String(mins).padStart(2,"0") : String(mins).padStart(2,"0"))+":"+String(secs).padStart(2,"0")+(decimals ? "."+String(n%1000).padStart(3,"0").slice(0,decimals) : "");
  };
  function parseTime(value) {
    const s = String(value).trim();
    if (!/^\d+(?::[0-5]?\d){0,2}(?:[.,]\d{1,3})?$/.test(s)) return NaN;
    return s.replace(",",".").split(":").reduce((sum, n)=>sum*60+Number(n),0);
  }
  const timeAt = (time,transform=tr().transform) => time*transform[0]+transform[1]+tr().delay/1000;
  const changed = () => document.dispatchEvent(new CustomEvent("studiochange"));
  const currentCue = () => cues()[Math.min(line, cues().length-1)];
  const btn = (label, action, attrs="") => `<button type="button" class="btn" data-act="${action}" ${attrs}>${label}</button>`;
  const options = (items, value) => items.map(v=>`<option ${v===value?"selected":""}>${esc(v)}</option>`).join("");
  const field = (id,label,markup) => `<div class="ss-field"><label for="ss-${id}">${label}</label>${markup}</div>`;
  const select = (id,label,items,value) => field(id,label,`<select id="ss-${id}" data-key="${id}">${options(items,value)}</select>`);
  const input = (id,label,val,attrs="") => field(id,label,`<input id="ss-${id}" data-key="${id}" value="${esc(val)}" ${attrs}>`);
  const checkbox = (id,label,val) => `<label class="ss-check"><input type="checkbox" data-key="${id}" ${val?"checked":""}>${label}</label>`;
  const heading = (title,hint="") => `<header class="ss-heading"><h3>${title}</h3>${hint?`<p>${hint}</p>`:""}</header>`;
  const chip = (title,on,act) => btn(title,act,`aria-pressed="${on}"`);
  const trackPicker = () => `<div class="ss-choices" aria-label="Track to edit">${tracks.map((x,i)=>chip((i?"Secondary":"Primary")+" · "+esc(x.name),i===target,"track:"+i)).join("")}</div>`;
  const ensure = () => { line=Math.max(0,Math.min(line,cues().length-1)); };
  const resetMarks = () => { marks=[[null,null],[null,null]]; preview=false; };
  const subtitlesAvailable = () => `<p class="ss-note">Choose a subtitle track to ${tab==="Sync"?"mark its timing":"edit its lines"}.</p>${btn("Choose track","tab:Tracks")}`;
  function subtitleStyle(track) {
    const s=track.style, font=s.font==="Serif"?"Georgia,serif":s.font==="Monospace"?"Consolas,monospace":"system-ui,sans-serif";
    return `color:${s.color};font-family:${font};font-size:${s.size}px;font-weight:${s.bold?700:500};font-style:${s.italic?"italic":"normal"};background:rgb(0 0 0 / ${s.background}%);text-shadow:0 1px ${s.outline}px #000`;
  }
  function renderSample() {
    const t=tr(), c=currentCue()?.[2] || initialCues[0][2];
    return `<div class="ss-sample" data-position="${t.position}" style="justify-content:${t.style.align==="Left"?"flex-start":t.style.align==="Right"?"flex-end":"center"};padding:${t.style.margin}px">${previewArt?`<img src="${esc(previewArt)}" alt="">`:""}<span style="${subtitleStyle(t)}">${esc(c)}</span></div>`;
  }
  function tracksView() {
    return heading("Subtitle tracks","Set the language, placement and delay for each track.")+
      checkbox("enabled","Show subtitles",enabled)+
      tracks.map((t,i)=>`<section class="ss-card">${heading(i?"Secondary track":"Primary track")}<div class="ss-grid">
      ${select("language"+i,"Language",["Off",...Object.keys(captions)],t.name)}
      ${select("position"+i,"Position",["Bottom","Top"],t.position)}
      ${input("delay"+i,"Delay (ms)",t.delay,`type="number" min="-600000" max="600000" step="${step}"`)}
      <div class="ss-field"><span>Adjust timing</span><div class="ss-pair">${btn("−"+step,"nudge:"+i+":-1",`aria-label="Earlier by ${step} milliseconds on ${i?"secondary":"primary"} track"`)}${btn("+"+step,"nudge:"+i+":1",`aria-label="Later by ${step} milliseconds on ${i?"secondary":"primary"} track"`)}</div></div></div></section>`).join("")+
      `<details><summary>Subtitle loading and timing</summary><div class="ss-grid">${select("encoding","Import encoding",["UTF-8","UTF-16","windows-1252","shift-jis","gbk","big5","euc-kr"],sourceEncoding)}${select("step","Delay step",["10 ms","100 ms","1000 ms"],step+" ms")}</div></details>
      <label class="ss-file">Load SRT or VTT<input type="file" accept=".srt,.vtt" data-key="load"></label>`;
  }
  function styleView() {
    const t=tr(),s=t.style;
    return heading("Subtitle appearance")+trackPicker()+renderSample()+
      `<div class="ss-grid">${select("preset","Style preset",t.preset==="Custom"?[...Object.keys(styles),"Custom"]:Object.keys(styles),t.preset)}${select("font","Typeface",["Sans serif","Serif","Monospace"],s.font)}${input("size","Size (px)",s.size,'type="number" min="12" max="56"')}${input("color","Text color",s.color,'type="color"')}${select("align","Alignment",["Left","Center","Right"],s.align)}${input("outline","Shadow (px)",s.outline,'type="number" min="0" max="8"')}${input("background","Box opacity (%)",s.background,'type="number" min="0" max="100"')}${input("margin","Safe margin (px)",s.margin,'type="number" min="0" max="48"')}</div>
      <div class="ss-choices">${checkbox("bold","Bold",s.bold)}${checkbox("italic","Italic",s.italic)}</div>
      ${select("override","Override ASS styling",["Off","Partial","Force"],override)}${checkbox("series","Remember for this series",seriesStyle)}
      <form data-form="preset" class="ss-inline" aria-label="Save style preset">${input("presetname","New preset name","","required maxlength=36")}<button class="btn">Save preset</button></form>`;
  }
  function linePicker() {
    const from=Math.floor(line/30)*30, to=Math.min(from+30,cues().length);
    const navigation=cues().length>30?`<div class="ss-choices">${btn("Previous lines","line:"+Math.max(0,from-30),from===0?"disabled":"")}<span class="ss-note">${from+1}–${to} of ${cues().length}</span>${btn("Next lines","line:"+to,to===cues().length?"disabled":"")}</div>`:"";
    return navigation+`<div class="ss-cuelist" aria-label="Subtitle lines">${cues().slice(from,to).map((c,j)=>`<button class="ss-cue" type="button" data-act="line:${from+j}" aria-pressed="${from+j===line}"><time>${stamp(c[0],1)}</time><span>${esc(c[2])}</span></button>`).join("")}</div>`;
  }
  function transformFromMarks() {
    const [a,b]=marks;
    if (a.includes(null)) return {error:"Mark the voice and subtitle at A first."};
    if (b.filter(x=>x!==null).length===1) return {error:"Complete both marks at B, or clear B for an offset-only correction."};
    if (b[0]!==null && (b[0]<=a[0] || b[1]<=a[1])) return {error:"Choose a later voice and subtitle for point B."};
    const scale=b[0]===null?1:(b[0]-a[0])/(b[1]-a[1]);
    if (scale<0.8 || scale>1.25) return {error:"The marks imply more than 20% timing drift. Check the selected lines."};
    return {value:[scale,a[0]-scale*a[1]]};
  }
  function syncView() {
    if (!cues().length) return trackPicker()+subtitlesAvailable();
    const trial=transformFromMarks(), c=currentCue(), transform=preview&&trial.value?trial.value:tr().transform;
    return heading("Timing sync","Mark a spoken line and its subtitle. Add a second pair later in the film to correct drift.")+trackPicker()+
      `<div class="ss-inline">${input("playhead","Voice position (mm:ss.sss)",stamp(clockValue,3))}${btn("Use playhead","useplayhead")}${btn("Seek here","seekclock")}</div>
      ${linePicker()}<div class="ss-grid">${marks.map((pair,i)=>`<section class="ss-card"><h4>Point ${"AB"[i]}</h4><div class="ss-mark"><span>Voice</span><time>${pair[0]===null?"—":stamp(pair[0],3)}</time></div><div class="ss-mark"><span>Subtitle</span><time>${pair[1]===null?"—":stamp(pair[1],3)}</time></div><div class="ss-choices">${btn("Mark voice","voice:"+i)}${btn("Mark subtitle","sub:"+i)}${btn("Clear","clear:"+i)}</div></section>`).join("")}</div>
      <div class="ss-note"><strong>${preview?"Preview timing":"Current timing"}</strong> · ${stamp(timeAt(c[0],transform),3)} – ${stamp(timeAt(c[1],transform),3)}<br>${esc(c[2])}</div>
      <div class="ss-choices">${btn(preview?"Show original":"Preview sync","preview")}${btn("Apply timing","apply",'data-primary')}${btn("Undo","undo",tr().undo.length?"":"disabled")}${btn("Redo","redo",tr().redo.length?"":"disabled")}${btn("Reset","reset")}</div>`;
  }
  function linesView() {
    if (!cues().length) return trackPicker()+subtitlesAvailable();
    const c=currentCue();
    return heading("Line editor")+trackPicker()+linePicker()+
      `<form class="ss-card" data-form="line" aria-label="Edit selected line"><h4>Line ${line+1}</h4><div class="ss-grid">${input("start","Start (mm:ss.sss)",stamp(c[0],3),"required")}${input("end","End (mm:ss.sss)",stamp(c[1],3),"required")}</div>
      ${field("text","Subtitle text",`<textarea id="ss-text" name="text" rows="2" required maxlength="600" spellcheck="true">${esc(c[2])}</textarea>`)}
      <div class="ss-choices"><button class="btn" data-primary>Save line</button>${btn("Seek to line","seekline")}${btn("Split at midpoint","split",c[2].trim().split(/\s+/).length<2?"disabled":"")}${btn("Merge with next","merge",line===cues().length-1?"disabled":"")}</div></form>`;
  }
  function toolsView() {
    const toolMenu=heading("Subtitle tools")+trackPicker()+select("tool","Tool",["Convert","Embed","Transcribe","Find online"],tool);
    if (tool==="Convert") return toolMenu+select("format","Output format",["SRT","WebVTT","ASS","SSA","Plain text"],format)+`<p class="ss-note">Writes ${cues().length} timed lines from the selected track to a new file.</p>`+btn("Export subtitles","export",cues().length?"data-primary":"disabled");
    if (tool==="Find online") return toolMenu+`<form data-form="search" aria-label="Search subtitles" class="ss-card">${input("query","Title or episode",hits?.query || "","required maxlength=120")}${select("searchlang","Language",["English","Français"],searchLang)}<button class="btn" data-primary>Preview search</button></form>`+(hits?`<section class="ss-card"><h4>Sample provider result</h4><p>${esc(hits.query)} · ${esc(hits.language)} · SRT</p><blockquote>${esc(captions[hits.language][0][2])}</blockquote>${btn("Use sample track","usesample")}</section>`:`<p class="ss-note">The preview uses local example results. The desktop app searches by file hash, then by title.</p>`);
    let controls=tool==="Embed"?select("embed","Embed method",["Soft embed","Hard burn-in"],embed)+`<div class="ss-grid">${select("container","Output container",["MKV","MP4"],exportOptions.container)}${embed==="Hard burn-in"?select("encoder","Encoder",["Auto","NVENC","QSV","AMF","VideoToolbox","x264","x265"],exportOptions.encoder):select("flag","Track flag",["Default","Forced","None"],exportOptions.flag)}</div>`:
      `<div class="ss-grid">${select("model","Whisper model",["Tiny","Base","Small","Medium","Large"],model)}${select("translang","Source language",["Auto detect","English","French","Japanese"],transLang)}</div>${checkbox("translate","Translate to English",translate)}`;
    return toolMenu+controls+`<p class="ss-note">${tool==="Embed"?"Preview the export workflow. The desktop app writes a new video and keeps the source file.":"Preview local transcription. Generated subtitles in the desktop app are labeled as machine-generated."}</p>`+
      (job?.type===tool?`<div class="ss-card"><label for="ss-progress">${job.pct===100?"Preview complete":tool==="Embed"?"Preparing export preview":"Preparing transcription preview"} · ${job.pct}%</label><progress id="ss-progress" max="100" value="${job.pct}"></progress>${job.pct<100?btn("Cancel","cancel"):btn("Dismiss","cancel")}</div>`:btn("Preview "+(tool==="Embed"?"export":"transcription"),"job","data-primary"));
  }
  const exportOptions={container:"MKV",encoder:"Auto",flag:"Default"};
  function update(messageText="",focusKey) {
    const box=root(); if (!box) return;
    const focus=document.activeElement;
    const remembered=focusKey || (box.contains(focus)?focus.id || (focus.dataset.act?"@"+focus.dataset.act:null):null);
    message=messageText; ensure();
    box.innerHTML=`<nav class="ss-tabs" aria-label="Subtitle studio sections">${pages.map(p=>btn(p,"tab:"+p,`aria-current="${p===tab?"page":"false"}"`)).join("")}</nav><div class="ss-content">${({Tracks:tracksView,Style:styleView,Sync:syncView,Lines:linesView,Tools:toolsView})[tab]()}<p role="status" class="ss-status">${esc(message)}</p></div>`;
    if (remembered) { const next=remembered[0]==="@"?[...box.querySelectorAll("[data-act]")].find(b=>b.dataset.act===remembered.slice(1)):document.getElementById(remembered); next?.focus({preventScroll:true}); }
  }
  function status(text) { const p=root()?.querySelector(".ss-status"); if(p) p.textContent=text; }
  function saveTiming(value) { tr().undo.push(tr().transform.slice()); tr().redo=[]; tr().transform=value; changed(); }
  function download() {
    const times=(t)=>{const v=new Date(Math.max(0,Math.min(86399999,Math.round(timeAt(t)*1000)))).toISOString().slice(11,23);return format==="SRT"?v.replace(".",","):v;};
    const ass=format==="ASS"||format==="SSA", assTime=t=>times(t).replace(/^0/,"").slice(0,-1);
    let body=cues().map(([a,b,text],i)=>{
      if(format==="Plain text") return text;
      if(ass) return "Dialogue: "+(format==="ASS"?"0":"Marked=0")+","+assTime(a)+","+assTime(b)+",Default,,0,0,0,,"+text.replace(/\r?\n/g,"\\N");
      return (i+1)+"\n"+times(a)+" --> "+times(b)+"\n"+text;
    }).join(ass?"\n":"\n\n");
    if(format==="WebVTT") body="WEBVTT\n\n"+body;
    if(ass) {
      const advanced=format==="ASS";
      const header=advanced?"[V4+ Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,OutlineColour,BackColour,Bold,Italic,Underline,StrikeOut,ScaleX,ScaleY,Spacing,Angle,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,Encoding\nStyle: Default,Arial,24,&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,0,0,0,0,100,100,0,0,1,2,0,2,20,20,16,1":"[V4 Styles]\nFormat: Name,Fontname,Fontsize,PrimaryColour,SecondaryColour,TertiaryColour,BackColour,Bold,Italic,BorderStyle,Outline,Shadow,Alignment,MarginL,MarginR,MarginV,AlphaLevel,Encoding\nStyle: Default,Arial,24,16777215,16777215,0,0,0,0,1,2,0,2,20,20,16,0,1";
      body="[Script Info]\nScriptType: "+(advanced?"v4.00+":"v4.00")+"\n"+header+"\n[Events]\nFormat: "+(advanced?"Layer":"Marked")+",Start,End,Style,Name,MarginL,MarginR,MarginV,Effect,Text\n"+body;
    }
    const ext={SRT:"srt",WebVTT:"vtt",ASS:"ass",SSA:"ssa","Plain text":"txt"}[format];
    const url=URL.createObjectURL(new Blob([body+"\n"],{type:"text/plain;charset=utf-8"})), a=document.createElement("a");
    a.href=url; a.download="subtitles.synced."+ext; a.click(); setTimeout(()=>URL.revokeObjectURL(url),1000); status("Exported "+a.download+".");
  }
  async function loadFile(file) {
    if (!file) return;
    if (file.size>8*1024*1024) return status("Choose a subtitle file smaller than 8 MB for this preview.");
    try {
      const text=new TextDecoder(sourceEncoding).decode(await file.arrayBuffer()).replace(/\r/g,"");
      const entries=text.split(/\n[ \t]*\n/).map(block=>{
        const rows=block.trim().split("\n"), idx=rows.findIndex(x=>x.includes(" --> "));
        if(idx<0) return null;
        const [a,b]=rows[idx].split(/\s+-->\s+/), start=parseTime(a), end=parseTime(b.split(/\s+/)[0]);
        return Number.isFinite(start)&&Number.isFinite(end)&&end>start&&rows[idx+1]?[start,end,rows.slice(idx+1).join("\n")]:null;
      }).filter(Boolean).sort((a,b)=>a[0]-b[0]);
      if(!entries.length) return status("No timed lines found. Choose an SRT or WebVTT file and check its encoding.");
      const name=file.name; captions[name]=entries; externalTracks.add(name); tracks[target]=makeTrack(name,tr().position); resetMarks(); line=0; update("Loaded "+entries.length+" subtitle lines."); changed();
    } catch {status("Could not read this file. Check the encoding and try again.");}
  }
  function renderJob() {
    clearInterval(jobTimer); job={type:tool,pct:0}; update();
    jobTimer=setInterval(()=>{job.pct=Math.min(100,job.pct+10);const bar=root()?.querySelector("#ss-progress");if(bar){bar.value=job.pct;bar.previousElementSibling.textContent="Preparing preview · "+job.pct+"%";} if(job.pct===100){clearInterval(jobTimer);if(tab==="Tools"&&tool===job.type)update("The workflow preview is complete.");}},240);
  }
  function click(e) {
    const b=e.target.closest("button[data-act]"); if(!b) return;
    const [action,arg,sign]=b.dataset.act.split(":");
    switch (action) {
      case "tab": tab=arg; if(tab==="Sync") clockValue=now(); update(); break;
      case "track": target=Number(arg); line=0;resetMarks();update();break;
      case "line": line=Number(arg);update();break;
      case "nudge": tracks[arg].delay=Math.max(-600000,Math.min(600000,tracks[arg].delay+step*Number(sign)));changed();update("Delay adjusted.");break;
      case "useplayhead":clockValue=now();update("Captured the current playhead.");break;
      case "seekclock":case "voice":{
        const sec=parseTime(root().querySelector("#ss-playhead").value);
        if(!Number.isFinite(sec))return status("Enter a voice position such as 02:15.500.");
        clockValue=sec;
        if(action==="seekclock") window.playerSeek?.(sec); else marks[arg][0]=sec;
        preview=false;update(action==="seekclock"?"Moved the playhead.":"Voice position marked.");break;
      }
      case "sub":marks[arg][1]=currentCue()[0];preview=false;update("Subtitle position marked.");break;
      case "clear":marks[arg]=[null,null];preview=false;update();break;
      case "preview":case "apply":{
        const trial=transformFromMarks();
        if(!trial.value)return status(trial.error);
        if(action==="preview"){preview=!preview;update();}else{saveTiming(trial.value);preview=false;update("Applied timing to this track.");}break;
      }
      case "undo":case "redo":{const t=tr(),other=action==="undo"?"redo":"undo";if(t[action].length){t[other].push(t.transform.slice());t.transform=t[action].pop();changed();}update();break;}
      case "reset":saveTiming([1,0]);resetMarks();update("Timing reset.");break;
      case "seekline":window.playerSeek?.(Math.max(0,timeAt(currentCue()[0])));status("Moved to line "+(line+1)+".");break;
      case "split":{const c=currentCue(), words=c[2].trim().split(/\s+/), cut=Math.ceil(words.length/2), mid=(c[0]+c[1])/2;cues().splice(line,1,[c[0],mid,words.slice(0,cut).join(" ")],[mid,c[1],words.slice(cut).join(" ")]);changed();update("Split line at midpoint.");break;}
      case "merge":{const c=currentCue(),next=cues()[line+1];cues().splice(line,2,[Math.min(c[0],next[0]),Math.max(c[1],next[1]),c[2]+" "+next[2]]);changed();update("Merged adjacent lines.");break;}
      case "export":download();break;
      case "usesample":tracks[target]=makeTrack(hits.language,tr().position);resetMarks();line=0;tab="Tracks";changed();update("Sample track selected.");break;
      case "job":renderJob();break;
      case "cancel":clearInterval(jobTimer);job=null;update("Preview closed.");break;
    }
  }
  function change(e) {
    const el=e.target,key=el.dataset.key; if(!key) return;
    const val=el.value,t=tr(),s=t.style;
    if(key==="load") return loadFile(el.files[0]);
    if (el.type==="number" && (!val.trim()||!el.checkValidity())) {el.reportValidity();return;}
    if(key.startsWith("language")){const i=Number(key.slice(-1));tracks[i]=makeTrack(val,tracks[i].position);resetMarks();line=0;}
    else if(key.startsWith("position"))tracks[Number(key.slice(-1))].position=val;
    else if(/^delay\d$/.test(key))tracks[Number(key.slice(-1))].delay=Number(val);
    else if(key==="step")step=parseInt(val,10);
    else if(key==="enabled")enabled=el.checked;
    else if(key==="encoding")sourceEncoding=val;
    else if(key==="preset" && styles[val]){t.preset=val;t.style={...styles[val]};}
    else if(Object.hasOwn(s,key)){s[key]=el.type==="number"?Number(val):el.type==="checkbox"?el.checked:val;t.preset="Custom";}
    else if(key==="series")seriesStyle=el.checked;
    else if(key==="override")override=val;
    else if(key==="tool")tool=val;
    else if(key==="model")model=val;
    else if(key==="format")format=val;
    else if(key==="embed")embed=val;
    else if(Object.hasOwn(exportOptions,key))exportOptions[key]=val;
    else if(key==="searchlang"){searchLang=val;return;}
    else if(key==="translate")translate=el.checked;
    else if(key==="translang")transLang=val;
    else if(key==="playhead"){const sec=parseTime(val);if(Number.isFinite(sec))clockValue=sec;return;}
    else return;
    changed();update();
  }
  function submit(e) {
    const f=e.target;if(!f.dataset.form)return;e.preventDefault();
    if(f.dataset.form==="preset"){
      const name=f.querySelector("#ss-presetname").value.trim();if(!name || Object.hasOwn(styles,name) || ["__proto__","prototype","constructor","Custom"].includes(name))return status("Choose a new preset name.");
      styles[name]={...tr().style};tr().preset=name;update("Saved style preset.");return;
    }
    if(f.dataset.form==="search"){hits={query:f.querySelector("#ss-query").value.trim(),language:searchLang};if(!hits.query)return status("Enter a title or episode.");update();return;}
    const a=parseTime(f.querySelector("#ss-start").value),b=parseTime(f.querySelector("#ss-end").value),text=f.querySelector("textarea").value.trim();
    if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||!text)return status("Enter a subtitle line and an end time later than its start.");
    const c=[a,b,text];cues()[line]=c;cues().sort((x,y)=>x[0]-y[0]);line=cues().indexOf(c);changed();update("Saved subtitle line.");
  }
  window.studioTrackLabel = (externalOnly=false) => {
    const visible=enabled?tracks.filter(t=>t.name!=="Off"&&(!externalOnly||externalTracks.has(t.name))):[];
    if(!visible.length) return "Off";
    return visible.map(t=>t.name).join(" + ")+(visible.length===1&&!externalTracks.has(visible[0].name)?" · SRT":"");
  };
  window.studioCaptions = (seconds,externalOnly=false) => !enabled?[]:tracks.flatMap(track=>{
    if (externalOnly && !externalTracks.has(track.name)) return [];
    const transform=track===tr()&&tab==="Sync"&&preview&&root()?.closest("dialog[open]")?transformFromMarks().value||track.transform:track.transform;
    const raw=(seconds-transform[1]-track.delay/1000)/transform[0];
    const cue=captions[track.name]?.find(([a,b])=>raw>=a&&raw<b);
    return cue?[{text:cue[2],position:track.position,align:track.style.align,margin:track.style.margin,style:subtitleStyle(track)}]:[];
  });
  window.openStudio = (page="Tracks") => {
    tab=pages.find(p=>p.toLowerCase()===String(page).toLowerCase())||"Tracks";clockValue=now();
    const still=document.querySelector("video[poster]");
    previewArt=still?.poster||window.studioArt||"assets/dolomites.jpg";
    window.showPanel("Subtitle studio",'<div id="subtitle-workspace"></div>');
    const box=root();box.addEventListener("click",click);box.addEventListener("change",change);box.addEventListener("submit",submit);update();
  };
  const style=document.createElement("style");
  style.textContent=`
    #subtitle-workspace {--ss-accent:var(--accent,#e7b071);--ss-border:var(--line,#393a37);--ss-dim:var(--muted,#aeaead);color:inherit;min-width:0}
    .ss-tabs,.ss-choices,.ss-pair,.ss-inline{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
    .ss-tabs{border-bottom:1px solid var(--ss-border);gap:4px;padding-bottom:10px;margin-bottom:18px}
    #subtitle-workspace .btn{min-height:36px;min-width:0;white-space:normal;line-height:1.25}
    #subtitle-workspace .ss-tabs button,#subtitle-workspace .ss-choices [aria-pressed]{background:transparent;color:inherit;border:1px solid transparent}
    #subtitle-workspace .ss-tabs [aria-current="page"],#subtitle-workspace .ss-choices [aria-pressed="true"]{background:color-mix(in srgb,var(--ss-accent) 12%,transparent);border-color:color-mix(in srgb,var(--ss-accent) 36%,transparent);color:var(--ss-accent)}
    #subtitle-workspace [data-primary]{background:var(--ss-accent);color:#191610;border-color:var(--ss-accent)}
    #subtitle-workspace :focus-visible{outline:2px solid var(--ss-accent);outline-offset:2px}
    .ss-content,.ss-card,.ss-field{display:grid;gap:12px;min-width:0}
    .ss-content{gap:15px}.ss-heading h3,.ss-card h4,.ss-heading p,.ss-note,.ss-status{margin:0}.ss-heading h3{font-size:1.04rem}.ss-heading p,.ss-note,.ss-status{font-size:.83rem;line-height:1.5;color:var(--ss-dim)}.ss-heading p{margin-top:5px}
    .ss-card{padding:14px;border:1px solid var(--ss-border);border-radius:10px}.ss-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,132px),1fr));gap:12px}.ss-field{gap:5px}
    .ss-field label,.ss-field>span,.ss-card>label{font-size:.78rem;color:var(--ss-dim)}
    .ss-field :is(input,select,textarea){box-sizing:border-box;width:100%;min-width:0;min-height:38px;font:inherit;font-size:.88rem}
    .ss-field textarea{resize:vertical}.ss-inline{align-items:flex-end;gap:8px}.ss-inline .ss-field{flex:1 1 140px}
    .ss-file,.ss-check{display:flex;align-items:center;gap:8px;font-size:.84rem;min-height:32px}.ss-file{flex-direction:column;align-items:flex-start}.ss-file input{max-width:100%}.ss-check input{width:16px;height:16px;accent-color:var(--ss-accent)}
    #subtitle-workspace details{padding:10px 0;border-block:1px solid var(--ss-border)}#subtitle-workspace summary{cursor:pointer;font-size:.86rem}#subtitle-workspace details .ss-grid{margin-top:12px}
    .ss-sample{position:relative;isolation:isolate;overflow:hidden;min-height:105px;display:flex;align-items:flex-end;background:radial-gradient(ellipse at 55% 10%,#727266 0%,#363a38 46%,#222723 90%);border:1px solid var(--ss-border);border-radius:8px}.ss-sample img{position:absolute;inset:0;height:100%;width:100%;object-fit:cover;z-index:-1}.ss-sample[data-position=Top]{align-items:flex-start}.ss-sample span{max-width:100%;padding:2px 6px;border-radius:3px;line-height:1.25;overflow-wrap:anywhere}
    .ss-cuelist{display:grid;max-height:190px;overflow:auto;border:1px solid var(--ss-border);border-radius:8px}.ss-cue{display:grid;grid-template-columns:66px 1fr;text-align:left;align-items:center;gap:9px;padding:9px 12px;min-height:40px;border:0;border-bottom:1px solid var(--ss-border);border-radius:0;background:transparent;color:inherit;cursor:pointer;font:inherit;font-size:.83rem}.ss-cue:last-child{border-bottom:0}.ss-cue[aria-pressed=true]{background:color-mix(in srgb,var(--ss-accent) 13%,transparent);box-shadow:inset 3px 0 var(--ss-accent)}.ss-cue span{overflow-wrap:anywhere}.ss-mark{display:flex;align-items:center;justify-content:space-between;gap:4px;font-size:.8rem}
    #subtitle-workspace time{font-family:Consolas,monospace;font-variant-numeric:tabular-nums;color:var(--ss-accent)}
    .ss-note{padding:10px 12px;border-inline-start:2px solid var(--ss-border)}.ss-status:empty{display:none}.ss-status{color:var(--ss-accent)}#subtitle-workspace progress{width:100%;accent-color:var(--ss-accent)}#subtitle-workspace blockquote{margin:0;padding-inline-start:10px;border-inline-start:2px solid var(--ss-accent)}
    @media(pointer:coarse){#subtitle-workspace button,#subtitle-workspace select,#subtitle-workspace input:not([type=checkbox]),#subtitle-workspace .ss-check{min-height:44px}}
  `;
  document.head.appendChild(style);
})();
