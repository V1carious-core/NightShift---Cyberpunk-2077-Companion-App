'use strict';
const C=window.CATALOG,J=window.JOURNAL,main=document.querySelector('#main'),dlg=document.querySelector('#detail');
const types={weapons:'Armas',clothing:'Prendas',cyberware:'Ciberware',quickhacks:'Hackeos rápidos',modifications:'Modificaciones',crafting:'Fabricación',shards:'Fragmentos',consumables:'Consumibles',vehicles:'Vehículos',progress:'Recursos'};
const pages=[['INICIO',[['home','Resumen'],['stats','Estadísticas'],['completed','Completados'],['map','Mapa de Night City']]],['DIARIO',[['missions','Misiones'],['gigs','Encargos'],['psycho','Ciberpsicópatas'],['ncpd','Escáner NCPD']]],['EQUIPAMIENTO',[['inventory','Inventario'],['arsenal','Arsenal'],['catalog','Catálogo de objetos'],['vehicles','Vehículos'],['wardrobe','Vestuario'],['recipes','Recetas']]],['COLECCIONES',[['tarot','Tarot'],['travel','Viaje rápido'],['ach','Logros']]]];
const labels=Object.fromEntries(pages.flatMap(x=>x[1]));
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const esc=s=>String(s??'').replace(/[&<>"']/g,v=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[v]));
const pct=(n,d)=>d?Math.min(100,Math.round(100*n/d)):0;
const fmt=v=>Number(v)>=0?new Intl.NumberFormat(prefs.lang==='en'?'en-US':'es-BO').format(v):'—';
const duration=v=>v>=0?Math.floor(v/3600)+' h '+Math.floor(v%3600/60)+' min':'—';
const safeStore=(k,d)=>{try{return JSON.parse(localStorage.getItem(k)||'null')??d}catch{return d}};
const put=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v))}catch{}};
let S={rows:[],live:0,level:-1,streetCred:-1,money:-1,tarot:-1,playTime:-1,profile:'',legacy:[],status:'Selecciona la carpeta de guardados'};
let rarityFilter='all';let page='home',query='',category='all',stateFilter='all',pageNum=0,selected=null,rowsShown=[],district='Todas',mapLayer='all',progressGroup='all';
const DEFAULT_PREFS={online:true,spoilers:false,technical:false,dlc:'auto',lang:'es',theme:'night',dim:true,rarity:true,history:true,autoUpdate:true};
let prefs={...DEFAULT_PREFS,...safeStore('NS6.preferences',{})},marks=new Set(),markKey='',model=null;
const itemList=Object.values(C.items),itemsByName=new Map();
for(const i of itemList)if(!itemsByName.has(norm(i.name)))itemsByName.set(norm(i.name),i);
const regionNames=['Watson','Westbrook','Distrito Cero','Heywood','Santo Domingo','Pacifica','Dogtown','Badlands'];
function getDistrict(text){let s=norm(text);for(const d of regionNames)if(s.includes(norm(d)))return d;let cs=[['wat','Watson'],['wbr','Westbrook'],['cct','Distrito Cero'],['hey','Heywood'],['std','Santo Domingo'],['pac','Pacifica'],['dog','Dogtown'],['bls','Badlands']];for(let [k,d] of cs)if(s.split(' ').includes(k))return d;return 'Sin identificar'}
function catOf(x){return types[x]||'Otros'}
function keyFor(s){return 'NS6.marks.'+(s.profile||'sin-partida')}
function send(cmd){if(window.chrome?.webview)window.chrome.webview.postMessage(cmd);else if(cmd==='refresh')render()}
function selectedDlc(){return prefs.dlc==='yes'||prefs.dlc==='auto'&&(!S.live||S.dlc)}
function possession(x){return x.bag>0&&x.stash>0?'both':x.bag>0?'bag':x.stash>0?'stash':''}
function markState(x){let loc=possession(x);if(loc)return loc;if(x.unlocked)return 'unlocked';if(x.styleUnlocked&&!x.historical)return 'style';if(x.other)return 'other';if(x.auto)return 'done';if(x.historical)return 'history';if(marks.has(x.key))return 'manual';return x.signal?'active':x.reference?'ref':'unknown'}
function done(x){return ['bag','stash','both','unlocked','style','done','history','manual'].includes(markState(x))}
const status={done:['Completado','ok'],manual:['Obtenido / confirmado','manual'],history:['Obtenido antes','history'],bag:['En mochila','ok'],stash:['En alijo','stash'],both:['Mochila y alijo','ok'],unlocked:['Desbloqueado','ok'],style:['Estilo desbloqueado','history'],other:['Contenedor ajeno / incierto','ref'],active:['Señal activa','active'],ref:['Referencia detectada','ref'],unknown:['Por confirmar','pending']};
function badge(x){let [t,c]=status[markState(x)];if(markState(x)==='manual'&&!isItem(x))t='Confirmado manualmente';return '<span class="tag '+c+'">'+t+'</span>'}
const tiers=['1','2','3','4','5'];
const tierNames={'1':'Nivel 1 · Común','2':'Nivel 2 · Poco común','3':'Nivel 3 · Raro','4':'Nivel 4 · Épico','5':'Nivel 5 · Legendario'};
function tierKey(x){return x.r?.id?'rarity:'+x.r.id+':'+(x.r.instance||'all'):x.id?'rarity:'+x.id+':all':''}
function chosenTier(x){let k=tierKey(x),t=k?[...marks].find(v=>v.startsWith(k+'='))?.split('=').pop():'';if(!t&&x.r?.id&&x.r.instance)t=[...marks].find(v=>v.startsWith('rarity:'+x.r.id+':all='))?.split('=').pop();return /^[1-5]$/.test(t||'')?t:''}
function rarityTier(x){return chosenTier(x)||String(x.tier||'').match(/^[1-5]/)?.[0]||''}
function tierClass(x){return prefs.rarity?(rarityTier(x)?' tier-'+rarityTier(x):x.iconic?' iconic-border':' tier-neutral'):''}
function current(x){return !!possession(x)}
function remember(s){if(!s.live||!s.profile||!prefs.history)return false;let changed=false;for(let r of s.rows){if((r.section!==4&&r.section!==5)||!r.id||r.quantity===0)continue;let k='seen:'+r.id;if(!marks.has(k)){marks.add(k);changed=true}}return changed}
function getSeen(id){return !!id&&marks.has('seen:'+id)}
function stateMatch(x,v){if(v==='all')return true;if(v==='done')return done(x);if(v==='unknown')return !done(x);if(v==='owned')return current(x);if(v==='absent')return !current(x);if(v==='history')return !current(x)&&['history','manual','style'].includes(markState(x));if(v==='bag')return x.bag>0;if(v==='stash')return x.stash>0;return markState(x)===v}
function cardDim(x){return prefs.dim&&['catalog','arsenal','vehicles','tarot'].includes(page)&&!done(x)&&S.live?' dimmed':''}
function isItem(x){return !!(x.itemType||x.type&&x.type in types||x.r&&[4,5,14,15,6].includes(x.r.section)||x.key?.startsWith('iconic:'))}
function showRarityEditor(x){let k=tierKey(x);if(!k||!isItem(x)||x.type==='vehicles')return '';let selected=rarityTier(x),manual=chosenTier(x);return '<div class="rarity-edit"><div><strong>Color de rareza</strong><div class="muted">'+(manual?'Color asignado manualmente.':selected?'Nivel de catálogo reconocido.':'Nivel variable o sin confirmar; puedes asignar un color manual.')+'</div></div><div class="swatches">'+tiers.map(t=>'<button class="swatch tier-'+t+(t===selected?' selected':'')+'" data-rarity="'+t+'" title="'+esc(tierNames[t])+'" aria-label="'+esc(tierNames[t])+'"></button>').join('')+'<button data-rarity="auto" class="outline">Auto</button></div></div>'}
function chooseRarity(x,t){let k=tierKey(x);if(!k)return;for(let v of marks)if(v.startsWith(k+'='))marks.delete(v);if(/^[1-5]$/.test(t))marks.add(k+'='+t);persist();render(false);showDetail(selected)}

