'use strict';
const{PokerGame}=require('./PokerGame');
const{botDecide}=require('./BotAI');
const{v4:uuidv4}=require('uuid');

const rooms=new Map();       // roomId→room, code→room
const playerRooms=new Map(); // playerId→roomId
const BOT_NAMES=['张伟','李娜','王芳','陈磊','刘洋','赵明','周杰','吴静','郑帅','钱多多'];

function genCode(){return Math.random().toString(36).slice(2,8).toUpperCase();}

function createRoom({hostId,hostName,smallBlind=10,bigBlind=20,maxPlayers=6,buyIn=1000}){
  const roomId=uuidv4(),code=genCode();
  const game=new PokerGame({roomId,smallBlind,bigBlind,maxPlayers});
  const room={id:roomId,code,hostId,config:{smallBlind,bigBlind,maxPlayers,buyIn},
              game,bots:new Set(),botTimers:new Map(),createdAt:Date.now(),lastActivity:Date.now()};
  rooms.set(roomId,room);rooms.set(code,room);
  return room;
}

function getRoom(k){return rooms.get(k)||null;}

/** 进入房间（旁观者身份） */
function joinRoom(idOrCode,playerId,playerName){
  const room=getRoom(idOrCode);
  if(!room)return{error:'房间不存在'};
  // 如果该玩家已经在另一个房间里，先把旧房间清理掉
  const prevRoomId=playerRooms.get(playerId);
  if(prevRoomId&&prevRoomId!==room.id){
    const prev=rooms.get(prevRoomId);
    if(prev){
      const wasHost=prev.hostId===playerId;
      prev.game.removeMember(playerId);
      if(wasHost)transferHost(prev);
      _cleanup(prev);
    }
    playerRooms.delete(playerId);
  }
  if(room.game.players.find(p=>p.id===playerId)){
    playerRooms.set(playerId,room.id);
    // ★ 重新进入已在房间的情况：强制恢复 connected=true，避免"卡在离线"
    const p=room.game.players.find(x=>x.id===playerId);
    if(p)p.connected=true;
    return{ok:true,room};
  }
  const r=room.game.addMember(playerId,playerName);
  if(r.error)return r;
  playerRooms.set(playerId,room.id);
  room.lastActivity=Date.now();
  return{ok:true,room};
}

/** 选座入桌（游戏进行中也允许，下局参与） */
function sitDown(idOrCode,playerId,seatIdx,chips){
  const room=getRoom(idOrCode);
  if(!room)return{error:'房间不存在'};
  return room.game.sitDown(playerId,seatIdx,chips);
}

/** 站起离座（仅等待阶段） */
function standUp(idOrCode,playerId){
  const room=getRoom(idOrCode);
  if(!room)return{error:'房间不存在'};
  return room.game.standUp(playerId);
}

/** 添加机器人 */
function addBot(roomId){
  const room=rooms.get(roomId);
  if(!room)return{error:'房间不存在'};
  if(room.game.seats.indexOf(null)===-1)return{error:'没有空座位'};
  const botId=`bot_${uuidv4().slice(0,8)}`;
  const used=room.game.players.map(p=>p.name.replace('🤖',''));
  const name=BOT_NAMES.find(n=>!used.includes(n))||`机器人${room.bots.size+1}`;
  const r=room.game.addPlayer(botId,`🤖${name}`,room.config.buyIn);
  if(r.error)return r;
  room.bots.add(botId);playerRooms.set(botId,room.id);
  return{ok:true,botId,botName:`🤖${name}`};
}

/** 移除机器人 */
function removeBot(roomId,botId){
  const room=rooms.get(roomId);
  if(!room||!room.bots.has(botId))return{error:'机器人不存在'};
  if(room.game.stage!=='waiting')return{error:'游戏进行中'};
  room.game.removeMember(botId);
  room.bots.delete(botId);playerRooms.delete(botId);
  return{ok:true};
}

function scheduleBotAction(room,onAction){
  const cur=room.game.getActingPlayer();
  if(!cur||!room.bots.has(cur.id)||room.game.stage==='waiting')return;
  const botId=cur.id;
  if(room.botTimers.has(botId))clearTimeout(room.botTimers.get(botId));
  const t=setTimeout(()=>{
    room.botTimers.delete(botId);
    const c=room.game.getActingPlayer();
    if(!c||c.id!==botId)return;
    const dec=botDecide(room.game,botId);
    const result=room.game.action(botId,dec.type,dec.amount||0);
    if(result.ok)onAction(botId,result);
  },800+Math.random()*1400);
  room.botTimers.set(botId,t);
}

function clearBotTimers(room){
  for(const[,t]of room.botTimers)clearTimeout(t);
  room.botTimers.clear();
}

/** 转移房主 */
function transferHost(room){
  const next=room.game.players.find(p=>p.connected&&!room.bots.has(p.id)&&p.id!==room.hostId);
  if(next){room.hostId=next.id;return next.id;}
  return null;
}

function leaveRoom(playerId){
  const roomId=playerRooms.get(playerId);
  if(!roomId)return{room:null};
  const room=rooms.get(roomId);
  if(!room){playerRooms.delete(playerId);return{room:null};}
  const wasHost=room.hostId===playerId;
  // force=true：主动离开直接彻底移除，避免"僵尸座位"导致重新进入时卡在离线
  const r=room.game.removeMember(playerId,true);
  playerRooms.delete(playerId);
  if(wasHost)transferHost(room);
  _cleanup(room);
  return{room,result:r?.result};
}

function _cleanup(room){
  const real=room.game.players.filter(p=>p.connected&&!room.bots.has(p.id));
  if(real.length===0){
    clearBotTimers(room);
    for(const p of room.game.players)playerRooms.delete(p.id);
    rooms.delete(room.id);rooms.delete(room.code);
    console.log(`[房间] ${room.code} 已清理`);
  }
}

function forceCleanPlayer(playerId){
  const room=getRoomByPlayer(playerId);
  if(room){
    room.game.removeMember(playerId);
    room.bots.delete(playerId);
    if(room.hostId===playerId)transferHost(room);
    playerRooms.delete(playerId);
    _cleanup(room);
  }else{playerRooms.delete(playerId);}
}

function getRoomByPlayer(playerId){
  const id=playerRooms.get(playerId);
  if(!id)return null;
  const room=rooms.get(id);
  if(!room){playerRooms.delete(playerId);return null;}
  return room;
}

function listRooms(){
  const seen=new Set(),result=[];
  const now=Date.now();
  for(const[,room]of rooms){
    if(seen.has(room.id))continue;seen.add(room.id);
    if(now-room.lastActivity>2*60*60*1000){_cleanup(room);continue;}
    result.push({id:room.id,code:room.code,
      playerCount:room.game.players.filter(p=>p.connected||room.bots.has(p.id)).length,
      seatedCount:room.game.seatedPlayers().length,
      botCount:room.bots.size,maxPlayers:room.config.maxPlayers,
      stage:room.game.stage,smallBlind:room.config.smallBlind,bigBlind:room.config.bigBlind,
      buyIn:room.config.buyIn,createdAt:room.createdAt});
  }
  return result.sort((a,b)=>b.createdAt-a.createdAt).slice(0,50);
}

module.exports={createRoom,getRoom,joinRoom,sitDown,standUp,leaveRoom,forceCleanPlayer,
  getRoomByPlayer,listRooms,addBot,removeBot,transferHost,scheduleBotAction,clearBotTimers};
