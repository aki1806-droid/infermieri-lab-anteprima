"use strict";
const $=id=>document.getElementById(id);
const storage="infermieri-lab-preview-v2", topics=[...new Set(BANK.map(q=>q.category))];
const bankVersion="2000-public-1";
const quiz=$("quiz"),topic=$("topic"),lesson=$("lesson");
const qMap=new Map(BANK.map(q=>[q.id,q]));const byId=id=>qMap.get(id);
const art=["prevenzione","comunicazione","calcolo"], favKey=storage+"-favorites";
const imageFor=t=>{const img=document.createElement("img");img.src="assets/"+(art[topics.indexOf(t)%art.length]||art[0])+".svg";img.alt="";img.width=42;img.height=42;return img;};
let state,favs=[];
try{const f=JSON.parse(localStorage.getItem(favKey));if(Array.isArray(f))favs=f.filter(byId);}catch{}
const cards=topics.map(t=>{const button=node("button","","topic-card"),text=node("span");
 text.append(node("b",t),node("small",BANK.filter(q=>q.category===t).length+" quesiti"));
 button.append(imageFor(t),text);button.onclick=()=>{topic.value=t;resetLessons();start(undefined,"all",true);};
 $("topic-cards").append(button);return button;
});
function shuffled(a){a=a.slice();for(let i=a.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]];}return a;}
function saveQuestion(id){const i=favs.indexOf(id);if(i<0)favs.push(id);else favs.splice(i,1);try{localStorage.setItem(favKey,JSON.stringify(favs));}catch{}}

