/* Aeroplanino dei desideri, 9 dicembre 2026. Modulo indipendente. */
import { firebaseConfig, UID_ADMIN } from './firebase-config.js';
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js';
import { getFirestore, doc, collection, getDocFromServer, getDocs, setDoc, updateDoc, serverTimestamp } from 'https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);
const $ = id => document.getElementById(id);
const cfgRef = doc(db, 'aeroplanino9', 'config');
const wishRef = uid => doc(db, 'aeroplanino9Desideri', uid);
const defaults = { attivo: false, titolo: 'L’aeroplanino dei desideri 💙', intro: 'Scrivi un desiderio per noi due e affidalo al cielo.', finale: 'Il tuo desiderio è arrivato fino a me 💙' };
const isAdmin = () => !!auth.currentUser && !auth.currentUser.isAnonymous && auth.currentUser.uid === UID_ADMIN;
const isRecipient = () => !!auth.currentUser && auth.currentUser.isAnonymous;
const el = (tag, cls, content) => {const e = document.createElement(tag);if(cls)e.className=cls;if(content!==undefined)e.textContent=content;return e};
const btn = (label, action, pale = false) => {const e=el('button',`bottone piccolo${pale?' chiaro':''}`,label);e.type='button';e.addEventListener('click',action);return e};
let config = {...defaults}, adminActive=false, currentView=0, busy=false, authReady=false;

// Inseriamo la sezione dopo le foto e il testo normali e prima dei pulsanti della casella.
const dayArea = el('section','a9-host');dayArea.id='a9Area';dayArea.hidden=true;
if($('carta') && $('cLink')) $('carta').insertBefore(dayArea,$('cLink'));
const adminBox = el('div','blocco a9-admin');adminBox.id='a9Admin';adminBox.hidden=true;
adminBox.innerHTML = `<h3>✈️ L’aeroplanino dei desideri • 9 dicembre</h3>
<p>Lei scrive un desiderio, piega il foglio e lo lancia nel cielo. Puoi leggerlo qui e risponderle. Le foto e il messaggio normali restano invariati.</p>
<label class="a9-check"><input type="checkbox" id="a9Attivo"> Attiva la sorpresa</label>
<label>Titolo<input class="campo" id="a9Titolo" maxlength="90"></label>
<label>Introduzione<textarea class="campo" id="a9Intro" maxlength="300" rows="2"></textarea></label>
<label>Messaggio dopo il lancio<textarea class="campo" id="a9Finale" maxlength="400" rows="2"></textarea></label>
<div class="a9-admin-actions"><button class="bottone piccolo" type="button" id="a9Salva">Salva impostazioni</button><button class="bottone piccolo chiaro" type="button" id="a9Preview">Prova aeroplanino (senza salvare)</button></div>
<p id="a9AdminStatus" class="a9-status" role="status"></p>
<div id="a9PreviewArea" hidden></div>
<div class="a9-responses"><h4>Desideri ricevuti</h4><button type="button" class="bottone piccolo chiaro" id="a9Ricarica">Aggiorna desideri</button><div id="a9Desideri"></div></div>`;
const adminCol = $('admin')?.querySelector('.colonna');
if(adminCol){const anchor=$('quizAdminPannello'); if(anchor)anchor.insertAdjacentElement('afterend',adminBox);else adminCol.append(adminBox)}
const adminStatus = text => {if($('a9AdminStatus')) $('a9AdminStatus').textContent=text};
const day9 = () => $('sorpresa')?.classList.contains('visibile') && /^9 dicembre 2026$/i.test($('cData')?.textContent?.trim()||'');
const adminOpen = () => $('admin')?.classList.contains('visibile');