function knownImg(x){return x?.local||x?.url?{local:x.local||'',url:x.url||''}:null}
function img(x,detail=false){let im=knownImg(x),src=im?.local||(prefs.online?im?.url:'');if(!src)return '<div class="unavailable">Sin imagen disponible</div>';
 return '<img loading="'+(detail?'eager':'lazy')+'" src="'+esc(src)+'" data-fallback="'+esc(prefs.online?im?.url:'')+'" alt="'+esc(x.name)+'" referrerpolicy="no-referrer">'}
function imgWrap(x,detail=false){return '<div class="picture '+(detail?'dialog-media':'')+'">'+(x.qty>1?'<span class="qty">×'+x.qty+'</span>':'')+img(x,detail)+'</div>'}
function normDesc(r){return String(r.detail||'').split('  /  ').map(a=>a.trim()).filter(Boolean).join(' · ')}
function legacyID(r){return r.mark?'legacy:'+r.mark:''}
function pictureFor(r){const exact=C.items[r.id],named=C.photos[r.name]||C.photos[r.title]||C.photos[exact?.name];return {...(exact||{}),...(named||{})}}
function rowName(r){const i=C.items[r.id];if(i)return i.name;if(r.name&&r.cat!=='Q')return r.name;if(/^ID |^Plano \d+|^Vehículo ·/.test(r.title)||r.title.includes('_'))return 'Objeto sin identificar';return r.title}
const psychoInfo={
 'Six Feet Under':'Investiga las muertes en Northside y encuentra al antiguo miembro de Maelstrom responsable. Envía las pruebas a Regina.',
 'Bloody Ritual':'Investiga las víctimas de un ritual de Maelstrom en Watson. Reúne las pruebas del incidente para Regina.',
 'Where the Bodies Hit the Floor':'Investiga los cuerpos de un callejón de Northside e identifica el origen del ataque.',
 'Demons of War':'Examina la escena del tiroteo en la zona del puente de Kabuki e informa a Regina.',
 'Lt. Mower':'Encuentra a la teniente Mower en Watson y averigua qué provocó el incidente mediante las pruebas de la zona.',
 'Ticket to the Major Leagues':'Investiga el incidente relacionado con un antiguo deportista en Watson y recupera sus registros.',
 'On Deaf Ears':'Busca al sospechoso de las muertes en el Distrito Cero e investiga las comunicaciones del lugar.',
 'Phantom of Night City':'Investiga los ataques atribuidos a un misterioso combatiente en el Distrito Cero.',
 'Letter of the Law':'Acude al taller de Heywood e investiga los documentos relacionados con el conflicto.',
 'Seaside Cafe':'Investiga el incidente en una cafetería de la costa de Heywood y encuentra las pruebas.',
 'Smoke on the Water':'Revisa la zona del muelle de Pacifica para averiguar qué ocurrió con las víctimas.',
 'Lex Talionis':'Investiga las muertes del garaje de Pacifica y las pruebas del sospechoso.',
 'Under the Bridge':'Investiga el incidente violento en Santo Domingo debajo de la infraestructura vial.',
 'Discount Doc':'Examina el incidente relativo a un matasanos y un implante militar en Santo Domingo.',
 'The Wasteland':'Investiga un convoy atacado en las Badlands y recupera las pruebas de los alrededores.',
 'House on a Hill':'Investiga el aislamiento y la violencia en una vivienda de las Badlands.',
 'Second Chances':'Investiga el incidente de las Badlands y recopila los registros sobre su origen.'
};
function makeModel(s){
 const rr=s.rows||[],hasDlc=selectedDlc(), sections=i=>rr.filter(r=>r.section===i), m={};
 let found=new Map(sections(1).map(x=>[norm(x.title),x]));
 m.missions=J.missions.filter(x=>hasDlc||!x.type.startsWith('DLC')).map(x=>{
  const r=found.get(norm(x.alias||x.name));return {...x,display:x.alias&&x.alias!==x.name?x.alias+' / '+x.name:x.name,category:x.type,key:'mission:'+norm(x.name),auto:r?.state===1&&!!x.alias,signal:r?.state===2,legacy:r?.mark||0,source:r?.state===1&&x.alias?'Cierre del arco reconocido':'Confirmación individual en el diario'};
 });
 // Include exact saved arcs without equating them to each individual quest.
 m.arcs=sections(1).filter(r=>r.cat==='Q'&&r.name&&!r.key.startsWith('sts_')).map(r=>{
  const identified=J.missions.some(x=>norm(x.alias||'')===norm(r.name));
  return {name:r.name,contact:r.tip,desc:identified?'Registro de historia vinculado a una misión identificada.':'Este registro representa un arco del diario. Sus misiones individuales pueden necesitar confirmación.',category:'Arco del guardado',key:'arc:'+r.key,legacy:r.mark,auto:r.state===1,signal:r.state===2,source:'Registro de arco; puede abarcar varias misiones',code:r.key};
 });
 m.gigs=sections(2).filter(r=>hasDlc||!r.key?.includes('Mr. Hands')||r.name?.includes('Two Wrongs')).map(r=>{
  let reg=getDistrict(r.key);if(r.key?.includes('Rogue'))reg=r.name.includes('Family Heirloom')?'Westbrook':r.name.includes('Hot Merchandise')?'Heywood':'Santo Domingo';
  if(r.key?.includes('Mr. Hands'))reg=r.name.includes('Two Wrongs')?'Pacifica':'Dogtown';
  return {name:r.name||r.title,contact:r.key?.split(' · ')[0]||'',district:reg,desc:J.gigs[r.name]||'Encargo del fixer. Consulta el diario para los objetivos concretos.',category:reg,legacy:r.mark,key:'gig:'+r.mark,auto:r.state===1,signal:r.state===2,source:r.state===1?'Cierre reconocido del guardado':'Por confirmar en el diario',code:r.tip};
 });
 m.psycho=sections(12).map(r=>({name:r.name||r.title,contact:'Regina Jones',district:r.key,category:r.key,desc:psychoInfo[r.name]||'Localiza al ciberpsicópata, neutralízalo, examina las pruebas y envía el informe a Regina.',legacy:r.mark,key:'psycho:'+r.mark,auto:r.state===1,signal:r.state===2,source:'Confirma el avistamiento en el diario'}));
 m.tarot=C.tarot.filter(x=>hasDlc||!x.dlc).map(x=>({...x,display:prefs.lang==='en'?x.nameEn||x.name:x.name,desc:prefs.lang==='en'?x.descEn||x.desc:x.desc,key:'tarot:'+x.legacy,category:x.district,auto:!x.dlc&&s.tarot===20,source:!x.dlc&&s.tarot===20?'Contador de los 20 murales':'Confirmación individual'}));
 m.ach=C.achievements.filter(x=>hasDlc||!x.dlc).map(x=>({...x,key:'ach:'+x.id,category:x.dlc?'Phantom Liberty':'Juego base',desc:prefs.spoilers&&x.hidden?'Descripción oculta. Desactiva Sin spoilers para verla.':prefs.lang==='en'?x.descEn||x.desc:x.desc,display:prefs.spoilers&&x.hidden?'Logro oculto':prefs.lang==='en'?x.nameEn||x.name:x.name,source:'Steam · marca según tu plataforma'}));
 // Merge inventory by actual ID (or row index when no ID; never combine unidentified variants).
 const locations=new Map(),inBag=sections(4),inStash=sections(5);
 for(let r of [...inBag,...inStash]){if(!r.id||r.quantity===0)continue;let p=locations.get(r.id)||{bag:0,stash:0};p[r.section===4?'bag':'stash']+=Math.max(1,r.quantity||1);locations.set(r.id,p)}
 const locFor=id=>locations.get(id)||{bag:0,stash:0};
 const makeInv=(section)=>{
  let set=new Map(),list=sections(section);for(let j=0;j<list.length;j++){
   const r=list[j];if(r.quantity===0&&[4,5,14].includes(section))continue;const i=C.items[r.id],id=r.id||'unmapped-'+j;let key='item:'+section+':'+id+(r.instance&&r.instance!=='00000002-0000'?':'+r.instance:'');
   let q=Math.max(1,r.quantity||1);if(set.has(key)){set.get(key).qty+=q;continue}
   const p=pictureFor(r);let name=rowName(r).replace(/^\d+\s*×\s*/,'').replace(/^Add Eurodollars$/,'Eurodollars');
   const x={...p,name,key,code:r.id||r.detail,qty:q,bag:section===4?q:0,stash:section===5?q:0,unlocked:[6,15].includes(section),other:section===14,category:catOf(i?.type),itemType:i?.type||'unknown',iconic:!!i?.iconic,desc:i?.info||'Registro encontrado en el guardado. El nombre exacto puede depender de la variante.',source:section===4?'Mochila':section===5?'Alijo':section===6?'Guardarropa':section===15?'Plano registrado':'Contenedor de origen incierto',r};
   x.owned=current(x);x.auto=x.owned||x.unlocked;set.set(key,x);
  }return [...set.values()].sort((a,b)=>(a.name==='Objeto sin identificar')-(b.name==='Objeto sin identificar')||Number(!!(b.local||b.url))-Number(!!(a.local||a.url))||a.name.localeCompare(b.name));
 };
 m.bag=makeInv(4);m.stash=makeInv(5);m.other=makeInv(14);m.wardrobe=makeInv(6);m.recipes=makeInv(15);
 const byName=new Map(),cars=new Map(),weaponIds=new Map();
 for(const i of itemList){
  if(i.dlc&&!hasDlc)continue;
  if(i.type==='vehicles'){let n=norm(i.name);if(!cars.has(n))cars.set(n,{...i,key:'vehicle:'+n,category:'Vehículo',desc:i.info||'Vehículo del catálogo. Comprueba que aparezca en tu menú de vehículos.'});continue}
  if(i.type==='weapons'&&i.iconic){let n=norm(i.name),p=byName.get(n);if(!p){p={...i,name:i.name,key:'iconic:'+n,category:'Arma icónica',bag:0,stash:0,historical:false,desc:i.info||'Arma icónica del catálogo.',source:'Catálogo de armas',ids:[]};byName.set(n,p)}if(!p.ids.includes(i.id))p.ids.push(i.id);weaponIds.set(i.id,p)}
 }
 // Legacy aliases add exact IDs only; no blind import of a positive summary state.
 for(const r of sections(3)){if(r.cat==='J'&&r.name!=='Malorian Arms 3516')continue;
  let n=norm(r.name||rowName(r)),p=weaponIds.get(r.id)||byName.get(n),im=pictureFor(r);
  if(!p&&n){p={...im,name:r.name||rowName(r),key:'iconic:'+n,category:'Arma icónica',iconic:true,bag:0,stash:0,historical:false,desc:r.tip||'Arma del catálogo.',source:'Catálogo de armas',ids:[]};byName.set(n,p)}
  if(p){if(r.id&&!p.ids.includes(r.id)){p.ids.push(r.id);weaponIds.set(r.id,p)}p.legacy=r.mark;p.tip=r.tip}
 }
 for(let p of byName.values()){
  for(let id of p.ids){let loc=locFor(id);p.bag+=loc.bag;p.stash+=loc.stash;if(getSeen(id))p.historical=true}
  p.owned=current(p);p.auto=p.owned;p.source=p.owned?'Posesión actual en el último guardado':p.historical?'Detectada en una partida anterior de esta campaña':'Catálogo de armas';
 }
 m.arsenal=[...byName.values()].sort((a,b)=>a.name.localeCompare(b.name));
 for(const r of sections(10)){if(!r.id)continue;const i=C.items[r.id];if(i){let row=cars.get(norm(i.name));if(row){row.reference=true;row.source='Referencia en guardado; confirma en el menú de llamada';}}}
 m.vehicles=[...cars.values()].sort((a,b)=>a.name.localeCompare(b.name));
 for(const r of sections(10).filter(r=>r.mark)){const i=itemsByName.get(norm(r.name));if(i){let x=cars.get(norm(i.name));if(x)x.legacy=r.mark;}}
 m.travel=sections(7).map((r,i)=>({name:travelName(r.detail),category:getDistrict(r.detail),district:getDistrict(r.detail),desc:'Destino detectado en el registro de viaje rápido. El nombre exacto no está confirmado.',key:'travel:'+r.detail,auto:true,code:r.detail,source:'Guardado'}));
 m.ncpd=sections(13).map((r,i)=>({name:'Actividad del NCPD en '+getDistrict(r.title),category:getDistrict(r.title),desc:'Registro de actividad finalizada leído del guardado. Consulta el marcador exacto en MapGenie.',key:'ncpd:'+r.detail,auto:r.state===1,code:r.title,source:'Guardado'}));
 const wardrobeIds=new Set(sections(6).map(r=>r.id).filter(Boolean));
 m.catalog=itemList.filter(x=>x.type!=='vehicles'&&(hasDlc||!x.dlc)).map(x=>{let l=locFor(x.id),owned=l.bag>0||l.stash>0;return {...x,...l,name:x.name.replace(/^\d+\s*×\s*/,'').replace(/^Add Eurodollars$/,'Eurodollars'),key:'catalog:'+x.id,category:catOf(x.type),code:x.code,desc:x.info||'Entrada del catálogo de objetos. Puede incluir variantes y registros internos.',auto:owned,owned,styleUnlocked:wardrobeIds.has(x.id),historical:getSeen(x.id),source:owned?'Posesión actual en el último guardado':'Catálogo de datos del juego'}});
 return m;
}
function travelName(s){let d=getDistrict(s),name=[['wat_lch','Little China'],['wat_kab','Kabuki'],['wat_nid','Northside'],['wat_ari','Arasaka Waterfront'],['wbr_hil','Charter Hill'],['wbr_jpn','Japantown'],['wbr_nok','North Oak'],['std_rcr','Rancho Coronado'],['std_arr','Arroyo'],['hey_gle','The Glen'],['hey_rey','Vista del Rey'],['hey_spr','Wellsprings'],['pac_cvi','Coastview'],['pac_wwd','West Wind Estate'],['cct_dtn','Downtown'],['cct_cpz','Plaza Corporativa']].find(([k])=>s.includes(k))?.[1]||d;return name+' · '+(s.includes('metro')?'Metro':s.includes('apart')?'Apartamento':'Terminal')}
function sync(data){if(data&&Array.isArray(data.historyIDs)){if(!S.live||data.profile!==S.profile)return;let added=0;for(let id of data.historyIDs){if(!/^[0-9a-f]{10}$/.test(id))continue;let k='seen:'+id;if(!marks.has(k)){marks.add(k);added++}}persist();model=makeModel(S);render(false);let note=document.getElementById('settingNote');if(note)note.textContent=tr(data.historyScanned+' guardados revisados · '+added+' objetos añadidos al historial.');return}if(!data||!Array.isArray(data.rows))return;
 S=data;let k=keyFor(S);if(k!==markKey){markKey=k;marks=new Set(safeStore(k,[]));try{if(data.markJSON){let a=JSON.parse(data.markJSON);if(Array.isArray(a))for(const x of a)if(typeof x==='string')marks.add(x)}}catch{}}
 if(remember(S))persist();model=makeModel(S);document.querySelector('#slot').textContent=S.live?S.slot:'Sin partida seleccionada';document.querySelector('#version').textContent=S.buildPatch||'2.51';document.querySelector('#liveLabel').textContent=S.pause?'Seguimiento pausado':S.live?'Guardado conectado':'Sin guardado';document.querySelector('#footerStatus').textContent=S.status+(S.live?' · actualización cada 3 s al guardar':'');document.querySelector('#pause').textContent=S.pause?'Reanudar':'Pausar';
 if(page==='map'&&document.querySelector('.map-frame')){renderMapSide();applyAppearance();localize(document.body)}else render(false);if(dlg.open&&selected){let fresh=Object.values(model).flat().find(v=>v.key===selected.key);if(fresh)showDetail(fresh);else dlg.close()}
}
function persist(){put(markKey,[...marks]);send('marks:'+JSON.stringify([...marks]))}
function saveMark(x){if(x.auto||x.historical||x.styleUnlocked)return;let k=x.key;marks.has(k)?marks.delete(k):marks.add(k);persist();render(false)}
function choose(p){page=p;rarityFilter='all';query='';category='all';stateFilter='all';pageNum=0;progressGroup='all';district='Todas';mapLayer='all';render();main.scrollTop=0;}
function applyAppearance(){let badge=document.getElementById('appVersion');if(badge)badge.textContent='Night Shift · v'+(window.NS_VERSION||'8.0.0');let lang=prefs.lang==='en'?'en':'es';document.documentElement.lang=lang;document.documentElement.dataset.theme=['night','samurai','afterlife','corpo','mono'].includes(prefs.theme)?prefs.theme:'night';for(let [id,txt] of Object.entries({settingsBtn:'Configuración',folder:'Elegir guardado',refresh:'Actualizar',pause:S.pause?'Reanudar':'Pausar',liveLabel:S.pause?'Seguimiento pausado':S.live?(S.status==='Partida sincronizada'?'Guardado conectado':'Lectura anterior'):'Sin guardado',slot:S.live?S.slot:'Sin partida seleccionada',footerStatus:(S.status||'El lector busca partidas locales.')+(S.live?' · actualización cada 3 s al guardar':'')})){let n=document.getElementById(id);if(n)n.textContent=tr(txt)}for(let n of document.querySelectorAll('[data-i18n]'))n.textContent=tr(n.dataset.i18n)}
function appearanceSettings(){return '<div class="panel"><h2>Interfaz y colección</h2><div class="settings-row"><div><strong>Idioma</strong><div class="muted">Interfaz en español o inglés. Los textos del catálogo pueden conservar su idioma original.</div></div><select id="lang">'+option('es','Español',prefs.lang)+option('en','English',prefs.lang)+'</select></div><div class="settings-row theme-settings"><div><strong>Tema</strong><div class="muted">La rareza conserva sus colores en todos los temas.</div></div><select id="theme">'+[['night','Night City'],['samurai','Samurai'],['afterlife','Afterlife'],['corpo','Corpo'],['mono','Monocromo']].map(([v,l])=>option(v,l,prefs.theme)).join('')+'</select></div><div class="theme-samples">'+[['night','Night City'],['samurai','Samurai'],['afterlife','Afterlife'],['corpo','Corpo'],['mono','Monocromo']].map(([v,l])=>'<button class="theme-preview '+(v===prefs.theme?' selected':'')+'" data-theme-choice="'+v+'"><i class="theme-dot '+v+'"></i>'+l+'</button>').join('')+'</div><div class="settings-row"><strong>Colorear tarjetas según rareza</strong><input id="rarity" type="checkbox" '+(prefs.rarity?'checked':'')+'></div><div class="settings-row"><strong>Oscurecer objetos por confirmar</strong><input id="dim" type="checkbox" '+(prefs.dim?'checked':'')+'></div><div class="settings-row"><div><strong>Registrar historial de objetos</strong><div class="muted">Recuerda los objetos detectados en mochila o alijo, aunque después dejen de estar presentes.</div></div><input id="history" type="checkbox" '+(prefs.history?'checked':'')+'></div><div class="rarity-legend">'+tiers.map(t=>'<span><i class="tier-'+t+'"></i>'+tierNames[t]+'</span>').join('')+'<span><i class="tier-neutral"></i>Sin confirmar</span></div></div>'}
function nav(){document.querySelector('#nav').innerHTML=pages.map(([g,items])=>'<div class="nav-group">'+g+'</div>'+items.map(([id,label])=>'<button class="nav-btn '+(page===id?'active':'')+'" data-page="'+id+'">'+label+'</button>').join('')).join('')}
function head(title,desc,extra=''){return '<div class="page-head"><div><h1>'+esc(title)+'</h1><p class="sub">'+esc(desc)+'</p></div>'+extra+'</div>'}
function metric(label,val,hint='',bar=null){return '<div class="metric"><div class="label">'+esc(label)+'</div><div class="value">'+esc(val)+'</div><div class="hint">'+esc(hint)+'</div>'+(bar===null?'':'<div class="bar"><b style="width:'+bar+'%"></b></div>')+'</div>'}
function statLine(k,v){return '<div class="stats-row"><span>'+esc(k)+'</span><strong>'+esc(v)+'</strong></div>'}
function counts(){
 const config=[['missions','Misiones'],['gigs','Encargos'],['arsenal','Armas icónicas'],['vehicles','Vehículos'],['tarot','Tarot'],['psycho','Ciberpsicópatas'],['ach','Logros']];
 return config.map(([id,name])=>{let a=model[id],n=a.filter(done).length,extra=0;if(id==='tarot'&&S.tarot>=0&&S.tarot<20){let base=a.filter(x=>!x.dlc&&done(x)).length;extra=Math.max(0,Math.min(20,S.tarot)-base);n+=extra}return {id,name,total:a.length,n,extra}})
}
function progressRows(){return counts().map(x=>'<div tabindex="0" role="button" class="progress-row" data-go="'+x.id+'"><span class="pname">'+x.name+'</span><span>'+x.n+' / '+x.total+'</span><div class="bar"><b style="width:'+pct(x.n,x.total)+'%"></b></div></div>').join('')}
function renderHome(){
 const all=counts(),n=all.reduce((a,b)=>a+b.n,0),d=all.reduce((a,b)=>a+b.total,0);
 let tracked=S.rows.find(r=>r.section===0&&r.title.startsWith('En seguimiento'));let subject=S.tracked&&(!S.tracked.includes('_')&&!/^\w{1,2}\d+$/.test(S.tracked))?S.tracked:'Objetivo sin identificar';
 main.innerHTML=head('Resumen de V','Panel general de progresión y colecciones del juego base y Phantom Liberty.')+
 '<div class="tiles">'+metric('Nivel',fmt(S.level),S.dlc?'Phantom Liberty':'Juego base',S.level>=0?pct(S.level,S.dlc?60:50):0)+metric('Reputación',fmt(S.streetCred),'Máximo 50',pct(Math.max(S.streetCred,0),50))+metric('Eurodólares',fmt(S.money),'Saldo de mochila')+metric('Tiempo jugado',duration(S.playTime),'Último guardado')+'</div>'+
 '<div class="split"><div class="panel"><h2>Progreso del catálogo · '+pct(n,d)+'%</h2><p class="sub">'+n+' de '+d+' objetivos confirmados. Contiene rutas alternativas y variantes.</p>'+progressRows()+'</div>'+
 '<div><div class="panel"><div class="section-label">OBJETIVO EN SEGUIMIENTO</div><h2>'+esc(subject)+'</h2><p class="muted">Según el último guardado. Consulta el diario para objetivos individuales.</p><button data-go="missions">Abrir diario</button></div><div class="panel"><h2>Exploración e inventario</h2>'+statLine('Mochila',fmt(S.own))+statLine('Alijo',fmt(S.stash))+statLine('Estilos de guardarropa',fmt(S.ward))+statLine('Recetas',fmt(S.recipes))+statLine('Destinos de viaje rápido',fmt(S.travel))+statLine('Murales del juego base',S.tarot>=0?S.tarot+' / 20':'—')+'</div></div></div>'+
 (!S.live?'<div class="note">Puedes consultar todos los catálogos sin cargar una partida. Para detectar tu progreso, selecciona la carpeta de guardados.</div>':'')
}
function renderStats(){
 const attrs=[['Constitución','strength'],['Reflejos','reflexes'],['Habilidad técnica','technicalAbility'],['Inteligencia','intelligence'],['Temple','cool']];
 const skills=S.rows.filter(r=>r.section===18).map(x=>x.detail.split('|')),points=S.rows.filter(r=>r.section===19).map(x=>x.detail.split('|'));
 let combat=S.rows.filter(x=>x.section===8).map(r=>{let m=r.title.match(/^\s*(\d+)\s+(.+)$/);return m?[translateCombat(m[2]),m[1]]:null}).filter(Boolean);
 const skillcards=skills.length?skills.filter(x=>!x[0].startsWith('Experiencia')).map(x=>metric(x[0],x[1],x[2]>=0?'XP actual de la habilidad: '+x[2]:'XP no registrada',pct(+x[1],60))).join(''):'<div class="empty">No se ha leído el sistema de habilidades.</div>';
 main.innerHTML=head('Estadísticas de V','Datos de personaje, desarrollo y combate extraídos del último guardado.', '<span class="tag ref">'+(S.live?'Datos del guardado':'Sin lectura')+'</span>')+
 '<div class="note">Sin modificaciones, la aplicación actualiza los datos cada vez que el juego guarda. Salud actual, RAM, armadura efectiva, DPS y otros modificadores instantáneos no se pueden verificar de forma continua desde este guardado.</div>'+
 '<div class="tiles">'+metric('Nivel',fmt(S.level),'Experiencia del personaje')+metric('Reputación',fmt(S.streetCred),'Reputación callejera')+metric('Eurodólares',fmt(S.money),'Saldo registrado')+metric('Tiempo jugado',duration(S.playTime),'Tiempo de partida')+'</div><h2>Atributos</h2><div class="stat-attrs">'+attrs.map(([l,k])=>metric(l,fmt(S[k]),'de 20',pct(Math.max(S[k]||0,0),20))).join('')+'</div><h2>Progresión de habilidades</h2><div class="tiles">'+skillcards+'</div><div class="split"><div class="panel"><h2>Desarrollo y XP</h2>'+skills.filter(x=>x[0].startsWith('Experiencia')).map(x=>statLine(x[0],x[2]>=0?x[2]+' XP':'—')).join('')+points.map(x=>statLine(x[0],x[1]+' usados · '+x[2]+' disponibles')).join('')+'</div><div class="panel"><h2>Información de personaje</h2>'+statLine('Origen',({Corporate:'Corporativo',Nomad:'Nómada',StreetKid:'Callejero'})[S.lifePath]||S.lifePath||'—')+statLine('Dificultad',({Story:'Fácil',Easy:'Fácil',Normal:'Normal',Hard:'Difícil',VeryHard:'Muy difícil'})[S.difficulty]||S.difficulty||'—')+statLine('Plataforma',S.platform||'—')+statLine('Versión',S.buildPatch||'—')+statLine('Expansión',S.dlc?'Phantom Liberty':'Juego base')+statLine('Tiempo de campaña',duration(S.playthroughTime))+'</div></div><div class="split"><div class="panel"><h2>Combate y acciones</h2>'+ (combat.length?combat.map(x=>statLine(...x)).join(''):'<p class="muted">Sin contadores leídos.</p>')+'</div><div class="panel"><h2>Exploración</h2>'+statLine('Registros finalizados reconocidos',fmt(S.finished))+statLine('Señales activas',fmt(S.active))+statLine('Viajes rápidos',fmt(S.travel))+statLine('Murales',fmt(S.tarot))+statLine('Objetos en mochila',fmt(S.own))+statLine('Objetos en alijo',fmt(S.stash))+statLine('Recetas',fmt(S.recipes))+'</div></div>';
}
function translateCombat(s){return ({npcMeleeLightAttackReceived:'Golpes ligeros recibidos',npcMeleeStrongAttackReceived:'Golpes fuertes recibidos',npcMeleeBlockedAttacks:'Ataques bloqueados',rangedProgress:'Progreso a distancia (contador)',meleeProgress:'Progreso cuerpo a cuerpo (contador)'})[s]||s}
function renderCompleted(){let countsList=counts(),n=countsList.reduce((a,b)=>a+b.n,0),d=countsList.reduce((a,b)=>a+b.total,0);
 let a=progressGroup==='all'?countsList.flatMap(x=>model[x.id].map(t=>({...t,group:x.name}))):model[progressGroup].map(t=>({...t,group:countsList.find(x=>x.id===progressGroup).name}));
 a=a.filter(x=>stateFilter==='unknown'?!done(x):stateFilter==='all'||done(x)); const groups=[['all','Todas las categorías'],...countsList.map(x=>[x.id,x.name])];
 main.innerHTML=head('Completados','Seguimiento por partida. El porcentaje mide el catálogo actual, con rutas alternativas y variantes.')+'<div class="tiles">'+metric('Progreso de catálogo',pct(n,d)+'%',n+' confirmados de '+d,pct(n,d))+metric('Confirmados',n,'Guardado + marcas manuales')+metric('Por confirmar',d-n,'Incluye contenido no verificable')+'</div><div class="panel"><h2>Progreso por categoría</h2>'+progressRows()+'</div><div class="note">Los logros y misiones que no se pueden identificar se confirman manualmente. El tarot también cuenta '+Math.max(S.tarot,0)+' murales registrados, aunque no estén identificados individualmente. NCPD y viaje rápido se muestran aparte porque el denominador de todo el mapa todavía no está validado.</div><div class="toolbar"><select id="progressGroup">'+groups.map(([v,l])=>option(v,l,progressGroup)).join('')+'</select><select id="stateFilter">'+option('all','Todos',stateFilter)+option('done','Completados',stateFilter)+option('unknown','Por confirmar',stateFilter)+'</select></div><div id="results"></div>';
 rowsShown=a;populate(a,false);
}
function option(v,l,sel){return '<option value="'+esc(v)+'"'+(v===sel?' selected':'')+'>'+esc(l)+'</option>'}
function renderListPage(){
 let list=[],title=labels[page],desc='',cats=[],grid=false;
 if(page==='missions'){list=category==='arcs'?model.arcs:model.missions;desc='Diario de misiones principales, secundarias y de la expansión. Identificación automática cuando el código del arco es concluyente.';cats=['Principal','Secundaria','DLC principal','DLC secundaria','arcs'];}
 else if(page==='gigs'){list=model.gigs;desc='Encargos por fixer y distrito. Selecciona una ficha para consultar su objetivo.';cats=regionNames}
 else if(page==='psycho'){list=model.psycho;desc='Avistamientos de ciberpsicópatas solicitados por Regina Jones.';cats=regionNames}
 else if(page==='ach'){list=model.ach;desc='Logros oficiales de Steam en español, con sus iconos y condiciones. Confirma los desbloqueados de tu plataforma: la lista no equivale a tu historial de Steam.';cats=['Juego base','Phantom Liberty']}
 else if(page==='inventory'){list=category==='stash'?model.stash:category==='other'?model.other:model.bag;desc='Mochila y alijo actuales, por separado. Las cantidades incluyen las unidades de cada pila cuando el guardado las registra.';cats=['bag','stash','other'];grid=true}
 else if(page==='catalog'){list=model.catalog;desc='Catálogo de objetos. El color de cada tarjeta indica su nivel reconocido; las tarjetas oscuras están por confirmar.';cats=Object.values(types).filter(t=>t!=='Vehículos');grid=true}
 else if(page==='arsenal'){list=model.arsenal;desc='Armas icónicas de Night City y Dogtown. La posesión actual se distingue del historial de colección.';grid=true}
 else if(page==='vehicles'){list=model.vehicles;desc='Vehículos y variantes del catálogo. Una referencia en el guardado no prueba propiedad; comprueba el menú de llamada.';grid=true}
 else if(page==='wardrobe'){list=model.wardrobe;desc='Estilos de ropa desbloqueados en el guardarropa, incluidos los que ya no posees.';grid=true}
 else if(page==='recipes'){list=model.recipes;desc='Planos encontrados en el libro de fabricación.';grid=true}
 else if(page==='tarot'){list=model.tarot;desc='Murales del juego base y Phantom Liberty. '+(S.tarot>=0?S.tarot+' de 20 detectados en el juego base. ':'')+'Confirma individualmente las cartas; el guardado solo ofrece un contador.';cats=['Watson','Westbrook','Distrito Cero','Heywood','Santo Domingo','Pacifica','Dogtown','Badlands'];grid=true}
 else if(page==='travel'){list=model.travel;desc='Terminales identificadas por barrio y tipo. Para nombres y ubicaciones exactos, consulta MapGenie.';cats=regionNames}
 else if(page==='ncpd'){list=model.ncpd;desc='Actividades finalizadas cuyo registro se ha reconocido. Consulta MapGenie para el catálogo geográfico.';cats=regionNames}
 let countsText=list.length+' registros';let categorySpecial=['bag','stash','other','arcs'].includes(category);
 if(category!=='all'&&!categorySpecial)list=list.filter(x=>x.category===category);
 if(query.trim()){let q=norm(query);list=list.filter(x=>norm([x.name,x.display,x.category,tr(x.category),x.contact,x.desc,x.tip,prefs.technical?x.code:''].filter(Boolean).join(' ')).includes(q))}
 if(stateFilter!=='all')list=list.filter(x=>stateMatch(x,stateFilter));
 if(rarityFilter!=='all'&&['catalog','arsenal','inventory','wardrobe','recipes'].includes(page))list=list.filter(x=>rarityFilter==='unknown'?!rarityTier(x):rarityTier(x)===rarityFilter);
 let c=page==='inventory'?[['bag','Mochila ('+model.bag.length+')'],['stash','Alijo ('+model.stash.length+')'],['other','Otros contenedores ('+model.other.length+')']]:[['all','Todas las categorías'],...cats.map(v=>[v,v==='arcs'?'Arcos del guardado':v])];
 if(page==='inventory'&&category==='all')category='bag';
 const filterable=['missions','gigs','psycho','ach','arsenal','vehicles','tarot','catalog'].includes(page);
 const gear=['catalog','arsenal','inventory','wardrobe','recipes'].includes(page),collection=['catalog','arsenal'].includes(page);
 const stateOptions=collection?[['all','Todos'],['owned','Posesión actual'],['bag','En mochila'],['stash','En alijo'],['history','Obtenidos antes'],['unknown','Por confirmar'],['absent','No presentes']]:[['all','Todos'],['done','Confirmados'],['unknown','Por confirmar'],['active','Señal activa']];
 const rarityOptions=[['all','Todos los niveles'],...tiers.map(t=>[t,tierNames[t]]),['unknown','Nivel sin confirmar']];
 main.innerHTML=head(title,desc,'<span class="chip">'+esc(countsText)+'</span>')+
 '<div class="toolbar"><input id="query" type="search" placeholder="Buscar por nombre, distrito, descripción…" value="'+esc(query)+'">'+(cats.length?'<select id="category">'+c.map(([v,l])=>option(v,l,category)).join('')+'</select>':'')+(filterable?'<select id="stateFilter">'+stateOptions.map(([v,l])=>option(v,l,stateFilter)).join('')+'</select>':'')+(gear?'<select id="rarityFilter">'+rarityOptions.map(([v,l])=>option(v,l,rarityFilter)).join('')+'</select>':'')+(page==='ach'?'<button class="toggle '+(prefs.spoilers?'on':'')+'" data-toggle="spoilers">Sin spoilers</button>':'')+'</div><div id="results"></div>';
 rowsShown=list;populate(list,grid);
}
function card(x,i){let t=rarityTier(x),label=t?tierNames[t]:x.iconic?'Icónica · nivel variable':'Nivel sin confirmar';return '<button class="card'+(isItem(x)?tierClass(x):'')+cardDim(x)+'" data-item="'+i+'"'+(isItem(x)?' title="'+esc(label)+'"':'')+'>'+imgWrap(x)+'<div class="cardtext"><strong>'+esc(x.display||x.name)+'</strong><div class="tiny">'+esc(x.category||x.source||'')+'</div>'+badge(x)+'</div></button>'}
function entry(x,i){return '<button class="entry" data-item="'+i+'">'+(page==='ach'||x.group==='Logros'?img(x):'')+'<div class="entrybody">'+(x.contact?'<span class="contact">'+esc(x.contact+(x.district?' · '+x.district:''))+'</span>':'')+'<strong>'+esc(x.display||x.name)+'</strong><span class="info">'+esc(x.group?x.group+' · ':'')+esc(x.desc||x.source||'')+'</span></div>'+badge(x)+'</button>'}
function populate(list,grid){let dest=document.querySelector('#results');const lim=grid?40:30;pageNum=Math.min(pageNum,Math.max(0,Math.ceil(list.length/lim)-1));let start=pageNum*lim;
 dest.innerHTML=list.length?'<div class="'+(grid?'grid '+(page==='tarot'?'tarot':''):'list')+'">'+list.slice(start,start+lim).map((x,i)=>grid?card(x,start+i):entry(x,start+i)).join('')+'</div>':'<div class="empty">No hay resultados en este filtro.</div>';
 dest.innerHTML+='<div class="paginator"><span>'+ (list.length?start+1:0)+'–'+Math.min(list.length,start+lim)+' de '+list.length+'</span><div><button data-pg="-1" '+(pageNum===0?'disabled':'')+'>Anterior</button><button data-pg="1" '+((pageNum+1)*lim>=list.length?'disabled':'')+'>Siguiente</button></div></div>';
}
function mapLists(){let t=[...model.gigs.map(x=>({...x,layer:'gigs'})),...model.tarot.map(x=>({...x,layer:'tarot'})),...model.psycho.map(x=>({...x,layer:'psycho'}))];return t.filter(x=>(district==='Todas'||x.district===district)&&(mapLayer==='all'||x.layer===mapLayer)&&(stateFilter==='done'?done(x):stateFilter==='all'||!done(x)))}
function renderMap(){main.innerHTML=head('Mapa de Night City','MapGenie integrado · usa sus marcadores y filtros; el panel de progreso se mantiene en Night Shift.')+
 '<div class="note">El mapa pertenece a MapGenie y requiere conexión a Internet. Las marcas de Night Shift se muestran a la derecha; no se sincronizan automáticamente con la cuenta de MapGenie. <a href="https://mapgenie.io/cyberpunk-2077/maps/night-city" target="_blank" rel="noopener noreferrer">Abrir mapa completo</a></div>'+
 '<div class="map-layout"><iframe title="Mapa interactivo de MapGenie" class="map-frame" src="https://mapgenie.io/cyberpunk-2077/maps/night-city?embed=light" referrerpolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox"></iframe><aside class="map-side" id="mapSide"></aside></div>';stateFilter=stateFilter==='all'?'unknown':stateFilter;renderMapSide()}
