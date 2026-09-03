'use strict';
// ═══════════════════════════════════════════════════════════════════
//  Texas Hold'em 游戏引擎 v6
//  简化座位模型：玩家进房间后可随时坐下/站起，游戏中允许旁观
// ═══════════════════════════════════════════════════════════════════

const SUITS    = ['♠','♥','♦','♣'];
const RANKS    = ['2','3','4','5','6','7','8','9','10','J','Q','K','A'];
const RANK_VAL = {'2':2,'3':3,'4':4,'5':5,'6':6,'7':7,'8':8,'9':9,'10':10,'J':11,'Q':12,'K':13,'A':14};

function createDeck(){return SUITS.flatMap(s=>RANKS.map(r=>({suit:s,rank:r,value:RANK_VAL[r]})));}
function shuffle(a){const d=[...a];for(let i=d.length-1;i>0;i--){const j=(Math.random()*(i+1))|0;[d[i],d[j]]=[d[j],d[i]];}return d;}

// ── 牌型判断 ─────────────────────────────────────────────────────
function getBestHand(cards){
  if(!cards||cards.length<5)return null;
  let best=null;
  for(const c of combinations(cards,5)){const e=evalHand(c);if(!best||cmpRank(e,best)>0)best=e;}
  return best;
}
function combinations(arr,k){
  if(k===0)return[[]];if(!arr.length)return[];
  const[h,...t]=arr;
  return[...combinations(t,k-1).map(c=>[h,...c]),...combinations(t,k)];
}
function evalHand(cards){
  const s=[...cards].sort((a,b)=>b.value-a.value);
  const vals=s.map(c=>c.value),suits=s.map(c=>c.suit);
  const flush=suits.every(x=>x===suits[0]),str=isStraight(vals);
  const cnt=countMap(vals);
  const pairs=cnt.filter(c=>c.n===2).sort((a,b)=>b.v-a.v);
  const trips=cnt.filter(c=>c.n===3).sort((a,b)=>b.v-a.v);
  const quads=cnt.filter(c=>c.n===4);
  const sh=strHighCard(vals);
  if(flush&&str&&vals[0]===14&&vals[4]===10)return mk(9,'皇家同花顺',s,[14]);
  if(flush&&str)return mk(8,'同花顺',s,sh);
  if(quads.length)return mk(7,'四条',s,[quads[0].v,...vals.filter(v=>v!==quads[0].v)]);
  if(trips.length&&pairs.length)return mk(6,'葫芦',s,[trips[0].v,pairs[0].v]);
  if(flush)return mk(5,'同花',s,vals);
  if(str)return mk(4,'顺子',s,sh);
  if(trips.length)return mk(3,'三条',s,[trips[0].v,...vals.filter(v=>v!==trips[0].v)]);
  if(pairs.length>=2)return mk(2,'两对',s,[pairs[0].v,pairs[1].v,...vals.filter(v=>v!==pairs[0].v&&v!==pairs[1].v)]);
  if(pairs.length===1)return mk(1,'一对',s,[pairs[0].v,...vals.filter(v=>v!==pairs[0].v)]);
  return mk(0,'高牌',s,vals);
}
function mk(rank,name,cards,tb){return{rank,name,cards,tiebreak:tb};}
function countMap(vals){const m={};vals.forEach(v=>m[v]=(m[v]||0)+1);return Object.entries(m).map(([v,n])=>({v:+v,n}));}
function isStraight(vals){
  const u=[...new Set(vals)].sort((a,b)=>b-a);
  if(u.length<5)return false;
  if([14,5,4,3,2].every(v=>u.includes(v)))return true;
  for(let i=0;i<=u.length-5;i++)if(u[i]-u[i+4]===4)return true;
  return false;
}
function strHighCard(vals){
  const u=[...new Set(vals)].sort((a,b)=>b-a);
  if([14,5,4,3,2].every(v=>u.includes(v)))return[5,4,3,2,1];
  return vals;
}
function cmpRank(a,b){
  if(!a)return -1;if(!b)return 1;
  if(a.rank!==b.rank)return a.rank-b.rank;
  const ta=a.tiebreak||[],tb=b.tiebreak||[];
  for(let i=0;i<Math.max(ta.length,tb.length);i++){const d=(ta[i]||0)-(tb[i]||0);if(d)return d;}
  return 0;
}

