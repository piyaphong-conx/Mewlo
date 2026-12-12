const {Client,GatewayIntentBits:I}=require('discord.js')
const v=require('@discordjs/voice')
const {spawn}=require('node:child_process')
function parse(s){
 if(s==='!tone') return s
 let u
 try{u=new URL(s.trim())}catch{return}
 if(!['www.youtube.com','youtube.com','music.youtube.com','m.youtube.com','youtu.be'].includes(u.hostname))return
 const id=u.hostname==='youtu.be'?u.pathname.slice(1):u.searchParams.get('v')
 if(/^[a-zA-Z0-9_-]{11}$/.test(id||''))return 'https://www.youtube.com/watch?v='+id
}
function audio(url){
 const tone=url==='!tone'
 const child=(cmd,args,opts={})=>spawn(cmd,args,{windowsHide:true,...opts})
 const ff=child('ffmpeg',['-v','error',...(tone?['-f','lavfi','-i','sine=frequency=440:duration=2']:['-i','pipe:0']),'-ac','2','-ar','48000','-f','s16le','pipe:1'])
 const yt=tone?null:child('python',['-m','yt_dlp','--ignore-config','--quiet','--no-playlist','--js-runtimes','node','-f','bestaudio/best','-o','-',url],{env:{...process.env,PYTHONPATH:__dirname+'/vendor'}})
 ff.stdin.on('error',()=>{})
 yt?.stdout.pipe(ff.stdin)
 for(const p of [ff,yt].filter(Boolean)){
  p.stderr.resume()
  p.on('error',e=>{console.error(e.message);ff.kill();yt?.kill()})
 }
 const r=v.createAudioResource(ff.stdout,{inputType:v.StreamType.Raw})
 const close=()=>{ff.kill();yt?.kill()}
 r.playStream.once('close',close)
 return {r,close}
}
async function probe(url){
 if(!url)throw Error('invalid URL')
 const {r,close}=audio(url)
 const decoder=new (require('opusscript'))(48000,2,2049)
 let n=0,peak=0
 const timer=setTimeout(()=>{close();process.exit(2)},45000)
 try{
 for await(const packet of r.playStream){
 const b=decoder.decode(packet)
 for(let i=0;i<b.length;i+=2)peak=Math.max(peak,Math.abs(b.readInt16LE(i)))
 if(++n>=250)break
 }
 console.log({url,opusFrames:n,seconds:n/50,peak})
 if(!peak||n<90)process.exitCode=1
 }finally{clearTimeout(timer);close();decoder.delete()}
}
function start(){
 const {DISCORD_TOKEN,TEXT_CHANNEL_ID}=process.env
 if(!DISCORD_TOKEN||!TEXT_CHANNEL_ID)throw Error('Set DISCORD_TOKEN and TEXT_CHANNEL_ID in .env')
 const client=new Client({intents:[I.Guilds,I.GuildMessages,I.MessageContent,I.GuildVoiceStates]})
 const player=v.createAudioPlayer()
 let conn,current,queue=[],room,timeout
 const say=s=>room.send({content:s,allowedMentions:{parse:[]}}).catch(console.error)
 function leave(){
 clearTimeout(timeout);queue=[];current?.close();current=null;player.stop(true)
 if(conn&&conn.state.status!=='destroyed')conn.destroy()
 conn=null
 }
 function next(){
 if(current||!conn)return
 clearTimeout(timeout)
 if(!queue.length){timeout=setTimeout(leave,60000);return}
 const url=queue.shift()
 current={url,...audio(url)}
 player.play(current.r)
 timeout=setTimeout(()=>player.stop(true),45000)
 }
 player.on('playing',()=>{clearTimeout(timeout);say('▶ <'+current.url+'>')})
 player.on('error',e=>console.error(e.message))
 player.on('idle',()=>{
 if(!current)return
 console.log('Audio ms',current.r.playbackDuration);if(!current.r.playbackDuration)say('เปิดเสียงไม่ได้ ลอง !tone')
 current.close();current=null;next()
 })
 client.once('clientReady',()=>console.log('Ready'))
 client.on('messageCreate',async m=>{
 if(m.author.bot||m.channelId!==TEXT_CHANNEL_ID||!m.guild)return
 const vc=m.member?.voice.channel,cmd=m.content.trim(),url=parse(cmd)
 if(!vc||(!url&&!['!skip','!stop','!queue'].includes(cmd)))return
 if(conn&&conn.joinConfig.channelId!==vc.id)return
 room=m.channel
 if(cmd==='!stop')return leave()
 if(cmd==='!skip')return player.stop(true)
 if(cmd==='!queue')return say([current?.url,...queue].filter(Boolean).slice(0,20).map(x=>'<'+x+'>').join('\n')||'คิวว่าง')
 if(queue.length>=30)return say('คิวเต็ม')
 queue.push(url)
 if(conn){if(conn.state.status==='ready')next();return}
 try{
 const c=conn=v.joinVoiceChannel({channelId:vc.id,guildId:m.guild.id,adapterCreator:m.guild.voiceAdapterCreator})
 c.on('error',e=>console.error(e.message))
 await v.entersState(c,v.VoiceConnectionStatus.Ready,20000)
 if(conn!==c)return
 c.subscribe(player);console.log('Voice connected');next()
 }catch{if(conn?.joinConfig.channelId===vc.id){leave();say('เชื่อมต่อห้องเสียงไม่ได้')}}
 })
 client.login(DISCORD_TOKEN).catch(()=>{console.error('Login failed. Check token and intents');process.exit(1)})
}
if(process.argv[2])probe(parse(process.argv[2]))
else start()