function createPlaneScene(root, message, {preview=false, saved=false, reply=''}={}) {
  root.replaceChildren();
  const stage=el('div','a9-stage');
  stage.innerHTML = `<div class="a9-stars" aria-hidden="true"></div><div class="a9-moon" aria-hidden="true"></div><div class="a9-flight" aria-hidden="true"><div class="a9-trail"></div><div class="a9-paper-plane">➤</div></div><div class="a9-horizon" aria-hidden="true"></div>`;
  root.append(stage);
  const sheet=el('div','a9-sheet');
  const caption=el('p','a9-caption',saved?'Il tuo desiderio è già in viaggio 💙':preview?'ANTEPRIMA AMMINISTRATORE · nessun invio su Firebase':'Scrivi un desiderio per noi due');
  sheet.append(caption);
  if(saved){sheet.append(el('p','a9-saved-text',message));if(reply){sheet.append(el('h4','','Una risposta per te 💙'));sheet.append(el('p','a9-reply-text',reply))}else sheet.append(el('p','a9-hint','Quando riceverai una risposta, la troverai qui.'));root.append(sheet);return}
  const form=el('form','a9-form');
  const input=el('textarea','campo a9-textarea');input.rows=4;input.maxLength=700;input.placeholder='Mi piacerebbe che insieme…';input.required=true;
  const counter=el('span','a9-counter','0 / 700');input.addEventListener('input',()=>counter.textContent=`${input.value.length} / 700`);
  const submit=el('button','bottone','Piega e lancia il desiderio ✈️');submit.type='submit';
  form.append(input,counter,submit);sheet.append(form);root.append(sheet);
  const feedback=el('p','a9-status');root.append(feedback);
  let sending=false;
  form.addEventListener('submit',async e=>{
    e.preventDefault();if(sending)return;
    const text=input.value.trim();if(!text){feedback.textContent='Scrivi prima il tuo desiderio.';return}
    sending=true;submit.disabled=true;
    // Le fasi dell'animazione sono CSS e vengono avviate soltanto dopo il salvataggio.
    try{
      if(!preview){const uid=auth.currentUser?.uid;if(!isRecipient()||!uid)throw new Error('Accesso destinataria non disponibile.');
        await setDoc(wishRef(uid), {uid, testo:text, inviatoIl:serverTimestamp()});
      }
      feedback.textContent='Il foglio si piega e prende il volo…';
      sheet.classList.add('a9-folding');
      await new Promise(resolve=>setTimeout(resolve,950));
      stage.classList.add('a9-flying');
      await new Promise(resolve=>setTimeout(resolve,2450));
      sheet.classList.remove('a9-folding');
      sheet.replaceChildren(el('h4','','Desiderio lanciato! 💙'),el('p','',config.finale||defaults.finale));
      if(preview) sheet.append(btn('Riprova l’animazione',()=>createPlaneScene(root,'',{preview:true}),true));
    } catch(err){console.error('Aeroplanino 9:',err);feedback.textContent=err.code==='permission-denied'?'Non puoi inviare un altro desiderio oppure la casella è bloccata.':'Invio non riuscito: controlla la connessione.';sending=false;submit.disabled=false;sheet.classList.remove('a9-folding')}
  });
}

async function renderDay(){if(!day9() || !authReady){dayArea.hidden=true;return}
  const view=++currentView; dayArea.hidden=true;dayArea.replaceChildren();
  if(isAdmin()){dayArea.hidden=false;dayArea.append(el('p','a9-hint','L’aeroplanino si prova dal pannello amministratore, senza inviare desideri.'));return}
  if(!isRecipient())return;
  try{
    const snap=await getDocFromServer(cfgRef);
    if(view!==currentView||!day9())return;
    config=snap.exists()?{...defaults,...snap.data()}:defaults;
    if(!config.attivo)return;
    dayArea.hidden=false;dayArea.append(el('h3','',config.titolo),el('p','a9-intro',config.intro));
    const viewRoot=el('div','a9-view');dayArea.append(viewRoot);
    const existing=await getDocFromServer(wishRef(auth.currentUser.uid));
    if(view!==currentView||!day9())return;
    if(existing.exists()){const data=existing.data();createPlaneScene(viewRoot,data.testo,{saved:true,reply:data.risposta||''});}
    else createPlaneScene(viewRoot,'');
  }catch(err){console.warn('Aeroplanino 9:',err);if(view===currentView&&day9()){dayArea.hidden=false;dayArea.replaceChildren(el('p','a9-status','Impossibile caricare il desiderio. Verifica la connessione o le regole Firebase.'))}}
}