// ── 蒙特卡洛胜率 ─────────────────────────────────────────────────
function calcWinRates(players,board,sims=500){
  const known=new Set([...players.flatMap(p=>p.cards||[]),...board].map(c=>`${c.rank}${c.suit}`));
  const deck=createDeck().filter(c=>!known.has(`${c.rank}${c.suit}`));
  const wins={},ties={};
  players.forEach(p=>{wins[p.id]=0;ties[p.id]=0;});
  for(let s=0;s<sims;s++){
    const d=shuffle(deck);const b=[...board];let i=0;
    while(b.length<5)b.push(d[i++]);
    const ev=players.map(p=>({id:p.id,h:getBestHand([...(p.cards||[]),...b])}));
    ev.sort((a,b)=>cmpRank(b.h,a.h));
    const top=ev[0].h,ws=ev.filter(e=>cmpRank(e.h,top)===0).map(e=>e.id);
    if(ws.length===1)wins[ws[0]]++;else ws.forEach(id=>{ties[id]+=1/ws.length;});
  }
  return Object.fromEntries(players.map(p=>[p.id,Math.round((wins[p.id]+ties[p.id])/sims*100)]));
}

// ── 边池计算 ─────────────────────────────────────────────────────
function calcSidePots(players){
  const sorted=[...players].sort((a,b)=>a.totalBet-b.totalBet);
  const pots=[];let prev=0;
  for(let i=0;i<sorted.length;i++){
    const cap=sorted[i].totalBet;if(cap<=prev)continue;
    const amt=(cap-prev)*sorted.slice(i).length;
    const elig=players.filter(p=>p.totalBet>=cap&&p.active).map(p=>p.id);
    if(amt>0)pots.push({amount:amt,eligible:elig});
    prev=cap;
  }
  return pots;
}

// ═══════════════════════════════════════════════════════════════════
class PokerGame{
  constructor(cfg){
    this.roomId     =cfg.roomId;
    this.smallBlind =cfg.smallBlind||10;
    this.bigBlind   =cfg.bigBlind||20;
    this.maxPlayers =cfg.maxPlayers||6;

    // ── 座位：固定 maxPlayers 个槽，null=空，否则存 playerId
    this.seats = new Array(cfg.maxPlayers).fill(null);

    // ── 所有人（含旁观者）
    // player: {id,name,chips,seatIdx,seated,cards,bet,totalBet,folded,allin,connected}
    // seated=true  → 参与游戏
    // seated=false → 纯旁观，不参与任何牌局逻辑
    this.players=[];

    this.stage='waiting';
    this.deck=[];
    this.communityCards=[];
    this.pot=0;
    this.sidePots=[];
    this.curIdx=0;
    this.dealerSeat=0;
    this.sbSeat=0;
    this.bbSeat=0;
    this.minRaise=this.bigBlind;
    this.actionRecord={};
    this.actionLog=[];
    this.handHistory=[];
    this.handNumber=0;
    this.revealedPlayers=[];
    this.winRates={};
  }

  // ─────────────────────────────────────────────────────────────
  //  成员管理
  // ─────────────────────────────────────────────────────────────

  /** 任何人进房间都先调这个：以旁观者身份进入 */
  addMember(id,name){
    if(this.players.find(p=>p.id===id))return{error:'已在房间中'};
    this.players.push({
      id,name,chips:0,seatIdx:null,seated:false,
      cards:[],bet:0,totalBet:0,folded:true,allin:false,connected:true
    });
    return{ok:true};
  }

