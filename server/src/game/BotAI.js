'use strict';
const{getBestHand,cmpRank,createDeck,shuffle}=require('./PokerGame');
function estimateWinRate(holeCards,community,opponents,sims=300){
  if(!holeCards||holeCards.length<2||opponents<1)return 0.5;
  const known=new Set([...holeCards,...community].map(c=>`${c.rank}${c.suit}`));
  const deck=createDeck().filter(c=>!known.has(`${c.rank}${c.suit}`));
  let wins=0,ties=0;
  for(let s=0;s<sims;s++){
    const d=shuffle(deck);let i=0;
    const board=[...community];while(board.length<5)board.push(d[i++]);
    const mine=getBestHand([...holeCards,...board]);
    let win=true,tie=false;
    for(let op=0;op<opponents;op++){
      const oh=getBestHand([d[i++],d[i++],...board]);
      const c=cmpRank(mine,oh);
      if(c<0){win=false;break;}if(c===0)tie=true;
    }
    if(win&&!tie)wins++;else if(win&&tie)ties+=0.5;
  }
  return(wins+ties)/sims;
}
function botDecide(game,botId){
  const bot=game.players.find(p=>p.id===botId);
  if(!bot||bot.folded)return{type:'fold'};
  const community=game.communityCards;
  const opponents=game.seatedPlayers().filter(p=>!p.folded&&!p.allin&&p.id!==botId&&p.connected).length;
  const toCall=game.getCallAmount(bot);
  const pot=game.pot,myChips=bot.chips,myBet=bot.bet;
  const sims=community.length===0?120:250;
  const wr=estimateWinRate(bot.cards,community,Math.max(1,opponents),sims);
  const potOdds=toCall>0?toCall/(pot+toCall):0;
  const maxBet=Math.max(0,...game.players.map(p=>p.bet));
  const minR=maxBet+(game.minRaise||game.bigBlind);
  const myMax=myChips+myBet;
  if(wr>=0.72){
    if(myChips<=toCall*2)return{type:'allin'};
    const t=Math.min(myMax,Math.round(pot*0.9)+myBet);
    if(t>=minR)return{type:'raise',amount:t};
    return toCall>0?{type:'call'}:{type:'check'};
  }
  if(wr>=0.55){
    if(toCall===0){
      if(Math.random()<0.45&&minR<=myMax)return{type:'raise',amount:Math.min(myMax,Math.round(pot*0.5)+myBet)};
      return{type:'check'};
    }
    if(wr>potOdds)return{type:'call'};
    return{type:'fold'};
  }
  if(wr>=0.35){
    if(toCall===0)return{type:'check'};
    if(wr>potOdds&&toCall<=myChips*0.18)return{type:'call'};
    return{type:'fold'};
  }
  if(toCall===0)return{type:'check'};
  if(Math.random()<0.06&&myMax>=minR)return{type:'raise',amount:Math.min(myMax,minR)};
  return{type:'fold'};
}
module.exports={botDecide,estimateWinRate};
