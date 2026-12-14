import http from 'node:http';import net from 'node:net';import os from 'node:os';import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import {spawn} from 'node:child_process';import {randomBytes} from 'node:crypto';
const delay=ms=>new Promise(r=>setTimeout(r,ms));
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'sync-api-fixture-'));
const probe=net.createServer();
await new Promise(r=>probe.listen(0,'127.0.0.1',r));
const redisPort=probe.address().port, redisPassword=randomBytes(24).toString('hex');
await new Promise(r=>probe.close(r));
const redis=spawn(process.env.REDIS_SERVER||'redis-server',['--bind','127.0.0.1','--port',String(redisPort),'--protected-mode','yes','--requirepass',redisPassword,'--dir',dir,'--save','','--appendonly','no','--loglevel','warning'],{stdio:'ignore'});
let redisErr;redis.on('error',e=>redisErr=e);
const serialize=cmd=>Buffer.concat([Buffer.from('*'+cmd.length+'\r\n'),...cmd.flatMap(v=>{const x=Buffer.from(String(v));return [Buffer.from('$'+x.length+'\r\n'),x,Buffer.from('\r\n')];})]);
function resp(b,i=0){
  const end=b.indexOf('\r\n',i+1);if(end===-1)return null;
  const x=b.subarray(i+1,end).toString(), n=Number(x), p=end+2;
  switch(String.fromCharCode(b[i])){
    case '+':return [x,p];
    case '-':return [{error:x},p];
    case ':':return [n,p];
    case '$':return n===-1?[null,p]:b.length<p+n+2?null:[b.subarray(p,p+n).toString(),p+n+2];
    case '*':{
      if(n===-1)return [null,p];
      const a=[];let at=p;
      for(let j=0;j<n;j++){const parsed=resp(b,at);if(!parsed)return null;a.push(parsed[0]);at=parsed[1];}
      return [a,at];
    }
    default:throw Error('unknown RESP marker');
  }
}
function run(command){
  return new Promise((resolve,reject)=>{
    const socket=net.connect(redisPort,'127.0.0.1');let data=Buffer.alloc(0);
    socket.on('connect',()=>socket.write(Buffer.concat([serialize(['AUTH',redisPassword]),serialize(command)])));
    socket.on('error',reject);socket.setTimeout(6000,()=>socket.destroy(Error('Redis test timeout')));
    socket.on('data',x=>{
      data=Buffer.concat([data,x]);
      const authed=resp(data);
      if(!authed)return;
      if(authed[0]!=='OK'){socket.destroy();reject(Error('fixture auth failed'));return;}
      const parsed=resp(data,authed[1]);
      if(parsed){socket.destroy(); resolve(parsed[0]);}
    });
  });
}

const fetchDefault=globalThis.fetch;
process.env.DNDN_SYNC_V2_REST_URL='https://local-synthetic-test.upstash.io';
process.env.DNDN_SYNC_V2_REST_TOKEN=randomBytes(24).toString('hex');
process.env.DNDN_SYNC_V2_EPOCH=randomBytes(16).toString('hex');
globalThis.fetch=async (url,opts)=>{
 if(String(url)!==process.env.DNDN_SYNC_V2_REST_URL+'/pipeline'){ if (!/^http:\/\/127[.]0[.]0[.]1:/.test(String(url))) throw Error('only loopback fixture access'); return fetchDefault(url,opts); }
 const out=[];
 for(const command of JSON.parse(opts.body)){
   const value=await run(command);
   out.push(value?.error?{error:value.error}:{result:value});
 }
 return Response.json(out);
};
try{
 for(let i=0;i<100;i++){
  if(redisErr)throw redisErr;
  try{if(await run(['PING'])==='PONG')break;}catch{}
  await delay(30);
 }
 assert.equal(await run(['SET','deundeun:sync:authority:v2',process.env.DNDN_SYNC_V2_EPOCH]),'OK');
 const test=(await import('./strict-sync-contract.cjs')).default;
 await test();
}finally{redis.kill();await fs.rm(dir,{recursive:true,force:true});}
