(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const suits = ["♠","♥","♦","♣"];
  const ranks = ["2","3","4","5","6","7","8","9","10","J","Q","K","A"];
  const rankValue = Object.fromEntries(ranks.map((r,i)=>[r,i+2]));
  const namePool = ["Maya","Ellis","Jordan","Riley","Theo","Nora","Miles","Avery","Jules","Kai","Sophie","Leo","Harper","Ethan","Zoe","Caleb","Ivy","Noah","Quinn","Luca","Sadie","Owen","Parker","Milo","Aria","Finn","Remy","Grace","Jasper","Elena","Max","Tessa","Rowan","Dylan","Cleo","Asher"];
  const personalities = [
    {name:"Patient",style:"tight",risk:.12},{name:"Bold",style:"aggressive",risk:.72},
    {name:"Steady",style:"balanced",risk:.36},{name:"Tricky",style:"mixed",risk:.52},
    {name:"Cautious",style:"tight",risk:.2},{name:"Fearless",style:"aggressive",risk:.82},
    {name:"Measured",style:"balanced",risk:.42},{name:"Unpredictable",style:"mixed",risk:.62}
  ];
  const difficultySettings = {
    beginner:{bluff:.025,foldBias:.22,raiseBias:.12,skill:.58},
    intermediate:{bluff:.09,foldBias:.08,raiseBias:.25,skill:.76},
    pro:{bluff:.17,foldBias:-.04,raiseBias:.38,skill:.92}
  };
  const seatEls = [3,0,1,2].map(i=>$("seat-"+i));
  const STORAGE_KEY = "table-poker-player-stack-v2";
  const NAME_KEY = "table-poker-recent-opponents-v1";
  const state = {deck:[],community:[],players:[],pot:0,stage:"waiting",hand:0,currentBet:0,active:false,waitingAI:false,sound:false,acted:new Set(),currentIndex:0,difficulty:"intermediate",timer:null};
  const format = n => Math.max(0,Math.floor(n)).toLocaleString("en-US");
  const sleep = ms => new Promise(resolve=>setTimeout(resolve,ms));
  let audio = null;
  let handHistory = [];

  function readStack(){try{const n=Number(localStorage.getItem(STORAGE_KEY));return Number.isFinite(n)&&n>=0?n:1000;}catch{return 1000;}}
  function saveStack(){try{localStorage.setItem(STORAGE_KEY,String(Math.max(0,Math.floor(state.players[0]?.chips??readStack()))));}catch{}}
  function pickOpponents(){
    let recent=[];try{recent=JSON.parse(localStorage.getItem(NAME_KEY)||"[]");if(!Array.isArray(recent))recent=[];}catch{}
    const pool=namePool.filter(n=>!recent.includes(n));
    const shuffled=[...pool].sort(()=>Math.random()-.5);
    let chosen=shuffled.slice(0,3);
    if(chosen.length<3)chosen=[...namePool].sort(()=>Math.random()-.5).slice(0,3);
    try{localStorage.setItem(NAME_KEY,JSON.stringify([...chosen,...recent].slice(0,18)));}catch{}
    return chosen;
  }
  function makePlayers(){
    const names=pickOpponents();
    const traits=[...personalities].sort(()=>Math.random()-.5).slice(0,3);
    return [
      {name:"You",avatar:"Y",chips:readStack(),hand:[],bet:0,folded:false,allIn:false,isHuman:true,total:0},
      ...names.map((name,i)=>({name,avatar:name[0],chips:1000,hand:[],bet:0,folded:false,allIn:false,isHuman:false,trait:traits[i],total:0,status:"AT THE TABLE"}))
    ];
  }
  function makeDeck(){state.deck=[];for(const suit of suits)for(const rank of ranks)state.deck.push({suit,rank});for(let i=state.deck.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[state.deck[i],state.deck[j]]=[state.deck[j],state.deck[i]];}}
  function cardMarkup(card){const red=card.suit==="♥"||card.suit==="♦";return '<div class="playing-card '+(red?"red":"")+'"><span class="corner">'+card.rank+'<br>'+card.suit+'</span><span class="suit">'+card.suit+'</span><span class="corner bottom">'+card.rank+'<br>'+card.suit+'</span></div>';}
  function cardBackMarkup(){return '<div class="playing-card back-card" aria-label="Hidden card"><span class="suit">✦</span></div>';}
  function renderSeats(reveal=false){
    state.players.forEach((p,i)=>{const el=seatEls[i];if(!el)return;
      const status=p.folded?"FOLDED":p.allIn?"ALL IN":p.isHuman?(state.active&&state.currentIndex===0?"YOUR TURN":state.stage==="waiting"?"YOUR SEAT":"YOU"):(p.status||"AT THE TABLE");
      const cards=p.hand.length?(p.isHuman||reveal?p.hand.map(cardMarkup).join(""):p.folded?"":cardBackMarkup()+cardBackMarkup()):"";
      el.className="seat "+(["seat-bottom","seat-right","seat-top","seat-left"][i])+(state.active&&state.currentIndex===i?" active":"");
      el.innerHTML='<div class="avatar">'+p.avatar+'</div><div class="seat-main"><div class="seat-name">'+p.name+'</div><div class="seat-status">'+status+'</div><div class="seat-chips">'+format(p.chips)+' CHIPS</div><div class="seat-cards">'+cards+'</div></div>'+(i===0?'<span class="dealer-button">D</span>':"");
    });
    $("player-stack").textContent=format(state.players[0]?.chips||0);
  }
  function renderCommunity(){const el=$("community-cards");el.innerHTML="";for(let i=0;i<5;i++)el.insertAdjacentHTML("beforeend",state.community[i]?cardMarkup(state.community[i]):'<div class="card-placeholder"></div>');$("pot").textContent=format(state.pot);}
  function message(text){$("message").textContent=text;}
  function setStage(stage){state.stage=stage;$("stage-name").textContent=({preflop:"PRE-FLOP",flop:"THE FLOP",turn:"THE TURN",river:"THE RIVER",showdown:"SHOWDOWN",waiting:"WAITING TO DEAL"})[stage]||stage.toUpperCase();}
  function sound(freq=500){if(!state.sound)return;try{const C=window.AudioContext||window.webkitAudioContext;if(!C)return;audio ||= new C();if(audio.state==="suspended")audio.resume();const o=audio.createOscillator(),g=audio.createGain();o.frequency.value=freq;o.type="sine";g.gain.setValueAtTime(.035,audio.currentTime);g.gain.exponentialRampToValueAtTime(.001,audio.currentTime+.09);o.connect(g);g.connect(audio.destination);o.start();o.stop(audio.currentTime+.09);}catch{}}
  function updateActions(){
    const human=state.players[0];const can=state.active&&!state.waitingAI&&state.currentIndex===0&&human&&!human.folded&&!human.allIn;
    $("check-btn").disabled=!can||human.bet!==state.currentBet;
    $("call-btn").disabled=!can||human.bet>=state.currentBet;
    $("fold-btn").disabled=!can;
    $("raise-btn").disabled=!can||human.chips<=Math.max(20,state.currentBet-human.bet);
    $("call-amount").textContent=state.currentBet>human.bet?format(Math.min(state.currentBet-human.bet,human.chips)):"";
    $("start-btn").disabled=state.active;
    $("start-label").textContent=state.hand?"Next hand":"Deal hand";
    $("raise-input").disabled=!can;
    const max=Math.max(20,Math.min(300,human.chips-(state.currentBet-human.bet)));
    $("raise-input").max=max;$("raise-input").min=20;
    $("raise-input").value=Math.min(Number($("raise-input").value)||40,max);
    $("raise-value").textContent=format($("raise-input").value);
    $("difficulty-select").disabled=state.active;
  }
  function putIn(p,amount){const paid=Math.max(0,Math.min(Math.floor(amount),p.chips));p.chips-=paid;p.bet+=paid;p.total+=paid;state.pot+=paid;if(p.chips===0)p.allIn=true;return paid;}
  function activePlayers(){return state.players.filter(p=>!p.folded);}
  function eligiblePlayers(){return state.players.filter(p=>!p.folded&&!p.allIn);}
  function dealCard(){return state.deck.pop();}
  function startHand(){
    if(!state.players.length)state.players=makePlayers();
    const human=state.players[0];
    if(human.chips<=0){message("Your stack is empty.");return;}
    clearTimeout(state.timer);state.hand++;state.pot=0;state.community=[];state.currentBet=0;state.active=true;state.waitingAI=false;state.acted=new Set();handHistory=[];
    state.players.forEach(p=>{p.hand=[];p.bet=0;p.total=0;p.folded=p.chips===0;p.allIn=false;p.status=p.folded?"OUT":"IN THE HAND";});
    makeDeck();for(let c=0;c<2;c++)for(const p of state.players)if(!p.folded)p.hand.push(dealCard());
    putIn(state.players[1],10);putIn(state.players[2],20);state.currentBet=20;
    setStage("preflop");$("hand-number").textContent="HAND "+String(state.hand).padStart(2,"0");
    $("table-hint").textContent="Choose your action";message("Cards dealt.");renderCommunity();renderSeats();state.currentIndex=0;updateActions();
    if(state.players[0].allIn)advanceAction();
  }
  function preflopStrength(hand){
    const a=rankValue[hand[0].rank],b=rankValue[hand[1].rank],hi=Math.max(a,b),lo=Math.min(a,b);
    return Math.min(1,(hi+lo)/30+(a===b?.34:0)+(hand[0].suit===hand[1].suit?.06:0)+(Math.abs(a-b)<=2?.04:0));
  }
  function combinations(cards,k){const out=[];function walk(start,picked){if(picked.length===k){out.push(picked);return;}for(let i=start;i<=cards.length-(k-picked.length);i++)walk(i+1,picked.concat(cards[i]));}walk(0,[]);return out;}
  function straightHigh(vals){const unique=[...new Set(vals)].sort((a,b)=>b-a);if(unique.includes(14))unique.push(1);for(let i=0;i<=unique.length-5;i++){let good=true;for(let j=1;j<5;j++)if(unique[i+j]!==unique[i]-j)good=false;if(good)return unique[i];}return 0;}
  function scoreFive(cards){
    const vals=cards.map(c=>rankValue[c.rank]).sort((a,b)=>b-a),counts={};vals.forEach(v=>counts[v]=(counts[v]||0)+1);
    const groups=Object.entries(counts).map(([v,n])=>({v:Number(v),n})).sort((a,b)=>b.n-a.n||b.v-a.v);
    const flush=cards.every(c=>c.suit===cards[0].suit),straight=straightHigh(vals);
    if(flush&&straight===14)return {category:9,tie:[14]};
    if(flush&&straight)return {category:8,tie:[straight]};
    if(groups[0].n===4)return {category:7,tie:[groups[0].v,groups[1].v]};
    if(groups[0].n===3&&groups[1].n===2)return {category:6,tie:[groups[0].v,groups[1].v]};
    if(flush)return {category:5,tie:vals};if(straight)return {category:4,tie:[straight]};
    if(groups[0].n===3)return {category:3,tie:[groups[0].v,...groups.slice(1).map(g=>g.v).sort((a,b)=>b-a)]};
    if(groups[0].n===2&&groups[1].n===2)return {category:2,tie:[Math.max(groups[0].v,groups[1].v),Math.min(groups[0].v,groups[1].v),groups[2].v]};
    if(groups[0].n===2)return {category:1,tie:[groups[0].v,...groups.slice(1).map(g=>g.v).sort((a,b)=>b-a)]};
    return {category:0,tie:vals};
  }
  const handNames=["High card","One pair","Two pair","Three of a kind","Straight","Flush","Full house","Four of a kind","Straight flush","Royal flush"];
  function compare(a,b){if(a.category!==b.category)return a.category-b.category;for(let i=0;i<Math.max(a.tie.length,b.tie.length);i++){const d=(a.tie[i]||0)-(b.tie[i]||0);if(d)return d;}return 0;}
  function handScore(cards){let best=null;for(const combo of combinations(cards,5)){const s=scoreFive(combo);if(!best||compare(s,best)>0)best=s;}return best||{category:0,tie:[]};}
  function bettingComplete(){const eligible=eligiblePlayers();return eligible.every(p=>state.acted.has(state.players.indexOf(p))&&p.bet===state.currentBet);}
  function nextNeedingAction(from){
    for(let step=1;step<=state.players.length;step++){const i=(from+step)%state.players.length,p=state.players[i];if(!p.folded&&!p.allIn&&(!state.acted.has(i)||p.bet<state.currentBet))return i;}
    return -1;
  }
  async function advanceAction(){
    if(!state.active)return;
    if(activePlayers().length===1){finishByFold(activePlayers()[0]);return;}
    if(bettingComplete()){endBettingRound();return;}
    const next=nextNeedingAction(state.currentIndex);
    if(next<0){endBettingRound();return;}
    state.currentIndex=next;renderSeats();updateActions();
    if(next===0){state.waitingAI=false;message("Your turn.");return;}
    state.waitingAI=true;updateActions();await sleep(420);if(!state.active||state.currentIndex!==next)return;
    aiAction(state.players[next],next);
    await advanceAction();
  }
  function aiAction(p,index){
    const owed=Math.max(0,state.currentBet-p.bet),settings=difficultySettings[state.difficulty],trait=p.trait||personalities[0];
    const strength=state.community.length?handScore(p.hand.concat(state.community)).category/9:preflopStrength(p.hand);
    const random=Math.random(),personalityFactor=trait.risk;
    const foldThreshold=Math.max(.05,Math.min(.8,.2+(owed/Math.max(1,p.chips))*.5+settings.foldBias-(strength*settings.skill*.45)));
    let action="call";
    if(owed>0&&random<foldThreshold&&strength<.62)action="fold";
    else if(p.chips>owed+20&&random<(settings.raiseBias+personalityFactor*.12)*(strength>.48?1:.35))action="raise";
    else if(owed===0&&random<settings.bluff&&p.chips>20)action="raise";
    if(action==="fold"){p.folded=true;p.status="FOLDED";}
    else if(action==="raise"){
      const raiseBy=Math.min(40,Math.max(20,Math.floor(p.chips-owed)));
      if(raiseBy<20){putIn(p,owed);p.status="CALL";}
      else{putIn(p,owed+raiseBy);state.currentBet=p.bet;p.status="RAISE";state.acted.clear();state.acted.add(index);}
    }else{const paid=putIn(p,owed);p.status=paid?"CALL":"CHECK";state.acted.add(index);}
    if(p.allIn)p.status="ALL IN";
    message(p.name+" "+p.status.toLowerCase()+".");renderSeats();renderCommunity();sound(430);
  }
  function endBettingRound(){
    if(activePlayers().length===1){finishByFold(activePlayers()[0]);return;}
    state.players.forEach(p=>{p.bet=0;if(!p.folded&&!p.allIn)p.status="IN THE HAND";});
    state.currentBet=0;state.acted.clear();
    if(state.community.length===0){state.community.push(dealCard(),dealCard(),dealCard());setStage("flop");message("Flop dealt.");}
    else if(state.community.length===3){state.community.push(dealCard());setStage("turn");message("Turn dealt.");}
    else if(state.community.length===4){state.community.push(dealCard());setStage("river");message("River dealt.");}
    else{showdown();return;}
    renderCommunity();renderSeats();
    if(eligiblePlayers().length<=1){while(state.community.length<5)state.community.push(dealCard());showdown();return;}
    state.currentIndex=0;state.waitingAI=false;updateActions();
    if(state.players[0].folded||state.players[0].allIn){advanceAction();}else message("Your turn.");
  }
  function distributePot(){
    const contenders=activePlayers().map(p=>({p,score:handScore(p.hand.concat(state.community))}));
    const levels=[...new Set(state.players.map(p=>p.total).filter(n=>n>0))].sort((a,b)=>a-b);
    let previous=0;
    for(const level of levels){
      const contributors=state.players.filter(p=>p.total>=level);
      const amount=(level-previous)*contributors.length;
      const eligible=contenders.filter(x=>x.p.total>=level);
      if(eligible.length){eligible.sort((a,b)=>compare(b.score,a.score));const best=eligible[0].score;const winners=eligible.filter(x=>compare(x.score,best)===0);const share=Math.floor(amount/winners.length);winners.forEach(x=>x.p.chips+=share);const remainder=amount-share*winners.length;winners[0].p.chips+=remainder;}
      previous=level;
    }
    state.pot=0;return contenders;
  }
  function finishByFold(winner){
    state.active=false;clearTimeout(state.timer);const won=state.pot;winner.chips+=won;state.pot=0;
    renderCommunity();renderSeats();updateActions();$("table-hint").textContent=winner.isHuman?"You take the pot":"Hand complete";
    message((winner.isHuman?"You win":winner.name+" wins")+" · +"+format(won)+" chips.");saveStack();sound(660);
  }
  function showdown(){
    state.active=false;clearTimeout(state.timer);setStage("showdown");const contenders=distributePot();
    const ranked=contenders.sort((a,b)=>compare(b.score,a.score));const winnerNames=[...new Set(ranked.filter(x=>compare(x.score,ranked[0].score)===0).map(x=>x.p.isHuman?"You":x.p.name))];
    state.players.forEach(p=>{if(!p.folded)p.status=handNames[handScore(p.hand.concat(state.community)).category].toUpperCase();});
    renderCommunity();renderSeats(true);$("table-hint").textContent=winnerNames.join(" & ")+" · "+handNames[ranked[0].score.category];
    message(winnerNames.join(" & ")+" win · "+handNames[ranked[0].score.category]+".");updateActions();saveStack();sound(720);
  }
  function playerAction(action){
    if(!state.active||state.currentIndex!==0||state.waitingAI)return;
    const human=state.players[0],owed=Math.max(0,state.currentBet-human.bet);
    if(action==="fold"){human.folded=true;human.status="FOLDED";state.acted.add(0);}
    else if(action==="check"){if(owed>0)return;human.status="CHECK";state.acted.add(0);}
    else if(action==="call"){const paid=putIn(human,owed);human.status=paid?"CALL":"ALL IN";state.acted.add(0);}
    else if(action==="raise"){
      const raiseBy=Math.max(20,Number($("raise-input").value)||40);
      if(human.chips<owed+raiseBy){message("Raise exceeds your stack.");return;}
      putIn(human,owed+raiseBy);state.currentBet=human.bet;human.status="RAISE";state.acted.clear();state.acted.add(0);
    }
    state.waitingAI=true;renderSeats();renderCommunity();updateActions();saveStack();sound(action==="raise"?620:460);
    message(action==="fold"?"You folded.":action==="raise"?"You raised.":action==="call"?"You called.":"You checked.");
    if(activePlayers().length===1){finishByFold(activePlayers()[0]);return;}
    advanceAction();
  }
  function leaveTable(){
    clearTimeout(state.timer);saveStack();
    state.active=false;state.waitingAI=false;state.pot=0;state.community=[];state.currentBet=0;state.acted.clear();
    state.players=makePlayers();state.hand=0;setStage("waiting");$("hand-number").textContent="HAND 00";
    $("table-hint").textContent="Balance saved";renderCommunity();renderSeats();updateActions();
    message("Left table. "+format(state.players[0].chips)+" chips saved.");
  }
  function resetTable(){
    clearTimeout(state.timer);state.players=makePlayers();state.hand=0;state.community=[];state.pot=0;state.active=false;state.waitingAI=false;state.currentBet=0;state.acted.clear();
    setStage("waiting");$("hand-number").textContent="HAND 00";$("table-hint").textContent="Press deal to start";
    message("Choose a difficulty and deal.");renderCommunity();renderSeats();updateActions();
  }
  $("start-btn").addEventListener("click",()=>{if(!state.active)startHand();});
  $("check-btn").addEventListener("click",()=>playerAction("check"));
  $("call-btn").addEventListener("click",()=>playerAction("call"));
  $("fold-btn").addEventListener("click",()=>playerAction("fold"));
  $("raise-btn").addEventListener("click",()=>playerAction("raise"));
  $("leave-btn").addEventListener("click",leaveTable);
  $("difficulty-select").addEventListener("change",e=>{if(!state.active){state.difficulty=e.target.value;message(state.difficulty[0].toUpperCase()+state.difficulty.slice(1)+" table selected.");}});
  $("raise-input").addEventListener("input",()=>$("raise-value").textContent=format($("raise-input").value));
  $("sound-toggle").addEventListener("click",()=>{state.sound=!state.sound;$("sound-toggle").setAttribute("aria-pressed",String(state.sound));$("sound-toggle").setAttribute("aria-label",state.sound?"Turn sound off":"Turn sound on");$("sound-toggle").textContent=state.sound?"♫":"♪";sound(660);});
  const rankings=$("rankings-dialog");$("rankings-open").addEventListener("click",()=>rankings.showModal());$("rankings-close").addEventListener("click",()=>rankings.close());
  resetTable();
})();