function setupAdmin(){
 if(adminBox.dataset.ready)return;adminBox.dataset.ready='true';
 $('a9Salva').addEventListener('click',async()=>{
  if(!isAdmin())return;const b=$('a9Salva');b.disabled=true;adminStatus('Salvataggio…');
  try{const data={attivo:$('a9Attivo').checked,titolo:$('a9Titolo').value.trim(),intro:$('a9Intro').value.trim(),finale:$('a9Finale').value.trim(),aggiornatoIl:serverTimestamp()};
   await setDoc(cfgRef,data);config={...defaults,...data};adminStatus('Impostazioni salvate su Firebase.');
  }catch(e){console.error(e);adminStatus('Salvataggio non riuscito. Controlla le regole Firebase.')}finally{b.disabled=false}
 });
 $('a9Preview').addEventListener('click',()=>{
   config={...defaults,attivo:$('a9Attivo').checked,titolo:$('a9Titolo').value.trim(),intro:$('a9Intro').value.trim(),finale:$('a9Finale').value.trim()};
   const root=$('a9PreviewArea');root.hidden=false;root.replaceChildren();root.append(el('h3','',config.titolo||defaults.titolo),el('p','a9-intro',config.intro||defaults.intro));
   const scene=el('div','a9-view');root.append(scene);createPlaneScene(scene,'',{preview:true});root.scrollIntoView({behavior:'smooth',block:'nearest'});
 });
 $('a9Ricarica').addEventListener('click',loadWishes);
}
async function loadWishes(){if(!isAdmin())return;const target=$('a9Desideri');target.replaceChildren(el('p','','Carico i desideri…'));
 try{const items=await getDocs(collection(db,'aeroplanino9Desideri'));target.replaceChildren();
  if(items.empty){target.append(el('p','','Nessun desiderio ricevuto.'));return}
  items.forEach(item=>{
    const d=item.data(),wrap=el('div','a9-message');wrap.append(el('p','a9-message-text',d.testo||''));
    const sent=d.inviatoIl?.toDate?.();if(sent)wrap.append(el('small','',`Ricevuto: ${sent.toLocaleString('it-IT')}`));
    const reply=el('textarea','campo');reply.rows=3;reply.maxLength=800;reply.placeholder='Scrivi una risposta per lei…';reply.value=d.risposta||'';
    const save=btn('Invia / aggiorna risposta',async()=>{save.disabled=true;try{await updateDoc(item.ref,{risposta:reply.value.trim(),rispostoIl:serverTimestamp()});adminStatus('Risposta salvata. Lei potrà leggerla riaprendo la casella 9.')}catch(e){console.error(e);adminStatus('Non riesco a salvare la risposta.')}finally{save.disabled=false}});
    wrap.append(reply,save);target.append(wrap);
  });
 }catch(err){console.error(err);target.replaceChildren(el('p','a9-status','Non riesco a leggere i desideri. Controlla le regole Firebase.'))}
}
async function loadAdmin(){if(!isAdmin())return;adminBox.hidden=false;setupAdmin();
 try{const snap=await getDocFromServer(cfgRef);config=snap.exists()?{...defaults,...snap.data()}:defaults;
  $('a9Attivo').checked=!!config.attivo;$('a9Titolo').value=config.titolo;$('a9Intro').value=config.intro;$('a9Finale').value=config.finale;
  adminStatus(snap.exists()?'Impostazioni caricate.':'Configura e salva l’aeroplanino.');await loadWishes();
 }catch(err){console.error(err);adminStatus('Impossibile caricare le impostazioni.');}
}
onAuthStateChanged(auth,()=>{authReady=true;if(adminOpen()&&isAdmin())loadAdmin();if(day9())renderDay()});
let previousAdmin=false,previousDay=false;
setInterval(()=>{
 const adminNow=adminOpen()&&isAdmin(),dayNow=day9();
 if(adminNow&&!previousAdmin)loadAdmin();
 if(dayNow&&!previousDay)renderDay();
 if(!dayNow&&previousDay){++currentView;dayArea.hidden=true}
 previousAdmin=adminNow;previousDay=dayNow;
},450);
