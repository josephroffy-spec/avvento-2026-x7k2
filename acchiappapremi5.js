/* Acchiappapremi romantico, 5 dicembre 2026. Non modifica app.js. */
import { firebaseConfig, UID_ADMIN } from './firebase-config.js';
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, getDocFromServer, setDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app), db = getFirestore(app);
const $ = id => document.getElementById(id);
const TYPES = ['cuore','biglietto','regalo'];
const LABELS = ['Messaggio romantico','Buono virtuale','Sorpresa reale'];
const ICONS = ['💙','🎟️','🎁'];
const configRef = doc(db,'gru5','config');
const rewardRef = tipo => doc(db,'gru5Premi',tipo);
const defaultConfig = () => ({attivo:false,titolo:'La macchina dei nostri premi',intro:'Prendi tutti e tre i premi che ho preparato per te 💙',premi:TYPES.map((tipo,i)=>({tipo,titolo:LABELS[i],testo:'',foto:''})),aggiornatoIl:null});
const isAdmin = () => !!auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.uid === UID_ADMIN;
const isRecipient = () => !!auth.currentUser && auth.currentUser.isAnonymous;
const winRef = (uid,tipo) => doc(db,'gru5Vincite',uid,'premi',tipo);
const wait = ms => new Promise(resolve=>setTimeout(resolve,ms));
const item = (tag, cls, txt) => {const e=document.createElement(tag);if(cls)e.className=cls;if(txt!==undefined)e.textContent=txt;return e};
let cache = defaultConfig(), photos=['','',''], editorReady=false, previewRun=0, liveRun=0, lastDay=false, lastAdmin=false, busyView=false;

const area=item('section','ap5-area');area.id='ap5Area';area.hidden=true;
if($('carta') && $('cLink')) $('carta').insertBefore(area,$('cLink'));
const adminBox=item('div','blocco ap5-admin');adminBox.id='ap5Admin';adminBox.hidden=true;
adminBox.innerHTML=`<h3>Macchina acchiappapremi • 5 dicembre</h3>
<p>Tre premi collezionabili: messaggio romantico, buono virtuale e sorpresa reale. Le foto e il testo normali della casella 5 non cambiano.</p>
<label class="ap5-check"><input id="ap5Active" type="checkbox"> Attiva la macchina</label>
<label>Titolo della macchina<input id="ap5Title" class="campo" maxlength="90"></label>
<label>Messaggio introduttivo<textarea id="ap5Intro" class="campo" maxlength="250" rows="2"></textarea></label>
<div id="ap5Fields"></div>
<div class="ap5-actions"><button type="button" class="bottone piccolo" id="ap5Save">Salva i tre premi</button><button type="button" class="bottone piccolo chiaro" id="ap5Preview">Prova la macchina</button></div>
<p id="ap5Status" class="ap5-status" role="status"></p><div id="ap5PreviewBox" hidden></div>`;
const adminCol=$('admin')?.querySelector('.colonna');
if(adminCol){const near=$('spoilerAdminPannello'); if(near)near.insertAdjacentElement('afterend',adminBox);else adminCol.append(adminBox)}
const status=s=>{if($('ap5Status'))$('ap5Status').textContent=s};

