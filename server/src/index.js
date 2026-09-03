'use strict';
const path = require('path');
// 从 server 目录加载 .env，避免受 PM2/进程 cwd 影响导致配置丢失
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const express=require('express');
const http=require('http');
const{Server}=require('socket.io');
const cors=require('cors');
const jwt=require('jsonwebtoken');
const bcrypt=require('bcryptjs');
const{v4:uuidv4}=require('uuid');
const{
  createRoom,getRoom,joinRoom,sitDown,standUp,leaveRoom,forceCleanPlayer,
  getRoomByPlayer,listRooms,addBot,removeBot,transferHost,
  scheduleBotAction,clearBotTimers
}=require('./game/RoomManager');

const app=express();
const server=http.createServer(app);
const JWT_SECRET=process.env.JWT_SECRET||'poker_secret_change_in_prod';
const PORT=process.env.PORT||3000;
// CLIENT_URL: 生产环境应设为具体域名（如 "https://poker.example.com"），用逗号分隔多个
// 未设置时默认允许所有来源（但配合 credentials 需要反射 origin）
const CLIENT_URL=process.env.CLIENT_URL||'*';
const allowedOrigins=CLIENT_URL==='*'?'*':CLIENT_URL.split(',').map(s=>s.trim()).filter(Boolean);

// CORS: credentials:true 不能配 origin:'*'，需要反射具体 origin
const corsOptions={
  origin:(origin,cb)=>{
    if(!origin)return cb(null,true); // 同源/服务端请求
    if(allowedOrigins==='*')return cb(null,true);
    if(allowedOrigins.includes(origin))return cb(null,true);
    cb(new Error('CORS: origin not allowed'));
  },
  credentials:true
};
app.use(cors(corsOptions));
app.use(express.json({limit:'1mb'}));

// 信任反向代理（nginx），正确读取 X-Forwarded-Proto / X-Forwarded-For
app.set('trust proxy',true);

// ── 前端静态文件 (SPA) ─────────────────────────────────────
const DIST_PATH = path.join(__dirname, '../../client/dist');
app.use(express.static(DIST_PATH, { dotfiles: 'ignore' }));

// SPA 路由回退：非 API 的路径都返回 index.html
app.get('*', (req, res, next) => {
  // 跳过 API 和 WebSocket 路径
  if (req.path.startsWith('/api/') || req.path.startsWith('/socket.io/')) return next();
  res.sendFile(path.join(DIST_PATH, 'index.html'));
});

const users=new Map();
app.post('/api/register',async(req,res)=>{
  const{username,password}=req.body||{};
  if(!username||!password)return res.status(400).json({error:'用户名和密码不能为空'});
  if(username.length<2||username.length>16)return res.status(400).json({error:'用户名2-16位'});
  if([...users.values()].find(u=>u.username===username))return res.status(400).json({error:'用户名已存在'});
  const id=uuidv4(),hash=await bcrypt.hash(password,10);
  users.set(id,{id,username,password:hash,chips:10000});
  res.json({token:jwt.sign({id,username},JWT_SECRET,{expiresIn:'7d'}),user:{id,username,chips:10000}});
});
app.post('/api/login',async(req,res)=>{
  const{username,password}=req.body||{};
  const user=[...users.values()].find(u=>u.username===username);
  if(!user||!await bcrypt.compare(password,user.password))return res.status(401).json({error:'用户名或密码错误'});
  res.json({token:jwt.sign({id:user.id,username:user.username},JWT_SECRET,{expiresIn:'7d'}),
            user:{id:user.id,username:user.username,chips:user.chips}});
});
app.get('/api/rooms',(_,res)=>res.json(listRooms()));
app.get('/api/health',(_,res)=>res.json({ok:true,time:Date.now()}));