  /**
   * 玩家选择一个空座位并带入筹码。
   * 游戏进行中也允许，等下一局开始时自动参与。
   */
  sitDown(playerId,seatIdx,chips){
    if(seatIdx<0||seatIdx>=this.maxPlayers)return{error:'无效座位编号'};
    if(this.seats[seatIdx]!==null)return{error:'座位已有人，请选其他座位'};
    const p=this.players.find(p=>p.id===playerId);
    if(!p)return{error:'玩家不存在，请重新加入房间'};
    // 释放旧座位
    if(p.seatIdx!==null&&p.seatIdx!==undefined){
      this.seats[p.seatIdx]=null;
    }
    p.seatIdx   =seatIdx;
    p.seated    =true;
    p.chips     =Math.max(this.bigBlind*10,chips||0);
    p.folded    =true;   // 本局先旁观，下局再参与
    this.seats[seatIdx]=playerId;
    return{ok:true};
  }

  /** 离开座位（变旁观），仅限等待阶段 */
  standUp(playerId){
    const p=this.players.find(p=>p.id===playerId);
    if(!p||!p.seated)return{error:'未在座位上'};
    if(this.stage!=='waiting')return{error:'游戏进行中，无法离座'};
    if(p.seatIdx!==null)this.seats[p.seatIdx]=null;
    p.seatIdx=null;p.seated=false;
    // 保留余额，避免离座时筹码凭空消失（恢复座位时可继续用）
    return{ok:true,chips:p.chips};
  }

  /** 完全离开（断线/主动退出）
   *  force=true：无条件彻底从 players 数组移除（用于主动 leaveRoom，避免僵尸座位）
   *  force=false：游戏中仅标记 folded+connected=false（用于 disconnect，等待重连）
   */
  removeMember(id,force=false){
    const idx=this.players.findIndex(p=>p.id===id);
    if(idx===-1)return{changed:false};
    const p=this.players[idx];
    const wasActing=this.getActingPlayer()?.id===id;
    if(this.stage!=='waiting'&&p.seated&&!force){
      // 游戏中 + 非强制：标记弃牌+离线，但保留座位以便边池计算
      p.connected=false;p.folded=true;
      const alive=this.players.filter(x=>!x.folded&&x.connected&&x.seated);
      if(alive.length<=1){
        const result=this._endHand();
        if(p.seatIdx!==null)this.seats[p.seatIdx]=null;
        this.players.splice(idx,1);
        return{changed:true,result};
      }
      if(wasActing){
        const result=this._advance();
        return{changed:true,result};
      }
      return{changed:true};
    }
    // 等待阶段 OR 强制退出：直接移除 + 在游戏中还得让游戏推进
    if(this.stage!=='waiting'&&p.seated){
      p.folded=true;  // 标记弃牌，让后面的推进逻辑正确
    }
    if(p.seatIdx!==null)this.seats[p.seatIdx]=null;
    this.players.splice(idx,1);
    // 强制退出且在游戏中：可能需要推进游戏
    if(force&&this.stage!=='waiting'){
      const alive=this.players.filter(x=>!x.folded&&x.connected&&x.seated);
      if(alive.length<=1)return{changed:true,result:this._endHand()};
      if(wasActing)return{changed:true,result:this._advance()};
    }
    return{changed:true};
  }

  reconnectMember(id){
    const p=this.players.find(p=>p.id===id);
    if(p){p.connected=true;return true;}
    return false;
  }

  /** 兼容旧接口（机器人直接占座） */
  addPlayer(id,name,chips){
    const seatIdx=this.seats.indexOf(null);
    if(seatIdx===-1)return{error:'没有空座位'};
    if(this.players.find(p=>p.id===id))return{error:'已在房间中'};
    const p={id,name,chips:chips||this.bigBlind*50,seatIdx,seated:true,
             cards:[],bet:0,totalBet:0,folded:true,allin:false,connected:true};
    this.players.push(p);
    this.seats[seatIdx]=id;
    return{ok:true,player:p};
  }