function renderMapSide(){let dest=document.querySelector('#mapSide');if(!dest)return;let list=mapLists();rowsShown=list;dest.innerHTML='<h2>Seguimiento local</h2><div class="toolbar"><select id="district">'+['Todas',...regionNames].map(x=>option(x,x,district)).join('')+'</select><select id="mapLayer">'+[['all','Todas las capas'],['gigs','Encargos'],['tarot','Tarot'],['psycho','Ciberpsicópatas']].map(([v,l])=>option(v,l,mapLayer)).join('')+'</select><select id="stateFilter">'+option('unknown','Por confirmar',stateFilter)+option('done','Completados',stateFilter)+option('all','Todos',stateFilter)+'</select></div><p class="muted">'+list.length+' elementos de esta selección</p>'+list.slice(0,100).map((x,i)=>entry(x,i)).join('');localize(dest)}
function updateSettings(){let ver=window.NS_VERSION||'8.0.0';return '<div class="panel"><h2>Actualizaciones de Night Shift</h2><div class="settings-row"><div><strong>Versión instalada</strong><div class="muted">Canal estable · GitHub</div></div><span class="chip">v'+esc(ver)+'</span></div><div class="settings-row"><div><strong>Buscar actualizaciones al iniciar</strong><div class="muted">Descarga únicamente los archivos que cambiaron. Conserva el progreso y las preferencias.</div></div><input id="autoUpdate" type="checkbox" '+(prefs.autoUpdate?'checked':'')+'></div><div class="dialog-actions"><button class="primary" data-action="update-check">Buscar actualizaciones</button><button data-action="update-rollback">Restaurar versión anterior</button></div><p class="muted">'+esc(window.NS_RELEASE_NOTE||'')+'</p></div>'}
function renderSettings(){main.innerHTML=head('Configuración','Preferencias y datos locales de Night Shift.')+updateSettings()+appearanceSettings()+'<div class="panel"><h2>Contenido y privacidad</h2><div class="settings-row"><div><strong>Imágenes en Internet</strong><div class="muted">Permite obtener las imágenes auténticas de fuentes públicas cuando no están guardadas en el paquete.</div></div><input id="online" type="checkbox" '+(prefs.online?'checked':'')+'></div><div class="settings-row"><strong>Ocultar spoilers de logros</strong><input id="spoilers" type="checkbox" '+(prefs.spoilers?'checked':'')+'></div><div class="settings-row"><strong>Mostrar identificadores técnicos</strong><input id="technical" type="checkbox" '+(prefs.technical?'checked':'')+'></div><div class="settings-row"><strong>Phantom Liberty</strong><select id="dlc">'+option('auto','Detectar automáticamente',prefs.dlc)+option('yes','Mostrar expansión',prefs.dlc)+option('no','Solo juego base',prefs.dlc)+'</select></div></div><div class="panel"><h2>Marcas de progreso</h2><p class="muted">Las marcas se guardan en este perfil local, separadas por campaña. Exporta una copia para trasladarlas a otra instalación. Las partidas de juego nunca se modifican.</p><div class="dialog-actions"><button data-action="history" '+(!S.live?'disabled':'')+'>Reconstruir historial</button><button data-action="export">Exportar marcas</button><button data-action="import">Importar marcas</button><button data-action="legacy" '+(!S.legacy?.length?'disabled':'')+'>Importar marcas de v3–v5</button></div><p class="muted">Reconstruir historial revisa hasta 30 guardados válidos de la misma campaña. No modifica la posesión actual.</p><p id="settingNote" class="accent" role="status"></p></div><div class="panel"><h2>Créditos</h2><p>Night Shift es una aplicación independiente. Las imágenes y nombres de Cyberpunk 2077 pertenecen a CD PROJEKT RED. El catálogo usa referencias de CET Armory, las imágenes de Steam, Cyberpunk Wiki y capturas de guías públicas. MapGenie es un servicio externo.</p></div>'}
function render(scroll=true){if(!model)model=makeModel(S);nav();let old=main.scrollTop;if(page==='home')renderHome();else if(page==='stats')renderStats();else if(page==='completed')renderCompleted();else if(page==='map'){if(document.querySelector('.map-frame'))renderMapSide();else renderMap()}else if(page==='settings')renderSettings();else renderListPage();applyAppearance();localize(document.body);if(!scroll)main.scrollTop=old}
function showDetail(x){selected=x;document.querySelector('#detailTitle').textContent=x.display||x.name;
 document.querySelector('#detailBody').innerHTML=(knownImg(x)&&!(page==='ach'&&prefs.spoilers&&x.hidden)?imgWrap(x,true):'')+'<div class="dialog-body">'+badge(x)+(isItem(x)&&x.key?.startsWith('catalog:')||x.key?.startsWith('iconic:')?'<div class="location-summary"><span>Mochila: '+fmt(x.bag||0)+'</span><span>Alijo: '+fmt(x.stash||0)+'</span></div>':'')+(x.contact?'<p><b>Contacto</b> · '+esc(x.contact)+'</p>':'')+(x.district?'<p><b>Distrito</b> · '+esc(x.district)+'</p>':'')+'<p>'+esc(x.desc||x.info||'Sin descripción específica confirmada.')+'</p>'+(x.tip&&!(prefs.spoilers&&x.hidden)?'<p><b>Información adicional</b> · '+esc(x.tip)+'</p>':'')+(x.source?'<p class="muted">'+esc(x.source)+'</p>':'')+(prefs.technical&&x.code?'<p class="source">'+esc(x.code)+'</p>':'')+(x.mapLocal?'<h3>Ubicación del mural</h3>'+imgWrap({name:'Ubicación del mural de '+x.name,local:x.mapLocal,url:x.mapUrl},true):'')+(x.url?'<p class="source"><a href="'+esc(x.url)+'" referrerpolicy="no-referrer" target="_blank" rel="noopener noreferrer">Fuente de imagen</a></p>':'')+showRarityEditor(x)+'</div><div class="dialog-actions">'+(!x.auto&&!x.owned&&!x.historical&&!x.styleUnlocked&&!x.other?'<button class="primary" data-action="mark">'+(marks.has(x.key)?'Quitar confirmación':(isItem(x)?'Marcar como obtenido':'Marcar como completado'))+'</button>':'')+'<button data-action="close">Cerrar ficha</button></div>';
 localize(dlg);if(!dlg.open)dlg.showModal();}
