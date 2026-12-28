(() => {
  const canvas = document.querySelector('#game');
  const ctx = canvas.getContext('2d');
  const W = 960, H = 600;
  const ui = Object.fromEntries(['start-screen','end-screen','start-button','restart-button','phase-title','phase-subtitle','wave-count','wood-count','village-health','health-fill','day-number','time-label','clock-label','time-fill','day-caption','sun-mark','panel-health','panel-health-fill','wall-label','wall-pips','toast','hint-text','build-note','build-button','repair-button','end-title','end-eyebrow','end-copy','end-crest','sound-button','season-label'].map(id => [id, document.getElementById(id)]));
  const slots = [
    {x:368,y:194,angle:0}, {x:480,y:194,angle:0}, {x:592,y:194,angle:0}, {x:632,y:276,angle:Math.PI/2},
    {x:592,y:406,angle:0}, {x:480,y:406,angle:0}, {x:368,y:406,angle:0}, {x:328,y:276,angle:Math.PI/2}
  ];
  const treeSpots = [
    [95,115],[178,70],[285,105],[420,83],[550,80],[694,93],[814,69],[885,132],
    [82,255],[125,350],[210,480],[92,515],[278,535],[376,520],[575,530],[690,500],
    [845,510],[900,390],[839,280],[765,180],[720,345],[230,210],[120,425],[805,440]
  ];
  let trees, walls, monsters, particles, keys, player, state, wood, villageHp, day, phase, phaseTime, toastTimer, lastTime, swingTimer, chopTimer, soundOn, screenShake, pointer;
  const nightLength = 30, dayLength = 38, maxDays = 5;
  const random = (min,max) => min + Math.random()*(max-min);
  function freshGame() {
    trees = treeSpots.map(([x,y],i) => ({x,y,size:random(17,25),hp:3,alive:true,variant:i%3}));
    walls = slots.map((s,i) => ({...s,hp:0,max:100,index:i}));
    monsters=[]; particles=[]; keys={};
    player={x:480,y:335,dir:0,speed:175,hitFlash:0};
    wood=12; villageHp=100; day=1; phase='day'; phaseTime=dayLength; state='ready'; swingTimer=0; chopTimer=0; screenShake=0; pointer={x:-100,y:-100};
    renderUI(); draw(0);
  }
  function startGame(){ state='playing';phase='day';phaseTime=dayLength;day=1;update.spawn=0;ui['start-screen'].classList.add('hidden');ui['end-screen'].classList.add('hidden');notify('The watch begins. Gather wood before dusk.');lastTime=performance.now(); }
  function notify(text){ui.toast.textContent=text;ui.toast.classList.add('show');toastTimer=2.2;}
  function aliveWalls(){return walls.filter(w=>w.hp>0)}
  function renderUI(){
    ui['wood-count'].textContent=wood; ui['village-health'].textContent=Math.ceil(villageHp);ui['panel-health'].textContent=Math.ceil(villageHp);
    ui['health-fill'].style.width= Math.max(0,villageHp)+'%';ui['panel-health-fill'].style.width=Math.max(0,villageHp)+'%';
    ui['day-number'].textContent=(phase==='night'?'Night ':'Day ')+day;
    ui['phase-title'].textContent=(phase==='night'?'NIGHTFALL · DAY ':'DAY ')+day;
    ui['phase-subtitle'].textContent=phase==='night'?'The shadows are at the wall.':'Gather wood. The dark is coming.';
    ui['time-label'].textContent=phase==='night'?'UNTIL DAWN':'UNTIL DUSK';
    ui['day-caption'].textContent=phase==='night'?'Keep the creatures from the hearth.':'A quiet moment to prepare.';
    ui['sun-mark'].textContent=phase==='night'?'☾':'☀'; ui['sun-mark'].style.background=phase==='night'?'#e7e8ef':'#f8efd5';ui['sun-mark'].style.color=phase==='night'?'#777b9b':'#d09d49';
    ui['wave-count'].textContent=`NIGHT ${phase==='night'?day:day-1} / ${maxDays}`;
    const built=aliveWalls().length;ui['wall-label'].textContent=`${built} / 8 built`;
    ui['wall-pips'].innerHTML=walls.map(w=>`<i class="${w.hp<=0?'':w.hp<45?'damaged':'built'}"></i>`).join('');
    ui['build-note'].textContent=built===8?'All eight wall positions are fortified.':`${wood<8?'Gather '+(8-wood)+' more wood.':'Select an empty wall marker in the village.'}`;
    ui['clock-label'].textContent=`00:${String(Math.ceil(phaseTime)).padStart(2,'0')}`;
    ui['time-fill'].style.width=`${Math.max(0,phaseTime/(phase==='day'?dayLength:nightLength)*100)}%`;
    ui['season-label'].textContent=`THE ${['FIRST','SECOND','THIRD','FOURTH','FIFTH'][Math.min(4,day-1)]} SEASON`;
  }
  function startNight(){phase='night';phaseTime=nightLength;notify('Night has fallen. Defend the village!');renderUI();}
  function startDay(){phase='day';phaseTime=dayLength;monsters=[];update.spawn=0;day++; if(day>maxDays){finish(true);return;} notify(`Dawn breaks. Day ${day} — prepare for the next wave.`);renderUI();}
  function finish(won){state=won?'won':'lost';ui['end-screen'].classList.remove('hidden');ui['end-title'].textContent=won?'Hearthvale stands.':'The hearth has gone dark.';ui['end-eyebrow'].textContent=won?'FIVE NIGHTS SURVIVED':'THE WATCH IS OVER';ui['end-copy'].textContent=won?'Your courage carried the village through every night. The dawn is yours.':`The shadows broke through on night ${day}. The village will remember your watch.`;ui['end-crest'].textContent=won?'✦':'☾';}
  function addParticle(x,y,color,n=6){for(let i=0;i<n;i++)particles.push({x,y,vx:random(-55,55),vy:random(-75,20),life:random(.3,.75),max:.75,color,size:random(2,4)});}
  function nearestTree(){let best=null,dist=58;for(const t of trees){if(!t.alive)continue;const d=Math.hypot(player.x-t.x,player.y-t.y);if(d<dist){best=t;dist=d;}}return best;}
  function chop(){if(state!=='playing'||phase!=='day')return;let tree=nearestTree();if(!tree){notify('Move closer to a pine to gather wood.');return;}tree.hp--;chopTimer=.38;player.dir=Math.atan2(tree.y-player.y,tree.x-player.x);addParticle(tree.x,tree.y-14,'#dbc183',5);if(tree.hp<=0){tree.alive=false;wood+=5;addParticle(tree.x,tree.y,'#b68b53',12);notify('+5 wood · Pine felled');}else{wood+=1;notify('+1 wood · Keep chopping');}renderUI();}
  function attack(){if(state!=='playing')return;swingTimer=.34;let hit=false;for(const m of monsters){if(m.hp<=0)continue;const dx=m.x-player.x,dy=m.y-player.y,d=Math.hypot(dx,dy),a=Math.atan2(dy,dx),diff=Math.atan2(Math.sin(a-player.dir),Math.cos(a-player.dir));if(d<82&&Math.abs(diff)<1.15){m.hp-=1;hit=true;m.stun=.18;addParticle(m.x,m.y,'#eaa678',7);if(m.hp<=0){wood+=2;addParticle(m.x,m.y,'#f1d78d',12);notify('Shadow scattered · +2 wood');renderUI();}}}if(!hit&&phase==='night'){} }
  function buildAt(index){if(state!=='playing')return;const w=walls[index];if(!w||w.hp>0){notify('That part of the palisade is already raised.');return;}if(wood<8){notify('You need 8 wood to raise a palisade.');return;}wood-=8;w.hp=100;addParticle(w.x,w.y,'#d7c08d',12);notify('Palisade raised. The village is safer.');renderUI();}
  function buildNearest(){const w=walls.find(w=>w.hp<=0);if(!w){notify('All palisade positions are already built.');return;}buildAt(w.index);}
  function repair(){if(state!=='playing')return;let damaged=walls.filter(w=>w.hp>0&&w.hp<100).sort((a,b)=>a.hp-b.hp)[0];if(wood<6){notify('You need 6 wood to make repairs.');return;}if(damaged){wood-=6;damaged.hp=Math.min(100,damaged.hp+48);notify('Palisade repaired. Hold the line!');}else if(villageHp<100){wood-=6;villageHp=Math.min(100,villageHp+20);notify('The village hearth is mended. +20 health');}else{notify('Nothing needs repairing right now.');return;}renderUI();}
  function spawnMonster(){const side=Math.floor(Math.random()*4);let x,y;if(side===0){x=random(80,880);y=28;}else if(side===1){x=930;y=random(70,530);}else if(side===2){x=random(80,880);y=570;}else{x=30;y=random(70,530);}monsters.push({x,y,hp:phaseTime<15&&day>2?3:2,speed:random(31,43)+day*2,attack:0,stun:0,target:null,r:13+Math.random()*2,variant:Math.floor(random(0,3))});}
  function update(dt){if(state!=='playing')return;phaseTime-=dt;if(phaseTime<=0){if(phase==='day')startNight();else startDay();}
    if(phase==='night'&&phaseTime>0){let interval=Math.max(1.7,4.7-day*.45);if(!update.spawn)update.spawn=0;update.spawn-=dt;if(update.spawn<=0){spawnMonster();update.spawn=interval;}}
    const mx=(keys['d']||keys['arrowright']?1:0)-(keys['a']||keys['arrowleft']?1:0),my=(keys['s']||keys['arrowdown']?1:0)-(keys['w']||keys['arrowup']?1:0);let mag=Math.hypot(mx,my);if(mag){player.x+=mx/mag*player.speed*dt;player.y+=my/mag*player.speed*dt;player.dir=Math.atan2(my,mx);}player.x=Math.max(18,Math.min(W-18,player.x));player.y=Math.max(35,Math.min(H-20,player.y));
    if(keys['e']&&phase==='day'){chopTimer-=dt;if(chopTimer<=0)chop();} if(swingTimer>0)swingTimer-=dt;if(toastTimer>0){toastTimer-=dt;if(toastTimer<=0)ui.toast.classList.remove('show');}if(screenShake>0)screenShake-=dt;
    for(const m of monsters){if(m.hp<=0)continue;if(m.stun>0){m.stun-=dt;continue;}m.attack-=dt;
      if(!m.target||m.target.hp<=0)m.target=aliveWalls().sort((a,b)=>Math.hypot(a.x-m.x,a.y-m.y)-Math.hypot(b.x-m.x,b.y-m.y))[0]||null;
      let tx=m.target?m.target.x:480,ty=m.target?m.target.y:300,dx=tx-m.x,dy=ty-m.y,d=Math.hypot(dx,dy);
      if(d>(m.target?19:31)){m.x+=dx/d*m.speed*dt;m.y+=dy/d*m.speed*dt;}
      else if(m.attack<=0){m.attack=1.05;if(m.target){m.target.hp=Math.max(0,m.target.hp-(13+day*2));addParticle(m.x,m.y,'#c8674f',4);screenShake=.13;}else{villageHp=Math.max(0,villageHp-(8+day));addParticle(480,300,'#e27455',7);screenShake=.15;renderUI();if(villageHp<=0){finish(false);break;}}}
    }
    monsters=monsters.filter(m=>m.hp>0);if(phase==='night'&&Math.random()<dt*.035){let alive=trees.filter(t=>t.alive);if(alive.length){let t=alive[Math.floor(Math.random()*alive.length)];particles.push({x:t.x,y:t.y-27,vx:0,vy:-8,life:.8,max:.8,color:'#edce84',size:3});}}
    for(const p of particles){p.x+=p.vx*dt;p.y+=p.vy*dt;p.vy+=65*dt;p.life-=dt;}particles=particles.filter(p=>p.life>0);renderUI();
  }
  function rounded(x,y,w,h,r,fill,stroke){ctx.beginPath();ctx.roundRect(x,y,w,h,r);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
  function drawTree(t){if(!t.alive){ctx.fillStyle='#594c34';ctx.fillRect(t.x-12,t.y-3,24,7);ctx.fillStyle='#766143';ctx.beginPath();ctx.ellipse(t.x,t.y,14,7,.1,0,Math.PI*2);ctx.fill();return;}
    ctx.fillStyle='#172c24';ctx.beginPath();ctx.ellipse(t.x+3,t.y+7,17,8,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#735b3d';ctx.fillRect(t.x-3,t.y-3,7,17);
    const greens=[['#31563e','#426c4b','#587b4e'],['#355b3f','#47734a','#648250'],['#385740','#527248','#6a8050']][t.variant];
    ctx.fillStyle=greens[0];ctx.beginPath();ctx.moveTo(t.x,t.y-t.size*1.6);ctx.lineTo(t.x-t.size*.87,t.y+2);ctx.lineTo(t.x+t.size*.87,t.y+2);ctx.closePath();ctx.fill();
    ctx.fillStyle=greens[1];ctx.beginPath();ctx.moveTo(t.x,t.y-t.size*1.35);ctx.lineTo(t.x-t.size*.68,t.y-t.size*.12);ctx.lineTo(t.x+t.size*.68,t.y-t.size*.12);ctx.closePath();ctx.fill();
    ctx.fillStyle=greens[2];ctx.beginPath();ctx.moveTo(t.x,t.y-t.size*1.1);ctx.lineTo(t.x-t.size*.43,t.y-t.size*.34);ctx.lineTo(t.x+t.size*.43,t.y-t.size*.34);ctx.closePath();ctx.fill();
    ctx.fillStyle='#c2b27b';ctx.globalAlpha=.25;ctx.fillRect(t.x-7,t.y-t.size*.65,2,14);ctx.globalAlpha=1;
    if(Math.hypot(player.x-t.x,player.y-t.y)<58&&phase==='day'){ctx.strokeStyle='#e7d39c88';ctx.setLineDash([3,3]);ctx.beginPath();ctx.arc(t.x,t.y,25,0,Math.PI*2);ctx.stroke();ctx.setLineDash([]);}
  }
  function drawGround(){ctx.fillStyle=phase==='night'?'#283d34':'#57784c';ctx.fillRect(0,0,W,H);
    // soft forest floor mottling
    for(let i=0;i<42;i++){let x=(i*173+59)%W,y=(i*97+83)%H;ctx.globalAlpha=phase==='night'?.09:.11;ctx.fillStyle=i%2?'#9aa46c':'#293f31';ctx.beginPath();ctx.ellipse(x,y,20+(i*19)%47,8+(i*11)%17,-.25,0,Math.PI*2);ctx.fill();}ctx.globalAlpha=1;
    // winding path
    ctx.strokeStyle=phase==='night'?'#736b4c':'#ab9a6b';ctx.lineWidth=67;ctx.beginPath();ctx.moveTo(500,590);ctx.bezierCurveTo(465,500,532,445,493,383);ctx.bezierCurveTo(454,328,492,258,476,198);ctx.bezierCurveTo(460,136,480,88,471,0);ctx.stroke();ctx.strokeStyle=phase==='night'?'#8a8060':'#c3b280';ctx.lineWidth=53;ctx.stroke();ctx.globalAlpha=.18;ctx.strokeStyle='#f0daa0';ctx.lineWidth=2;ctx.setLineDash([3,11]);ctx.stroke();ctx.setLineDash([]);ctx.globalAlpha=1;
    // tiny grass details, fixed deterministic
    for(let i=0;i<88;i++){let x=(i*127+39)%W,y=(i*211+29)%H;if(x>305&&x<655&&y>170&&y<430)continue;ctx.strokeStyle=i%3?'#aab27688':'#273e2c99';ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+(i%2?3:-2),y-5-(i%4));ctx.stroke();}
  }
  function drawVillage(){// outer lantern-lit clearing
    ctx.fillStyle='#789165';ctx.globalAlpha=.38;ctx.beginPath();ctx.ellipse(480,301,191,143,0,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    ctx.strokeStyle='#d2c99577';ctx.lineWidth=2;ctx.setLineDash([4,7]);ctx.beginPath();ctx.roundRect(325,191,310,220,15);ctx.stroke();ctx.setLineDash([]);
    // cottage
    ctx.fillStyle='#2b3b2e';ctx.beginPath();ctx.ellipse(480,307,64,40,0,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#d0b77b';ctx.fillRect(447,274,66,59);ctx.fillStyle='#eee0b2';ctx.fillRect(453,280,54,49);
    ctx.fillStyle='#805b3d';ctx.beginPath();ctx.moveTo(437,282);ctx.lineTo(480,248);ctx.lineTo(523,282);ctx.closePath();ctx.fill();ctx.fillStyle='#a57549';ctx.beginPath();ctx.moveTo(480,248);ctx.lineTo(523,282);ctx.lineTo(480,282);ctx.closePath();ctx.fill();
    ctx.fillStyle='#63452f';ctx.fillRect(474,297,14,32);ctx.fillStyle='#e2b962';ctx.beginPath();ctx.arc(484,313,2,0,Math.PI*2);ctx.fill();
    ctx.fillStyle='#8c704a';ctx.fillRect(456,290,9,10);ctx.fillRect(497,290,9,10);ctx.fillStyle='#edc979';ctx.fillRect(458,292,5,6);ctx.fillRect(499,292,5,6);
    // little well and flower plots
    ctx.fillStyle='#776345';ctx.fillRect(525,330,24,17);ctx.fillStyle='#a8966d';ctx.fillRect(523,327,28,5);ctx.fillStyle='#314d40';ctx.beginPath();ctx.ellipse(537,330,8,3,0,0,Math.PI*2);ctx.fill();
    for(const [x,y] of [[420,322],[432,333],[537,267],[430,272],[533,357]]){ctx.fillStyle='#879664';ctx.fillRect(x,y,15,7);ctx.fillStyle='#dbc77d';ctx.fillRect(x+3,y+1,3,3);ctx.fillStyle='#d68b75';ctx.fillRect(x+9,y+3,3,3);}
    // warm lanterns
    for(const [x,y] of [[393,277],[566,277],[393,351],[566,351]]){ctx.fillStyle='#594c33';ctx.fillRect(x-1,y,3,14);ctx.fillStyle='#edc976';ctx.beginPath();ctx.arc(x,y,4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=.18;ctx.fillStyle='#ffe292';ctx.beginPath();ctx.arc(x,y,14,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;}
  }
  function drawWalls(){for(let i=0;i<walls.length;i++){const w=walls[i],horizontal=Math.abs(w.angle)<.1;if(w.hp>0){ctx.save();ctx.translate(w.x,w.y);ctx.rotate(w.angle);ctx.fillStyle='#26382d';ctx.fillRect(-42,2,84,12);for(let n=0;n<6;n++){const x=-39+n*15;ctx.fillStyle=w.hp<35?'#916244':'#8c6842';ctx.fillRect(x,-7,11,22);ctx.fillStyle=w.hp<35?'#bd8b59':'#b18a57';ctx.beginPath();ctx.moveTo(x,-7);ctx.lineTo(x+5.5,-13);ctx.lineTo(x+11,-7);ctx.closePath();ctx.fill();ctx.fillStyle='#d6ba7c';ctx.fillRect(x+2,1,2,3);}ctx.restore();
      if(w.hp<100){ctx.fillStyle='#17231f';ctx.fillRect(w.x-24,w.y+18,48,3);ctx.fillStyle='#d9945b';ctx.fillRect(w.x-24,w.y+18,48*w.hp/100,3);}
    }else{ctx.save();ctx.translate(w.x,w.y);ctx.rotate(w.angle);ctx.strokeStyle=pointer.x>w.x-38&&pointer.x<w.x+38&&pointer.y>w.y-24&&pointer.y<w.y+24?'#f0d58c':'#ddce8c99';ctx.lineWidth=2;ctx.setLineDash([4,4]);ctx.strokeRect(-38,-10,76,20);ctx.setLineDash([]);ctx.fillStyle='#f2e8bf';ctx.font='14px sans-serif';ctx.textAlign='center';ctx.fillText('+',0,5);ctx.restore();}}
  }
  function drawPlayer(time){const bob=Math.sin(time*.008)*1.5;ctx.fillStyle='#17261f77';ctx.beginPath();ctx.ellipse(player.x,player.y+13,12,5,0,0,Math.PI*2);ctx.fill();
    // hood + cape body
    ctx.fillStyle='#8d5540';ctx.beginPath();ctx.moveTo(player.x-9,player.y-4+bob);ctx.lineTo(player.x+9,player.y-4+bob);ctx.lineTo(player.x+11,player.y+12);ctx.lineTo(player.x,player.y+16);ctx.lineTo(player.x-11,player.y+12);ctx.closePath();ctx.fill();
    ctx.fillStyle='#b98155';ctx.beginPath();ctx.ellipse(player.x,player.y+2+bob,8,10,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#d8b27b';ctx.beginPath();ctx.arc(player.x,player.y-9+bob,7,0,Math.PI*2);ctx.fill();ctx.fillStyle='#49674a';ctx.beginPath();ctx.arc(player.x,player.y-11+bob,8,Math.PI,Math.PI*2);ctx.lineTo(player.x+6,player.y-5+bob);ctx.lineTo(player.x-6,player.y-5+bob);ctx.closePath();ctx.fill();
    // sword follows facing
    const swordX=player.x+Math.cos(player.dir)*16,swordY=player.y+Math.sin(player.dir)*12+bob;ctx.strokeStyle='#d9ded0';ctx.lineWidth=3;ctx.lineCap='round';ctx.beginPath();ctx.moveTo(swordX,swordY);ctx.lineTo(swordX+Math.cos(player.dir)*13,swordY+Math.sin(player.dir)*13-3);ctx.stroke();ctx.strokeStyle='#a7804d';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(swordX-Math.sin(player.dir)*4,swordY+Math.cos(player.dir)*4);ctx.lineTo(swordX+Math.sin(player.dir)*4,swordY-Math.cos(player.dir)*4);ctx.stroke();
    if(swingTimer>0){ctx.strokeStyle='#f5df9ccc';ctx.lineWidth=4;ctx.beginPath();ctx.arc(player.x,player.y,50,player.dir-.85,player.dir+.85);ctx.stroke();}
    if(nearestTree()&&phase==='day'){ctx.fillStyle='#f7edce';ctx.font='10px "DM Mono",monospace';ctx.textAlign='center';ctx.fillText('E',player.x,player.y-25);}
  }
  function drawMonster(m){const t=performance.now()*.003+m.x;ctx.fillStyle='#14251e77';ctx.beginPath();ctx.ellipse(m.x,m.y+11,13,5,0,0,Math.PI*2);ctx.fill();
    const color=['#563e42','#4e4b54','#655046'][m.variant];ctx.fillStyle=color;ctx.beginPath();ctx.ellipse(m.x,m.y,11,13,0,0,Math.PI*2);ctx.fill();ctx.fillStyle='#78605b';ctx.beginPath();ctx.moveTo(m.x-9,m.y-6);ctx.lineTo(m.x-13,m.y-15);ctx.lineTo(m.x-4,m.y-10);ctx.moveTo(m.x+9,m.y-6);ctx.lineTo(m.x+13,m.y-15);ctx.lineTo(m.x+4,m.y-10);ctx.fill();ctx.fillStyle='#ed9a65';ctx.beginPath();ctx.arc(m.x-4,m.y-2,2,0,Math.PI*2);ctx.arc(m.x+4,m.y-2,2,0,Math.PI*2);ctx.fill();ctx.fillStyle='#f3c080';ctx.globalAlpha=.4+Math.sin(t)*.18;ctx.beginPath();ctx.arc(m.x-4,m.y-2,4,0,Math.PI*2);ctx.arc(m.x+4,m.y-2,4,0,Math.PI*2);ctx.fill();ctx.globalAlpha=1;
    if(m.hp<2){ctx.fillStyle='#1b2821';ctx.fillRect(m.x-11,m.y-20,22,3);ctx.fillStyle='#d8755b';ctx.fillRect(m.x-11,m.y-20,22*m.hp/2,3);}
  }
  function draw(time){if(!ctx)return;ctx.save();if(screenShake>0)ctx.translate(random(-2,2),random(-2,2));drawGround();drawVillage();drawWalls();for(const t of trees)drawTree(t);for(const m of monsters||[])drawMonster(m);if(player)drawPlayer(time||0);for(const p of particles||[]){ctx.globalAlpha=Math.max(0,p.life/p.max);ctx.fillStyle=p.color;ctx.fillRect(p.x,p.y,p.size,p.size);}ctx.globalAlpha=1;
    // Night overlay, warm village lanterns remain bright
    if(phase==='night'){ctx.fillStyle='#111b3c70';ctx.fillRect(0,0,W,H);ctx.globalCompositeOperation='screen';for(const [x,y,r] of [[393,277,49],[566,277,49],[393,351,49],[566,351,49],[480,303,85]]){const g=ctx.createRadialGradient(x,y,2,x,y,r);g.addColorStop(0,'#f1be5770');g.addColorStop(1,'#f1be5700');ctx.fillStyle=g;ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fill();}ctx.globalCompositeOperation='source-over';for(let i=0;i<25;i++){let x=(i*191+77)%W,y=(i*107+35)%H;ctx.fillStyle='#d8dfdf';ctx.globalAlpha=.3+Math.sin((time||0)*.001+i)*.15;ctx.fillRect(x,y,1.5,1.5);}ctx.globalAlpha=1;}
    // crisp soft outer fade
    const grad=ctx.createRadialGradient(480,300,230,480,300,590);grad.addColorStop(0,'#00000000');grad.addColorStop(1,phase==='night'?'#080f2255':'#17251e42');ctx.fillStyle=grad;ctx.fillRect(0,0,W,H);ctx.restore();}
  function frame(t){if(state==='playing'){let dt=Math.min(.04,(t-lastTime)/1000||0);lastTime=t;update(dt);draw(t);}requestAnimationFrame(frame);}
  function canvasPoint(e){const r=canvas.getBoundingClientRect();return{x:(e.clientX-r.left)*W/r.width,y:(e.clientY-r.top)*H/r.height};}
  canvas.addEventListener('pointermove',e=>{pointer=canvasPoint(e);});canvas.addEventListener('pointerdown',e=>{const p=canvasPoint(e);pointer=p;let index=walls.findIndex(w=>Math.abs(p.x-w.x)<43&&Math.abs(p.y-w.y)<28);if(index>=0)buildAt(index);});
  window.addEventListener('keydown',e=>{const k=e.key.toLowerCase();if([' ','arrowup','arrowdown','arrowleft','arrowright'].includes(k))e.preventDefault();keys[k]=true;if(k==='e'&&!e.repeat)chop();if(k===' '&&!e.repeat)attack();});window.addEventListener('keyup',e=>{keys[e.key.toLowerCase()]=false;});window.addEventListener('blur',()=>keys={});
  ui['start-button'].addEventListener('click',startGame);ui['restart-button'].addEventListener('click',()=>{freshGame();startGame();});ui['build-button'].addEventListener('click',buildNearest);ui['repair-button'].addEventListener('click',repair);
  ui['sound-button'].addEventListener('click',()=>{soundOn=!soundOn;ui['sound-button'].innerHTML=soundOn?'♫ <span>SOUND ON</span>':'♫ <span>SOUND OFF</span>';});soundOn=true;
  document.querySelectorAll('[data-move]').forEach(button=>{const key={up:'w',down:'s',left:'a',right:'d'}[button.dataset.move];button.addEventListener('pointerdown',e=>{e.preventDefault();keys[key]=true;button.setPointerCapture(e.pointerId);});for(const ev of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(ev,()=>keys[key]=false);});
  document.getElementById('touch-use').addEventListener('pointerdown',e=>{e.preventDefault();chop();});document.getElementById('touch-attack').addEventListener('pointerdown',e=>{e.preventDefault();attack();});
  freshGame();requestAnimationFrame(frame);
})();