  // ─────────────────────────────────────────────────────────────
  //  开局
  // ─────────────────────────────────────────────────────────────
  startHand(){
    // 参与本局的人：seated=true，chips>0，connected=true
    const active=this.players.filter(p=>p.seated&&p.chips>0&&p.connected);
    if(active.length<2)return{error:'需要至少2名有筹码的玩家入座'};

    this.handNumber++;
    this.deck=shuffle(createDeck());
    this.communityCards=[];
    this.pot=0;this.sidePots=[];
    this.actionLog=[];this.revealedPlayers=[];
    this.winRates={};this.minRaise=this.bigBlind;
    this.actionRecord={};

    // 重置所有人牌局状态
    for(const p of this.players){
      p.cards=[];p.bet=0;p.totalBet=0;p.allin=false;
      // 未就坐/无筹码/断线 → 此局旁观
      p.folded=!p.seated||p.chips===0||!p.connected;
    }

    // 庄家轮转（在 active 里按座位号找下一个）
    // 第一局：dealerSeat 初始为 0，找出 >= 0 的第一个有效座位
    // 后续：找严格大于上局 dealer 的下一个座位
    if(this.handNumber===1){
      this.dealerSeat=this._firstActiveSeat(active);
    }else{
      this.dealerSeat=this._nextActiveSeat(this.dealerSeat,active);
    }

    if(active.length===2){
      // 单挑（heads-up）：庄家就是小盲，对手是大盲
      this.sbSeat = this.dealerSeat;
      this.bbSeat = this._nextActiveSeat(this.dealerSeat,active);
    }else{
      this.sbSeat = this._nextActiveSeat(this.dealerSeat,active);
      this.bbSeat = this._nextActiveSeat(this.sbSeat,active);
    }

    this._postBlind(this.sbSeat,this.smallBlind);
    this._postBlind(this.bbSeat,this.bigBlind);

    // 发牌
    for(const p of active)if(!p.folded)p.cards=[this.deck.pop(),this.deck.pop()];

    this.stage='preflop';
    this.actionRecord={};

    // 行动顺序：
    // - heads-up preflop: 庄家/SB 先行动
    // - 3+ 人 preflop: BB 之后第一个能行动的人（UTG）
    if(active.length===2){
      this.curIdx=this.players.findIndex(p=>p.seatIdx===this.sbSeat);
    }else{
      this.curIdx=this._nextCanActIdx(this._seatPlayerIdx(this.bbSeat));
    }
    return{ok:true};
  }

  _firstActiveSeat(active){
    const seats=active.map(p=>p.seatIdx).sort((a,b)=>a-b);
    return seats[0];
  }

  _nextActiveSeat(fromSeat,active){
    const seats=active.map(p=>p.seatIdx).sort((a,b)=>a-b);
    return seats.find(s=>s>fromSeat)??seats[0];
  }
  _seatPlayerIdx(seat){return this.players.findIndex(p=>p.seatIdx===seat);}
  _postBlind(seat,amt){
    const idx=this._seatPlayerIdx(seat);if(idx===-1)return;
    const p=this.players[idx];
    const actual=Math.min(amt,p.chips);
    p.chips-=actual;p.bet+=actual;p.totalBet+=actual;this.pot+=actual;
    if(p.chips===0)p.allin=true;
  }

