(function(){
 'use strict';
 const labels={fullName:'Полное имя',originalName:'Имя латиницей',birthDate:'Дата рождения',age:'Возраст',faculty:'Факультет / место работы',specialization:'Специализация / должность',biography:'Биография',personality:'Характер',motivation:'Мотивация и амбиции',extra:'Дополнительные факты',faceclaim:'Внешность'};
 const headerLabels={fullName:'Имя персонажа',faculty:'Факультет / место работы',faceclaim:'Внешность · имя прототипа'};
 const acceptance=name=>'Анкета принята. Персонаж «'+name+'» успешно зарегистрирован в системе АТЛАС. Добро пожаловать в Кастельмару!';
 const corrections='Анкета требует доработки. Пожалуйста, исправьте следующие пункты:\n\n1. \n2. \n3. ';
 const longKeys=['biography','personality','motivation','extra'];
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const infoLabels={fullName:'полное имя',originalName:'оригинальное имя',nicknames:'прозвища',age:'возраст',birthDate:'дата рождения',placeOfBirth:'место рождения',course:'курс',faculty:'направление',department:'кафедра / отделение',specialization:'специализация',team:'команда',position:'позиция / должность',level:'уровень вовлечённости',atlasNickname:'atlas',socialNickname:'соцсети',faceclaim:'внешность'};
 const dossierLabels={biography:'биография',personality:'характер',motivation:'мотивация и амбиции',extra:'доп факты'};
 function parseQuestionnaire(text){
   const content={},chunks={biography:[],personality:[],motivation:[],extra:[]};let active=null,pending=null;
   const clean=v=>v.trim().replace(/[;]+$/,'').trim();
   function assign(key,value){
     value=clean(value);if(!value)return;
     if(key==='names'){const names=value.split(/\s*\/{1,2}\s*/);content.fullName=names[0];if(names[1])content.originalName=names.slice(1).join(' / ')}
     else if(key==='birth'){const date=value.match(/\d{1,2}[./]\d{1,2}[./]\d{4}|\d{1,2}\s+[а-яё]+\s+\d{4}/i);if(date)content.birthDate=date[0];const rest=date?value.replace(date[0],''):value;const age=rest.match(/\d+\s*(?:лет|год(?:а)?)|(?:[,;]|\/\/)\s*(\d+)\s*$/i);if(age)content.age=age[1]||age[0]}
     else if(key==='occupation'){content.faculty=value;const course=value.match(/\d+\s*(?:[-–]?(?:го|й|ого))?\s*курс[ае]?/i);if(course)content.course=course[0];const faculty=value.match(/факультет[а]?\s+.+/i);if(faculty)content.faculty=faculty[0].replace(/^факультета/i,'факультет')}
     else if(key==='social'){const atlas=value.match(/(?:атлас|atlas)\s*[:—–-]\s*([^,;]+)/i),social=value.match(/(?:соц[.\s]*сети|инст(?:аграм)?(?:\s*\/\s*тикток)?|соцсет[ьи])\s*[:—–-]\s*(.+)/i);if(atlas)content.atlasNickname=clean(atlas[1]);if(social)content.socialNickname=clean(social[1]);if(!atlas&&!social)content.socialNickname=value}
     else content[key]=value;
   }
   const fields=[[/^(?:имя и фамилия персонажа|имя персонажа|полное имя)(?:\s*\[[^\]]*\])?$/i,'names'],[/^оригинальное имя$/i,'originalName'],[/^(?:производные от имени.*|прозвища)$/i,'nicknames'],[/^возраст и дата рождения$/i,'birth'],[/^возраст$/i,'age'],[/^дата рождения$/i,'birthDate'],[/^место рождения$/i,'placeOfBirth'],[/^(?:род деятельности.*|факультет\s*\/\s*статус в академии)$/i,'occupation'],[/^(?:направление|факультет)$/i,'faculty'],[/^курс$/i,'course'],[/^кафедра(?:\s*\/\s*отделение)?$/i,'department'],[/^специализация$/i,'specialization'],[/^команда(?:,.*)?$/i,'team'],[/^уровень вовлеч[её]нности.*$/i,'level'],[/^никнейм в локальном приложении.*$/i,'social'],[/^(?:атлас|atlas)$/i,'atlasNickname'],[/^соцсети$/i,'socialNickname'],[/^(?:прототип внешности|внешность)(?:\s*\[[^\]]*\])?$/i,'faceclaim']];
   for(const raw of String(text||'').replace(/\r/g,'').replace(/\u3164/g,' ').split('\n')){
     const line=raw.trim(),label=line.replace(/^[—–•]\s*/,'');
     if(/^раздел\s+(?:[ivx]+|\d+)[.\s:—–-]/i.test(label)){active=null;pending=null;continue}
     const section=label.match(/^(биография|характер|мотивация(?: и амбиции)?|дополнительные факты|доп[ .]*факты)(?:\s*:\s*(.*)|\s{2,}(.+)|\s*$)/i);
     if(section){active=/^биография$/i.test(section[1])?'biography':/^характер$/i.test(section[1])?'personality':/^мотивация/i.test(section[1])?'motivation':'extra';pending=null;if(section[2]||section[3])chunks[active].push(section[2]||section[3]);continue}
     if(active){chunks[active].push(raw);continue}
     if(!line)continue;
     const combined=label.match(/^(.+);\s*возраст и дата рождения:\s*(.+)$/i);if(combined){assign('nicknames',combined[1]);assign('birth',combined[2]);continue}
     if(pending){assign(pending,line);pending=null;continue}
     const colon=label.indexOf(':');if(colon<0)continue;
     const found=fields.find(([pattern])=>pattern.test(label.slice(0,colon).trim()));
     if(found){const value=label.slice(colon+1).trim();if(value)assign(found[1],value);else pending=found[1]}
   }
   for(const key of longKeys){const value=chunks[key].join('\n').trim().replace(/\n(?:[ \t]*\n){2,}/g,'\n\n');if(value)content[key]=value}
   return content;
 }
 function dossierMarkup(text){
   const content=parseQuestionnaire(text);
   const paragraphs=value=>value.split(/\n\s*\n/).filter(x=>x.trim()).map(p=>'<p>'+esc(p.trim()).replace(/\n/g,'<br>')+'</p>').join('');
   const info=Object.keys(infoLabels).filter(k=>content[k]&&k!=='level').map(k=>'<div class="atlas-profile-info-row"><strong>'+infoLabels[k]+'</strong><span>'+esc(content[k])+'</span></div>').join('');
   return (info?'<article class="atlas-profile-card atlas-q-published"><h3>основная информация</h3><div class="atlas-profile-info-list">'+info+'</div></article>':'')+'<div class="atlas-profile-section-stack">'+longKeys.filter(k=>content[k]).map(k=>'<article class="atlas-profile-card atlas-q-published"><h3>'+dossierLabels[k]+'</h3>'+paragraphs(content[k])+'</article>').join('')+'</div>'+(!content.biography?'<p class="atlas-q-mapping-note">Биография не найдена. Обозначь её строкой «биография:» в тексте анкеты.</p>':'');
 }
 const kinds={
   student_sport:['студент-спортсмен','estudiantes','student_sport'],
   student_academic:['студент','estudiantes','student_academic'],
   staff:['сотрудник академии','castelmara','adult'],
   trainer:['тренер','entrenadores','adult'],
   outside:['вне академии','fuera-castelmara','adult'],
   lyceum:['лицеист','estudiantes','lyceum']
 };
 function mergeProfile(base,content,documentText,portrait){
   const kind=kinds[content.kind],parsed=parseQuestionnaire(documentText);
   const corrected=content._correctedFields||{};
   const explicit=Object.fromEntries(Object.keys(corrected).map(k=>[k,content[k]]));
   content=kind?{...parsed,...content}:{...content,...parsed,...explicit};
   const c=JSON.parse(JSON.stringify(base));c.profile=c.profile||{};
   c.profile.overview=c.profile.overview||{};c.profile.overview.mainInfo=c.profile.overview.mainInfo||{};
   c.profile.dossier=c.profile.dossier||{};
   for(const key of [...Object.keys(infoLabels),...longKeys])if(typeof content[key]==='string'&&content[key].trim()){
     if(longKeys.includes(key))c.profile.dossier[key]={text:content[key]};
     else c.profile.overview.mainInfo[key]=content[key];
   }
   if(!kind&&corrected.fullName)Object.assign(c,{name:content.fullName,fullName:content.fullName,cardName:content.fullName});
   if(!kind&&corrected.originalName)Object.assign(c,{originalName:content.originalName,cardName:content.originalName||c.name});
   if(kind){
     Object.assign(c,{category:kind[1],type:kind[2],name:content.fullName,fullName:content.fullName,
       originalName:content.originalName||'',cardName:content.originalName||content.fullName,
       subtitle:[content.course,content.department||content.faculty].filter(Boolean).join(' / '),
       role:kind[0],status:'active'});
     if(portrait)Object.assign(c,{image:portrait,avatar:portrait,cardImage:portrait,banner:portrait});
   }
   return c;
 }
 if(typeof module!=='undefined'&&module.exports){module.exports={mergeProfile,esc,acceptance,headerLabels,dossierMarkup,parseQuestionnaire};return}
 const documentModule=new URL('./atlas-questionnaire-documents.mjs',document.currentScript.src).href;
 let reader=null,readerEpoch=0,editorState=null;
 function clearReader(){++readerEpoch;reader?.destroy();reader=null;editorState=null}
 function mayLeave(){if(dialog?.querySelector("form[data-dirty]"))return confirm("Выйти без сохранения исправлений?");const text=dialog?.querySelector('[data-q-editor]');return !text||!editorState||text.value===editorState.saved||confirm('Выйти без сохранения правок текста?')}
 const client=()=>window.ATLAS_SUPABASE,uid=()=>window.ATLAS_CURRENT_SESSION?.user?.id||'';
 const checked=async q=>{const r=await q;if(r.error)throw r.error;return r.data};
 const local=id=>[...(window.ATLAS_CHARACTERS||[]),...(window.ATLAS_CARD_ONLY||[]),...(window.ATLAS_CHARACTER_DIRECTORY||[])].find(c=>c.id===id);
 const title=id=>window.atlasCharacterDisplayName?.(id)||local(id)?.name||id;
 const base=new Map(),publications=new Map();
 const delegated=()=>viewer.role==='admin'&&["fcae4d67-9252-4c7a-9f5a-cd99f5a4a24a","08d0ec10-de59-4a09-892d-c63df468a832"].includes(viewer.id);
 const canReview=()=>viewer.role==='superadmin'||delegated();
 let viewer={id:'',role:'',characters:[]},epoch=0,dialog=null,busy=false,rows=[],mode='mine';
 function message(t){const n=dialog?.querySelector('[data-q-status]');if(n)n.textContent=t}
 function lock(on){busy=on;dialog?.querySelectorAll('button,input,textarea,select').forEach(x=>x.disabled=on);const text=dialog?.querySelector('[data-q-editor]');if(text&&!on&&!editorState?.ready)text.disabled=true}
 function close(){if(busy||!mayLeave())return;clearReader();dialog?.close();dialog?.remove();dialog=null}
 function shell(){close();dialog=document.createElement('dialog');dialog.className='atlas-q-dialog';
   dialog.innerHTML='<header><h2>Анкеты персонажей</h2><button type="button" data-q-close aria-label="Закрыть">×</button></header><div data-q-body></div><p data-q-status role="status"></p>';
   dialog.addEventListener('cancel',e=>{e.preventDefault();close()});(document.getElementById('atlas-app')||document.body).appendChild(dialog);dialog.showModal();return dialog;
 }
 async function loadViewer(){
   const user=uid(),v=++epoch;viewer={id:user,role:'',characters:[]};if(!user||!client())return;
   const [p,owns,schema]=await Promise.all([checked(client().from('profiles').select('role').eq('id',user).single()),checked(client().from('character_owners').select('character_id').eq('user_id',user)),client().from('atlas_questionnaire_submissions').select('new_character').limit(0)]);
   const chars=owns.length?await checked(client().from('atlas_character_catalog').select('id,name').in('id',owns.map(o=>o.character_id)).eq('active',true).order('name')):[];
   if(v!==epoch||user!==uid())return;viewer={id:user,role:p.role,characters:chars,registration:!schema.error};mount();
 }
 function mount(){
   document.querySelectorAll('[data-q-launch]').forEach(x=>x.remove());if(!uid()||viewer.id!==uid())return;
   const places=[document.querySelector('#atlas-page-mi-atlas > .atlas-page-shell'),document.querySelector('#atlasPlayerProfileRoot [data-player-tab-panel="characters"]')];
   for(const parent of places){if(!parent)continue;const b=document.createElement('button');b.type='button';b.className='atlas-q-launch';b.dataset.qLaunch='';b.textContent=canReview()?'Анкеты · мои заявки и проверка':'Мои анкеты';parent.prepend(b)}
   const root=document.getElementById('atlasCharacterProfileRoot'),id=root?.dataset.communityId;
   if(id&&viewer.characters.some(c=>c.id===id)){const b=document.createElement('button');b.type='button';b.className='atlas-personal-action';b.dataset.qLaunch=id;b.textContent='Подать анкету на проверку';root.querySelector('.atlas-personal-actions')?.appendChild(b)}
 }
 async function loadPublic(){
   if(!client())return;
   let all=[],offset=0,part;
   do{part=await checked(client().from('atlas_questionnaire_publications').select('*').range(offset,offset+499));all.push(...part);offset+=500}while(part.length===500);
   const chars=window.ATLAS_CHARACTERS=window.ATLAS_CHARACTERS||[];
   const paths=[...new Set(all.map(r=>r.content?.photoPath).filter(Boolean))],photos=new Map();
   for(let start=0;start<paths.length;start+=100){
     const result=await client().storage.from('atlas-questionnaires').createSignedUrls(paths.slice(start,start+100),604800);
     for(const item of result.data||[])if(item.signedUrl)photos.set(item.path,item.signedUrl);
   }
   for(const row of all){
     if(!base.has(row.character_id)){
       const original=local(row.character_id)||{id:row.character_id,name:row.character_id,category:'estudiantes',type:'student_sport'};
       base.set(row.character_id,JSON.parse(JSON.stringify({...original,cardImage:original.cardImage||original.image,avatar:original.avatar||original.image})));
     }
     const c=mergeProfile(base.get(row.character_id),row.content,row.document_text,photos.get(row.content.photoPath));publications.set(row.character_id,row);
     const i=chars.findIndex(x=>x.id===c.id);if(i<0)chars.push(c);else chars[i]=c;
   }
   window.atlasRenderCharacters?.();window.atlasRenderCardOnlyCharacters?.();if(all.some(r=>r.content.kind==='trainer'))window.atlasRenderEntrenadoresPage?.();
 }
 function hydrate(id){mount();const root=document.getElementById('atlasCharacterProfileRoot');if(root?.dataset.communityId!==id)return;
   root.querySelector('[data-q-public-file]')?.remove();const row=publications.get(id);if(!row?.file_path)return;
   const b=document.createElement('button');b.type='button';b.className='atlas-q-launch';b.dataset.qPublicFile=id;b.textContent='Открыть анкету';const panel=root.querySelector('[data-character-tab-panel="dossier"]');panel?.classList.add('atlas-q-approved-dossier');root.querySelector('[data-character-tab-panel="overview"]')?.classList.add('atlas-q-approved-overview');panel?.prepend(b);
 }
 const statuses={pending:'На проверке',approved:'Одобрено',rejected:'На доработке'};
 async function showList(){
   clearReader();dialog.classList.remove('is-review');
   const d=dialog,user=uid();message('Загружаем…');
   const approved=mode==='approved'&&canReview();
   let q=approved?client().from('atlas_questionnaire_publications').select('*').order('published_at',{ascending:false}):client().from('atlas_questionnaire_submissions').select('*').order('created_at',{ascending:false});if(mode==='mine')q=q.eq('actor_id',user);else if(!approved&&delegated())q=q.eq('status','pending').neq('actor_id',user);
   const result=[];for(let offset=0;;offset+=100){const part=await checked(q.range(offset,offset+99));result.push(...part);if(part.length<100)break}
   if(dialog!==d||uid()!==user)return;rows=result;
   d.querySelector('[data-q-body]').innerHTML='<nav><button type="button" data-q-mode="mine">Мои заявки</button>'+(canReview()?'<button type="button" data-q-mode="review">'+(delegated()?'На проверке':'Проверка и история')+'</button><button type="button" data-q-mode="approved">Одобренные</button>':'')+'</nav>'+
     (mode==='mine'?'<button type="button" data-q-new>＋ Подать анкету</button>':'')+
     (rows.length?rows.map(r=>approved?'<button type="button" class="atlas-q-row" data-q-correct="'+esc(r.submission_id)+'"><strong>'+esc(r.content.fullName||title(r.character_id))+'</strong><span>Изменить анкету и профиль</span></button>':'<button class="atlas-q-row" type="button" data-q-view="'+esc(r.id)+'"><strong>'+esc(r.content.fullName||title(r.character_id))+'</strong><span>'+statuses[r.status]+' · '+new Date(r.created_at).toLocaleDateString('ru')+'</span></button>').join(''):'<p>Заявок пока нет.</p>');message('');
 }
 function form(characterId,copy){
   const id=characterId??(viewer.registration?'new':viewer.characters[0]?.id);
   if(!id){message('Подача анкеты на нового персонажа пока недоступна.');return}
   const fresh=id==='new';
   if(fresh?!viewer.registration:!viewer.characters.some(c=>c.id===id)){message('Персонаж недоступен.');return}
   clearReader();dialog.classList.remove('is-review');
   const content=copy||publications.get(id)?.content||local(id)?.profile?.overview?.mainInfo||{};
   const options=(viewer.registration?[{id:'new',name:'новый персонаж'}]:[]).concat(viewer.characters);
   const kindSelect='<label>категория<select name="kind">'+Object.entries(kinds).map(([key,[label]])=>
     '<option value="'+key+'"'+(key===content.kind?' selected':'')+'>'+label+'</option>').join('')+'</select></label>';
   const header=Object.entries(fresh?{...infoLabels,...headerLabels}:headerLabels).map(([key,label])=>
     '<label>'+label+'<input name="'+key+'"'+(Object.hasOwn(headerLabels,key)?' required':'')+
     ' value="'+esc(content[key]||'')+'" autocomplete="off"></label>').join('');
   dialog.querySelector('[data-q-body]').innerHTML='<button type="button" data-q-back>← к заявкам</button><form data-q-form autocomplete="off">'+
     '<label>персонаж<select name="character">'+options.map(c=>'<option value="'+esc(c.id)+'"'+(c.id===id?' selected':'')+'>'+esc(c.name)+'</option>').join('')+'</select></label>'+
     (fresh?kindSelect+'<label>фото персонажа<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required></label>':'')+
     '<div class="atlas-q-fields">'+header+'</div><label>файл анкеты · PDF, DOCX, TXT<input name="file" type="file" required accept=".pdf,.docx,.txt"></label>'+
     (fresh?'<p>после одобрения персонаж появится в каталоге и в твоём профиле.</p>':'')+'<button type="submit">отправить на проверку</button></form>';
   message('');
   const formNode=dialog.querySelector('form');let changed=false;
   formNode.addEventListener('input',e=>{if(e.target.name!=='character')changed=true});
   formNode.elements.character.addEventListener('change',e=>{
     if(!changed||confirm('Сменить персонажа и сбросить введённые данные?'))form(e.target.value);
     else e.target.value=id;
   });
   dialog.querySelector('form').addEventListener('submit',submit);
 }
 function view(id){const r=rows.find(r=>r.id===id);if(!r)return;
   clearReader();const approvable=canReview()&&r.status==='pending'&&(!delegated()||r.actor_id!==uid()),editable=approvable&&!delegated();dialog.classList.add('is-review');
   editorState=editable?{id:r.id,revision:r.edit_revision||0,saved:r.edited_text??'',ready:r.edited_text!=null}:null;
   dialog.querySelector('[data-q-body]').innerHTML='<button type="button" data-q-back>← К заявкам</button><nav class="atlas-q-review-tabs" aria-label="Проверка анкеты"><button type="button" data-q-tab="text" aria-pressed="true">Текст анкеты</button><button type="button" data-q-tab="original" aria-pressed="false">Исходный файл</button><button type="button" data-q-tab="response" aria-pressed="false">Ответ администрации</button></nav><div class="atlas-q-review-grid"><section class="atlas-q-request"><h3>'+esc(r.content.fullName||title(r.character_id))+'</h3><p>'+statuses[r.status]+'</p>'+(r.new_character?'<div class="atlas-q-header-line"><small>новый персонаж</small>'+esc(kinds[r.content.kind]?.[0])+'</div><img data-q-photo class="atlas-q-portrait" alt="портрет персонажа" hidden>':'')+Object.entries(r.new_character?infoLabels:headerLabels).filter(([k])=>r.content[k]).map(([k,l])=>'<div class="atlas-q-header-line"><small>'+l+'</small><div>'+esc(r.content[k])+'</div></div>').join('')+
   (r.file_path?'<section class="atlas-q-original" data-q-pane="original" hidden><h4>Файл анкеты · '+esc(r.file_name||'оригинал')+'</h4><div data-q-document><p>Открываем документ…</p></div><button type="button" data-q-file="'+esc(id)+'">Открыть заново</button></section>':'<p>Файл не прикреплён.</p>')+
   (editable?'<section data-q-pane="text"><div class="atlas-q-editor-toolbar"><strong>Текст для публикации</strong><button type="button" data-q-preview>Предпросмотр</button></div><div data-q-preview-body hidden></div><label class="atlas-q-editor-label"><span class="atlas-q-editor-caption">Редактирование анкеты</span><textarea data-q-editor rows="16" '+(editorState.ready?'':'disabled')+'>'+esc(r.edited_text||'')+'</textarea></label><small>Правки сохраняются отдельно. Оригинальный файл остаётся в заявке.</small><button type="button" data-q-save-text="'+esc(id)+'">Сохранить правки</button></section>':r.edited_text!=null?'<section data-q-pane="text">'+dossierMarkup(r.edited_text)+'</section>':'<section data-q-pane="text"><p>Текст доступен во вкладке «Исходный файл».</p></section>')+'</section><aside class="atlas-q-response" data-q-pane="response" hidden>'+
   (approvable?'<h3>Ответ администрации</h3><div class="atlas-q-actions"><button type="button" data-q-template="approved" data-q-id="'+esc(id)+'">Шаблон принятия</button><button type="button" data-q-template="rejected">Список исправлений</button></div><label>Комментарий<textarea data-q-note rows="12" placeholder="Ответ игроку…"></textarea></label><div class="atlas-q-actions"><button type="button" data-q-decision="approved" data-q-id="'+esc(id)+'">Принять анкету</button><button type="button" data-q-decision="rejected" data-q-id="'+esc(id)+'">Вернуть на доработку</button></div>':r.review_note?'<div class="atlas-q-notice '+(r.status==='approved'?'is-approved':'')+'"><span>'+(r.status==='approved'?'АТЛАС · системное уведомление':'АТЛАС · администрация')+'</span><h3>'+(r.status==='approved'?'Персонаж зарегистрирован':'Нужны исправления')+'</h3><p class="atlas-q-text">'+esc(r.review_note)+'</p></div>':'<p>Ожидает проверки администрацией.</p>')+
   (r.actor_id===uid()&&r.status!=='pending'?'<button type="button" data-q-copy="'+esc(id)+'">Подать исправленную анкету</button>':'')+'</aside></div>';message('');
   if(delegated())dialog.querySelectorAll('[data-q-template="rejected"],[data-q-decision="rejected"]').forEach(el=>el.remove());
   const photo=dialog.querySelector('[data-q-photo]');
   if(photo&&r.content.photoPath)checked(client().storage.from('atlas-questionnaires').createSignedUrl(r.content.photoPath,3600))
     .then(({signedUrl})=>{photo.src=signedUrl;photo.hidden=false}).catch(()=>{if(photo.isConnected)message('Не удалось загрузить портрет.')});
   if(r.file_path)openAttached(r).catch(err=>message(err.message));else if(editable){editorState.ready=true;dialog.querySelector('[data-q-editor]').disabled=false}
 }
 async function openAttached(row){
   let host=dialog?.querySelector('[data-q-document]');if(!host)return;const fresh=host.cloneNode(false);host.replaceWith(fresh);host=fresh;const d=dialog,user=uid(),version=++readerEpoch;
   reader?.destroy();reader=null;host.innerHTML='<p>Открываем документ…</p>';
   try{const blob=await checked(client().storage.from('atlas-questionnaires').download(row.file_path));
     if(version!==readerEpoch||dialog!==d||uid()!==user)return;
     const module=await import(documentModule),opened=await module.openDocument(blob,row.file_name,host);
     if(version!==readerEpoch||dialog!==d||uid()!==user){opened.destroy();return}reader=opened;
     const text=dialog.querySelector('[data-q-editor]');if(text&&editorState&&!editorState.ready){text.value=row.edited_text??opened.text;editorState.saved=text.value;editorState.ready=true;text.disabled=false}
   }catch(err){if(version===readerEpoch&&dialog===d){host.textContent='Не удалось открыть файл: '+(err.message||'проверь соединение')+'. Можно повторить открытие.';}throw err}
 }
 async function portraitPath(f,photo){
       if(!['image/jpeg','image/png','image/webp'].includes(photo.type))throw Error('Выбери фото в формате JPEG, PNG или WebP.');
       const input=f.elements.photo;
       if(input.uploadedFile===photo)return input.uploadedPath;
       else {
         const bitmap=await createImageBitmap(photo);
         try{
           const scale=Math.min(1,1600/Math.max(bitmap.width,bitmap.height)),canvas=document.createElement('canvas');
           canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
           canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
           const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/webp',0.88));
           if(!blob)throw Error('Не удалось обработать фото.');
           const path=uid()+'/'+crypto.randomUUID()+(blob.type==='image/webp'?'.webp':'.png');
           await checked(client().storage.from('atlas-questionnaires').upload(path,blob,{contentType:blob.type,upsert:false}));
           input.uploadedFile=photo;input.uploadedPath=path;return path;
         }finally{bitmap.close()}
       }
 }
 function correct(row){
   if(!row||!canReview()||uid()!==viewer.id||busy)return;
   const user=uid(),d=dialog,c=row.content;
   clearReader();
   const original=row.document_text??'';
   const parsed=parseQuestionnaire(original);
   const fields=Object.entries(infoLabels).map(([key,label])=>'<label>'+label+'<input name="'+key+'" maxlength="2000" '+(key==='fullName'?'required':'')+' value="'+esc(c[key]??'')+'" placeholder="'+esc(parsed[key]||'')+'"></label>').join('');
   const extra=c.kind?'<label>Категория<select name="kind">'+Object.entries(kinds).map(([key,[label]])=>'<option value="'+key+'" '+(key===c.kind?'selected':'')+'>'+label+'</option>').join('')+'</select></label><label>Заменить портрет<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"></label>':'';
   d.querySelector('[data-q-body]').innerHTML='<button type="button" data-q-back>← Одобренные</button><h3>'+esc(c.fullName)+'</h3><form data-correct><details open><summary style="cursor:pointer">Профиль персонажа</summary>'+extra+fields+'</details><label>Текст одобренной анкеты<textarea data-q-editor rows="16" maxlength="160000">'+esc(original)+'</textarea></label><small>Правки появятся на сайте сразу. Исходный файл сохранится.</small><details><summary>Оригинальный файл</summary><div data-q-document></div></details><button type="submit">Сохранить исправления</button></form>';
   d.scrollTop=0;message('');
   const f=d.querySelector('[data-correct]'),area=f.querySelector('textarea');
   editorState={ready:true,saved:original};
   f.oninput=()=>f.dataset.dirty='1';
   if(row.file_path&&!original){
     area.disabled=true;editorState.ready=false;message('Загружаем текст из файла…');
     openAttached(row).then(()=>{if(d.contains(f))message('')}).catch(()=>{if(d.contains(f)){area.disabled=false;editorState.ready=true;message('Текст не извлечён. Можно ввести его вручную или изменить только профиль.')}});
   }else if(row.file_path){
     f.querySelector('[data-q-document]').parentNode.ontoggle=e=>{if(e.target.open&&!reader)openAttached(row).catch(err=>message(err.message))};
   }
   f.onsubmit=async e=>{
     e.preventDefault();
     if(busy||uid()!==user||!canReview())return;
     if(!editorState?.ready){message('Подожди загрузки текста.');return}
     const patch={};
     for(const k of [...Object.keys(infoLabels),'kind']){
       const el=f.elements.namedItem(k);
       if(el&&el.value.trim()!==String(c[k]??'').trim())patch[k]=el.value.trim();
     }
     const text=area.value!==editorState.saved?area.value:null;
     const photo=f.elements.photo?.files[0];
     if(text===null&&!photo&&!Object.keys(patch).length){message('Изменений нет.');return}
     if(text!==null&&!text.trim()){message('Текст анкеты не может быть пустым.');return}
     lock(true);message('Сохраняем…');
     try{
       if(photo)patch.photoPath=await portraitPath(f,photo);
       if(uid()!==user)return;
       await checked(client().rpc('atlas_correct_publication',{p_submission:row.submission_id,p_version:row.published_at,p_changes:patch,p_text:text}));
       if(uid()!==user||dialog!==d)return;
       delete f.dataset.dirty;clearReader();
       try{
         await loadPublic();
         if(document.getElementById('atlasCharacterProfileRoot')?.dataset.communityId===row.character_id)window.atlasOpenCharacter?.(row.character_id);
         await showList();message('Анкета и профиль обновлены.');
       }catch{message('Правки сохранены. Обнови страницу, чтобы увидеть их.')}
     }catch(err){if(dialog===d)message(err.message||'Не удалось сохранить изменения.')}
     finally{lock(false)}
   };
 }
 async function submit(e){e.preventDefault();if(busy)return;const f=e.target,user=uid();if(!user||viewer.id!==user)return;
   const id=f.elements.character.value,fresh=id==='new',content={};
   for(const key of Object.keys(fresh?infoLabels:headerLabels)){
     const value=f.elements[key].value.trim();if(value)content[key]=value;
   }
   const file=f.elements.file.files[0],photo=f.elements.photo?.files[0];
   if(!file||Object.keys(headerLabels).some(k=>!content[k])||(fresh&&!photo)){message('Заполни обязательные поля и прикрепи файлы.');return}
   const ext=file.name.split('.').pop().toLowerCase(),types={pdf:'application/pdf',docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',txt:'text/plain'};
   if(!Object.hasOwn(types,ext)){message('Выбери PDF, DOCX или TXT.');return}
   const bucket=client().storage.from('atlas-questionnaires');
   const draft=f.dataset.requestId||crypto.randomUUID();f.dataset.requestId=draft;
   // Reuse successful uploads when retrying after a network or validation error.
   async function upload(input,extension,mime,blob){
     if(input.uploadedFile===input.files[0])return input.uploadedPath;
     const path=user+'/'+crypto.randomUUID()+'.'+extension;
     await checked(bucket.upload(path,blob,{contentType:mime,upsert:false}));
     input.uploadedFile=input.files[0];input.uploadedPath=path;return path;
   }
   lock(true);message('Отправляем…');
   try{
     if(fresh){
       content.kind=f.elements.kind.value;
       content.photoPath=await portraitPath(f,photo);
     }
     const path=await upload(f.elements.file,ext,types[ext],file);
     if(uid()!==user)throw Error('Аккаунт изменился. Открой форму заново.');
     const payload={id:draft,character_id:fresh?null:id,actor_id:user,content,file_path:path,file_name:file.name};
     if(fresh)payload.new_character=true;
     const result=await client().from('atlas_questionnaire_submissions').insert(payload);
     if(result.error){
       if(result.error.code!=='23505')throw result.error;
       const saved=await checked(client().from('atlas_questionnaire_submissions').select('id').eq('id',draft).maybeSingle());
       if(!saved)throw result.error;
     }
     if(uid()!==user)return;await showList();message('Анкета отправлена на проверку.');
   }catch(err){message(err.code==='23505'?'Для этого персонажа уже есть анкета на проверке.':err.message||'Не удалось отправить анкету.')}
   finally{lock(false)}
 }
 document.addEventListener('click',async e=>{
   const b=e.target.closest('button');if(!b)return;const d=b.dataset;
   try{
     if('qLaunch' in d){if(!uid()||busy)return;const user=uid();await loadViewer();if(uid()!==user)return;shell();mode='mine';if(d.qLaunch)form(d.qLaunch);else await showList()}
     else if('qClose' in d)close();else if('qBack' in d){if(mayLeave())await showList()}
     else if(d.qMode){mode=canReview()&&['review','approved'].includes(d.qMode)?d.qMode:'mine';await showList()}
     else if(d.qCorrect&&mode==='approved')correct(rows.find(r=>r.submission_id===d.qCorrect));
     else if('qNew' in d)form();else if(d.qView)view(d.qView);
     else if(d.qTab){dialog.querySelectorAll('[data-q-pane]').forEach(p=>p.hidden=p.dataset.qPane!==d.qTab);dialog.querySelectorAll('[data-q-tab]').forEach(b=>b.setAttribute('aria-pressed',String(b===e.target.closest('button'))))}
     else if('qPreview' in d){const preview=dialog.querySelector('[data-q-preview-body]'),label=dialog.querySelector('.atlas-q-editor-label');preview.hidden=!preview.hidden;label.hidden=!preview.hidden;if(!preview.hidden)preview.innerHTML=dossierMarkup(dialog.querySelector('[data-q-editor]').value);b.textContent=preview.hidden?'Предпросмотр':'Редактировать'}
     else if(d.qCopy){const r=rows.find(r=>r.id===d.qCopy);if(r)form(r.character_id||'new',r.content)}
     else if(d.qFile){const r=rows.find(r=>r.id===d.qFile);if(r?.file_path)await openAttached(r)}
     else if(d.qPublicFile){const r=publications.get(d.qPublicFile);if(r?.file_path){shell();dialog.classList.add('is-review');dialog.querySelector('[data-q-body]').innerHTML='<h3>'+esc(r.content.fullName||title(r.character_id))+'</h3>'+(r.document_text!=null?'<div class="atlas-q-text">'+esc(r.document_text)+'</div><h4>Оригинальный файл</h4>':'')+'<div data-q-document></div>';await openAttached(r)}}
     else if(d.qTemplate){const note=dialog.querySelector('[data-q-note]');if(note.value&&!confirm('Заменить текущий комментарий шаблоном?'))return;const r=rows.find(r=>r.id===d.qId);note.value=d.qTemplate==='approved'?acceptance(r?.content.fullName||title(r?.character_id)):corrections;note.focus()}
     else if(d.qSaveText&&!busy){if(!editorState?.ready){message('Сначала дождись открытия текста анкеты.');return}const state=editorState,text=dialog.querySelector('[data-q-editor]').value,user=uid();lock(true);try{const revision=await checked(client().rpc('atlas_save_questionnaire_text',{p_id:state.id,p_text:text,p_revision:state.revision}));if(uid()!==user||editorState!==state)return;state.revision=revision;state.saved=text;const r=rows.find(r=>r.id===state.id);Object.assign(r,{edited_text:text,edit_revision:revision});message('Правки сохранены. Публикация — после принятия анкеты.')}finally{lock(false)}}
     else if(d.qDecision&&!busy){
       if(d.qDecision==='approved'&&!delegated()&&!editorState?.ready){message('Дождись открытия файла перед принятием анкеты.');return}let note=dialog.querySelector('[data-q-note]').value.trim();const user=uid(),r=rows.find(r=>r.id===d.qId);if(d.qDecision==='approved'&&!note)note=acceptance(r.content.fullName||title(r.character_id));if(d.qDecision==='rejected'&&note===corrections.trim()){message('Заполни пункты, которые нужно исправить.');return}if(d.qDecision==='rejected'&&!note){message('Укажи причину отклонения.');return}
       lock(true);try{await checked(client().rpc('atlas_decide_questionnaire',{p_id:d.qId,p_decision:d.qDecision,p_note:note,p_text:editorState?.ready?dialog.querySelector('[data-q-editor]').value:null,p_revision:editorState?.revision??r.edit_revision??0}));if(uid()!==user)return;await loadPublic();await showList();message(d.qDecision==='approved'?'Анкета опубликована.':'Заявка отклонена.');const current=document.getElementById('atlasCharacterProfileRoot')?.dataset.communityId;if(current&&document.getElementById('atlas-page-character-profile')?.classList.contains('active'))window.atlasOpenCharacter?.(current)}finally{lock(false)}
     }
   }catch(err){message(err.message||'Не удалось выполнить действие.')}
 });
 window.atlasMountQuestionnaires=mount;window.atlasHydrateQuestionnaire=hydrate;
 window.addEventListener('atlasPlayerAuthReady',()=>{busy=false;editorState=null;close();rows=[];++epoch;loadViewer().catch(()=>{});loadPublic().catch(()=>{})});
 window.addEventListener('atlasCharactersReady',()=>loadPublic().catch(()=>{}));
 loadViewer().catch(()=>{});loadPublic().catch(()=>{});
})();