function persist(){try{localStorage.setItem(storage,JSON.stringify(state));}catch{}}
function ids(){return BANK.filter(q=>(!topic.value||q.category===topic.value)&&(!lesson.value||q.lesson===lesson.value)).map(q=>q.id);}
function resetLessons(selected=""){lesson.replaceChildren(new Option("Tutte le lezioni","")); const list=new Map(BANK.filter(q=>!topic.value||q.category===topic.value).map(q=>[q.lesson,q.lessonTitle]));for(const [id,title] of [...list].sort((a,b)=>a[0].localeCompare(b[0],undefined,{numeric:true})))lesson.add(new Option(id+" · "+title,id));if(list.has(selected))lesson.value=selected;}
function start(list=ids(),mode="all",focus=false){state={version:bankVersion,topic:topic.value,lesson:lesson.value,list,pos:0,answers:{},errors:(state?.errors||[]),mode};persist();render(focus);}
for(const t of topics)topic.add(new Option(t,t));
$("total").textContent=BANK.length.toLocaleString("it-IT",{useGrouping:"always"});resetLessons();
try{state=JSON.parse(localStorage.getItem(storage));}catch{}
if (state && (state.topic === "" || topics.includes(state.topic)) &&
    Array.isArray(state.list) && state.list.length && state.list.every(byId) &&
    Number.isInteger(state.pos) && state.pos >= 0 && state.pos <= state.list.length &&
    state.answers && typeof state.answers === "object" && Array.isArray(state.errors)) {
  topic.value = state.topic;
  resetLessons(state.lesson);
  state.errors = state.errors.filter(byId);
  if (state.version !== bankVersion) {
    // Q980 has a different question and solution in this edition.
    delete state.answers.q980;
    state.errors = state.errors.filter(id => id !== "q980");
    if (state.mode === "all") {
      const current = state.list[state.pos];
      const previousList = new Set(state.list);
      state.list = ids();
      const resume = current ? state.list.indexOf(current) : state.list.findIndex(id => !previousList.has(id));
      state.pos = resume >= 0 ? resume : current ? 0 : state.list.length;
    }
    state.version = bankVersion;
  }
  const active = new Set(state.list);
  state.answers = Object.fromEntries(Object.entries(state.answers).filter(([id, choice]) =>
    active.has(id) && Number.isInteger(choice) && choice >= 0 && choice <= 3));
  persist();
  render();
} else {
  state = undefined;
  start();
}
topic.onchange=()=>{resetLessons();start();};lesson.onchange=()=>start();$("restart").onclick=()=>start();
$("mix").onclick=()=>{topic.value="";resetLessons();start(shuffled(ids()).slice(0,30),"mixed",true);};
$("saved").onclick=()=>{if(favs.length){topic.value="";resetLessons();start(favs.slice(),"saved",true);}};
$("review").onclick=()=>{const list=state.errors.filter(id=>ids().includes(id));if(list.length) start(list,"errors");};
function node(tag,text,cls){const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;}
function render(focus=false,play=false){
 const qs=state.list, count=Object.keys(state.answers).length, correct=Object.entries(state.answers).filter(([id,a])=>byId(id)?.correct===a).length;
 $("score").textContent=correct+"/"+count;
 const pct=count?Math.round(100*correct/count):0;
 $("accuracy").textContent=count?pct+"%":"—";$("ring").style.setProperty("--fill",pct+"%");
 $("saved").textContent=favs.length?"Apri i salvati ("+favs.length+")":"Apri i salvati";$("saved").disabled=!favs.length;
 cards.forEach((card,i)=>card.setAttribute("aria-pressed",String(topic.value===topics[i])));
 $("review").disabled=!state.errors.some(id=>{
   const item=byId(id);
   return item&&(!topic.value||item.category===topic.value)&&(!lesson.value||item.lesson===lesson.value);
 });
 quiz.replaceChildren();
 const q=byId(qs[state.pos]), top=node("div","","topline");
 const category=node("span","","category");
 if(q)category.append(imageFor(q.category));category.append(document.createTextNode(state.mode==="errors"?"Ripasso errori":state.mode==="saved"?"Quesiti salvati":state.mode==="mixed"?"Quiz misto":q?.category||"Risultato"));
 top.append(category,node("span",q?`${state.pos+1} / ${qs.length}`:`${qs.length} / ${qs.length}`));quiz.append(top);
 const m=node("div","","meter"),bar=node("span");bar.style.width=(100*count/qs.length)+"%";m.setAttribute("aria-hidden","true");m.append(bar);quiz.append(m);
 if(q)quiz.append(node("small",q.id.toUpperCase()+" · Lezione "+q.lesson,"question-ref"));
 const h=node("h2",q?q.question:`${correct} su ${count} corrette`);h.tabIndex=-1;quiz.append(h);
 if(!q){
 const list=node("ul","","result-list");
 for(const t of topics){const items=Object.entries(state.answers).filter(([id])=>byId(id)?.category===t);if(items.length)list.append(node("li",t+": "+items.filter(([id,v])=>byId(id).correct===v).length+"/"+items.length));}
 quiz.append(node("p","Risultato per argomento"),list);
 const missed=qs.filter(id=>Object.hasOwn(state.answers,id)&&state.answers[id]!==byId(id).correct);
 if(missed.length){const b=node("button","Ripassa gli errori della sessione","primary");b.onclick=()=>start(missed,"errors",true);quiz.append(b);}
 if(focus)h.focus();return;
 }
 const toolbar=node("div","","tools"),save=node("button","","secondary save");
 const saveLabel=()=>{const yes=favs.includes(q.id);save.setAttribute("aria-pressed",String(yes));save.textContent=yes?"★ Quesito salvato":"☆ Salva quesito";};
 saveLabel();save.onclick=()=>{saveQuestion(q.id);saveLabel();$("saved").disabled=!favs.length;$("saved").textContent=favs.length?"Apri i salvati ("+favs.length+")":"Apri i salvati";};
 toolbar.append(save,node("small","Scorciatoie: 1–4 per rispondere."));quiz.append(toolbar);
 const answered=Object.hasOwn(state.answers,q.id),a=state.answers[q.id],opt=node("div","","options");quiz.append(opt);
 q.options.forEach((value,i)=>{
   const b=node("button","","option");b.append(node("i","ABCD"[i]),node("span",value));b.disabled=answered;
   if(answered&&i===q.correct){b.classList.add("good");b.setAttribute("aria-label",value+", risposta corretta");}
   if(answered&&i===a&&a!==q.correct){b.classList.add("bad");b.setAttribute("aria-label",value+", risposta scelta, errata");}
   b.onclick=()=>{if(Object.hasOwn(state.answers,q.id))return;state.answers[q.id]=i;
     if(i!==q.correct&&!state.errors.includes(q.id))state.errors.push(q.id);
     if(i===q.correct)state.errors=state.errors.filter(id=>id!==q.id);
     persist();window.InfermieriStudio.recordAnswers({[q.id]:i});render(true,true);
   };opt.append(b);
 });
 if(!answered){if(focus)h.focus();return;}
 const f=node("section","","feedback"),v=node("p",a===q.correct?"✓ Risposta corretta":"Risposta errata. Corretta: "+q.options[q.correct],a===q.correct?"verdict":"verdict error");
 v.tabIndex=-1;v.setAttribute("role","status");f.append(v);
 const video=node("video");
 // The previous public release used the same media URL for a different Q980.
 video.src=q.id==="q980" && location.protocol!=="file:" ? q.video+"?v=2000" : q.video;
 video.controls=true;video.playsInline=true;video.muted=true;video.preload="metadata";
 video.setAttribute("aria-label","Spiegazione video: "+q.title);
 const summary=node("p",q.explain);f.append(video,summary);video.addEventListener("error",()=>{video.hidden=true;f.insertBefore(node("small","Video non disponibile. La spiegazione è qui sotto."),summary);},{once:true});
 const actions=node("div","","actions"),link=node("a",q.source),next=node("button",state.pos===qs.length-1?"Vedi risultato":"Prossima domanda","primary");
 link.href=q.url;link.target="_blank";link.rel="noopener noreferrer";next.onclick=()=>{state.pos++;persist();render(true);};
 actions.append(link,next);f.append(actions);quiz.append(f);
 const reduced=typeof matchMedia==="function"&&matchMedia("(prefers-reduced-motion: reduce)").matches;
 if(play&&!reduced)video.play().catch(()=>{});
 if(focus)v.focus();
}

document.addEventListener("keydown",event=>{
 if(quiz.closest("[hidden]")||event.repeat||event.altKey||event.ctrlKey||event.metaKey||event.shiftKey||event.target.closest("select,input,textarea,video,[contenteditable]")) return;
 if(/^[1-4]$/.test(event.key)){const b=quiz.querySelectorAll(".option")[Number(event.key)-1];if(b&&!b.disabled){event.preventDefault();b.click();}}
});

window.InfermieriStudio.init({
  bank: BANK,
  initialAnswers: state.answers,
  openQuestion(id) {
    topic.value = "";
    resetLessons();
    start([id], "search", true);
  },
  openModule(name) {
    topic.value = name;
    resetLessons();
    start(undefined, "all", true);
  }
});