  // ─────────────────────────────────────────────────────────────
  //  玩家操作
  // ─────────────────────────────────────────────────────────────
  action(playerId,type,amount=0){
    const cur=this.getActingPlayer();
    if(!cur||cur.id!==playerId)return{error:'不是你的回合'};

    const maxBet=Math.max(0,...this.players.map(p=>p.bet));
    const toCall=maxBet-cur.bet;
    const myMax=cur.chips+cur.bet;

    if(type==='fold'){
      cur.folded=true;
      this._log(cur.name,'弃牌',0);
    }else if(type==='check'){
      if(toCall>0)return{error:`需跟注 ${toCall}，不能过牌`};
      this._log(cur.name,'过牌',0);
    }else if(type==='call'){
      if(toCall<=0)return{error:'无需跟注，请过牌'};
      const pay=Math.min(toCall,cur.chips);
      cur.chips-=pay;cur.bet+=pay;cur.totalBet+=pay;this.pot+=pay;
      if(cur.chips===0)cur.allin=true;
      this._log(cur.name,'跟注',pay);
    }else if(type==='raise'||type==='bet'){
      const rt=Math.min(amount,myMax);
      const raise=rt-maxBet;
      const isAllIn=rt>=myMax;
      if(!isAllIn&&raise<this.minRaise)return{error:`最小加注至 ${maxBet+this.minRaise}`};
      if(rt<=maxBet&&!isAllIn)return{error:'加注额必须高于当前最高注'};
      const pay=rt-cur.bet;
      cur.chips-=pay;this.pot+=pay;cur.bet=rt;cur.totalBet+=pay;
      this.minRaise=Math.max(this.bigBlind,raise);
      if(cur.chips===0)cur.allin=true;
      this.actionRecord={};
      this._log(cur.name,'加注至',rt);
    }else if(type==='allin'){
      const all=cur.chips,nb=cur.bet+all;
      if(nb>maxBet){this.minRaise=Math.max(this.bigBlind,nb-maxBet);this.actionRecord={};}
      cur.chips=0;cur.bet=nb;cur.totalBet+=all;this.pot+=all;cur.allin=true;
      this._log(cur.name,'全押',all);
    }else return{error:'无效操作'};

    this.actionRecord[cur.id]=Math.max(0,...this.players.map(p=>p.bet));
    return this._advance();
  }

  _log(name,action,amount){
    this.actionLog.push({player:name,action,amount,stage:this.stage,time:Date.now(),handNumber:this.handNumber});
    if(this.actionLog.length>120)this.actionLog=this.actionLog.slice(-100);
  }

  _advance(){
    const alive=this.players.filter(p=>!p.folded&&p.connected&&p.seated);
    if(alive.length===1)return this._endHand();
    const canAct=alive.filter(p=>!p.allin);
    if(canAct.length===0)return this._runItOut();
    if(this._isRoundOver())return this._nextStage();
    this.curIdx=this._nextCanActIdx(this.curIdx);
    return{ok:true,state:this.getPublicState()};
  }

  _isRoundOver(){
    const canAct=this.players.filter(p=>!p.folded&&!p.allin&&p.connected&&p.seated);
    if(canAct.length===0)return true;
    const maxBet=Math.max(0,...this.players.map(p=>p.bet));
    for(const p of canAct){
      if(p.bet<maxBet)return false;
      const rec=this.actionRecord[p.id];
      if(rec===undefined||rec<maxBet)return false;
    }
    if(this.stage==='preflop'){
      const bb=this.players.find(p=>p.seatIdx===this.bbSeat);
      if(bb&&!bb.folded&&!bb.allin&&bb.connected&&bb.seated){
        if(this.actionRecord[bb.id]===undefined)return false;
      }
    }
    return true;
  }

  _nextCanActIdx(from){
    // ★ 按座位号顺时针查找下一个能行动的玩家
    // 之前的 bug：按 players 数组顺序查找，但玩家加入顺序 != 座位顺序
    const curPlayer=this.players[from];
    const fromSeat=curPlayer?.seatIdx;
    if(fromSeat==null)return from;
    const n=this.maxPlayers;
    for(let i=1;i<=n;i++){
      const seat=(fromSeat+i)%n;
      const p=this.players.find(p=>p.seatIdx===seat);
      if(p&&p.seated&&!p.folded&&!p.allin&&p.connected){
        return this.players.indexOf(p);
      }
    }
    return from;
  }

