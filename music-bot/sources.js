// No user-supplied filesystem paths or remote URLs. All media is piped to ffmpeg.
const fs = require("node:fs");
const path = require("node:path");
const { Readable, Transform } = require("node:stream");
const { pipeline } = require("node:stream/promises");
const root = path.resolve("data/library");
const maxBytes = 100 * 1024 * 1024;
const cache = new Map(), pending = new Map(), broken = new Map();
const health = {library:{}, youtube:{}, archive:{}};
let files = new Map(), links = {}, refreshAt = 0, offlineUntil = 0;
const idOf = url => /^https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})$/.exec(url)?.[1];
function refresh() {
  if (Date.now() < refreshAt) return;
  refreshAt = Date.now() + 10000;
  files = new Map();
  links = {};
  try {
    const entries = fs.readdirSync(root,{withFileTypes:true});
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      const id = /^([\w-]{11})\.(mp3|opus|flac|wav|m4a|ogg|webm)$/i.exec(entry.name)?.[1];
      if (id) files.set(id,path.join(root,entry.name));
      if (entry.name === "archive.json") {
        const map = JSON.parse(fs.readFileSync(path.join(root,entry.name),"utf8"));
        if (!map || typeof map !== "object" || Array.isArray(map)) throw Error("mapping");
        links = map;
      }
    }
    health.library.index = "ok";
  } catch (err) {
    health.library.index = err.code === "ENOENT" ? "empty" : "invalid";
  }
}
function status() {
  refresh();
  return {...health,library:{...health.library,count:files.size},archive:{...health.archive,
    mapped:Object.keys(links).length,waitMs:Math.max(0,offlineUntil-Date.now())}};
}
function remember(map,key,value) {
  map.set(key,value);
  if (map.size>1500) map.delete(map.keys().next().value);
}
function result(provider,url,ok) {
  if (!health[provider]) return;
  Object.assign(health[provider],{lastPlay:ok?"ok":"failed",at:Date.now()});
  if (!ok && provider!=="youtube") remember(broken,provider+url,Date.now()+300000);
}
function library(url) {
  refresh();
  const file=files.get(idOf(url));
  if (file && !(broken.get("library"+url)>Date.now())) return {provider:"library",file};
}
function cached(url) {
  const hit=cache.get(url);
  if (hit?.expires>Date.now() && !(broken.get("archive"+url)>Date.now())) return hit.media;
}
async function get(url,signal) {
  for(let i=0;i<5;i++){
    const u=new URL(url);
    if(u.protocol!=="https:" || !/^(?:[a-z0-9-]+\.)*archive\.org$/.test(u.hostname) ||
       u.port || u.username || u.password) throw Error("unsafe target");
    const r=await fetch(u,{redirect:"manual",signal});
    if (r.status===200) return r;
    await r.body?.cancel();
    if (![301,302,303,307,308].includes(r.status) || !r.headers.get("location")) throw Error("HTTP "+r.status);
    url=new URL(r.headers.get("location"),u);
  }
  throw Error("redirects");
}
function select(data,id,link) {
  const m=data.metadata;
  if(!m || m.identifier!==(link?.item || "youtube-"+id) || m["access-restricted-item"] ||
    !/^https?:\/\/creativecommons\.org\/publicdomain\/zero\/1\.0\/?$/.test(m.licenseurl)) return;
  if(!link && !["https://www.youtube.com/watch?v="+id,"https://youtu.be/"+id].includes(m.originalurl)) return;
  const choices=(data.files||[]).filter(f=>!f.private && +f.size>0 && +f.size<=maxBytes &&
    /^[^/\\\x00-\x1f]+\.(mp3|flac|opus|m4a|ogg|wav|webm|mp4)$/i.test(f.name) &&
    (link ? f.name===link.file : f.source==="original"));
  if(choices.length!==1) return;
  return {provider:"archive",url:"https://archive.org/download/"+m.identifier+"/"+encodeURIComponent(choices[0].name)};
}
async function lookup(url) {
  refresh();
  const id=idOf(url);
  if(!id || offlineUntil>Date.now() || broken.get("archive"+url)>Date.now()) return;
  if(cache.get(url)?.expires>Date.now()) return cached(url);
  if(pending.has(url)) return pending.get(url);
  if(pending.size>=3) return;
  const link=links[id];
  const item=link?.item || "youtube-"+id;
  if(!/^[a-zA-Z0-9][\w.-]{1,120}$/.test(item)) return;
  const task=(async()=>{
    try {
      const r=await get("https://archive.org/metadata/"+item,AbortSignal.timeout(5000));
      let size=0;
      const chunks=[];
      for await(const chunk of r.body){
        if((size+=chunk.length)>1048576) throw Error("metadata size");
        chunks.push(chunk);
      }
      const media=select(JSON.parse(Buffer.concat(chunks)),id,link);
      remember(cache,url,{media,expires:Date.now()+(media?600000:300000)});
      health.archive.lookup=media?"matched":"no-match";
      return media;
    } catch {
      health.archive.lookup="unavailable";
      offlineUntil=Date.now()+60000;
    } finally { pending.delete(url); }
  })();
  pending.set(url,task);
  return task;
}
function configured(url) {
  refresh();
  return !!links[idOf(url)] && !offlineUntilActive() &&
    !(broken.get("archive"+url)>Date.now()) && !(cache.get(url)?.expires>Date.now());
}
function offlineUntilActive() { return offlineUntil>Date.now() || pending.size>=3; }
function prepare(track) {
  if(!track) return;
  const local=library(track.url);
  if(local) {
    // Warm only the first 64 KiB in the OS cache.
    fs.createReadStream(local.file,{end:65535,flags:fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW})
      .on("error",()=>result("library",track.url,false)).resume();
  } else if(links[idOf(track.url)] || track.notBefore>Date.now() || health.youtube.lastPlay==='failed') void lookup(track.url);
}
async function feed(media,input,signal) {
  const stream=media.provider==="library"
    ? fs.createReadStream(media.file,{flags:fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW})
    : Readable.fromWeb((await get(media.url,signal)).body);
  let size=0;
  const limit=new Transform({transform(data,enc,done){
    size+=data.length;
    done(size>maxBytes && media.provider==="archive"?Error("size"):null,data);
  }});
  await pipeline(stream,limit,input,{signal});
}
module.exports={configured,status,result,library,cached,lookup,select,prepare,feed};

