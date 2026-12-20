(function(){
  'use strict';
  const E=window.AtlasGamesEngine,uid=()=>window.ATLAS_CURRENT_SESSION?.user?.id,client=()=>window.ATLAS_SUPABASE;
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  let game='tetris',mode='ai',timer,poll,paused=true,over=false,snake,piece,well,points=0,cleared=0,tiles,moves=0,board=Array(9).fill(''),matches=[],players=[],selected='',busy=false,epoch=0,readVersion=0,networkMessage='',loadedFor=null;
  let frame=0,lastFrame=0,previousBody=null,snakeMovedAt=0,visualPiece=null,gesture=null;
  const motionPreference=window.matchMedia('(prefers-reduced-motion: reduce)');
  const reduced=()=>motionPreference.matches;
  const speed=()=>game==='snake'?Math.max(65,160-snake.score*4):Math.max(90,650-Math.floor(cleared/5)*60);
  const active=()=>!!document.querySelector('#atlas-page-games.active');
  const root=()=>document.getElementById('atlasGamesRoot');
  const current=()=>matches.find(m=>m.id===selected);
  function stop(){clearTimeout(timer);cancelAnimationFrame(frame);frame=0;timer=null;paused=true;gesture=null;}
  function status(text){const el=root()?.querySelector('.games-status');if(el)el.textContent=text;}
  function button(action,text,extra=''){return '<button type="button" data-game-action="'+action+'" '+extra+'>'+text+'</button>';}
  function tabs(){return '<nav class="games-tabs" aria-label="игры">'+[['tetris','тетрис'],['snake','змейка'],['puzzle','пятнашки'],['ttt','крестики-нолики'],['chess','шахматы'],['match3','три в ряд'],['word','слово дня']].map(([id,label])=>button('switch',label,'data-game="'+id+'" aria-pressed="'+(game===id)+'"')).join('')+'</nav>';}
  // Keep the modal as the fallback for iPhones and embedded browsers.
  function screenToolbar(screen){
    const toolbar=screen.querySelector('.games-toolbar');
    const icons={
      start:'M4 5v6h6 M4 11a8 8 0 1 1 2 7',
      pause:paused?'M6 3l14 9-14 9z':'M8 5v14M16 5v14',
      pad:'M8 6h8q4 0 5 6l1 5q0 5-6-1H8q-6 6-6 1l1-5q1-6 5-6z M6 11h4m-2-2v4m7-1h.1m2-2h.1',
      screen:'M5 5l14 14M19 5L5 19'
    };
    toolbar.querySelector('[data-game-action="screen"]').insertAdjacentHTML('beforebegin',
      button('pad','Кнопки управления','aria-pressed="'+(!screen.classList.contains('swipe-only'))+'"'));
    for(const item of toolbar.children){
      const action=item.dataset.gameAction;
      const label=action==='screen'?'Свернуть':item.textContent;
      item.setAttribute('aria-label',label);
      item.title=label;
      item.innerHTML='<svg aria-hidden="true" width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="'+icons[action]+'"/></svg>';
    }
  }
  function toggleScreen(){
    const dialog=root().querySelector('.games-screen');
    const html=document.documentElement;
    if(dialog){
      dialog.close();
      html.classList.remove('atlas-playing');
      if(dialog.dataset.native && document.fullscreenElement===html)document.exitFullscreen().catch(()=>{});
      dialog.remove();
      render();
      root().querySelector('[data-game-action="screen"]')?.focus({preventScroll:true});
      return;
    }
    const stage=root().querySelector('.games-stage');
    const screen=document.createElement('dialog');
    screen.className='games-screen';
    screen.setAttribute('aria-label',game==='snake'?'Змейка':'Тетрис');
    screen.addEventListener('cancel',e=>{e.preventDefault();toggleScreen();});
    stage.replaceWith(screen);
    screen.append(stage);
    screenToolbar(screen);
    html.classList.add('atlas-playing');
    // Focus the score on entry, leaving the buttons' focus rings for keyboard navigation.
    const score=screen.querySelector('.games-status');
    score.tabIndex=-1;
    score.autofocus=true;
    screen.showModal();
    // A dialog itself cannot be passed to requestFullscreen.
    if(document.fullscreenEnabled&&!document.fullscreenElement&&html.requestFullscreen){
      html.requestFullscreen({navigationUI:'hide'}).then(()=>{
        if(screen.open)screen.dataset.native='true';
        else if(document.fullscreenElement===html)return document.exitFullscreen();
      }).catch(()=>{}); // Permission denied: the viewport-sized dialog stays open.
    }
  }
  document.addEventListener('fullscreenchange',()=>{
    if(!document.fullscreenElement&&root()?.querySelector('.games-screen[data-native]'))toggleScreen();
  });
  function render(){
    if(!root())return;
    window.AtlasDailyGames?.leave();window.AtlasWordGame?.leave();
    if(game==='word'){window.AtlasChessUI?.leave();root().innerHTML=tabs()+'<section class="games-stage"><div id="atlasWordGamesRoot" inputmode="none"></div></section>';window.AtlasWordGame?.mount(document.getElementById('atlasWordGamesRoot'));return;}
    if(game==='match3'){window.AtlasChessUI?.leave();root().innerHTML=tabs()+'<section class="games-stage"><div id="atlasDailyGamesRoot"></div></section>';window.AtlasDailyGames?.mount(document.getElementById('atlasDailyGamesRoot'),game);return;}
    const oldMarks=Array.from(root().querySelectorAll('[data-cell]'),cell=>cell.dataset.mark);
    if(game==='chess'){root().innerHTML=tabs()+'<section class="games-stage"><div id="atlasChessRoot"></div></section>';window.AtlasChessUI?.mount(document.getElementById('atlasChessRoot'));return;}
    window.AtlasChessUI?.leave();
    let html='';
    if(game==='tetris'||game==='snake')html='<div class="games-toolbar">'+button('start','новая игра')+button('pause',paused?'продолжить':'пауза')+button('screen',root().querySelector('.games-screen')?'Свернуть':'На весь экран')+'</div><p class="games-status" role="status"></p><div class="games-field"><canvas tabindex="0" aria-label="'+(game==='tetris'?'Поле тетриса':'Поле змейки')+'" width="'+(game==='tetris'?240:360)+'" height="'+(game==='tetris'?480:360)+'"></canvas></div><div class="games-pad">'+[['up',game==='tetris'?'↻':'↑'],['left','←'],['down','↓'],['right','→'],...(game==='tetris'?[['drop','опустить']]:[])].map(([a,l])=>button(a,l,'aria-label="'+({left:'влево',right:'вправо',up:game==='tetris'?'повернуть':'вверх',down:'вниз',drop:'опустить фигуру'}[a])+'"')).join('')+'</div><p class="games-hint"><span class="games-desktop-tip">'+(game==='tetris'?'← → / A D — движение, ↑ / W — поворот, ↓ / S — быстрее, пробел — сброс.':'Стрелки или WASD — движение. Не врезайся в стены и хвост.')+'</span><span class="games-touch-tip">'+(game==='tetris'?'Веди пальцем влево, вправо или вниз. Коснись поля для поворота.':'Веди пальцем по полю, меняя направление без отрыва пальца.')+'</span> При уходе со страницы игра ставится на паузу.</p>';
    if(game==='puzzle')html='<div class="games-toolbar">'+button('start','перемешать')+'</div><p class="games-status" role="status"></p><div class="games-board puzzle">'+Array.from({length:15},(_,i)=>i+1).map(v=>'<button type="button" data-tile-value="'+v+'" style="transform:translate('+((tiles.indexOf(v)%4)*100)+'%,'+(Math.floor(tiles.indexOf(v)/4)*100)+'%)"><span>'+v+'</span></button>').join('')+'</div><p class="games-hint">Собери числа от 1 до 15. Нажимай на плитку рядом с пустой клеткой.</p>';
    if(game==='ttt')html='<div class="games-toolbar">'+button('ai','против компьютера','aria-pressed="'+(mode==='ai')+'"')+button('online','с игроком','aria-pressed="'+(mode==='online')+'"')+'</div>'+tttHtml();
    const stage='<section class="games-stage games-stage--'+game+'">'+html+'</section>';
    const screen=root().querySelector('.games-screen');
    if(screen&&['tetris','snake'].includes(game)){screen.innerHTML=stage;screenToolbar(screen);}
    else root().innerHTML=tabs()+stage;
    root().querySelectorAll('[data-cell]').forEach((cell,i)=>{if(cell.dataset.mark&&cell.dataset.mark!==oldMarks[i])cell.querySelector('.games-mark')?.classList.add('is-new');});
    if(game==='snake'||game==='tetris')draw();
    if(game==='puzzle')status(E.solved(tiles)?'Собрано! Ходов: '+moves:'Ходов: '+moves);
  }
  function playerName(id){const p=players.find(p=>p.id===id);return p?'@'+p.nickname:'игрок';}
  function tttHtml(){
    let b=board,text='',controls='';
    if(mode==='ai'){const result=E.outcome(b);text=result?(result==='draw'?'Ничья!':result==='X'?'Ты победила / победил!':'Компьютер победил.'):'Твой ход — X';controls='<div class="games-toolbar">'+button('start','новая партия')+'</div>';}
    else{
      if(!uid())return '<p>Войди в аккаунт ATLAS, чтобы пригласить другого игрока.</p>'+button('login','войти');
      controls='<div class="games-toolbar"><select aria-label="соперник" id="atlasGameOpponent"><option value="">выбери игрока</option>'+players.filter(p=>p.id!==uid()).map(p=>'<option value="'+esc(p.id)+'">@'+esc(p.nickname)+'</option>').join('')+'</select>'+button('invite','пригласить',busy?'disabled':'')+button('refresh','обновить')+'</div><div class="games-matches">'+matches.map(m=>button('match',esc(playerName(m.x_user===uid()?m.o_user:m.x_user))+' · '+({invited:'приглашение',active:'игра',finished:'завершено',declined:'отменено'}[m.status]),'data-match="'+esc(m.id)+'" aria-pressed="'+(selected===m.id)+'"')).join('')+'</div>';
      const m=current();
      if(!m)return controls+'<p>Пригласи игрока или выбери партию. Приглашения появятся здесь у обоих участников.</p><p role="alert">'+esc(networkMessage)+'</p>';
      b=m.board;const mark=m.x_user===uid()?'X':'O';
      text='Ты — '+mark+'. '+(m.status==='invited'?'Ожидаем принятия приглашения.':m.status==='declined'?'Приглашение отменено.':m.status==='finished'?(m.result==='draw'?'Ничья!':m.result===mark?'Ты победила / победил!':'Победил соперник.'):(m.turn===mark?'Твой ход.':'Ход соперника.'));
      if(m.status==='invited')controls+=(m.o_user===uid()?button('accept','принять',busy?'disabled':''):'')+button('decline','отменить приглашение',busy?'disabled':'');
      if(m.status==='active')controls+=button('resign','сдаться',busy?'disabled':'');
    }
    const m=current(),play=mode==='ai'?!E.outcome(b):m?.status==='active'&&m.turn===(m.x_user===uid()?'X':'O')&&!busy;
    return controls+'<p class="games-status" role="status">'+esc(text)+'</p><div class="games-board">'+b.map((v,i)=>'<button type="button" data-cell="'+i+'" aria-label="клетка '+(i+1)+(v?', '+v:'')+'" '+(!play||v?'disabled':'')+' data-mark="'+esc(v)+'">'+(v?'<span class="games-mark">'+esc(v)+'</span>':'')+'</button>').join('')+'</div><p role="alert">'+esc(networkMessage)+'</p>';
  }
  function spawn(){gesture=null;const n=Math.floor(Math.random()*E.shapes.length);piece={x:3,y:0,shape:E.shapes[n].map(r=>r.slice()),color:n+1};visualPiece={x:piece.x,y:piece.y};if(!E.fits(well,piece)){over=true;stop();}}
  function reset(){stop();points=0;cleared=0;moves=0;over=false;
    if(game==='snake'){snake={size:18,body:[{x:8,y:8},{x:7,y:8},{x:6,y:8}],direction:{x:1,y:0},score:0,over:false};snake.food=E.food(snake.body,18);snake.turned=false;previousBody=null;}
    if(game==='tetris'){well=Array.from({length:20},()=>Array(10).fill(0));spawn();}
    if(game==='puzzle')tiles=E.puzzle();
    if(game==='ttt')board=Array(9).fill('');
    render();
  }
  function rounded(ctx,x,y,w,h,r,fill){ctx.fillStyle=fill;ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fill();}
  function animate(now){frame=0;if(paused||over||!active()||document.hidden)return;draw(now);frame=requestAnimationFrame(animate);}
  function draw(now=performance.now()){
    const canvas=root()?.querySelector('canvas');if(!canvas)return;
    const width=game==='tetris'?240:360,height=game==='tetris'?480:360,dpr=Math.min(window.devicePixelRatio||1,2);
    if(canvas.width!==width*dpr||canvas.height!==height*dpr){canvas.width=width*dpr;canvas.height=height*dpr;}
    const ctx=canvas.getContext('2d');ctx.setTransform(dpr,0,0,dpr,0,0);
    const bg=ctx.createLinearGradient(0,0,width,height);bg.addColorStop(0,'#182332');bg.addColorStop(1,'#0c131e');ctx.fillStyle=bg;ctx.fillRect(0,0,width,height);
    const unit=game==='tetris'?24:20;ctx.strokeStyle='#ffffff07';ctx.lineWidth=1;ctx.beginPath();
    for(let x=unit;x<width;x+=unit){ctx.moveTo(x,0);ctx.lineTo(x,height);}for(let y=unit;y<height;y+=unit){ctx.moveTo(0,y);ctx.lineTo(width,y);}ctx.stroke();
    if(game==='snake'&&snake){
      if(snake.food){const f=snake.food;ctx.shadowColor='#ff8298';ctx.shadowBlur=12;rounded(ctx,f.x*20+4,f.y*20+4,12,12,6,'#ff8298');ctx.shadowBlur=0;}
      const t=paused||reduced()?1:Math.min(1,(now-snakeMovedAt)/speed());
      const positions=snake.body.map((p,i)=>{const old=previousBody?.[i]||previousBody?.[previousBody.length-1]||p;return {x:old.x+(p.x-old.x)*t,y:old.y+(p.y-old.y)*t};});
      ctx.strokeStyle='#80cdb4';ctx.lineWidth=15;ctx.lineJoin='round';ctx.lineCap='round';ctx.beginPath();positions.forEach((p,i)=>i?ctx.lineTo(p.x*20+10,p.y*20+10):ctx.moveTo(p.x*20+10,p.y*20+10));ctx.stroke();
      positions.forEach((p,i)=>rounded(ctx,p.x*20+2,p.y*20+2,16,16,7,i?'#80cdb4':'#d1f4be'));
      const h=positions[0],d=snake.direction;for(const side of [-1,1]){rounded(ctx,h.x*20+9+d.x*4+(d.y?side*4:0),h.y*20+9+d.y*4+(d.x?side*4:0),3,3,1.5,'#15272b');}points=snake.score;
    }
    if(game==='tetris'&&well){
      const colors=['','#80cbd5','#e7c867','#bd8ccf','#8cca9b','#eb8181','#7e9cdb','#eba867'];
      const cell=(x,y,v,ghost=false)=>{rounded(ctx,x*24+1,y*24+1,22,22,5,ghost?'#ffffff12':colors[v]);if(!ghost)rounded(ctx,x*24+4,y*24+3,16,3,1.5,'#ffffff40');};
      well.forEach((r,y)=>r.forEach((v,x)=>{if(v)cell(x,y,v)}));
      let landing={...piece};while(E.fits(well,{...landing,y:landing.y+1}))landing.y++;
      piece.shape.forEach((r,y)=>r.forEach((v,x)=>{if(v)cell(landing.x+x,landing.y+y,piece.color,true)}));
      const ease=paused||reduced()?1:1-Math.exp(-Math.min(64,now-lastFrame)/35);visualPiece||={x:piece.x,y:piece.y};visualPiece.x+=(piece.x-visualPiece.x)*ease;visualPiece.y+=(piece.y-visualPiece.y)*ease;
      piece.shape.forEach((r,y)=>r.forEach((v,x)=>{if(v)cell(visualPiece.x+x,visualPiece.y+y,piece.color)}));
    }
    lastFrame=now;
    const text=(over?'Игра окончена. ':paused?'Пауза. ':'')+'Счёт: '+points+(game==='tetris'?' · линий: '+cleared:'');
    if(root().querySelector('.games-status')?.textContent!==text)status(text);
  }
  function step(){if(paused||!active()||document.hidden)return;
    if(game==='snake'){previousBody=snake.body;snakeMovedAt=performance.now();snake=E.snakeStep(snake);
      // Keep one early corner when two swipes arrive during a single tick.
      snake.turned=!!snake.pending;
      if(snake.pending){snake.direction=snake.pending;snake.pending=null;}
      over=snake.over;}
    else if(game==='tetris')fall();
    if(over){
      // Keep the toolbar mounted if a tap is in flight on the last tick.
      stop();
      draw();
      root().querySelector('[data-game-action="pause"]').disabled=true;
      return;
    }
    draw();timer=setTimeout(step,speed());if(!frame)frame=requestAnimationFrame(animate);
  }
  function fall(){const next={...piece,y:piece.y+1};if(E.fits(well,next))piece=next;else{const locked=E.lock(well,piece);well=locked.board;points+=[0,100,300,500,800][locked.lines];cleared+=locked.lines;spawn();}}
  function control(action){if(paused||over)return;
    if(game==='snake'){const d={left:{x:-1,y:0},right:{x:1,y:0},up:{x:0,y:-1},down:{x:0,y:1}}[action];if(!d||snake.pending)return;
      if(d.x*snake.direction.x+d.y*snake.direction.y!==0)return;
      if(snake.turned)snake.pending=d;
      else{snake.direction=d;snake.turned=true;}}
    else if(game==='tetris'){if(action==='drop'){while(E.fits(well,{...piece,y:piece.y+1})){piece.y++;points++;}fall();}else if(action==='down')fall();else{const next={...piece};if(action==='up')next.shape=E.rotate(piece.shape);else next.x+=action==='left'?-1:action==='right'?1:0;if(E.fits(well,next))piece=next;}draw();}
  }
  async function refresh(){
    if(!uid()||!client()||busy)return;const viewer=uid(),token=epoch,readToken=++readVersion;
    try{const [m,p]=await Promise.all([client().from('atlas_ttt_matches').select('*').order('updated_at',{ascending:false}).limit(50),client().from('profiles').select('id,nickname').order('nickname')]);if(m.error)throw m.error;if(p.error)throw p.error;if(uid()!==viewer||epoch!==token)return;
      if(readToken!==readVersion)return;
      const changed=!!networkMessage||JSON.stringify(matches)!==JSON.stringify(m.data)||loadedFor!==viewer;matches=m.data||[];players=p.data||[];loadedFor=viewer;networkMessage='';if(!matches.some(m=>m.id===selected))selected=matches[0]?.id||'';if(changed&&active()&&game==='ttt'&&mode==='online')render();
    }catch(e){if(uid()===viewer&&epoch===token){networkMessage='Не удалось загрузить партии. Проверь соединение и нажми «обновить».';const el=root()?.querySelector('[role="alert"]');if(el)el.textContent=networkMessage;}}
  }
  async function action(name,cell){if(busy||!uid()||!client())return;const viewer=uid(),token=epoch,m=current(),opponent=root()?.querySelector('#atlasGameOpponent')?.value;readVersion++;busy=true;networkMessage='';render();
    try{const r=await client().rpc('atlas_ttt_action',{p_action:name,p_match:m?.id||null,p_opponent:opponent||null,p_cell:cell??null,p_revision:m?.revision??null});if(r.error)throw r.error;if(uid()!==viewer||token!==epoch)return;selected=r.data.id;matches=[r.data,...matches.filter(x=>x.id!==r.data.id)];}
    catch(e){if(uid()===viewer&&token===epoch)networkMessage=e.code==='23505'?'Приглашение уже существует. Обнови список.':e.message||'Не удалось сохранить ход.';}
    finally{if(token===epoch){busy=false;if(uid()===viewer)render();}}
  }
  document.addEventListener('click',e=>{if(!e.target.closest('#atlasGamesRoot'))return;const b=e.target.closest('button');if(!b)return;
    if(b.dataset.tileValue!=null){const next=E.slide(tiles,tiles.indexOf(Number(b.dataset.tileValue)));if(next!==tiles){tiles=next;moves++;root().querySelectorAll('[data-tile-value]').forEach(tile=>{const i=tiles.indexOf(Number(tile.dataset.tileValue));tile.style.transform='translate('+(i%4*100)+'%,'+(Math.floor(i/4)*100)+'%)';});status(E.solved(tiles)?'Собрано! Ходов: '+moves:'Ходов: '+moves);}return;}
    if(b.dataset.cell!=null){const i=Number(b.dataset.cell);if(mode==='online'){action('move',i);return;}if(board[i]||E.outcome(board))return;board[i]='X';if(!E.outcome(board)){const move=E.ai(board);if(move>=0)board[move]='O';}render();return;}
    const a=b.dataset.gameAction;
    if(a==='screen'){toggleScreen();return;}
    if(a==='pad'){
      const hidden=b.closest('.games-screen').classList.toggle('swipe-only');
      b.setAttribute('aria-pressed',String(!hidden));
      return;
    }
    if(a==='switch'){game=b.dataset.game;networkMessage='';reset();return;}
    if(a==='start'){reset();if(['tetris','snake'].includes(game)){paused=false;render();step();}return;}
    if(a==='pause'){if(over)return;if(paused){paused=false;render();step();}else{stop();render();}return;}
    if(a==='ai'||a==='online'){mode=a;networkMessage='';render();if(a==='online')refresh();return;}
    if(a==='login'){document.getElementById('atlasAccountButton')?.click();return;}
    if(a==='refresh'){refresh();return;}
    if(a==='match'){selected=b.dataset.match;render();return;}
    if(['invite','accept','decline','resign'].includes(a)){action(a);return;}
    control(a);
  });
  document.addEventListener('pointerdown',e=>{
    if(!e.target.matches('#atlasGamesRoot canvas')||paused||over||!e.isPrimary||e.button!==0)return;
    const cell=e.target.getBoundingClientRect().width/(game==='snake'?18:10);
    gesture={id:e.pointerId,x:e.clientX,y:e.clientY,step:Math.max(10,cell*.8),moved:false};
    e.target.setPointerCapture(e.pointerId);
  });
  function drag(e){
    const g=gesture;
    if(!g||g.id!==e.pointerId)return;
    const dx=e.clientX-g.x,dy=e.clientY-g.y;
    const horizontal=Math.abs(dx)>Math.abs(dy);
    const distance=horizontal?dx:dy;
    if(Math.abs(distance)<g.step)return;
    const action=horizontal?(dx>0?'right':'left'):(dy>0?'down':'up');
    if(game==='snake'||action==='up'){
      if(game==='snake'||g.last!=='up')control(action);
      g.x=e.clientX;g.y=e.clientY;
    }else{
      // Preserve sub-cell movement and stop as soon as a new piece spawns.
      const cells=Math.trunc(distance/g.step);
      for(let i=0;i<Math.abs(cells)&&gesture===g;i++)control(action);
      g.x=horizontal?g.x+cells*g.step:e.clientX;
      g.y=horizontal?e.clientY:g.y+cells*g.step;
    }
    g.last=action;g.moved=true;
  }
  document.addEventListener('pointermove',drag);
  document.addEventListener('pointerup',e=>{
    if(gesture?.id!==e.pointerId)return;
    drag(e);
    if(gesture&&!gesture.moved&&game==='tetris')control('up');
    gesture=null;
  });
  for(const type of ['pointercancel','lostpointercapture']){
    document.addEventListener(type,e=>{if(gesture?.id===e.pointerId)gesture=null;});
  }
  document.addEventListener('keydown',e=>{if(!active()||!['tetris','snake'].includes(game)||e.target.closest('input,textarea,select,dialog:not(.games-screen)')||e.ctrlKey||e.metaKey||e.altKey)return;const a={KeyA:'left',KeyD:'right',KeyW:'up',KeyS:'down'}[e.code]||{arrowleft:'left',a:'left',arrowright:'right',d:'right',arrowup:'up',w:'up',arrowdown:'down',s:'down',' ':'drop'}[e.key.toLowerCase()];if(a){e.preventDefault();control(a);}});
  document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();if(active())render();}});
  window.addEventListener('atlasPlayerAuthReady',()=>{epoch++;busy=false;matches=[];players=[];selected='';loadedFor=null;if(active()){render();if(mode==='online')refresh();}});
  window.atlasRenderGames=function(page){clearInterval(poll);stop();if(page!=='games'){if(root()?.querySelector('.games-screen'))toggleScreen();window.AtlasChessUI?.leave();window.AtlasDailyGames?.leave();window.AtlasWordGame?.leave();return;}if(!well||!tiles){tiles=E.puzzle();reset();}else render();if(game==='ttt'&&mode==='online')refresh();poll=setInterval(()=>{if(!active()){clearInterval(poll);stop();return;}if(!document.hidden&&game==='ttt'&&mode==='online')refresh();},3000);};
  if(active())window.atlasRenderGames('games');
})();