  _runItOut(){
    const alive=this.players.filter(p=>p.seated&&!p.folded&&p.cards.length>0);
    this.winRates=calcWinRates(alive,this.communityCards,1500);
    this.revealedPlayers=alive.map(p=>p.id);
    // 不再一次性发完所有牌，而是返回一个标记，让 index.js 分阶段广播
    // 标记 runOut=true 后，外层会用 dealOneCard 一张张翻
    return{ok:true,runOut:true,state:this.getPublicState()};
  }

  /** 翻一张公共牌（多人 all-in 时使用），返回是否翻完 */
  dealOneCommunityCard(){
    if(this.communityCards.length>=5)return false;
    // flop 阶段一次发 3 张，turn/river 一次 1 张
    if(this.communityCards.length===0){
      this.communityCards.push(this.deck.pop(),this.deck.pop(),this.deck.pop());
    }else{
      this.communityCards.push(this.deck.pop());
    }
    return this.communityCards.length<5;
  }

  /** 外部调用：完成摊牌结算（用于多人 all-in 慢翻牌结束后） */
  finishShowdown(){
    return this._showdown();
  }

  _nextStage(){
    this.players.forEach(p=>{p.bet=0;});
    this.minRaise=this.bigBlind;this.actionRecord={};
    if(this.stage==='preflop'){this.communityCards.push(this.deck.pop(),this.deck.pop(),this.deck.pop());this.stage='flop';}
    else if(this.stage==='flop'){this.communityCards.push(this.deck.pop());this.stage='turn';}
    else if(this.stage==='turn'){this.communityCards.push(this.deck.pop());this.stage='river';}
    else return this._showdown();
    this.curIdx=this._nextCanActFromSeat(this.dealerSeat);
    const canAct=this.players.filter(p=>p.seated&&!p.folded&&!p.allin&&p.connected);
    if(canAct.length<=1)return this._runItOut();
    return{ok:true,state:this.getPublicState()};
  }

  _nextCanActFromSeat(fromSeat){
    const n=this.maxPlayers;
    for(let i=1;i<=n;i++){
      const seat=(fromSeat+i)%n;
      const p=this.players.find(p=>p.seatIdx===seat);
      if(p&&p.seated&&!p.folded&&!p.allin&&p.connected)return this.players.indexOf(p);
    }
    return this.curIdx;
  }

  _showdown(){
    this.stage='showdown';
    const showdownPlayers=this.players.filter(p=>p.seated&&!p.folded&&p.cards.length>0);
    this.revealedPlayers=showdownPlayers.map(p=>p.id);
    this.sidePots=calcSidePots(this.players.map(p=>({id:p.id,totalBet:p.totalBet,active:p.seated&&!p.folded&&p.connected})));
    // ★ 防御性修正：如果 sidePots 总和 != game.pot（某些 edge case 可能丢失筹码），
    //   把差额补到最后一个 pot 上，保证总筹码守恒
    const potSum=this.sidePots.reduce((s,p)=>s+p.amount,0);
    if(potSum!==this.pot&&this.sidePots.length){
      this.sidePots[this.sidePots.length-1].amount+=(this.pot-potSum);
    }
    if(!this.sidePots.length){
      const alive=this.players.filter(p=>p.seated&&!p.folded);
      this.sidePots=[{amount:this.pot,eligible:alive.map(p=>p.id)}];
    }
    // 先把所有摊牌玩家都加入 results（won=0），方便前端展示底牌
    const results=[];
    for(const p of showdownPlayers){
      const hand=getBestHand([...p.cards,...this.communityCards]);
      results.push({
        playerId:p.id,name:p.name,won:0,
        hand:hand?.name||'',
        cards:[...p.cards],
        bestCards:hand?.cards||[],
        showdown:true
      });
    }
    // 然后按边池分配奖金
    for(const pot of this.sidePots){
      if(!pot.eligible.length)continue;
      const ctd=this.players.filter(p=>pot.eligible.includes(p.id)&&!p.folded);
      if(!ctd.length)continue;
      const ev=ctd.map(p=>({p,hand:getBestHand([...p.cards,...this.communityCards])}));
      ev.sort((a,b)=>cmpRank(b.hand,a.hand));
      const best=ev[0].hand;
      const winners=ev.filter(e=>cmpRank(e.hand,best)===0);
      const share=Math.floor(pot.amount/winners.length);
      const rem=pot.amount-share*winners.length;
      winners.forEach((w,i)=>{
        const won=share+(i===0?rem:0);w.p.chips+=won;
        const ex=results.find(r=>r.playerId===w.p.id);
        if(ex)ex.won+=won;
        else results.push({playerId:w.p.id,name:w.p.name,won,hand:w.hand?.name||'',cards:[...w.p.cards],bestCards:w.hand?.cards||[],showdown:true});
      });
    }
    // 排序：赢家在前
    results.sort((a,b)=>b.won-a.won);
    this.handHistory.push({handNumber:this.handNumber,results:[...results],communityCards:[...this.communityCards],time:Date.now()});
    if(this.handHistory.length>30)this.handHistory=this.handHistory.slice(-30);
    // 注意：先生成 publicState（此时 stage 仍是 showdown，前端可识别），再切回 waiting
    const state=this.getPublicState();
    this.stage='waiting';
    return{ok:true,showdown:true,results,state};
  }

