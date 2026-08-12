import React, { useState, useRef, useEffect } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Star, Upload, Bell, Users, X, LogOut, Camera, FileText, Megaphone,
  Plus, Trash2, Check, Eye, Award, Box, Grid3x3, RotateCcw, ChevronLeft,
  Send, Clock, Coffee, AlertTriangle, Pencil, Loader2, Download, History, FileBox
} from "lucide-react";
import { auth, db, EMAIL_DOMAIN, ADMIN_EMAIL, ADMIN_USER } from "./firebase.js";
import {
  createUserWithEmailAndPassword, signInWithEmailAndPassword, signOut, onAuthStateChanged
} from "firebase/auth";
import {
  collection, doc, setDoc, updateDoc, deleteDoc, onSnapshot, query, orderBy,
  addDoc, serverTimestamp, arrayUnion
} from "firebase/firestore";
import { supabase, BUCKET, supabaseConfigured } from "./supabase.js";
import { playGoofy, unlockAudio } from "./sound.js";

const C = { bg:"#0B0B0E", bg2:"#101015", surface:"#16161C", surface2:"#1C1C24", hair:"#2A2A34",
  red:"#E4002B", redSoft:"#FF2E43", redDim:"#2C0E15", white:"#FFFFFF", mute:"#9A9AA6", mute2:"#6E6E7A" };
const GEO = "'Noto Sans Georgian',system-ui,'Segoe UI',sans-serif";
const CRITERIA = ["მასშტაბი და პროპორცია","ობიექტების განლაგება","არქიტექტურული სიზუსტე","მასალები და ტექსტურა","კამპუსის სიზუსტე"];
const GOODIES = [
  {e:"🐱",c:"#E4002B"},{e:"🤖",c:"#5B6CFF"},{e:"👾",c:"#18A957"},{e:"🦖",c:"#F0A020"},
  {e:"🐧",c:"#00B3B3"},{e:"🚀",c:"#8E4AE0"},{e:"🍕",c:"#E4002B"},{e:"👽",c:"#18A957"},
  {e:"🦊",c:"#F0A020"},{e:"💀",c:"#6E6E7A"},{e:"🎮",c:"#5B6CFF"},{e:"🔥",c:"#E4002B"},
  {e:"🐸",c:"#18A957"},{e:"⚡",c:"#F0A020"},{e:"🧠",c:"#8E4AE0"},{e:"🎨",c:"#00B3B3"},
];
const PREVIEWABLE = ["glb","gltf"];
const extOf = (n)=> (n.split(".").pop()||"").toLowerCase();
const fmtSize = (b)=> b>1048576 ? (b/1048576).toFixed(1)+" MB" : Math.max(1,Math.round(b/1024))+" KB";
const fmtTime = (ts)=> { try{ return new Date(ts).toLocaleString("ka-GE",{month:"short",day:"numeric",hour:"2-digit",minute:"2-digit"});}catch(e){return "";} };
const current = (t)=> t && t.versions && t.versions.length ? t.versions[t.versions.length-1] : null;

/* ---- Supabase storage helpers (direct browser upload) ---- */
async function sbUpload(uid, file, prefix=""){
  if(!supabaseConfigured) throw new Error("Supabase არ არის კონფიგურირებული (src/supabase.js)");
  const safe = file.name.replace(/[^\w.\-]+/g,"_");
  const path = `${uid}/${prefix}${Date.now()}_${safe}`;
  const { error } = await supabase.storage.from(BUCKET).upload(path, file, { upsert:false, contentType:file.type||undefined });
  if(error) throw new Error(error.message);
  const { data } = supabase.storage.from(BUCKET).getPublicUrl(path);
  return { path, url:data.publicUrl, name:file.name, size:file.size, ext:extOf(file.name), ts:Date.now() };
}
async function sbRemove(paths){ const p=(paths||[]).filter(Boolean); if(p.length){ try{ await supabase.storage.from(BUCKET).remove(p); }catch(e){} } }
async function download(url, name){ try{ const r=await fetch(url); const b=await r.blob(); const u=URL.createObjectURL(b); const a=document.createElement("a"); a.href=u; a.download=name||"file"; document.body.appendChild(a); a.click(); a.remove(); URL.revokeObjectURL(u);}catch(e){ window.open(url,"_blank"); } }