const io=new Server(server,{
  cors:{
    origin:(origin,cb)=>{
      if(!origin)return cb(null,true);
      if(allowedOrigins==='*')return cb(null,true);
      if(allowedOrigins.includes(origin))return cb(null,true);
      console.warn('[socket.io CORS] rejected origin:',origin,'allowed:',allowedOrigins);
      cb(new Error('CORS: origin not allowed'));
    },
    credentials:true,
    methods:['GET','POST']
  },
  // 生产环境 nginx 反代推荐显式允许两种 transport
  transports:['websocket','polling'],
  allowEIO3:true,
  pingTimeout:60000,
  pingInterval:25000,
  // 增大最大 HTTP buffer，防止 polling 握手包被截断
  maxHttpBufferSize:1e6
});
io.use((socket,next)=>{
  try{
    const p=jwt.verify(socket.handshake.auth?.token||'',JWT_SECRET);
    socket.userId=p.id;socket.username=p.username;next();
  }catch{next(new Error('token无效'));}
});

// ── 定时器 ───────────────────────────────────────────────────────
const ACTION_TIMEOUT=30;
const actionTimers=new Map();
// 离线用户的清理 timer（重连时要取消，避免被误踢）
const disconnectTimers=new Map();  // userId → timeout
function clearActionTimer(roomId){
  if(actionTimers.has(roomId)){clearTimeout(actionTimers.get(roomId));actionTimers.delete(roomId);}
}
function setActionTimer(roomId,playerId){
  clearActionTimer(roomId);
  actionTimers.set(roomId,setTimeout(()=>{
    actionTimers.delete(roomId);
    const room=getRoom(roomId);
    if(!room)return;
    const cur=room.game.getActingPlayer();
    if(!cur||cur.id!==playerId)return;
    // 超时：能过牌就过牌（免费），否则弃牌
    const toCall=room.game.getCallAmount(cur);
    const r=room.game.action(playerId,toCall>0?'fold':'check');
    if(r.ok){
      broadcastState(room,r);
      if(!r.results&&!r.runOut)scheduleNext(room);
    }
  },ACTION_TIMEOUT*1000));
}

// ── 广播 ─────────────────────────────────────────────────────────
function broadcastState(room,result){
  if(!result.ok)return;
  room.lastActivity=Date.now();
  for(const p of room.game.players){
    io.to(`user:${p.id}`).emit('gameState',{...result,state:room.game.getPublicState(p.id)});
  }
  // ★ 多人 all-in 慢翻牌：分阶段一张张发
  if(result.runOut){
    clearActionTimer(room.id);clearBotTimers(room);
    io.to(room.id).emit('runOutStart',{}); // 通知前端进入慢翻模式
    runOutShowdown(room);
    return;
  }
  if(result.results){
    clearActionTimer(room.id);clearBotTimers(room);
    io.to(room.id).emit('handResult',result.results);
    setTimeout(()=>{
      const r2=getRoom(room.id);if(!r2)return;
      const ready=r2.game.players.filter(p=>p.seated&&p.chips>0&&p.connected);
      if(ready.length>=2&&r2.game.stage==='waiting'){
        const r=r2.game.startHand();
        if(r.ok){
          io.to(r2.id).emit('handResult',null);
          broadcastState(r2,{ok:true});
          scheduleNext(r2);
        }
      }else{
        io.to(r2.id).emit('readyForNext',{});
      }
    },5500);
  }
}

/** 多人 all-in 慢翻牌：逐张揭示，放慢节奏营造紧张感 */
function runOutShowdown(room){
  const FIRST=2400;  // ALL-IN 动画后到首张牌的时间
  const STEP=2200;   // 每翻一张的间隔
  const FINAL=2600;  // 翻完到结算的停顿
  function reveal(){
    const r=getRoom(room.id);if(!r)return;
    const more=r.game.dealOneCommunityCard();     // 再翻
    // 通知前端"即将揭示"某张牌，驱动翻牌动画
    io.to(room.id).emit('runOutDeal',{count:r.game.communityCards.length});
    // 广播新状态（runOut 标记保持，前端隐藏普通回合 UI）
    for(const p of r.game.players){
      io.to(`user:${p.id}`).emit('gameState',{ok:true,runOut:true,state:r.game.getPublicState(p.id)});
    }
    if(more){
      setTimeout(reveal,STEP);
    }else{
      // 翻完所有牌，停顿后结算
      setTimeout(()=>{
        const r3=getRoom(room.id);if(!r3)return;
        const final=r3.game.finishShowdown();
        if(final.ok){
          io.to(r3.id).emit('runOutEnd',{}); // 显式通知前端清掉慢翻牌横幅
          for(const p of r3.game.players){
            io.to(`user:${p.id}`).emit('gameState',{...final,state:r3.game.getPublicState(p.id)});
          }
          if(final.results){
            io.to(r3.id).emit('handResult',final.results);
            setTimeout(()=>{
              const r4=getRoom(room.id);if(!r4)return;
              const ready=r4.game.players.filter(p=>p.seated&&p.chips>0&&p.connected);
              if(ready.length>=2&&r4.game.stage==='waiting'){
                const sh=r4.game.startHand();
                if(sh.ok){
                  io.to(r4.id).emit('handResult',null);
                  broadcastState(r4,{ok:true});
                  scheduleNext(r4);
                }
              }else io.to(r4.id).emit('readyForNext',{});
            },5500);
          }
        }
      },FINAL);
    }
  }
  // 第一张延迟稍长，让 ALL-IN 动画有时间播放
  setTimeout(reveal,FIRST);
}