  _endHand(){
    const winner=this.players.find(p=>p.seated&&!p.folded&&p.connected);
    if(!winner)return{ok:true,results:[],state:this.getPublicState()};
    winner.chips+=this.pot;
    const results=[{playerId:winner.id,name:winner.name,won:this.pot,hand:'其他人弃牌',cards:[],bestCards:[]}];
    this.handHistory.push({handNumber:this.handNumber,results:[...results],communityCards:[...this.communityCards],time:Date.now()});
    if(this.handHistory.length>30)this.handHistory=this.handHistory.slice(-30);
    this.stage='waiting';
    return{ok:true,showdown:false,results,state:this.getPublicState()};
  }

  // ── 辅助 ─────────────────────────────────────────────────────
  getActingPlayer(){return this.players[this.curIdx]||null;}
  getCallAmount(p){return Math.max(0,Math.max(0,...this.players.map(x=>x.bet))-p.bet);}
  seatedPlayers(){return this.players.filter(p=>p.seated);}
  spectators(){return this.players.filter(p=>!p.seated);}

  getPublicState(viewerId=null){
    const reveal=new Set(this.revealedPlayers);
    if(this.stage==='showdown')this.players.filter(p=>p.seated&&!p.folded).forEach(p=>reveal.add(p.id));
    const maxBet=Math.max(0,...this.players.map(p=>p.bet));
    return{
      roomId:this.roomId,stage:this.stage,handNumber:this.handNumber,
      pot:this.pot,communityCards:this.communityCards,
      currentPlayerId:this.getActingPlayer()?.id||null,
      dealerSeat:this.dealerSeat,sbSeat:this.sbSeat,bbSeat:this.bbSeat,
      smallBlind:this.smallBlind,bigBlind:this.bigBlind,
      minRaise:this.minRaise,maxBet,
      seats:this.seats,   // [playerId|null, ...]  长度=maxPlayers
      revealedPlayers:[...reveal],winRates:this.winRates,
      actionLog:this.actionLog.slice(-30),handHistory:this.handHistory,
      players:this.players.map(p=>({
        id:p.id,name:p.name,chips:p.chips,bet:p.bet,
        seatIdx:p.seatIdx,      // null=旁观, 数字=座位号
        seated:p.seated,        // 明确标志
        folded:p.folded,allin:p.allin,connected:p.connected,
        cardCount:p.cards.length,
        cards:(p.id===viewerId||reveal.has(p.id))?p.cards:null,
        bestHand:(reveal.has(p.id)&&p.cards.length>0&&this.communityCards.length>=3)
          ?(getBestHand([...p.cards,...this.communityCards])?.name||null)
          :null
      }))
    };
  }
}

module.exports={PokerGame,getBestHand,calcWinRates,cmpRank,shuffle,createDeck};