function formFrom(data){
 $('ap5Active').checked=!!data.attivo; $('ap5Title').value=data.titolo||'';$('ap5Intro').value=data.intro||'';
 const container=$('ap5Fields');container.replaceChildren();
 TYPES.forEach((type,i)=>{
  const p=data.premi?.[i]||{};const field=item('fieldset','ap5-fields');const legend=item('legend','',`${ICONS[i]} ${LABELS[i]}`);field.append(legend);
  for(const [prop,label,max,multi] of [['titolo','Titolo del premio',90,false],['testo','Testo della sorpresa',1500,true]]){
   const lab=item('label','',label),f=item(multi?'textarea':'input','campo');f.value=p[prop]||'';f.maxLength=max;f.dataset.field=i;f.dataset.prop=prop;if(multi)f.rows=3;lab.append(f);field.append(lab);
  }
  const lab=item('label','','Foto del premio (facoltativa)'),file=item('input','campo');file.type='file';file.accept='image/*';file.dataset.file=i;lab.append(file);field.append(lab);
  const thumb=item('img','ap5-thumb');thumb.alt=`Anteprima ${LABELS[i]}`;thumb.dataset.thumb=i;thumb.hidden=!photos[i];if(photos[i])thumb.src=photos[i];field.append(thumb);
  const del=item('button','bottone piccolo chiaro','Rimuovi foto');del.type='button';del.dataset.remove=i;field.append(del);container.append(field);
 });
}
async function photoToData(file){
 if(!file.type.startsWith('image/'))throw Error('Seleziona un’immagine.');
 const temp=URL.createObjectURL(file);
 try{
  const img=new Image();img.src=temp;await img.decode();
  const max=540,scale=Math.min(1,max/Math.max(img.naturalWidth,img.naturalHeight));
  const c=document.createElement('canvas');c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
  c.getContext('2d').drawImage(img,0,0,c.width,c.height);
  let q=.73,data=c.toDataURL('image/jpeg',q);while(data.length>125000&&q>.3){q-=.1;data=c.toDataURL('image/jpeg',q)}
  if(data.length>125000)throw Error('La foto è troppo grande: scegli un’immagine più piccola.');return data;
 }finally{URL.revokeObjectURL(temp)}
}
function getDraft(){return {attivo:$('ap5Active').checked,titolo:$('ap5Title').value.trim(),intro:$('ap5Intro').value.trim(),premi:TYPES.map((tipo,i)=>({tipo,titolo:$('ap5Fields').querySelector(`[data-field="${i}"][data-prop="titolo"]`).value.trim(),testo:$('ap5Fields').querySelector(`[data-field="${i}"][data-prop="testo"]`).value.trim(),foto:photos[i]||''})),aggiornatoIl:serverTimestamp()}}
function setupEditor(){if(editorReady)return;editorReady=true;
 $('ap5Fields').addEventListener('change',async ev=>{const f=ev.target;if(!f.matches('input[type="file"][data-file]')||!f.files?.[0])return;const i=Number(f.dataset.file);status('Preparo la fotografia…');try{photos[i]=await photoToData(f.files[0]);const im=$('ap5Fields').querySelector(`[data-thumb="${i}"]`);im.src=photos[i];im.hidden=false;status('Foto pronta. Premi Salva per confermare.')}catch(e){status(e.message)}});
 $('ap5Fields').addEventListener('click',ev=>{const btn=ev.target.closest('[data-remove]');if(!btn)return;const i=Number(btn.dataset.remove);photos[i]='';const im=$('ap5Fields').querySelector(`[data-thumb="${i}"]`);im.hidden=true;im.removeAttribute('src');status('Foto rimossa dalla bozza. Premi Salva per confermare.')});
 $('ap5Save').onclick=async()=>{if(!isAdmin())return;const btn=$('ap5Save');btn.disabled=true;status('Salvataggio in corso…');const data=getDraft();try{await Promise.all(data.premi.map(p=>setDoc(rewardRef(p.tipo),{titolo:p.titolo,testo:p.testo,foto:p.foto,aggiornatoIl:serverTimestamp()})));await setDoc(configRef,{attivo:data.attivo,titolo:data.titolo,intro:data.intro,aggiornatoIl:serverTimestamp()});cache=data;status('Tre premi salvati su Firebase.')}catch(e){console.error('Acchiappapremi 5:',e);status('Salvataggio non riuscito: verifica connessione e regole Firebase.')}finally{btn.disabled=false}};
 $('ap5Preview').onclick=()=>{const out=$('ap5PreviewBox');out.hidden=false;renderMachine(out,getDraft(),{preview:true});out.scrollIntoView({behavior:'smooth',block:'nearest'})};
}
async function showAdmin(){if(!isAdmin())return;adminBox.hidden=false;setupEditor();status('Carico i premi…');try{const snap=await getDocFromServer(configRef);cache=snap.exists()?{...defaultConfig(),...snap.data()}:defaultConfig();const all=await Promise.all(TYPES.map(t=>getDocFromServer(rewardRef(t)).catch(()=>null)));cache.premi=TYPES.map((t,i)=>({tipo:t,titolo:LABELS[i],testo:'',foto:'',...(all[i]?.exists()?all[i].data():{})}));photos=TYPES.map((_,i)=>cache.premi?.[i]?.foto||'');formFrom(cache);status(snap.exists()?'Premi caricati.':'Compila i premi e attiva la macchina.')}catch(e){photos=['','',''];formFrom(defaultConfig());status('Non riesco a leggere Firebase; puoi usare l’anteprima ma controlla la connessione.') }}
function isDay5(){return $('sorpresa')?.classList.contains('visibile') && /^5 dicembre 2026$/.test($('cData')?.textContent?.trim()||'')}
async function showDay(){const session=++liveRun;area.hidden=true;area.replaceChildren();if(!auth.currentUser)return;try{
 const snap=await getDocFromServer(configRef);if(session!==liveRun||!isDay5())return;
 const data=snap.exists()?{...defaultConfig(),...snap.data()}:defaultConfig();if(!data.attivo)return;
 const earned=new Set();if(isRecipient()){
  const uid=auth.currentUser.uid;const results=await Promise.all(TYPES.map(tipo=>getDocFromServer(winRef(uid,tipo)).catch(()=>null)));
  if(session!==liveRun||!isDay5())return;
  results.forEach((s,i)=>{if(s?.exists())earned.add(TYPES[i])});
  const rewards=await Promise.all(TYPES.map((t,i)=>earned.has(t)?getDocFromServer(rewardRef(t)).catch(()=>null):Promise.resolve(null)));
  if(session!==liveRun||!isDay5())return;data.premi=TYPES.map((t,i)=>({tipo:t,...(rewards[i]?.exists()?rewards[i].data():{})}));
 }
 area.hidden=false;renderMachine(area,data,{preview:isAdmin(),earned,session});
 }catch(e){console.warn('Macchina 5:',e);if(isAdmin()&&session===liveRun&&isDay5()){area.hidden=false;renderMachine(area,cache,{preview:true})}}}