/* ===================== 3D VIEWER ===================== */
function ModelViewer({ src, wireframe, resetSignal }) {
  const mountRef = useRef(null); const api = useRef({});
  const [loading, setLoading] = useState(!!src); const [failed, setFailed] = useState(false);
  useEffect(() => {
    const mount = mountRef.current; let width = mount.clientWidth||800, height = mount.clientHeight||480;
    const scene = new THREE.Scene(); scene.background = new THREE.Color("#0e0e14");
    const camera = new THREE.PerspectiveCamera(50, width/height, 0.1, 8000);
    const renderer = new THREE.WebGLRenderer({ antialias:true }); renderer.setSize(width,height); renderer.setPixelRatio(Math.min(window.devicePixelRatio,2));
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff,0.6));
    const dir = new THREE.DirectionalLight(0xffffff,0.95); dir.position.set(12,20,8); scene.add(dir);
    const rim = new THREE.DirectionalLight(0xe4002b,0.35); rim.position.set(-12,6,-10); scene.add(rim);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200,200), new THREE.MeshStandardMaterial({color:0x14141b,roughness:1})); ground.rotation.x=-Math.PI/2; scene.add(ground);
    const grid = new THREE.GridHelper(200,100,0x2a2a34,0x191921); scene.add(grid);
    let meshes=[], wireOn=wireframe;
    const applyWire=()=>meshes.forEach(m=>{const mm=Array.isArray(m.material)?m.material:[m.material];mm.forEach(x=>x&&(x.wireframe=wireOn));});
    let radius=30,azimuth=0.7,polar=1.02,auto=true,minR=12,maxR=60; const target=new THREE.Vector3(0,2,0);
    const updateCam=()=>{const sp=Math.sin(polar);camera.position.set(target.x+radius*sp*Math.sin(azimuth),target.y+radius*Math.cos(polar),target.z+radius*sp*Math.cos(azimuth));camera.lookAt(target);};
    const frameObj=(obj)=>{const box=new THREE.Box3().setFromObject(obj);const size=box.getSize(new THREE.Vector3());const c2=box.getCenter(new THREE.Vector3());const md=Math.max(size.x,size.y,size.z)||10;target.copy(c2);radius=md*1.9+2;minR=md*0.3;maxR=md*5+10;ground.position.y=box.min.y;grid.position.y=box.min.y+0.02;const gs=Math.max(1,(md*2.2)/200);grid.scale.set(gs,gs,gs);updateCam();};
    if(src){ const isFile=typeof src!=="string"; const url=isFile?URL.createObjectURL(src):src;
      try{ const loader=new GLTFLoader(); loader.setCrossOrigin("anonymous");
        loader.load(url,(g)=>{scene.add(g.scene);g.scene.traverse(o=>{if(o.isMesh)meshes.push(o);});frameObj(g.scene);applyWire();setLoading(false);if(isFile)URL.revokeObjectURL(url);},undefined,()=>{setFailed(true);setLoading(false);});
      }catch(e){setFailed(true);setLoading(false);} }
    let dragging=false,lx=0,ly=0; const dom=renderer.domElement;
    const down=(x,y)=>{dragging=true;auto=false;lx=x;ly=y;}; const mv=(x,y)=>{if(!dragging)return;azimuth-=(x-lx)*0.005;polar=Math.max(0.15,Math.min(1.5,polar-(y-ly)*0.005));lx=x;ly=y;updateCam();}; const up=()=>dragging=false;
    const onMD=e=>down(e.clientX,e.clientY),onMM=e=>mv(e.clientX,e.clientY),onWheel=e=>{e.preventDefault();radius=Math.max(minR,Math.min(maxR,radius+e.deltaY*0.02*(radius*0.05+1)));updateCam();};
    const onTS=e=>e.touches.length===1&&down(e.touches[0].clientX,e.touches[0].clientY),onTM=e=>e.touches.length===1&&mv(e.touches[0].clientX,e.touches[0].clientY);
    dom.addEventListener("mousedown",onMD);window.addEventListener("mousemove",onMM);window.addEventListener("mouseup",up);dom.addEventListener("wheel",onWheel,{passive:false});dom.addEventListener("touchstart",onTS,{passive:true});dom.addEventListener("touchmove",onTM,{passive:true});dom.addEventListener("touchend",up);
    let raf; const loop=()=>{raf=requestAnimationFrame(loop);if(auto){azimuth+=0.0018;updateCam();}renderer.render(scene,camera);};loop();
    const onResize=()=>{width=mount.clientWidth||width;height=mount.clientHeight||height;camera.aspect=width/height;camera.updateProjectionMatrix();renderer.setSize(width,height);};window.addEventListener("resize",onResize);setTimeout(onResize,60);
    api.current={setWire:(on)=>{wireOn=on;applyWire();},reset:()=>{auto=true;const box=new THREE.Box3();meshes.forEach(m=>box.expandByObject(m));if(!box.isEmpty()){const s=box.getSize(new THREE.Vector3()),c2=box.getCenter(new THREE.Vector3());const md=Math.max(s.x,s.y,s.z)||10;target.copy(c2);radius=md*1.9+2;}updateCam();}};
    return ()=>{cancelAnimationFrame(raf);window.removeEventListener("mousemove",onMM);window.removeEventListener("mouseup",up);window.removeEventListener("resize",onResize);dom.removeEventListener("wheel",onWheel);renderer.dispose();if(dom.parentNode)dom.parentNode.removeChild(dom);};
  }, [src]);
  useEffect(()=>{api.current.setWire&&api.current.setWire(wireframe);},[wireframe]);
  useEffect(()=>{if(resetSignal)api.current.reset&&api.current.reset();},[resetSignal]);
  return (<div className="relative w-full h-full"><div ref={mountRef} className="w-full h-full" style={{cursor:"grab"}}/>{loading&&<div className="absolute inset-0 flex items-center justify-center" style={{background:"rgba(14,14,20,.6)"}}><div className="flex items-center gap-2" style={{color:C.mute,fontFamily:GEO}}><Loader2 size={18} className="animate-spin"/> იტვირთება…</div></div>}{failed&&<div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg" style={{background:C.redDim,color:C.redSoft,fontSize:12,fontFamily:GEO}}>წინასწარი ხედი ვერ ჩაიტვირთა</div>}</div>);
}

/* ===================== primitives ===================== */
function Wordmark({size=18}){return(<span style={{fontWeight:800,fontSize:size}}><span style={{color:C.white}}>SKILL</span><span style={{color:C.red}}>WILL</span></span>);}
function Avatar({color="#E4002B",name="?",src,emoji,size=44}){ if(src)return<img src={src} alt="" style={{width:size,height:size,borderRadius:size,objectFit:"cover"}}/>; return(<div style={{width:size,height:size,borderRadius:size,background:color,display:"flex",alignItems:"center",justifyContent:"center",color:"#fff",fontWeight:700,fontSize:emoji?size*0.5:size*0.42}}>{emoji||(name||"?").trim().slice(0,1).toUpperCase()}</div>);}
function Stars({value,onChange,size=26}){const[h,setH]=useState(0);return(<div className="flex gap-1">{[1,2,3,4,5].map(n=>{const on=(h||value)>=n;return(<button key={n} onClick={()=>onChange(n)} onMouseEnter={()=>setH(n)} onMouseLeave={()=>setH(0)} style={{lineHeight:0}}><Star size={size} strokeWidth={1.5} color={on?C.redSoft:C.hair} fill={on?C.red:"transparent"} style={{transition:"transform .08s",transform:h===n?"scale(1.15)":"none"}}/></button>);})}</div>);}
function Btn({children,onClick,variant="solid",className="",style={},...p}){const s=variant==="solid"?{background:C.red,color:"#fff"}:variant==="ghost"?{background:"transparent",color:C.white,border:`1px solid ${C.hair}`}:{background:C.surface2,color:C.white};return<button onClick={onClick} className={`px-4 py-2 rounded-xl font-semibold transition ${className}`} style={{...s,fontFamily:GEO,...style}} {...p}>{children}</button>;}
function Field({label,value,onChange,type="text",placeholder}){return(<div className="mb-3"><div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>{label}</div><input type={type} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder} className="w-full px-3 py-2.5 rounded-xl outline-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/></div>);}
function Overlay({children,onClose}){return(<div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{background:"rgba(0,0,0,.72)",backdropFilter:"blur(3px)"}} onClick={e=>e.target===e.currentTarget&&onClose()}>{children}</div>);}
function Centered({children,onBack}){return(<div className="min-h-full flex flex-col items-center justify-center px-4 py-6" style={{background:C.bg}}>{onBack&&<button onClick={onBack} className="self-start w-full max-w-lg mb-3 flex items-center gap-1.5" style={{color:C.mute,fontFamily:GEO}}><ChevronLeft size={18}/> უკან</button>}{children}</div>);}
function Splash(){return(<div className="min-h-full flex items-center justify-center" style={{background:C.bg,minHeight:"100vh"}}><div className="flex items-center gap-2" style={{color:C.mute,fontFamily:GEO}}><Loader2 className="animate-spin" size={20}/> იტვირთება…</div></div>);}

/* ===================== agenda ===================== */
const AGENDA=[
 {day:"შაბათი",tag:"ბლოკაუტი და რეფერენსი",rows:[["10:00","გახსნა და წესების გაცნობა"],["10:30","რეფერენსების შეგროვება"],["11:30","ბლოკაუტი — მოცულობითი აგება"],["13:00","სადილი"],["13:45","მასტერკლასი: მოდიფიკატორები"],["15:30","სისწრაფის მინი-კონკურსი"],["17:30","ბლოკაუტების ჩვენება"],["22:00","ღამის სტუდიო"]]},
 {day:"კვირა",tag:"დეტალები, მასალები, განათება",rows:[["10:00","დღის მიზნის დასახვა"],["10:15","დეტალიზაცია"],["11:30","მასტერკლასი: მასალები"],["13:00","სადილი"],["14:00","განათება და გარემო"],["15:30","„სხვაობების პოვნა“"],["20:00","რენდერის მომზადება"]]},
 {day:"ორშაბათი",tag:"პრეზენტაცია და შეფასება",rows:[["10:00","ნამუშევრის ჩაბარება"],["10:30","პრეზენტაციები"],["—","ჟიურის თათბირი"],["—","დაჯილდოება"]]},
];
function AgendaModal({onClose}){return(<Overlay onClose={onClose}><div className="w-full max-w-2xl rounded-2xl overflow-hidden" style={{background:C.bg2,border:`1px solid ${C.hair}`,maxHeight:"88vh"}}><div className="flex items-center justify-between px-6 py-4" style={{borderBottom:`1px solid ${C.hair}`}}><div className="flex items-center gap-2"><FileText size={18} color={C.redSoft}/><span style={{color:C.white,fontWeight:700,fontFamily:GEO}}>ჰაკათონის აგენდა</span></div><button onClick={onClose}><X color={C.mute}/></button></div><div className="p-6 overflow-y-auto" style={{maxHeight:"72vh"}}>{AGENDA.map((d,i)=>(<div key={i} className="mb-6"><div className="flex items-baseline gap-3 mb-3"><span style={{color:C.red,fontWeight:700,fontFamily:GEO}}>{d.day}</span><span style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{d.tag}</span></div>{d.rows.map((r,j)=>(<div key={j} className="flex items-center gap-3 py-1.5"><span style={{background:C.red,color:"#fff",fontSize:12,fontWeight:700,padding:"3px 8px",borderRadius:6,minWidth:52,textAlign:"center"}}>{r[0]}</span><span style={{color:"#E7E7EC",fontFamily:GEO,fontSize:14}}>{r[1]}</span></div>))}</div>))}</div></div></Overlay>);}

/* ===================== avatar picker ===================== */
function AvatarPicker({mode,emoji,color,preview,name,onGoody,onPhoto}){
  const pick=e=>{const f=e.target.files[0];if(!f)return;const r=new FileReader();r.onload=()=>onPhoto(f,r.result);r.readAsDataURL(f);};
  const showImg=mode==="photo"&&preview;
  return(<div className="mb-5"><div className="flex items-center gap-4 mb-3"><Avatar color={color} name={name||"?"} src={showImg?preview:null} emoji={mode==="emoji"?emoji:null} size={64}/><div className="flex-1"><div style={{color:C.white,fontFamily:GEO,fontWeight:600,marginBottom:6}}>პროფილის სურათი</div><label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl cursor-pointer" style={{background:C.surface2,color:C.white,fontFamily:GEO,fontSize:13}}><Camera size={15}/> ფაილიდან ატვირთვა<input type="file" accept="image/*" className="hidden" onChange={pick}/></label></div></div><div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:8}}>…ან აირჩიე მხიარული ავატარი</div><div className="grid grid-cols-8 gap-2">{GOODIES.map((g,i)=>{const sel=mode==="emoji"&&emoji===g.e;return(<button key={i} onClick={()=>onGoody(g.e,g.c)} className="flex items-center justify-center rounded-xl" style={{aspectRatio:"1",background:g.c,fontSize:20,outline:sel?`2px solid ${C.white}`:"none",outlineOffset:2,opacity:sel?1:0.9}}>{g.e}</button>);})}</div></div>);
}

/* ===================== team form (create + edit; NO file here) ===================== */
function TeamForm({mode,initial,onSubmit,onBack,busy}){
  const isEdit=mode==="edit"; const rnd=GOODIES[Math.floor(Math.random()*GOODIES.length)];
  const [team,setTeam]=useState(initial?.team||"");
  const [members,setMembers]=useState(initial?.members?.length?[...initial.members]:[""]);
  const [bio,setBio]=useState(initial?.bio||"");
  const [avatarMode,setAvatarMode]=useState(initial?.avatarURL?"photo":"emoji");
  const [emoji,setEmoji]=useState(initial?.emoji||rnd.e);
  const [color,setColor]=useState(initial?.color||rnd.c);
  const [picFile,setPicFile]=useState(null);
  const [picPreview,setPicPreview]=useState(initial?.avatarURL||null);
  const [username,setUsername]=useState(""); const [password,setPassword]=useState(""); const [err,setErr]=useState("");
  const membersClean=members.filter(m=>m.trim());
  const valid=team.trim()&&membersClean.length&&(mode==="create"?(username.trim()&&password.trim()):true);
  const submit=()=>{ if(!valid){setErr("შეავსე გუნდის სახელი, წევრები და ანგარიში.");return;}
    onSubmit({ team:team.trim(), members:membersClean, bio:bio.trim(), avatarMode, emoji, color,
      picFile: avatarMode==="photo"?picFile:null, keepAvatarURL:(avatarMode==="photo"&&!picFile&&initial?.avatarURL)?initial.avatarURL:null,
      keepAvatarPath:(avatarMode==="photo"&&!picFile&&initial?.avatarPath)?initial.avatarPath:null,
      username:username.trim(), password:password.trim() }, setErr);
  };
  return(<Centered onBack={onBack}><div className="w-full max-w-lg rounded-2xl p-6 my-6" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
    <div className="mb-4"><Wordmark/></div>
    <div style={{color:C.white,fontWeight:700,fontSize:20,fontFamily:GEO,marginBottom:18}}>{isEdit?"გუნდის რედაქტირება":mode==="finish"?"დაასრულე რეგისტრაცია":"გუნდის რეგისტრაცია"}</div>
    <AvatarPicker mode={avatarMode} emoji={emoji} color={color} preview={picPreview} name={team} onGoody={(e,c)=>{setAvatarMode("emoji");setEmoji(e);setColor(c);}} onPhoto={(f,p)=>{setAvatarMode("photo");setPicFile(f);setPicPreview(p);}}/>
    <Field label="გუნდის სახელი" value={team} onChange={setTeam}/>
    <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>გუნდის წევრები</div>
    {members.map((m,i)=>(<div key={i} className="flex gap-2 mb-2"><input value={m} onChange={e=>setMembers(a=>a.map((x,j)=>j===i?e.target.value:x))} placeholder={`წევრი ${i+1}`} className="flex-1 px-3 py-2.5 rounded-xl outline-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/>{members.length>1&&<button onClick={()=>setMembers(a=>a.filter((_,j)=>j!==i))} className="px-3 rounded-xl" style={{background:C.surface2,color:C.mute}}><Trash2 size={16}/></button>}</div>))}
    <button onClick={()=>setMembers(a=>[...a,""])} className="flex items-center gap-1.5 mb-4" style={{color:C.redSoft,fontSize:13,fontFamily:GEO}}><Plus size={15}/> წევრის დამატება</button>
    <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>გუნდის აღწერა (არასავალდებულო)</div>
    <textarea value={bio} onChange={e=>setBio(e.target.value)} rows={2} placeholder="მოკლედ გუნდის/პროექტის შესახებ…" className="w-full px-3 py-2.5 rounded-xl outline-none mb-4 resize-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/>
    {mode==="create"&&(<><div style={{height:1,background:C.hair,margin:"6px 0 14px"}}/><div style={{color:C.white,fontWeight:600,fontFamily:GEO,marginBottom:10}}>ანგარიში (ხელახლა შესვლისთვის)</div><Field label="მომხმარებელი" value={username} onChange={setUsername} placeholder="მაგ: team_render"/><Field label="პაროლი" value={password} onChange={setPassword} type="password"/></>)}
    {err&&<div style={{color:C.redSoft,fontSize:13,fontFamily:GEO,marginBottom:10}}>{err}</div>}
    <Btn className="w-full" onClick={submit} disabled={busy||!valid} style={{opacity:(busy||!valid)?0.5:1}}><span className="flex items-center justify-center gap-2">{busy?<Loader2 size={18} className="animate-spin"/>:<Check size={18}/>} {isEdit?"შენახვა":mode==="finish"?"დასრულება":"რეგისტრაცია"}</span></Btn>
    <div style={{color:C.mute2,fontSize:12,fontFamily:GEO,marginTop:12,textAlign:"center"}}>3D ფაილს ატვირთავ რეგისტრაციის შემდეგ, პორტალში.</div>
  </div></Centered>);
}

/* ===================== logins ===================== */
function LoginBox({title,sub,onLogin,onRegister,onBack}){const[u,setU]=useState(""),[p,setP]=useState(""),[err,setErr]=useState(""),[busy,setBusy]=useState(false);
  const go=async()=>{setBusy(true);setErr("");const e=await onLogin(u,p);setBusy(false);if(e)setErr(e);};
  return(<Centered onBack={onBack}><div className="w-full max-w-sm rounded-2xl p-6" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div className="mb-5"><Wordmark/></div><div style={{color:C.white,fontWeight:700,fontSize:20,fontFamily:GEO,marginBottom:4}}>{title}</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO,marginBottom:18}}>{sub}</div><Field label="მომხმარებელი" value={u} onChange={setU}/><Field label="პაროლი" value={p} onChange={setP} type="password"/>{err&&<div style={{color:C.redSoft,fontSize:13,fontFamily:GEO,marginBottom:10}}>{err}</div>}<Btn className="w-full mt-1" onClick={go} disabled={busy} style={{opacity:busy?0.6:1}}>{busy?"…":"შესვლა"}</Btn>{onRegister&&<button onClick={onRegister} className="w-full mt-3" style={{color:C.mute,fontFamily:GEO,fontSize:13}}>ახალი გუნდი? <span style={{color:C.redSoft}}>რეგისტრაცია</span></button>}</div></Centered>);
}

/* ===================== version list ===================== */
function VersionList({versions,canDownload,onView}){
  const rows=[...(versions||[])].reverse();
  if(!rows.length) return <div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>ვერსიები ჯერ არ არის</div>;
  return(<div className="rounded-xl overflow-hidden" style={{border:`1px solid ${C.hair}`}}>{rows.map((v,i)=>{const n=rows.length-i;const prev=PREVIEWABLE.includes(v.ext);return(
    <div key={v.ts} className="flex items-center gap-3 px-3 py-2.5" style={{borderBottom:i<rows.length-1?`1px solid ${C.hair}`:"none",background:C.surface}}>
      <span style={{background:i===0?C.red:C.surface2,color:i===0?"#fff":C.mute,fontSize:11,fontWeight:700,padding:"2px 8px",borderRadius:20,fontFamily:GEO}}>v{n}{i===0?" · ახალი":""}</span>
      <div className="flex-1 min-w-0"><div className="truncate" style={{color:C.white,fontSize:13,fontFamily:GEO}}>{v.name}</div><div style={{color:C.mute2,fontSize:11,fontFamily:GEO}}>{fmtTime(v.ts)} · {fmtSize(v.size)}</div></div>
      {prev&&onView&&<button onClick={()=>onView(v)} className="p-2 rounded-lg" style={{background:C.surface2,color:C.white}} title="ნახვა"><Eye size={15}/></button>}
      {canDownload&&<button onClick={()=>download(v.url,v.name)} className="p-2 rounded-lg" style={{background:C.surface2,color:C.white}} title="ჩამოტვირთვა"><Download size={15}/></button>}
    </div>);})}</div>);
}

/* ===================== project modal (admin grade / student view) ===================== */
function ProjectModal({team,admin,onClose,onSave,onDelete}){
  const cur=current(team); const [sel,setSel]=useState(cur); const [wire,setWire]=useState(false); const [reset,setReset]=useState(0);
  const [scores,setScores]=useState(team.scores||{}); const total=Object.values(scores).reduce((a,b)=>a+b,0);
  const prev = sel && PREVIEWABLE.includes(sel.ext);
  return(<div className="fixed inset-0 z-50 flex flex-col" style={{background:C.bg}}>
    <div className="flex items-center justify-between px-5 py-3" style={{borderBottom:`1px solid ${C.hair}`,background:C.bg2}}>
      <button onClick={onClose} className="flex items-center gap-2" style={{color:C.mute,fontFamily:GEO}}><ChevronLeft size={18}/> უკან</button>
      <div className="flex items-center gap-2"><Avatar color={team.color} name={team.team} src={team.avatarURL} emoji={team.emoji} size={28}/><span style={{color:C.white,fontWeight:700,fontFamily:GEO}}>{team.team}</span></div>
      <div className="flex items-center gap-2">{admin&&cur&&<button onClick={()=>download(sel.url,sel.name)} className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{background:C.surface2,color:C.white,fontFamily:GEO,fontSize:13}}><Download size={15}/> ჩამოტვირთვა</button>}</div></div>
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <div className="relative flex-1 min-h-0" style={{background:"#0e0e14",minHeight:280}}>
        {prev ? <ModelViewer src={sel.url} wireframe={wire} resetSignal={reset}/> :
          <div className="w-full h-full flex flex-col items-center justify-center gap-3" style={{color:C.mute,fontFamily:GEO}}><FileBox size={54} color={C.mute2}/><div>ამ ფორმატის ({sel?sel.ext:"?"}) წინასწარი ხედი არ არის</div>{admin&&cur&&<Btn onClick={()=>download(sel.url,sel.name)}><span className="flex items-center gap-2"><Download size={16}/> ჩამოტვირთე დასათვალიერებლად</span></Btn>}</div>}
        {prev&&<div className="absolute top-4 left-4 flex gap-2"><IconChip active={wire} onClick={()=>setWire(w=>!w)} icon={<Grid3x3 size={16}/>} label="ბადე"/><IconChip onClick={()=>setReset(r=>r+1)} icon={<RotateCcw size={16}/>} label="ხედის დაბრუნება"/></div>}
      </div>
      <div className="w-full lg:w-96 flex flex-col" style={{background:C.bg2,borderLeft:`1px solid ${C.hair}`}}>
        <div className="px-5 py-4 overflow-y-auto flex-1">
          <div className="flex flex-wrap gap-1.5 mb-4">{(team.members||[]).map((m,i)=>(<span key={i} style={{background:C.surface,color:"#E7E7EC",fontSize:12,padding:"3px 9px",borderRadius:20,fontFamily:GEO}}>{m}</span>))}</div>
          {team.bio&&<div className="mb-4" style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{team.bio}</div>}
          <div className="flex items-center gap-2 mb-2" style={{color:C.redSoft,fontWeight:700,fontFamily:GEO}}><History size={16}/> ვერსიები (პროგრესი)</div>
          <div className="mb-5"><VersionList versions={team.versions} canDownload={admin} onView={setSel}/></div>
          {admin&&(<><div style={{color:C.redSoft,fontWeight:700,fontFamily:GEO,marginBottom:10}}>შეფასება</div>{CRITERIA.map((c,i)=>(<div key={i} className="mb-4"><div className="flex items-center justify-between mb-1.5"><span style={{color:C.white,fontSize:14,fontFamily:GEO}}>{i+1}. {c}</span><span style={{color:C.mute,fontSize:13,minWidth:34,textAlign:"right"}}>{scores[i]||0}/5</span></div><Stars value={scores[i]||0} onChange={v=>setScores(s=>({...s,[i]:v}))}/></div>))}</>)}
        </div>
        {admin&&<div className="px-5 py-4" style={{borderTop:`1px solid ${C.hair}`}}><div className="flex items-center justify-between mb-3"><span style={{color:C.mute,fontFamily:GEO}}>ჯამური ქულა</span><span style={{color:C.white,fontWeight:800,fontSize:22}}>{total}<span style={{color:C.mute2,fontSize:15}}>/25</span></span></div><div className="flex gap-2"><Btn className="flex-1" onClick={()=>onSave(team.id,scores)} disabled={Object.keys(scores).length<5} style={{opacity:Object.keys(scores).length<5?0.5:1}}><span className="flex items-center justify-center gap-2"><Check size={18}/> შენახვა</span></Btn><button onClick={()=>onDelete(team)} className="px-3 rounded-xl" style={{background:C.redDim,color:C.redSoft}} title="წაშლა"><Trash2 size={18}/></button></div></div>}
      </div></div></div>);
}
function IconChip({icon,label,active,onClick}){return(<button onClick={onClick} className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold" style={{background:active?C.red:"rgba(22,22,28,.85)",color:active?"#fff":C.white,border:`1px solid ${active?C.red:C.hair}`,fontSize:13,fontFamily:GEO}}>{icon} {label}</button>);}

/* ===================== feed card (shared) ===================== */
function FeedCard({t,onOpen,rightBadge,footer}){const cur=current(t);return(
  <div className="rounded-2xl mb-4 overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
    <div className="flex items-center gap-3 p-4"><Avatar color={t.color} name={t.team} src={t.avatarURL} emoji={t.emoji}/><div className="flex-1 min-w-0"><div style={{color:C.white,fontWeight:700,fontFamily:GEO}}>{t.team}</div><div className="truncate" style={{color:C.mute,fontSize:12,fontFamily:GEO}}>{(t.members||[]).join(" · ")}</div></div>{rightBadge}</div>
    {t.bio&&<div className="px-4 pb-3" style={{color:"#D5D5DD",fontSize:14,fontFamily:GEO}}>{t.bio}</div>}
    <button onClick={()=>onOpen(t)} className="relative w-full block" style={{height:190}}><div className="w-full h-full flex items-center justify-center" style={{background:`radial-gradient(circle at 50% 40%, ${t.color}22, ${C.bg} 70%)`}}>{cur?(PREVIEWABLE.includes(cur.ext)?<Box size={50} color={t.color} strokeWidth={1.2}/>:<FileBox size={50} color={t.color} strokeWidth={1.2}/>):<span style={{color:C.mute2,fontFamily:GEO,fontSize:13}}>ჯერ არ აუტვირთავს</span>}</div>{cur&&<><div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition" style={{background:"rgba(11,11,14,.55)"}}><span className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold" style={{background:C.red,color:"#fff",fontFamily:GEO}}><Eye size={18}/> ნახვა</span></div><div className="absolute bottom-3 right-3 px-2 py-1 rounded-md flex items-center gap-1" style={{background:"rgba(11,11,14,.7)",color:C.mute,fontSize:11}}>{(t.versions||[]).length} ვერსია · {cur.name}</div></>}</button>
    {footer}
  </div>);
}

/* ===================== admin panel ===================== */
function AdminPanel({teams,onAnnounce,onGrade,onDelete,onLogout}){
  const[tab,setTab]=useState("feed");const[open,setOpen]=useState(null);const[composer,setComposer]=useState(false);const[custom,setCustom]=useState("");const[confirmDel,setConfirmDel]=useState(null);
  const presets=[{icon:<Coffee size={16}/>,text:"სადილის დროა 🍽️"},{icon:<Clock size={16}/>,text:"დარჩა 30 წუთი ⏰"},{icon:<AlertTriangle size={16}/>,text:"ჩაბარება მალე იხურება 📢"}];
  const ranked=[...teams].map(t=>({...t,total:t.scores?Object.values(t.scores).reduce((a,b)=>a+b,0):null})).sort((a,b)=>(b.total??-1)-(a.total??-1));
  return(<div style={{minHeight:"100vh",background:C.bg}}>
    <div className="sticky top-0 z-30" style={{background:C.bg2,borderBottom:`1px solid ${C.hair}`}}>
      <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between"><div className="flex items-center gap-3"><Wordmark size={16}/><span style={{color:C.mute2}}>·</span><span style={{color:C.mute,fontFamily:GEO,fontSize:14}}>ადმინ პანელი</span></div><div className="flex items-center gap-2"><button onClick={()=>setComposer(v=>!v)} className="px-3 py-2 rounded-xl font-semibold flex items-center gap-2" style={{background:C.red,color:"#fff",fontFamily:GEO,fontSize:14}}><Megaphone size={16}/> გამოცხადება</button><button onClick={onLogout} style={{color:C.mute}}><LogOut size={18}/></button></div></div>
      <div className="max-w-3xl mx-auto px-4 flex gap-6">{[["feed","ნამუშევრები"],["board","შედეგები"],["accounts","ანგარიშები"]].map(([k,l])=>(<button key={k} onClick={()=>setTab(k)} className="pb-3 -mb-px font-semibold" style={{color:tab===k?C.white:C.mute,borderBottom:`2px solid ${tab===k?C.red:"transparent"}`,fontFamily:GEO,fontSize:14}}>{l}</button>))}</div></div>
    {composer&&(<div className="max-w-3xl mx-auto px-4 pt-4"><div className="rounded-2xl p-4" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div style={{color:C.white,fontWeight:700,fontFamily:GEO,marginBottom:10}}>გამოცხადება ყველა გუნდისთვის</div><div className="flex flex-wrap gap-2 mb-3">{presets.map((p,i)=>(<button key={i} onClick={()=>{onAnnounce(p.text);setComposer(false);}} className="flex items-center gap-2 px-3 py-2 rounded-xl font-semibold" style={{background:C.surface2,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO,fontSize:13}}>{p.icon} {p.text}</button>))}</div><div className="flex gap-2"><input value={custom} onChange={e=>setCustom(e.target.value)} placeholder="საკუთარი გამოცხადება…" className="flex-1 px-3 py-2 rounded-xl outline-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/><Btn onClick={()=>{if(custom.trim()){onAnnounce(custom.trim());setCustom("");setComposer(false);}}}><Send size={16}/></Btn></div></div></div>)}
    <div className="max-w-3xl mx-auto px-4 py-5">
      {tab==="feed"&&teams.length===0&&<div className="text-center py-16" style={{color:C.mute,fontFamily:GEO}}>ჯერ არცერთი გუნდი არ დარეგისტრირებულა</div>}
      {tab==="feed"&&teams.map(t=>{const tot=t.scores?Object.values(t.scores).reduce((a,b)=>a+b,0):null;return(
        <FeedCard key={t.id} t={t} onOpen={setOpen}
          rightBadge={tot!=null?<span style={{background:C.redDim,color:C.redSoft,fontWeight:700,padding:"5px 12px",borderRadius:20,fontSize:14}}>{tot}/25</span>:<span style={{background:C.surface2,color:C.mute,padding:"5px 12px",borderRadius:20,fontSize:12,fontFamily:GEO}}>შეუფასებელი</span>}
          footer={<div className="p-3 flex gap-2"><Btn variant="ghost" className="flex-1" onClick={()=>setOpen(t)}><span className="flex items-center justify-center gap-2"><Eye size={16}/> ინსპექცია და შეფასება</span></Btn>{current(t)&&<button onClick={()=>download(current(t).url,current(t).name)} className="px-3 rounded-xl" style={{background:C.surface2,color:C.white}} title="ჩამოტვირთვა"><Download size={17}/></button>}<button onClick={()=>setConfirmDel(t)} className="px-3 rounded-xl" style={{background:C.redDim,color:C.redSoft}} title="წაშლა"><Trash2 size={17}/></button></div>}/>);})}
      {tab==="board"&&(<div className="rounded-2xl overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>{ranked.length===0?<div className="p-8 text-center" style={{color:C.mute,fontFamily:GEO}}>ჯერ არაფერია</div>:ranked.map((t,i)=>(<div key={t.id} className="flex items-center gap-3 p-4" style={{borderBottom:i<ranked.length-1?`1px solid ${C.hair}`:"none"}}><div style={{width:26,textAlign:"center",color:i===0?C.redSoft:C.mute,fontWeight:800}}>{i===0?<Award size={20}/>:i+1}</div><Avatar color={t.color} name={t.team} src={t.avatarURL} emoji={t.emoji} size={38}/><div className="flex-1 min-w-0"><div style={{color:C.white,fontWeight:600,fontFamily:GEO}}>{t.team}</div><div className="truncate" style={{color:C.mute,fontSize:12,fontFamily:GEO}}>{(t.versions||[]).length} ვერსია</div></div><span style={{color:t.total!=null?C.white:C.mute2,fontWeight:800,fontSize:18,fontFamily:GEO}}>{t.total!=null?`${t.total}/25`:"—"}</span></div>))}</div>)}
      {tab==="accounts"&&(<div className="rounded-2xl overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        <div className="px-4 py-3" style={{borderBottom:`1px solid ${C.hair}`,color:C.mute,fontSize:12,fontFamily:GEO}}>ანგარიშის წაშლა შლის გუნდს, მის ფაილებსა და ვერსიებს. (შესვლის სრულად წასაშლელად — Firebase Console → Authentication.)</div>
        {teams.length===0?<div className="p-8 text-center" style={{color:C.mute,fontFamily:GEO}}>ჯერ არაფერია</div>:teams.map((t,i)=>(<div key={t.id} className="flex items-center gap-3 p-4" style={{borderBottom:i<teams.length-1?`1px solid ${C.hair}`:"none"}}>
          <Avatar color={t.color} name={t.team} src={t.avatarURL} emoji={t.emoji} size={40}/>
          <div className="flex-1 min-w-0"><div style={{color:C.white,fontWeight:600,fontFamily:GEO}}>{t.team}</div><div className="truncate" style={{color:C.mute,fontSize:12,fontFamily:GEO}}>{(t.members||[]).join(" · ")||"—"}</div></div>
          <span style={{color:C.mute2,fontSize:12,fontFamily:GEO}}>{(t.versions||[]).length} ვერსია</span>
          <button onClick={()=>setConfirmDel(t)} className="px-3 py-2 rounded-xl" style={{background:C.redDim,color:C.redSoft}} title="წაშლა"><Trash2 size={17}/></button>
        </div>))}
      </div>)}
    </div>
    {open&&<ProjectModal team={open} admin onClose={()=>setOpen(null)} onSave={(id,s)=>{onGrade(id,s);setOpen(null);}} onDelete={(t)=>{setOpen(null);setConfirmDel(t);}}/>}
    {confirmDel&&(<Overlay onClose={()=>setConfirmDel(null)}><div className="w-full max-w-sm rounded-2xl p-6" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div style={{color:C.white,fontWeight:700,fontFamily:GEO,marginBottom:8}}>წაშლა?</div><div style={{color:C.mute,fontSize:14,fontFamily:GEO,marginBottom:18}}>„{confirmDel.team}“ და ყველა ვერსია სამუდამოდ წაიშლება.</div><div className="flex gap-2"><Btn variant="ghost" className="flex-1" onClick={()=>setConfirmDel(null)}>გაუქმება</Btn><Btn className="flex-1" onClick={()=>{onDelete(confirmDel);setConfirmDel(null);}}>წაშლა</Btn></div></div></Overlay>)}
  </div>);
}

/* ===================== student portal ===================== */
function StudentPortal({me,teams,announcements,onUpload,onDismiss,onLogout,onEdit,uploading}){
  const[agenda,setAgenda]=useState(false);const[bell,setBell]=useState(false);const[open,setOpen]=useState(null);const[showHist,setShowHist]=useState(false);
  const fileRef=useRef(null);
  const tot=me&&me.scores?Object.values(me.scores).reduce((a,b)=>a+b,0):null;
  const visible=announcements.filter(a=>!((me&&me.dismissed)||[]).includes(a.id));
  const cur=current(me); const others=teams;
  return(<div style={{minHeight:"100vh",background:C.bg}}>
    <div className="sticky top-0 z-30" style={{background:C.bg2,borderBottom:`1px solid ${C.hair}`}}>
      <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between"><Wordmark size={16}/><div className="flex items-center gap-3"><button onClick={()=>setBell(v=>!v)} className="relative"><Bell size={20} color={C.white}/>{visible.length>0&&<span className="absolute -top-1 -right-1 rounded-full" style={{width:16,height:16,background:C.red,color:"#fff",fontSize:10,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700}}>{visible.length}</span>}</button><button onClick={onLogout} style={{color:C.mute}}><LogOut size={18}/></button></div></div>
      {bell&&(<div className="max-w-xl mx-auto px-4 pb-3"><div className="rounded-xl overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>{visible.length===0?<div className="p-4" style={{color:C.mute,fontFamily:GEO,fontSize:14}}>გამოცხადებები არ არის</div>:visible.map(a=>(<div key={a.id} className="flex items-start gap-2 p-3" style={{borderBottom:`1px solid ${C.hair}`}}><Megaphone size={16} color={C.redSoft} style={{marginTop:2}}/><div className="flex-1"><div style={{color:C.white,fontFamily:GEO,fontSize:14}}>{a.text}</div></div><button onClick={()=>onDismiss(a.id)} style={{color:C.mute}}><Trash2 size={15}/></button></div>))}</div></div>)}
    </div>
    <div className="max-w-xl mx-auto px-4 py-5">
      {/* own project */}
      <div className="rounded-2xl p-5 mb-5" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        <div className="flex items-center gap-4"><Avatar color={me.color} name={me.team} src={me.avatarURL} emoji={me.emoji} size={60}/><div className="flex-1"><div style={{color:C.white,fontWeight:800,fontSize:19,fontFamily:GEO}}>{me.team}</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{(me.members||[]).length} წევრი · შენი გუნდი</div></div>{tot!=null&&<div className="text-center"><div style={{color:C.redSoft,fontWeight:800,fontSize:22}}>{tot}<span style={{color:C.mute2,fontSize:13}}>/25</span></div><div style={{color:C.mute,fontSize:11,fontFamily:GEO}}>შეფასდა</div></div>}</div>
        <div className="mt-4 rounded-xl overflow-hidden" style={{border:`1px solid ${C.hair}`}}>
          {cur ? (<div style={{height:200,background:"#0e0e14"}}>{PREVIEWABLE.includes(cur.ext)?<ModelViewer src={cur.url}/>:<div className="w-full h-full flex flex-col items-center justify-center gap-2" style={{color:C.mute,fontFamily:GEO}}><FileBox size={40} color={C.mute2}/><div style={{fontSize:13}}>{cur.name}</div></div>}</div>)
            : (<div className="p-8 text-center" style={{color:C.mute,fontFamily:GEO}}><FileBox size={40} color={C.mute2} style={{margin:"0 auto 10px"}}/>ჯერ არაფერი გაქვს ატვირთული</div>)}
        </div>
        <input ref={fileRef} type="file" className="hidden" onChange={e=>{const f=e.target.files[0]; if(f) onUpload(f); e.target.value="";}}/>
        <div className="flex gap-2 mt-3">
          <Btn className="flex-1" onClick={()=>fileRef.current&&fileRef.current.click()} disabled={uploading} style={{opacity:uploading?0.6:1}}><span className="flex items-center justify-center gap-2">{uploading?<Loader2 size={16} className="animate-spin"/>:<Upload size={16}/>} {cur?"ფაილის განახლება":"3D ფაილის ატვირთვა"}</span></Btn>
          <Btn variant="ghost" onClick={onEdit}><Pencil size={16}/></Btn>
        </div>
        {(me.versions||[]).length>0&&<button onClick={()=>setShowHist(v=>!v)} className="flex items-center gap-1.5 mt-3" style={{color:C.redSoft,fontSize:13,fontFamily:GEO}}><History size={15}/> ვერსიების ისტორია ({(me.versions||[]).length})</button>}
        {showHist&&<div className="mt-2"><VersionList versions={me.versions} canDownload onView={(v)=>setOpen({...me,__view:v})}/></div>}
        <div style={{color:C.mute2,fontSize:12,fontFamily:GEO,marginTop:10}}>ყოველი განახლება ინახება — პროგრესი დაცულია.</div>
      </div>

      <button onClick={()=>setAgenda(true)} className="w-full rounded-2xl p-4 flex items-center gap-3 mb-5" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div className="rounded-xl p-2.5" style={{background:C.redDim}}><FileText size={20} color={C.redSoft}/></div><div className="text-left flex-1"><div style={{color:C.white,fontWeight:600,fontFamily:GEO}}>ჰაკათონის აგენდა</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>3 დღის განრიგი</div></div><ChevronLeft size={18} color={C.mute} style={{transform:"rotate(180deg)"}}/></button>

      {/* feed of all teams */}
      <div className="flex items-center gap-2 mb-3" style={{color:C.white,fontWeight:700,fontFamily:GEO}}><Users size={18} color={C.redSoft}/> ყველა გუნდი</div>
      {others.length<=1&&<div className="text-center py-8" style={{color:C.mute,fontFamily:GEO}}>ჯერ სხვა გუნდები არ არიან</div>}
      {others.map(t=>(<FeedCard key={t.id} t={t} onOpen={setOpen} rightBadge={t.id===me.id?<span style={{background:C.redDim,color:C.redSoft,fontSize:11,padding:"4px 10px",borderRadius:20,fontFamily:GEO}}>შენ</span>:null}/>))}
    </div>
    {open&&<ProjectModal team={open.__view?{...open,versions:[open.__view]}:open} admin={false} onClose={()=>setOpen(null)}/>}
    {agenda&&<AgendaModal onClose={()=>setAgenda(false)}/>}
  </div>);
}

/* ===================== landing ===================== */
function Landing({onPick}){return(<div className="min-h-full flex flex-col items-center justify-center px-4 relative overflow-hidden" style={{background:C.bg,minHeight:"100vh"}}>
  <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}><div style={{fontWeight:900,fontSize:"20vw",color:"#131319",lineHeight:0.82}}>SKILL</div><div style={{fontWeight:900,fontSize:"20vw",color:C.redDim,lineHeight:0.82}}>WILL</div></div>
  <div className="relative z-10 w-full max-w-md text-center"><div className="inline-block mb-3" style={{color:C.redSoft,fontWeight:700,fontFamily:GEO,fontSize:14}}>3D მოდელირების ჰაკათონი</div><div className="mb-2"><Wordmark size={40}/></div><div style={{color:C.mute,fontFamily:GEO,marginBottom:32}}>ააგე კამპუსი Blender-ში</div><div className="grid gap-3">
    <button onClick={()=>onPick("student")} className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div className="rounded-xl p-3" style={{background:C.redDim}}><Users size={24} color={C.redSoft}/></div><div><div style={{color:C.white,fontWeight:700,fontSize:17,fontFamily:GEO}}>სტუდენტი</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>შესვლა ან რეგისტრაცია</div></div></button>
    <button onClick={()=>onPick("admin")} className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]" style={{background:C.surface,border:`1px solid ${C.hair}`}}><div className="rounded-xl p-3" style={{background:C.redDim}}><Award size={24} color={C.redSoft}/></div><div><div style={{color:C.white,fontWeight:700,fontSize:17,fontFamily:GEO}}>ადმინი / ჟიური</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>ინსპექცია და შეფასება</div></div></button>
  </div></div></div>);}
function Toast({text}){return(<div className="fixed z-[60] left-1/2 -translate-x-1/2 top-4 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl" style={{background:C.red,color:"#fff",fontFamily:GEO,animation:"slideDown .3s ease"}}><Megaphone size={18}/> <span style={{fontWeight:600}}>{text}</span></div>);}

/* ===================== ROOT ===================== */
export default function App(){
  const[authReady,setAuthReady]=useState(false);
  const[authUser,setAuthUser]=useState(null);
  const[role,setRole]=useState(null);
  const[view,setView]=useState("landing"); // landing|student-login|student-reg|admin-login|student-edit
  const[teams,setTeams]=useState([]);
  const[announcements,setAnnouncements]=useState([]);
  const[toast,setToast]=useState(null);
  const[busy,setBusy]=useState(false);
  const[uploading,setUploading]=useState(false);
  const annSeen=useRef(new Set()); const annInit=useRef(false);
  const me = authUser ? (teams.find(t=>t.id===authUser.uid)||null) : null;

  useEffect(()=>onAuthStateChanged(auth,(u)=>{ setAuthUser(u); if(!u){setRole(null);annInit.current=false;annSeen.current=new Set();} else setRole(u.email===ADMIN_EMAIL?"admin":"student"); setAuthReady(true); }),[]);
  useEffect(()=>{ if(!authUser) return; return onSnapshot(collection(db,"teams"),snap=>setTeams(snap.docs.map(d=>({id:d.id,...d.data()})))); },[authUser]);
  useEffect(()=>{ if(!authUser) return; const q=query(collection(db,"announcements"),orderBy("createdAt","desc")); return onSnapshot(q,snap=>{ const items=snap.docs.map(d=>({id:d.id,...d.data()})); if(annInit.current&&role==="student"){const fresh=items.filter(i=>!annSeen.current.has(i.id));if(fresh.length){playGoofy();setToast(fresh[0].text);setTimeout(()=>setToast(null),3500);}} annSeen.current=new Set(items.map(i=>i.id)); annInit.current=true; setAnnouncements(items); }); },[authUser,role]);

  const mapErr=(e)=>{ const m=(e&&e.message)||""; if(e.code==="auth/email-already-in-use") return "ეს მომხმარებელი უკვე დაკავებულია"; if(e.code==="auth/weak-password") return "პაროლი ძალიან სუსტია (მინ. 6 სიმბოლო)"; if(e.code==="auth/invalid-credential"||e.code==="auth/wrong-password"||e.code==="auth/user-not-found") return "არასწორი მონაცემები"; return "შეცდომა: "+(e.code||m); };

  const register=async(p,setErr)=>{ setBusy(true);
    try{ unlockAudio();
      const cred=await createUserWithEmailAndPassword(auth,`${p.username}@${EMAIL_DOMAIN}`,p.password); const uid=cred.user.uid;
      let avatarURL=null, avatarPath=null;
      if(p.avatarMode==="photo"&&p.picFile){ try{ const a=await sbUpload(uid,p.picFile,"avatar_"); avatarURL=a.url; avatarPath=a.path; }catch(_){} }
      await setDoc(doc(db,"teams",uid),{ ownerUid:uid, team:p.team, members:p.members, bio:p.bio,
        emoji:p.avatarMode==="photo"&&avatarURL?null:p.emoji, color:p.color, avatarURL, avatarPath,
        versions:[], scores:null, dismissed:[], createdAt:serverTimestamp() });
      setView("landing");
    }catch(e){ try{ if(auth.currentUser) await auth.currentUser.delete(); }catch(_){} setErr(mapErr(e)); } finally{ setBusy(false); }
  };
  const finishSetup=async(p,setErr)=>{ setBusy(true);
    try{ const uid=authUser.uid; let avatarURL=null,avatarPath=null;
      if(p.avatarMode==="photo"&&p.picFile){ try{ const a=await sbUpload(uid,p.picFile,"avatar_"); avatarURL=a.url; avatarPath=a.path; }catch(_){} }
      await setDoc(doc(db,"teams",uid),{ ownerUid:uid, team:p.team, members:p.members, bio:p.bio, emoji:p.avatarMode==="photo"&&avatarURL?null:p.emoji, color:p.color, avatarURL, avatarPath, versions:[], scores:null, dismissed:[], createdAt:serverTimestamp() });
    }catch(e){ setErr(mapErr(e)); } finally{ setBusy(false); }
  };
  const editTeam=async(p,setErr)=>{ setBusy(true);
    try{ const uid=authUser.uid; const patch={ team:p.team, members:p.members, bio:p.bio, color:p.color, emoji:p.avatarMode==="photo"?null:p.emoji };
      if(p.avatarMode==="photo"){ if(p.picFile){ const a=await sbUpload(uid,p.picFile,"avatar_"); patch.avatarURL=a.url; patch.avatarPath=a.path; } else { patch.avatarURL=p.keepAvatarURL||null; patch.avatarPath=p.keepAvatarPath||null; } }
      else { patch.avatarURL=null; }
      await updateDoc(doc(db,"teams",uid),patch); setView("landing");
    }catch(e){ setErr(mapErr(e)); } finally{ setBusy(false); }
  };
  const uploadVersion=async(file)=>{ if(!me) return; setUploading(true);
    try{ const v=await sbUpload(me.id,file); await updateDoc(doc(db,"teams",me.id),{versions:arrayUnion(v)}); }
    catch(e){ setToast("ატვირთვა ვერ მოხერხდა: "+((e&&e.message)||"")); setTimeout(()=>setToast(null),4000); }
    finally{ setUploading(false); }
  };
  const loginStudent=async(u,p)=>{ try{ unlockAudio(); await signInWithEmailAndPassword(auth,`${u}@${EMAIL_DOMAIN}`,p); return null; }catch(e){ return mapErr(e); } };
  const loginAdmin=async(u,p)=>{ unlockAudio();
    try{ const c=await signInWithEmailAndPassword(auth,`${u}@${EMAIL_DOMAIN}`,p); if(c.user.email!==ADMIN_EMAIL){ await signOut(auth); return "ეს ანგარიში ადმინი არ არის"; } return null; }
    catch(e){ if(u===ADMIN_USER){ try{ await createUserWithEmailAndPassword(auth,ADMIN_EMAIL,p); return null; }catch(e2){ return e2.code==="auth/email-already-in-use"?"არასწორი პაროლი":mapErr(e2); } } return "არასწორი მონაცემები"; }
  };
  const logout=()=>{ signOut(auth); setView("landing"); };
  const grade=(id,scores)=>updateDoc(doc(db,"teams",id),{scores});
  const announce=(text)=>addDoc(collection(db,"announcements"),{text,createdBy:ADMIN_USER,createdAt:serverTimestamp()});
  const dismiss=(id)=>updateDoc(doc(db,"teams",authUser.uid),{dismissed:arrayUnion(id)});
  const deleteProject=async(t)=>{ try{ await deleteDoc(doc(db,"teams",t.id)); await sbRemove([...(t.versions||[]).map(v=>v.path), t.avatarPath]); }catch(e){} };

  if(!authReady) return <Splash/>;
  if(role==="admin") return (<Frame><AdminPanel teams={teams} onAnnounce={announce} onGrade={grade} onDelete={deleteProject} onLogout={logout}/>{toast&&<Toast text={toast}/>}</Frame>);
  if(role==="student"){
    if(view==="student-edit"&&me) return <Frame><TeamForm mode="edit" initial={me} onSubmit={editTeam} onBack={()=>setView("landing")} busy={busy}/>{toast&&<Toast text={toast}/>}</Frame>;
    if(me) return (<Frame><StudentPortal me={me} teams={teams} announcements={announcements} onUpload={uploadVersion} onDismiss={dismiss} onLogout={logout} onEdit={()=>setView("student-edit")} uploading={uploading}/>{toast&&<Toast text={toast}/>}</Frame>);
    return (<Frame><TeamForm mode="finish" onSubmit={finishSetup} onBack={logout} busy={busy}/>{toast&&<Toast text={toast}/>}</Frame>);
  }
  return (<Frame>
    {view==="landing"&&<Landing onPick={r=>setView(r==="student"?"student-login":"admin-login")}/>}
    {view==="student-login"&&<LoginBox title="სტუდენტის შესვლა" sub="დაბრუნდი შენს გუნდში" onLogin={loginStudent} onRegister={()=>setView("student-reg")} onBack={()=>setView("landing")}/>}
    {view==="student-reg"&&<TeamForm mode="create" onSubmit={register} onBack={()=>setView("student-login")} busy={busy}/>}
    {view==="admin-login"&&<LoginBox title="ადმინ შესვლა" sub="ჟიურის პანელზე წვდომა" onLogin={loginAdmin} onBack={()=>setView("landing")}/>}
    {toast&&<Toast text={toast}/>}
  </Frame>);
}
function Frame({children}){return(<div style={{minHeight:"100vh",fontFamily:GEO}}><style>{`@keyframes slideDown{from{transform:translate(-50%,-20px);opacity:0}to{transform:translate(-50%,0);opacity:1}}*{scrollbar-width:thin;scrollbar-color:${C.hair} transparent}::-webkit-scrollbar{width:8px}::-webkit-scrollbar-thumb{background:${C.hair};border-radius:8px}`}</style>{children}</div>);}