/** roomUpdate 包含所有人的 seated 状态，供前端正确渲染 */
function emitRoomUpdate(room){
  const config={...room.config,hostId:room.hostId};
  const players=room.game.players.map(p=>({
    id:p.id,name:p.name,chips:p.chips,
    seatIdx:p.seatIdx,   // null=旁观
    seated:p.seated,     // boolean 明确标志
    isBot:room.bots.has(p.id),
    connected:p.connected
  }));
  io.to(room.id).emit('roomUpdate',{
    players,config,
    seats:room.game.seats,   // [playerId|null, ...]
    code:room.code
  });
}

function scheduleNext(room){
  if(!room||room.game.stage==='waiting')return;
  const cur=room.game.getActingPlayer();if(!cur)return;
  if(room.bots.has(cur.id)){
    clearActionTimer(room.id);
    scheduleBotAction(room,(botId,result)=>{
      broadcastState(room,result);
      if(!result.results&&!result.runOut)scheduleNext(room);
    });
  }else{
    io.to(room.id).emit('timer',{playerId:cur.id,seconds:ACTION_TIMEOUT});
    setActionTimer(room.id,cur.id);
  }
}

// ── Socket 事件 ───────────────────────────────────────────────────
io.on('connection',socket=>{
  console.log(`[+] ${socket.username}`);
  socket.join(`user:${socket.userId}`);

  // 辅助：进入新房间前先把该 socket 从所有旧 room 中剔除
  // （除了 socket 自身的默认 room 和 user:xxx 通道）
  function leaveAllRooms(){
    for(const r of [...socket.rooms]){
      if(r!==socket.id&&r!==`user:${socket.userId}`)socket.leave(r);
    }
  }

  // 创建房间（创建者自动成为旁观者加入）
  socket.on('createRoom',({smallBlind,bigBlind,maxPlayers,buyIn},cb)=>{
    try{
      // ★ 先把旧房间的服务端状态彻底清理，避免新旧房间状态串台
      const old=getRoomByPlayer(socket.userId);
      if(old){
        const wasHost=old.hostId===socket.userId;
        const{result}=leaveRoom(socket.userId);
        io.to(old.id).emit('playerLeft',{playerId:socket.userId,name:socket.username});
        if(result&&result.ok){broadcastState(old,result);if(!result.results&&!result.runOut)scheduleNext(old);}
        if(wasHost&&old.hostId!==socket.userId)io.to(old.id).emit('hostChanged',{newHostId:old.hostId});
      }
      leaveAllRooms();
      const sb=+smallBlind||10,bb=+bigBlind||(sb*2);
      const room=createRoom({hostId:socket.userId,hostName:socket.username,
        smallBlind:sb,bigBlind:bb,
        maxPlayers:Math.min(10,Math.max(2,+maxPlayers||6)),
        buyIn:Math.max(bb*10,+buyIn||1000)});
      const jr=joinRoom(room.id,socket.userId,socket.username);
      if(jr.error)return cb({error:jr.error});
      socket.join(room.id);
      cb({ok:true,roomId:room.id,code:room.code,config:{...room.config,hostId:room.hostId}});
      emitRoomUpdate(room);
    }catch(e){cb({error:e.message});}
  });

  // 加入房间（旁观者身份进入，需手动选座）
  socket.on('joinRoom',({roomCode},cb)=>{
    try{
      const result=joinRoom(roomCode,socket.userId,socket.username);
      if(result.error)return cb({error:result.error});
      const room=result.room;
      // ★ 先离开所有旧 socket room，再加入新 room，避免串台
      leaveAllRooms();
      socket.join(room.id);
      cb({ok:true,roomId:room.id,code:room.code,config:{...room.config,hostId:room.hostId}});
      emitRoomUpdate(room);
    }catch(e){cb({error:e.message});}
  });

  // ★ 入座（游戏中也允许，等下一局参与）
  socket.on('sitDown',({seatIdx,buyIn},cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    const chips=Math.max(
      room.config.bigBlind*10,
      +buyIn||room.config.buyIn||1000
    );
    const r=room.game.sitDown(socket.userId,+seatIdx,chips);
    if(r.error)return cb?.({error:r.error});
    cb?.({ok:true,chips});
    emitRoomUpdate(room);
    // 同时广播 gameState，让所有人看到座位变化
    for(const p of room.game.players){
      io.to(`user:${p.id}`).emit('gameState',{ok:true,state:room.game.getPublicState(p.id)});
    }
  });

  // ★ 离座（仅等待阶段）
  socket.on('standUp',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    const r=room.game.standUp(socket.userId);
    if(r.error)return cb?.({error:r.error});
    cb?.({ok:true});
    emitRoomUpdate(room);
    for(const p of room.game.players){
      io.to(`user:${p.id}`).emit('gameState',{ok:true,state:room.game.getPublicState(p.id)});
    }
  });

  // 添加机器人
  socket.on('addBot',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    if(room.hostId!==socket.userId)return cb?.({error:'仅房主可操作'});
    const r=addBot(room.id);
    if(r.error)return cb?.({error:r.error});
    cb?.({ok:true,botId:r.botId,botName:r.botName});
    emitRoomUpdate(room);
  });

  // 移除机器人
  socket.on('removeBot',({botId},cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    if(room.hostId!==socket.userId)return cb?.({error:'仅房主可操作'});
    const r=removeBot(room.id,botId);
    if(r.error)return cb?.({error:r.error});
    cb?.({ok:true});
    emitRoomUpdate(room);
  });

  // 开始游戏
  socket.on('startGame',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb({error:'不在房间中'});
    if(room.hostId!==socket.userId)return cb({error:'仅房主可开始'});
    const r=room.game.startHand();
    if(r.error)return cb({error:r.error});
    cb({ok:true});
    broadcastState(room,{ok:true});
    scheduleNext(room);
  });

  // 玩家操作
  socket.on('playerAction',({type,amount},cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb({error:'不在房间中'});
    if(room.bots.has(socket.userId))return cb({error:'机器人不能手动操作'});
    const r=room.game.action(socket.userId,type,+amount||0);
    if(r.error)return cb({error:r.error});
    cb({ok:true});
    broadcastState(room,r);
    // ★ runOut 模式下，由 runOutShowdown 接管后续流程，不能再 scheduleNext
    if(!r.results&&!r.runOut)scheduleNext(room);
  });

  // 下一局（任何在房间的人都可触发，方便房主出局/断线时其他人推进）
  socket.on('nextHand',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    if(room.game.stage!=='waiting')return cb?.({error:'当前局未结束'});
    const r=room.game.startHand();
    if(r.error)return cb?.({error:r.error});
    cb?.({ok:true});
    broadcastState(room,{ok:true});
    scheduleNext(room);
  });

  // 离开房间
  socket.on('leaveRoom',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(room){
      const wasHost=room.hostId===socket.userId;
      const{result}=leaveRoom(socket.userId);
      socket.leave(room.id);
      io.to(room.id).emit('playerLeft',{playerId:socket.userId,name:socket.username});
      // 关键：玩家中途退出，必须广播新状态并推进下一位行动
      if(result&&result.ok){
        broadcastState(room,result);
        if(!result.results&&!result.runOut)scheduleNext(room);
      }
      if(wasHost&&room.hostId!==socket.userId){
        io.to(room.id).emit('hostChanged',{newHostId:room.hostId});
      }
      emitRoomUpdate(room);
    }
    cb?.({ok:true});
  });

  // 强制清理
  socket.on('forceLeave',(_,cb)=>{
    forceCleanPlayer(socket.userId);
    cb?.({ok:true});
  });

  // 断线
  socket.on('disconnect',()=>{
    console.log(`[-] ${socket.username}`);
    const room=getRoomByPlayer(socket.userId);
    if(room){
      const p=room.game.players.find(p=>p.id===socket.userId);
      if(p)p.connected=false;
      io.to(room.id).emit('playerDisconnected',{playerId:socket.userId,name:socket.username});
      // ★ 记录清理 timer，重连时取消。延长到 20 秒（适配手机端切后台/网络抖动）
      if(disconnectTimers.has(socket.userId))clearTimeout(disconnectTimers.get(socket.userId));
      disconnectTimers.set(socket.userId,setTimeout(()=>{
        disconnectTimers.delete(socket.userId);
        const r2=getRoomByPlayer(socket.userId);if(!r2)return;
        const p2=r2.game.players.find(p=>p.id===socket.userId);
        if(p2&&!p2.connected){
          const wasHost=r2.hostId===socket.userId;
          const{result}=leaveRoom(socket.userId);
          io.to(r2.id).emit('playerLeft',{playerId:socket.userId,name:socket.username});
          if(result&&result.ok){
            broadcastState(r2,result);
            if(!result.results&&!result.runOut)scheduleNext(r2);
          }
          if(wasHost&&r2.hostId!==socket.userId){
            io.to(r2.id).emit('hostChanged',{newHostId:r2.hostId});
          }
          emitRoomUpdate(r2);
        }
      },20000));
    }
  });

  // 重连
  socket.on('reconnectRoom',(_,cb)=>{
    // ★ 取消正在排队的"离线清理" timer
    if(disconnectTimers.has(socket.userId)){
      clearTimeout(disconnectTimers.get(socket.userId));
      disconnectTimers.delete(socket.userId);
    }
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'无房间记录',code:'NO_ROOM'});
    const ok=room.game.reconnectMember(socket.userId);
    if(ok){
      leaveAllRooms();
      socket.join(room.id);room.lastActivity=Date.now();
      cb?.({ok:true,state:room.game.getPublicState(socket.userId),
            config:{...room.config,hostId:room.hostId},code:room.code,roomId:room.id});
      io.to(room.id).emit('playerReconnected',{playerId:socket.userId,name:socket.username});
      emitRoomUpdate(room);
    }else cb?.({error:'不在此房间',code:'NOT_IN_ROOM'});
  });

  // 历史
  socket.on('getHistory',(_,cb)=>{
    const room=getRoomByPlayer(socket.userId);
    cb?.({ok:true,history:room?.game?.handHistory||[]});
  });

  // ★ 表情包：扔鸡蛋 / 送玫瑰
  socket.on('throwEmote',({targetId,type},cb)=>{
    const room=getRoomByPlayer(socket.userId);
    if(!room)return cb?.({error:'不在房间中'});
    if(!targetId||!['egg','rose','beer','clap','poop'].includes(type))return cb?.({error:'参数无效'});
    const target=room.game.players.find(p=>p.id===targetId);
    if(!target)return cb?.({error:'目标玩家不存在'});
    // 简单防刷：每个 socket 每秒最多发 2 次
    if(!socket._emoteAt)socket._emoteAt=[];
    const now=Date.now();
    socket._emoteAt=socket._emoteAt.filter(t=>now-t<1000);
    if(socket._emoteAt.length>=2)return cb?.({error:'手速太快啦'});
    socket._emoteAt.push(now);
    io.to(room.id).emit('emote',{
      fromId:socket.userId,fromName:socket.username,
      toId:targetId,toName:target.name,type,time:now
    });
    cb?.({ok:true});
  });
});

server.listen(PORT,'0.0.0.0',()=>{
  console.log(`🃏 德州扑克服务器 running on 0.0.0.0:${PORT}`);
  console.log(`   CLIENT_URL env  = ${CLIENT_URL}`);
  console.log(`   Allowed origins = ${allowedOrigins==='*'?'* (any)':allowedOrigins.join(', ')}`);
  console.log(`   Transports      = websocket, polling`);
});