function renderMachine(root,data,{preview=false,earned=new Set(),session=0}={}){
 const run=++previewRun;root.replaceChildren();root.classList.add('ap5-host');let selected=TYPES.findIndex(x=>!earned.has(x));if(selected<0)selected=0;let busy=false;
 const title=item('h3','',data.titolo||'La macchina dei nostri premi');root.append(title);
 if(data.intro)root.append(item('p','ap5-intro',data.intro));
 if(preview)root.append(item('p','ap5-mode','ANTEPRIMA AMMINISTRATORE · nessun progresso salvato'));
 const board=item('div','ap5-board'),ceiling=item('div','ap5-ceiling'),claw=item('div','ap5-claw'),rope=item('div','ap5-rope'),hand=item('div','ap5-hand');hand.innerHTML='<span class="ap5-arm left"></span><span class="ap5-arm right"></span>';claw.append(rope,hand);board.append(ceiling,claw);
 const prizes=item('div','ap5-prizes');const prizeNodes=TYPES.map((type,i)=>{const slot=item('button','ap5-prize');slot.type='button';slot.dataset.index=i;slot.innerHTML=`<span class="ap5-prize-icon" aria-hidden="true">${ICONS[i]}</span><span class="ap5-prize-label">${LABELS[i]}</span>`;slot.onclick=()=>{if(!busy&&!earned.has(type)){selected=i;refresh()}};prizes.append(slot);return slot});board.append(prizes);board.append(item('div','ap5-chute','PREMI'));root.append(board);
 const statusEl=item('p','ap5-message','Scegli un premio e fai scendere la gru.');statusEl.setAttribute('role','status');root.append(statusEl);
 const controls=item('div','ap5-controls'),left=item('button','bottone piccolo chiaro','◀'),grab=item('button','bottone piccolo','Afferra il premio'),right=item('button','bottone piccolo chiaro','▶');[left,grab,right].forEach(b=>b.type='button');controls.append(left,grab,right);root.append(controls);
 const collection=item('div','ap5-collection');root.append(collection);
 const prizeInfo=item('div','ap5-reveal');prizeInfo.hidden=true;root.append(prizeInfo);
 const reset=item('button','bottone piccolo chiaro ap5-replay','Ricomincia la prova');reset.type='button';reset.hidden=!preview;root.append(reset);
 const available=()=>TYPES.map((t,i)=>!earned.has(t)?i:null).filter(x=>x!==null);
 function refresh(){prizeNodes.forEach((node,i)=>{node.classList.toggle('ap5-selected',i===selected&&!earned.has(TYPES[i]));node.classList.toggle('ap5-won',earned.has(TYPES[i]));node.disabled=busy||earned.has(TYPES[i])});claw.style.setProperty('--pos',`${16.67+selected*33.33}%`);const all=earned.size===3;grab.disabled=busy||all;left.disabled=right.disabled=busy||all;collection.replaceChildren(item('h4','','Premi conquistati '+earned.size+'/3'));
  TYPES.forEach((t,i)=>{const b=item('button','ap5-collected',`${ICONS[i]} ${LABELS[i]} · ${earned.has(t)?'Vinto':'Da vincere'}`);b.type='button';b.disabled=!earned.has(t);b.onclick=()=>showPrize(i);collection.append(b)});
  if(all)statusEl.textContent='Hai conquistato tutti e tre i premi! 💙';}
 function selectDelta(delta){if(busy)return;const list=available();if(!list.length)return;const current=list.indexOf(selected);selected=list[((current<0?0:current)+delta+list.length)%list.length];refresh()}
 left.onclick=()=>selectDelta(-1);right.onclick=()=>selectDelta(1);
 function showPrize(i){const p=data.premi?.[i]||{};prizeInfo.replaceChildren(item('h4','',`${ICONS[i]} ${p.titolo||LABELS[i]}`));if(p.foto?.startsWith('data:image/')){const im=new Image();im.src=p.foto;im.alt=`Foto premio ${LABELS[i]}`;im.loading='lazy';prizeInfo.append(im)}prizeInfo.append(item('p','',p.testo||'Una sorpresa pensata per te.'));prizeInfo.hidden=false;prizeInfo.classList.remove('ap5-appear');requestAnimationFrame(()=>prizeInfo.classList.add('ap5-appear'));}
 grab.onclick=async()=>{if(busy||earned.has(TYPES[selected]))return;busy=true;const i=selected,type=TYPES[i];refresh();statusEl.textContent='La gru si sta avvicinando…';
  claw.classList.add('ap5-moving');await wait(800);if(run!==previewRun||(!preview&&session!==liveRun))return;
  claw.classList.add('ap5-down');statusEl.textContent='La gru scende…';await wait(1050);if(run!==previewRun||(!preview&&session!==liveRun))return;
  claw.classList.add('ap5-grabbed');hand.dataset.prize=ICONS[i];statusEl.textContent='Preso!';await wait(350);
  claw.classList.remove('ap5-down');claw.classList.add('ap5-up');await wait(900);if(run!==previewRun||(!preview&&session!==liveRun))return;
  claw.classList.add('ap5-to-chute');await wait(700);if(run!==previewRun||(!preview&&session!==liveRun))return;
  if(!preview){try{const uid=auth.currentUser?.uid;if(!uid)throw Error('Accesso scaduto');await setDoc(winRef(uid,type),{uid,tipo:type,vintoIl:serverTimestamp()});}catch(e){console.warn('Premio 5:',e);statusEl.textContent='Non riesco a salvare la vincita. Controlla la connessione e riprova.';claw.className='ap5-claw';delete hand.dataset.prize;busy=false;refresh();return;}}
  earned.add(type);if(!preview){try{const reward=await getDocFromServer(rewardRef(type));if(reward.exists())data.premi[i]={tipo:type,...reward.data()}}catch(e){console.warn('Lettura regalo 5:',e);}}claw.className='ap5-claw';delete hand.dataset.prize;board.classList.add('ap5-celebrate');setTimeout(()=>board.classList.remove('ap5-celebrate'),1200);showPrize(i);selected=available()[0]??i;busy=false;refresh();};
 reset.onclick=()=>renderMachine(root,data,{preview:true});refresh();}
let viewLock=false;async function checkView(){if(viewLock)return;viewLock=true;try{const a=$('admin')?.classList.contains('visibile')&&isAdmin(),d=isDay5();if(a&&!lastAdmin)await showAdmin();lastAdmin=a;if(d!==lastDay){lastDay=d;if(d)await showDay();else{liveRun++;previewRun++;area.hidden=true;area.replaceChildren()}}if(!a&&adminBox)adminBox.hidden=true;}finally{viewLock=false}}
onAuthStateChanged(auth,()=>{lastDay=false;lastAdmin=false;checkView()});
setInterval(checkView,420);checkView();
