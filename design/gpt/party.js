/* Xen watch-party interaction prototype. All room state is local to this page. */
(() => {
  const sampleCode = "ALP-042";
  let screen = "home";
  let tab = "Chat";
  let room;
  let notice = "";
  let draft = { name: "Evening screening", nick: "You", max: 8, mode: "Sync only", approval: false };
  const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
  const button = (text, action, primary = false, extra = "") => `<button type="button" class="btn ${primary ? "primary" : ""}" data-xen="${action}" ${extra}>${esc(text)}</button>`;
  const submit = label => `<button class="btn primary" type="submit">${label}</button>`;
  const field = (name, label, input) => `<div class="xf"><label for="xen-${name}">${label}</label>${input}</div>`;
  const input = (name, label, value = "", attrs = "") => field(name, label, `<input id="xen-${name}" name="${name}" value="${esc(value)}" ${attrs}>`);
  const check = (name, label, checked) => `<div class="xc"><input type="checkbox" name="${name}" id="xen-${name}" ${checked ? "checked" : ""}><label for="xen-${name}">${esc(label)}</label></div>`;
  const choose = (name,label,options,value) => field(name,label,`<select name="${name}" id="xen-${name}">${options.map(opt => `<option ${opt === value ? "selected" : ""}>${esc(opt)}</option>`).join("")}</select>`);
  const styles = `<style>
    .xen-float{position:absolute;top:22%;right:3%;max-width:75%;overflow-wrap:anywhere;padding:8px 12px;color:#fff;background:rgba(20,22,23,.92);border-radius:6px;font-size:14px;z-index:4;pointer-events:none}
    #xen-dock{min-width:0;display:flex;flex-direction:column;max-height:clamp(420px,40vw,700px);overflow:auto}
    #xen-dock .xen-dock-head{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:10px 16px;border-bottom:1px solid var(--line);position:sticky;top:0;background:var(--card);z-index:1}
    #xen-dock #xen-party{padding:16px}
    #xen-dock .xnav{display:grid;grid-template-columns:repeat(5,minmax(0,1fr))}#xen-dock .xnav button{padding-inline:2px;font-size:.76rem}#xen-dock .xchat{max-height:190px}
    #xen-party{display:grid;gap:18px;min-width:0;--x-line:var(--line,#3b3936);--x-accent:var(--accent,#ebb88c)}
    #xen-party :is(h3,h4,p,fieldset){margin:0}#xen-party .xbody,#xen-party form{display:grid;gap:16px;min-width:0}
    #xen-party .xf{display:grid;gap:6px}#xen-party :is(label,legend){font-size:.84rem}#xen-party :is(input:not([type=checkbox],[type=radio]),select){max-width:100%;min-width:0;width:100%;box-sizing:border-box}
    #xen-party .xactions,#xen-party .xnav,#xen-party .xc{display:flex;flex-wrap:wrap;align-items:center;gap:8px}
    #xen-party .xc{min-height:44px}#xen-party .xc label{padding-block:6px}#xen-party :is([type=checkbox],[type=radio]){width:1.1rem;height:1.1rem;min-height:0;accent-color:var(--x-accent)}
    #xen-party .xnav{border-block-end:1px solid var(--x-line);gap:0}#xen-party .xnav button{min-height:44px;padding:4px 12px;background:transparent;color:inherit;border:0;border-bottom:2px solid transparent;cursor:pointer;font:inherit;font-size:.84rem}#xen-party .xnav [aria-current=page]{color:var(--x-accent);border-color:currentColor}
    #xen-party .xscreen{background:linear-gradient(170deg,#282722,#181916 70%);border:1px solid var(--x-line);border-radius:10px;padding:22px;display:grid;gap:12px;color:#ede8dc}
    #xen-party .xscreen small{color:#c4beaf}#xen-party .xseats{display:flex;align-items:end;gap:6px;height:42px}
    #xen-party .xseat{height:18px;width:25px;border:1px solid #939083;border-bottom:3px solid #938d80;border-radius:9px 9px 3px 3px}
    #xen-party .xseat:first-child{border-color:#e8ae75;background:#6d4c32}#xen-party .xcard{border:1px solid var(--x-line);border-radius:8px;padding:13px;display:grid;gap:8px}
    #xen-party .xinfo{font-size:.85rem;line-height:1.5}#xen-party .xnote{font-size:.78rem;margin:0}
    #xen-party .xmsg{display:grid;gap:4px;padding-block:9px;border-bottom:1px solid var(--x-line);overflow-wrap:anywhere}#xen-party .xmeta{font-size:.76rem}
    #xen-party .xtime{border:0;background:none;font:inherit;color:var(--x-accent);text-decoration:underline;cursor:pointer}
    #xen-party .xchat{max-height:32vh;overflow:auto}#xen-party .xperson{display:flex;align-items:center;gap:12px;flex-wrap:wrap}
    #xen-party .xavatar{display:grid;place-content:center;min-width:34px;height:34px;border:1px solid var(--x-line);border-radius:50%;font-size:14px}
    #xen-party small{display:block}#xen-party .xstatus:empty{display:none}#xen-party .xstatus{color:var(--x-accent);font-size:.85rem}
    #xen-party .xwrap{overflow-wrap:anywhere}#xen-party .xlist{display:grid;gap:8px}
    #xen-party .xscreen h3{font:500 clamp(1.55rem,3vw,2.1rem)/1.08 Georgia,serif}
  </style>`;
  function stage(title, caption) {
    return `<div class="xscreen"><div class="xseats" aria-hidden="true">${'<i class="xseat"></i>'.repeat(6)}</div><h3>${esc(title)}</h3><small>${esc(caption)}</small></div>`;
  }
  function setup() {
    return `${stage("A private screening", "Watch together from your own devices.")}<form data-form="create" aria-label="Start a watch party">
      ${input("name","Party name",draft.name,'required maxlength="48"')}${input("nick","Your nickname",draft.nick,'required autocomplete="nickname" maxlength="24"')}
      ${choose("mode","Watch mode",["Sync only","Host streams video"],draft.mode)}
      ${input("max","Maximum participants",draft.max,'type="number" min="2" max="20" required')}
      <p class="muted xinfo" id="xen-estimate"></p>
      <details><summary>Access options</summary><div class="xbody">${input("password","Party password (optional)","","type=password autocomplete=new-password maxlength=64")}${check("approval","Approve guests in a lobby",draft.approval)}</div></details>
      <p class="muted xinfo">Host personal screenings with friends. In a live party your device stays online and direct guests can see your IP address.</p>
      <div class="xactions">${submit("Start party")}${button("Back","home")}</div></form>`;
  }
  function join() {
    return `<form aria-label="Find a party" data-form="find">${input("code","Party code or invite link","",'required maxlength="160" autocapitalize="none" spellcheck="false" aria-describedby="xen-code-help"')}
    <p id="xen-code-help" class="muted xinfo">Try the sample invite <strong>${sampleCode}</strong>.</p>${input("nick","Your nickname",draft.nick,'required maxlength="24" autocomplete="nickname"')}
    <div class="xactions">${submit("Find party")}${button("Back","home")}</div></form>`;
  }
  const stamp = () => new Date().toLocaleTimeString([], {hour:"2-digit",minute:"2-digit"});
  const system = text => room.messages.push({name:"Room",text,time:stamp()});
  function createRoom(host, name, nick, mode, max, approval) {
    room = { host, name, nick, mode, max, approval, code:sampleCode, wait:true, permissions:"Everyone", vote:false, route:"Local network", chatMute:false, messages:[], queue:[], members:[], pending:[], reply:"", current: "" };
    room.current = (typeof window.playerTitle === "function" && window.playerTitle()) || document.querySelector("#filmtitle")?.textContent?.trim() || "Current episode";
    room.queue = [room.current];
    room.members = [{name:nick,role:host ? "Host" : "Guest",self:true,offset:0}];
    if (!host) room.members.unshift({name:"Projectionist",role:"Host",offset:0});
    system(host ? "You started the screening." : "You joined the screening.");
    screen = "room"; tab = "Chat";
  }
  function tabs() {
    return `<nav aria-label="Party sections" class="xnav">${["Chat","People","Queue","Invite","Connection"].map(n=>`<button type="button" data-xen="tab" data-value="${n}" ${tab===n?'aria-current="page"':''}>${n==="Connection"?"Network":n}</button>`).join("")}</nav>`;
  }
  function chat() {
    const timeLinks = text => esc(text).replace(/\b(\d{1,2}):([0-5]\d)\b/g, (time,m,s)=>`<button type="button" class="xtime" data-xen="seek" data-value="${Number(m)*60+Number(s)}">${time}</button>`);
    const msgs = room.messages.map((m,i)=>`<div class="xmsg"><span class="xmeta muted">${esc(m.name)} · ${esc(m.time)}</span>${m.reply ? `<small class="muted">Reply to ${esc(m.reply)}</small>`:""}<span>${timeLinks(m.text)}</span>${m.name==="Room"?"":`<div class="xactions">${button("Reply","reply",false,`data-i="${i}"`)}${room.host?button("Delete","delete",false,`data-i="${i}"`):""}</div>`}</div>`).join("");
    return `<div class="xchat" role="log" aria-label="Party chat">${msgs}</div><form data-form="chat" aria-label="Chat message">${room.reply?`<div class="xactions">Reply to ${esc(room.reply)} ${button("Cancel reply","unreply")}</div>`:""}${input("message","Message","","required maxlength=500 autocomplete=off placeholder=\"Add a message or timestamp…\"")}<div class="xactions">${submit("Send message")}${button("♥","react",false,'aria-label="Send a heart reaction"')}${button(room.chatMute?"Turn off DND":"Do not disturb","dnd",false,`aria-pressed="${room.chatMute}"`)}</div></form><details><summary>Chat options</summary><div class="xactions">${button(room.overlay?"Hide chat overlay":"Show chat overlay","overlay",false,`aria-pressed="${!!room.overlay}"`)}${button("Export chat","export")}</div></details>`;
  }
  function showOverlay(message) {
    const stage = document.getElementById("stage");
    if(!room?.overlay || room.chatMute || !stage || document.fullscreenElement) return;
    stage.querySelector(".xen-float")?.remove();
    const notice = document.createElement("span");
    notice.className = "xen-float";
    notice.textContent = message;
    stage.append(notice);
    window.setTimeout(() => notice.remove(), 3500);
  }
  function exportChat() {
    const lines = room.messages.map(m => m.time + " · " + m.name + " — " + m.text);
    const file = new Blob([lines.join("\n")], {type:"text/plain;charset=utf-8"});
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "xen-party-chat.txt";
    link.click();
    window.setTimeout(() => URL.revokeObjectURL(url),1000);
  }
  function people() {
    return `<div class="xlist">${room.members.map((p,i)=>`<div class="xcard"><div class="xperson"><span class="xavatar" aria-hidden="true">${esc(p.name.slice(0,1))}</span><span><strong>${esc(p.name)}</strong><small class="muted">${p.role} · In sync · ${p.offset} ms${p.muted?" · Chat muted":""}</small></span></div>${room.host&&!p.self ? `<details><summary>Manage participant</summary><div class="xactions">${["Promote","Mute chat","Remove","Ban"].map((s,j)=>button(j===1&&p.muted?"Unmute chat":s,["promote","mute","remove","ban"][j],false,`data-i="${i}"`)).join("")}</div></details>`:""}</div>`).join("")}</div>
    ${room.host ? `<div class="xactions">${button("Simulate guest arrival","guest",false,room.members.length + room.pending.length>=room.max?"disabled":"")}</div>${room.pending.map((name,i)=>`<div class="xcard"><strong>${esc(name)} is waiting</strong><div class="xactions">${button("Admit","admit",true,`data-i="${i}"`)}${button("Decline","decline",false,`data-i="${i}"`)}</div></div>`).join("")}<details><summary>Host controls</summary><form data-form="controls" aria-label="Host controls">${choose("permissions","Playback controls",["Everyone","Host and co-hosts"],room.permissions)}${check("wait","Wait for everyone to buffer",room.wait)}${check("vote","Vote before seeking or skipping",room.vote)}${check("approval","Approve new guests",room.approval)}${submit("Save controls")}</form></details>`:""}`;
  }
  function queue() {
    return `<div class="xlist">${room.queue.map((item,i)=>`<div class="xcard"><strong class="xwrap">${esc(item)}</strong><small class="muted">${i===0?"Now playing":`Up next · ${i}`}</small>${i>0?`<div class="xactions">${button("Play next","next",false,`data-i="${i}" ${i===1?"disabled":""}`)}${button("Remove","unqueue",false,`data-i="${i}"`)}</div>`:""}</div>`).join("")}</div><form data-form="queue" aria-label="Add to the shared queue">${input("item","Episode or file name","","required maxlength=120")}${submit("Add to shared queue")}</form>`;
  }
  function invites() {
    return `<div class="xcard"><small class="muted">Party code</small><strong style="letter-spacing:.12em;font-size:1.5rem">${room.code}</strong><small class="muted">Local preview invite · expires when the party ends</small></div>
    ${input("link","Invite link",`xen://join/${room.code}`,"readonly")}<div class="xactions">${button("Copy invite","copy",true)}${room.host?button("Regenerate code","rotate"):""}</div>`;
  }
  function connection() {
    return `<div class="xcard"><strong>${room.route === "Strict NAT"?"Internet connection unavailable":"Connected on "+esc(room.route)}</strong><small class="muted">Simulated connectivity · ${room.mode}</small></div>
    ${room.route==="Strict NAT"?'<p class="xinfo">A carrier-grade NAT can block inbound connections. Use a tunnel or ask a reachable participant to relay.</p>':""}
    <form data-form="route" aria-label="Preview connection route">${choose("route","Preview a connection",["Local network","Automatic port mapping","Peer-to-peer","Strict NAT","Private tunnel","Participant relay"],room.route)}${submit("Preview route")}</form>
    <details><summary>Connection details</summary><p class="xinfo">Direct guests see the host address. Invite fingerprints verify the host. In streaming mode, guest caches clear at the end of the session.</p></details>`;
  }
  function confirmEnd() {
    const transfer = room.host && room.mode==="Sync only" && room.members.some(m=>!m.self);
    return `<h3>${room.host?"End this party?":"Leave this party?"}</h3><p class="muted xinfo">${room.host?"Everyone will disconnect and the invite will expire.":"You will disconnect from the host."}</p>${transfer?`<form data-form="transfer" aria-label="Transfer hosting">${choose("host","Transfer hosting to",room.members.filter(p=>!p.self).map(p=>p.name),"")}${submit("Transfer and leave")}</form>`:""}<div class="xactions">${button(room.host?"End party":"Leave party","end",true)}${button("Keep watching","room")}</div>`;
  }
  function body() {
    switch(screen) {
      case "home": return `${stage("Watch together", "A private room for your screening, hosted on your device.")}<div class="xactions">${button("Start a party","setup",true)}${button("Join with a code","join")}</div>`;
      case "setup": return setup();
      case "join": return join();
      case "found": return `${stage("Alpine screening","Projectionist is hosting · 1 / 8 people · Sync only")}<p class="xinfo muted">Use your own copy of the episode. The host approves new guests.</p><div class="xactions">${button("Request to join","lobby",true)}${button("Back","join")}</div>`;
      case "lobby": return `${stage("Waiting for the host","Your request to join Alpine screening is in the lobby.")}<div class="xactions">${button("Simulate host approval","approved",true)}${button("Cancel request","home")}</div>`;
      case "confirm": return confirmEnd();
      case "room": return `<div class="xcard"><h3 class="xwrap">${esc(room.name)}</h3><small class="muted">${room.host?"Hosting":"Joined"} · ${room.mode} · ${room.members.length} / ${room.max} people</small></div>${tabs()}${({Chat:chat,People:people,Queue:queue,Invite:invites,Connection:connection})[tab]()}<div class="xactions">${button(room.host?"End party…":"Leave party…","confirm")}</div>`;
    }
  }
  function closeDock() {
    document.getElementById("xen-dock")?.remove();
    document.querySelector(".workspace > .queue")?.removeAttribute("hidden");
  }
  function draw(open = false) {
    const previous = document.getElementById("xen-party");
    const focus = previous?.contains(document.activeElement) ? document.activeElement : null;
    const focusAction = focus?.dataset.xen;
    const focusValue = focus?.dataset.value;
    const markup = `<p class="muted xnote">Interactive preview · local simulation</p><div class="xbody">${body()}</div><p class="xstatus" role="status">${esc(notice)}</p>`;
    const workspace = document.querySelector(".workspace");
    if(screen === "room" && workspace) {
      let dock = document.getElementById("xen-dock");
      if(!dock) {
        const panel = document.getElementById("panel");
        if(panel?.open) panel.close();
        previous?.remove();
        dock = document.createElement("aside");
        dock.id = "xen-dock";
        dock.setAttribute("aria-label","Xen watch party");
        dock.className = "queue";
        workspace.querySelector(".queue")?.setAttribute("hidden","");
        workspace.append(dock);
        dock.innerHTML = styles + '<div class="xen-dock-head"><strong>Xen party</strong><button type="button" class="btn" data-collapse>Hide panel</button></div><div id="xen-party"></div>';
        dock.querySelector("[data-collapse]").onclick = () => {
          closeDock();
          document.querySelector('[data-act="party"]')?.focus();
        };
        dock.querySelector("[data-collapse]").focus();
      }
      dock.querySelector("#xen-party").innerHTML = markup;
    } else if(document.getElementById("xen-dock")) {
      closeDock();
      window.showPanel("Xen watch party", styles + '<div id="xen-party">' + markup + '</div>');
    } else if(previous && !open) previous.innerHTML = markup;
    else window.showPanel("Xen watch party", `${styles}<div id="xen-party">${markup}</div>`);
    const el = document.getElementById("xen-party");
    if(!el) return;
    el.onclick = handleClick; el.onsubmit = handleSubmit;
    const estimate = () => {
      const mode = el.querySelector("[name=mode]");
      const cap = el.querySelector("[name=max]");
      if(mode && cap) el.querySelector("#xen-estimate").textContent = mode.value === "Sync only" ? "Guests open their own copy. Only playback timing and controls are shared." : `At 6 Mbps per guest, ${Math.max(0,Number(cap.value)-1)} guests need about ${Math.max(0,Number(cap.value)-1)*6} Mbps of host upload.`;
    };
    el.oninput = estimate; estimate();
    if(focusAction) [...el.querySelectorAll("[data-xen]")].find(n=>n.dataset.xen===focusAction&&n.dataset.value===focusValue)?.focus();
    if(screen==="room"&&tab==="Chat") {const log=el.querySelector(".xchat"); if(log)log.scrollTop=log.scrollHeight;}
    window.dispatchEvent(new CustomEvent("xenpartychange",{detail:{active:!!room,count:room?.members.length||0}}));
  }
  function handleSubmit(event) {
    const form = event.target.closest("[data-form]"); if(!form) return;
    event.preventDefault();
    const data = new FormData(form);
    const val = k => String(data.get(k) || "").trim();
    const kind = form.dataset.form;
    notice = "";
    if(["create","find","chat","queue"].includes(kind)) {
      const blank = [...form.querySelectorAll("input[required]")].find(f=>!f.value.trim());
      if(blank){blank.focus();const status=document.querySelector("#xen-party .xstatus");if(status)status.textContent="Enter a value to continue.";return;}
    }
    if(kind==="create"){
      draft={name:val("name"),nick:val("nick"),mode:val("mode"),max:Number(val("max")),approval:data.has("approval")};
      createRoom(true,draft.name,draft.nick,draft.mode,draft.max,draft.approval);
    } else if(kind==="find"){
      if(val("code").replace(/^xen:\/\/join\//i,"").toUpperCase()!==sampleCode){
        const code=form.elements.code;code.setCustomValidity("Use the sample code ALP-042 for this preview.");code.reportValidity();code.addEventListener("input",()=>code.setCustomValidity(""),{once:true});return;
      }
      draft.nick=val("nick");screen="found";
    } else if(kind==="chat"){
      room.messages.push({name:room.nick,text:val("message"),time:stamp(),reply:room.reply});room.reply="";showOverlay(room.nick+" · "+val("message"));
    } else if(kind==="queue"){room.queue.push(val("item"));notice="Added to the shared queue.";}
    else if(kind==="controls"){Object.assign(room,{permissions:val("permissions"),approval:data.has("approval"),wait:data.has("wait"),vote:data.has("vote")});notice="Host controls saved.";}
    else if(kind==="route"){room.route=val("route");}
    else if(kind==="transfer"){notice=`Hosting transferred to ${val("host")}. You left the screening.`;room=null;screen="home";}
    draw();
    if(kind==="chat") document.getElementById("xen-message")?.focus();
  }
  async function handleClick(event) {
    const control=event.target.closest("[data-xen]");if(!control)return;
    const action=control.dataset.xen;
    const i=Number(control.dataset.i);
    notice="";
    if(["setup","home","join","lobby","confirm","room"].includes(action))screen=action;
    else if(action==="approved") createRoom(false,"Alpine screening",draft.nick,"Sync only",8,true);
    else if(action==="tab")tab=control.dataset.value;
    else if(action==="reply")room.reply=room.messages[i].name;
    else if(action==="unreply")room.reply="";
    else if(action==="delete")room.messages.splice(i,1);
    else if(action==="react"){room.messages.push({name:room.nick,text:"♥",time:stamp()});showOverlay(room.nick+"  ♥");}
    else if(action==="overlay"){room.overlay=!room.overlay;notice=room.overlay?"Chat overlay enabled.":"Chat overlay hidden."; }
    else if(action==="export"){exportChat();notice="Chat exported."; }
    else if(action==="dnd"){room.chatMute=!room.chatMute;notice=room.chatMute?"Do not disturb enabled.":"Do not disturb disabled.";}
    else if(action==="seek"){
      const seconds=Number(control.dataset.value);
      if(typeof window.playerSeek==="function")window.playerSeek(seconds);
      system(`${room.nick} jumped to ${Math.floor(seconds/60)}:${String(seconds%60).padStart(2,"0")}.`);
    } else if(action==="guest"){
      room.arrivals=(room.arrivals||0)+1;const name=`Guest ${room.arrivals}`;
      if(room.approval)room.pending.push(name);else {room.members.push({name,role:"Guest",offset:18});system(`${name} joined.`);}
    } else if(action==="admit"||action==="decline"){
      const [name]=room.pending.splice(i,1);if(action==="admit"){room.members.push({name,role:"Guest",offset:18});system(`${name} joined.`);}
    } else if(action==="promote"){room.members[i].role="Co-host";notice="Co-host permissions granted.";}
    else if(action==="mute")room.members[i].muted=!room.members[i].muted;
    else if(action==="remove"||action==="ban"){const [p]=room.members.splice(i,1);system(`${p.name} was ${action==="ban"?"banned":"removed"}.`);}
    else if(action==="next"){const [item]=room.queue.splice(i,1);room.queue.splice(1,0,item);}
    else if(action==="unqueue")room.queue.splice(i,1);
    else if(action==="copy"){
      try{await navigator.clipboard.writeText("xen://join/"+room.code);notice="Invite copied.";}
      catch{document.getElementById("xen-link")?.select();document.querySelector("#xen-party .xstatus").textContent="Select and copy the invite link.";return;}
    } else if(action==="rotate"){room.code="ALP-"+String(Math.floor(1000+Math.random()*9000));notice="Previous invite expired.";}
    else if(action==="end"){room=null;screen="home";notice="You left the screening.";}
    draw();
  }
  window.openParty = () => { notice="";draw(true); };
})();