function applyLegacy(ids){let set=new Set(ids),count=0;for(let arr of [model.missions,model.arcs,model.gigs,model.psycho,model.ach,model.tarot,model.arsenal,model.vehicles])for(let x of arr)if(set.has(x.legacy)&&!marks.has(x.key)){marks.add(x.key);count++}persist();render(false);let note=document.querySelector('#settingNote');if(note)note.textContent=count+' marcas incorporadas al perfil.'}
document.addEventListener('click',e=>{
 let b=e.target.closest('button,[role="button"]');if(!b)return;
 if(b.dataset.themeChoice){prefs.theme=b.dataset.themeChoice;put('NS6.preferences',prefs);render(false);return}
 if(b.dataset.page){choose(b.dataset.page);return}
 if(b.dataset.go){choose(b.dataset.go);return}
 if(b.dataset.item!==undefined){let x=rowsShown[+b.dataset.item];if(x)showDetail(x);return}
 if(b.dataset.rarity){if(selected)chooseRarity(selected,b.dataset.rarity);return}
 if(b.dataset.pg){pageNum=Math.max(0,pageNum+Number(b.dataset.pg));render();main.scrollTop=0;return}
 if(b.dataset.toggle){prefs[b.dataset.toggle]=!prefs[b.dataset.toggle];put('NS6.preferences',prefs);model=makeModel(S);render();return}
 switch(b.dataset.action){
  case 'update-check':send('update:check:'+prefs.lang);break;
  case 'update-rollback':send('update:rollback:'+prefs.lang);break;
  case 'mark':if(selected){saveMark(selected);showDetail(selected)}break;
  case 'close':dlg.close();break;
  case 'history':{let el=document.querySelector('#settingNote');if(el)el.textContent=tr(window.chrome?.webview?'Revisando hasta 30 guardados de esta campaña…':'Disponible en la aplicación de escritorio.');send('history');break}
  case 'legacy':applyLegacy(S.legacy||[]);break;
  case 'import':document.querySelector('#fileInput').click();break;
  case 'export':{let blob=new Blob([JSON.stringify({nightShift:7,profile:S.profile,marks:[...marks]},null,2)],{type:'application/json'});let link=document.createElement('a');link.href=URL.createObjectURL(blob);link.download='NightShift-marcas.json';link.click();setTimeout(()=>URL.revokeObjectURL(link.href),5000);break}
 }
});
document.addEventListener('change',e=>{let t=e.target;
 if(['online','technical','spoilers','dlc','lang','theme','dim','rarity','history','autoUpdate'].includes(t.id)){prefs[t.id]=t.type==='checkbox'?t.checked:t.value;put('NS6.preferences',prefs);if(remember(S))persist();model=makeModel(S);render(false);return}
 if(t.id==='rarityFilter'){rarityFilter=t.value;pageNum=0;render(false)}else if(t.id==='category'){category=t.value;pageNum=0;render(false)}else if(t.id==='stateFilter'){stateFilter=t.value;pageNum=0;render(false)}else if(t.id==='progressGroup'){progressGroup=t.value;pageNum=0;render(false)}else if(t.id==='district'){district=t.value;renderMapSide()}else if(t.id==='mapLayer'){mapLayer=t.value;renderMapSide()}
});
document.addEventListener('input',e=>{if(e.target.id==='query'){let pos=e.target.selectionStart;query=e.target.value;pageNum=0;render(false);let v=document.querySelector('#query');v.focus();try{v.setSelectionRange(pos,pos)}catch{}}});
document.addEventListener('error',e=>{let im=e.target;if(im.tagName!=='IMG')return;let next=im.dataset.fallback;if(next&&im.src!==next&&prefs.online){im.dataset.fallback='';im.src=next;return}let el=document.createElement('div');el.className='unavailable';el.textContent=tr('Imagen no disponible');im.replaceWith(el)},true);
document.querySelector('#closeDetail').onclick=()=>dlg.close();document.querySelector('#folder').onclick=()=>send('folder');document.querySelector('#refresh').onclick=()=>send('refresh');document.querySelector('#pause').onclick=()=>send('pause');document.querySelector('#settingsBtn').onclick=()=>choose('settings');
document.querySelector('#fileInput').onchange=async e=>{try{let file=e.target.files[0];if(!file||file.size>2000000)return;let d=JSON.parse(await file.text());if(!Array.isArray(d.marks))throw Error();if(d.nightShift===6||d.nightShift===7){for(let m of d.marks)if(typeof m==='string'&&m.length<250)marks.add(m);persist();render(false)}else applyLegacy(d.marks.map(s=>Number(String(s).replace('ns3-',''))).filter(Number.isFinite));document.querySelector('#settingNote').textContent='Marcas importadas.'}catch{document.querySelector('#settingNote').textContent='Formato de marcas no reconocido.'}e.target.value=''};
if(window.chrome?.webview){window.chrome.webview.addEventListener('message',e=>sync(e.data));send('ready');if(prefs.autoUpdate)send('update:auto:'+prefs.lang)}
model=makeModel(S);markKey=keyFor(S);marks=new Set(safeStore(markKey,[]));render();
window.NightShift={sync,choose,model:()=>model,counts,preferences:()=>({...prefs}),state:markState};
