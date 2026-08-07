import React, { useState, useRef, useEffect } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Star, Upload, Bell, Users, X, LogOut, Camera, FileText, Megaphone,
  Plus, Trash2, Check, Eye, Award, Box, Grid3x3, RotateCcw, ChevronLeft,
  Send, Clock, Coffee, AlertTriangle, Pencil, Loader2
} from "lucide-react";

/* ---------------- brand tokens ---------------- */
const C = {
  bg: "#0B0B0E", bg2: "#101015", surface: "#16161C", surface2: "#1C1C24",
  hair: "#2A2A34", red: "#E4002B", redSoft: "#FF2E43", redDim: "#2C0E15",
  white: "#FFFFFF", mute: "#9A9AA6", mute2: "#6E6E7A"
};
const GEO = "'Noto Sans Georgian','BPG Nino Mtavruli',system-ui,'Segoe UI',sans-serif";
const CRITERIA = [
  "მასშტაბი და პროპორცია", "ობიექტების განლაგება", "არქიტექტურული სიზუსტე",
  "მასალები და ტექსტურა", "კამპუსის სიზუსტე",
];
const ADMIN = { user: "ratichakhunashvili", pass: "01024072661" };

/* preset "goody" avatars */
const GOODIES = [
  { e: "🐱", c: "#E4002B" }, { e: "🤖", c: "#5B6CFF" }, { e: "👾", c: "#18A957" },
  { e: "🦖", c: "#F0A020" }, { e: "🐧", c: "#00B3B3" }, { e: "🚀", c: "#8E4AE0" },
  { e: "🍕", c: "#E4002B" }, { e: "👽", c: "#18A957" }, { e: "🦊", c: "#F0A020" },
  { e: "💀", c: "#6E6E7A" }, { e: "🎮", c: "#5B6CFF" }, { e: "🔥", c: "#E4002B" },
  { e: "🐸", c: "#18A957" }, { e: "⚡", c: "#F0A020" }, { e: "🧠", c: "#8E4AE0" },
  { e: "🎨", c: "#00B3B3" },
];

/* ---------------- seed data (admin feed demo) ---------------- */
const seed = [
  { id: 1, team: "Render Squad", members: ["ნინო ბერიძე", "ლუკა წერეთელი", "დათო ხმალაძე", "ანა კვარაცხელია"],
    bio: "მთავარი კორპუსი და ეზო, აქცენტი მინის ფასადზე.", color: "#5B6CFF", emoji: "🚀",
    model: "render-squad-campus.glb", size: "28 MB", file: null, scores: { 0:5,1:4,2:5,3:4,4:5 } },
  { id: 2, team: "Polygon Pirates", members: ["გიო მაისურაძე", "მარიამ ჯანელიძე", "საბა ლომიძე", "ელენე ღვინიაშვილი"],
    bio: "სრული კამპუსი დრონის ხედით, ღამის განათებით.", color: "#18A957", emoji: "🦊",
    model: "polygon-pirates.glb", size: "41 MB", file: null, scores: null },
  { id: 3, team: "Blender Benders", members: ["ირაკლი წ.", "თამარ ა.", "ნიკა გ.", "სოფო კ."],
    bio: "ბიბლიოთეკა და საერთო სივრცეები, ზუსტი მასშტაბით.", color: "#F0A020", emoji: "🐱",
    model: "blender-benders.glb", size: "19 MB", file: null, scores: { 0:4,1:5,2:3,3:4,4:4 } },
];

/* ================================================================
   3D VIEWER — loads the uploaded .glb; procedural fallback otherwise
================================================================ */
function ModelViewer({ file, wireframe, resetSignal }) {
  const mountRef = useRef(null);
  const api = useRef({});
  const [loading, setLoading] = useState(!!file);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const mount = mountRef.current;
    let width = mount.clientWidth || 800, height = mount.clientHeight || 480;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0e0e14");
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 5000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 0.95); dir.position.set(12, 20, 8); scene.add(dir);
    const rim = new THREE.DirectionalLight(0xe4002b, 0.35); rim.position.set(-12, 6, -10); scene.add(rim);

    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x14141b, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    const grid = new THREE.GridHelper(200, 100, 0x2a2a34, 0x191921); scene.add(grid);

    let meshes = [], wireOn = wireframe;
    const applyWire = () => meshes.forEach((m) => {
      const mm = Array.isArray(m.material) ? m.material : [m.material];
      mm.forEach((x) => x && (x.wireframe = wireOn));
    });

    let radius = 30, azimuth = 0.7, polar = 1.02, auto = true, minR = 12, maxR = 60;
    const target = new THREE.Vector3(0, 2, 0);
    const updateCam = () => {
      const sp = Math.sin(polar);
      camera.position.set(
        target.x + radius * sp * Math.sin(azimuth),
        target.y + radius * Math.cos(polar),
        target.z + radius * sp * Math.cos(azimuth));
      camera.lookAt(target);
    };
    const frameObj = (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxd = Math.max(size.x, size.y, size.z) || 10;
      target.copy(center);
      radius = maxd * 1.9 + 2; minR = maxd * 0.3; maxR = maxd * 5 + 10;
      ground.position.y = box.min.y; grid.position.y = box.min.y + 0.02;
      const gs = Math.max(1, (maxd * 2.2) / 200); grid.scale.set(gs, gs, gs);
      updateCam();
    };
    const buildProcedural = () => {
      const g = new THREE.Group();
      const addBox = (w, h, d, x, z, col) => {
        const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }));
        m.position.set(x, h / 2, z); g.add(m); meshes.push(m);
      };
      addBox(9,5,6,-6,-3,0x3a3a46); addBox(5,9,5,5,-6,0x474753); addBox(12,3,5,2,6,0x33333d);
      addBox(4,4,4,-9,6,0x40404b); addBox(3,7,3,11,1,0x4c4c58);
      const acc = new THREE.Mesh(new THREE.BoxGeometry(9.2,0.5,6.2),
        new THREE.MeshStandardMaterial({ color: 0xe4002b })); acc.position.set(-6,0.25,-3); g.add(acc); meshes.push(acc);
      const tree = (x,z) => { const t=new THREE.Mesh(new THREE.CylinderGeometry(0.2,0.28,1.3,8),new THREE.MeshStandardMaterial({color:0x5a4632}));t.position.set(x,0.65,z);g.add(t);meshes.push(t);const l=new THREE.Mesh(new THREE.ConeGeometry(1.1,2.2,10),new THREE.MeshStandardMaterial({color:0x2f6f3f}));l.position.set(x,2.1,z);g.add(l);meshes.push(l); };
      tree(-2,11); tree(9,10); tree(-13,0); tree(14,-4);
      scene.add(g); frameObj(g); applyWire();
    };

    const name = file && file.name ? file.name.toLowerCase() : "";
    const canLoad = file && (name.endsWith(".glb") || name.endsWith(".gltf"));
    let objUrl;
    if (canLoad) {
      try {
        objUrl = URL.createObjectURL(file);
        const loader = new GLTFLoader();
        loader.load(objUrl, (gltf) => {
          scene.add(gltf.scene);
          gltf.scene.traverse((o) => { if (o.isMesh) meshes.push(o); });
          frameObj(gltf.scene); applyWire(); setLoading(false);
          if (objUrl) URL.revokeObjectURL(objUrl);
        }, undefined, () => { setFailed(true); setLoading(false); buildProcedural(); });
      } catch (e) { setFailed(true); setLoading(false); buildProcedural(); }
    } else {
      buildProcedural();
    }

    // controls
    let dragging = false, lx = 0, ly = 0;
    const dom = renderer.domElement;
    const down = (x, y) => { dragging = true; auto = false; lx = x; ly = y; };
    const mv = (x, y) => { if (!dragging) return; azimuth -= (x-lx)*0.005; polar = Math.max(0.15, Math.min(1.5, polar-(y-ly)*0.005)); lx=x; ly=y; updateCam(); };
    const up = () => (dragging = false);
    const onMD = (e) => down(e.clientX, e.clientY);
    const onMM = (e) => mv(e.clientX, e.clientY);
    const onWheel = (e) => { e.preventDefault(); radius = Math.max(minR, Math.min(maxR, radius + e.deltaY*0.02*(radius*0.05+1))); updateCam(); };
    const onTS = (e) => e.touches.length===1 && down(e.touches[0].clientX, e.touches[0].clientY);
    const onTM = (e) => e.touches.length===1 && mv(e.touches[0].clientX, e.touches[0].clientY);
    dom.addEventListener("mousedown", onMD); window.addEventListener("mousemove", onMM); window.addEventListener("mouseup", up);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("touchstart", onTS, { passive: true }); dom.addEventListener("touchmove", onTM, { passive: true }); dom.addEventListener("touchend", up);

    let raf;
    const loop = () => { raf = requestAnimationFrame(loop); if (auto) { azimuth += 0.0018; updateCam(); } renderer.render(scene, camera); };
    loop();
    const onResize = () => { width = mount.clientWidth||width; height = mount.clientHeight||height; camera.aspect = width/height; camera.updateProjectionMatrix(); renderer.setSize(width,height); };
    window.addEventListener("resize", onResize); setTimeout(onResize, 60);

    api.current = {
      setWire: (on) => { wireOn = on; applyWire(); },
      reset: () => { auto = true; frameObjReset(); },
    };
    function frameObjReset(){ // re-fit to whatever is loaded
      const box = new THREE.Box3();
      meshes.forEach(m => box.expandByObject(m));
      if (!box.isEmpty()) {
        const size = box.getSize(new THREE.Vector3()), center = box.getCenter(new THREE.Vector3());
        const maxd = Math.max(size.x,size.y,size.z)||10; target.copy(center); radius = maxd*1.9+2; updateCam();
      } else updateCam();
    }

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMM); window.removeEventListener("mouseup", up); window.removeEventListener("resize", onResize);
      dom.removeEventListener("wheel", onWheel);
      if (objUrl) URL.revokeObjectURL(objUrl);
      renderer.dispose(); if (dom.parentNode) dom.parentNode.removeChild(dom);
    };
  }, [file]);

  useEffect(() => { api.current.setWire && api.current.setWire(wireframe); }, [wireframe]);
  useEffect(() => { if (resetSignal) api.current.reset && api.current.reset(); }, [resetSignal]);

  return (
    <div className="relative w-full h-full">
      <div ref={mountRef} className="w-full h-full" style={{ cursor: "grab" }} />
      {loading && (
        <div className="absolute inset-0 flex items-center justify-center" style={{ background: "rgba(14,14,20,.6)" }}>
          <div className="flex items-center gap-2" style={{ color: C.mute, fontFamily: GEO }}>
            <Loader2 size={18} className="animate-spin" /> მოდელი იტვირთება…
          </div>
        </div>
      )}
      {failed && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg" style={{ background: C.redDim, color: C.redSoft, fontSize: 12, fontFamily: GEO }}>
          მოდელი ვერ ჩაიტვირთა — ნაჩვენებია დემო
        </div>
      )}
    </div>
  );
}

/* ---------------- primitives ---------------- */
function Wordmark({ size = 18 }) {
  return (<span style={{ fontWeight: 800, fontSize: size }}>
    <span style={{ color: C.white }}>SKILL</span><span style={{ color: C.red }}>WILL</span></span>);
}
function Avatar({ color = "#E4002B", name = "?", src, emoji, size = 44 }) {
  if (src) return <img src={src} alt="" style={{ width:size, height:size, borderRadius:size, objectFit:"cover" }} />;
  return (<div style={{ width:size, height:size, borderRadius:size, background:color, display:"flex", alignItems:"center", justifyContent:"center", color:"#fff", fontWeight:700, fontSize: emoji ? size*0.5 : size*0.42 }}>
    {emoji || (name||"?").trim().slice(0,1).toUpperCase()}</div>);
}
function Stars({ value, onChange, size = 26 }) {
  const [hover, setHover] = useState(0);
  return (<div className="flex gap-1">{[1,2,3,4,5].map((n) => {
    const on = (hover||value) >= n;
    return (<button key={n} onClick={()=>onChange(n)} onMouseEnter={()=>setHover(n)} onMouseLeave={()=>setHover(0)} style={{lineHeight:0}}>
      <Star size={size} strokeWidth={1.5} color={on?C.redSoft:C.hair} fill={on?C.red:"transparent"} style={{transition:"transform .08s", transform:hover===n?"scale(1.15)":"none"}} /></button>);
  })}</div>);
}
function Btn({ children, onClick, variant="solid", className="", style={}, ...p }) {
  const s = variant==="solid" ? {background:C.red,color:"#fff"} : variant==="ghost" ? {background:"transparent",color:C.white,border:`1px solid ${C.hair}`} : {background:C.surface2,color:C.white};
  return <button onClick={onClick} className={`px-4 py-2 rounded-xl font-semibold transition ${className}`} style={{...s, fontFamily:GEO, ...style}} {...p}>{children}</button>;
}
function Field({ label, value, onChange, type="text", placeholder }) {
  return (<div className="mb-3">
    <div style={{color:C.mute, fontSize:12, fontFamily:GEO, marginBottom:6}}>{label}</div>
    <input type={type} value={value} onChange={(e)=>onChange(e.target.value)} placeholder={placeholder}
      className="w-full px-3 py-2.5 rounded-xl outline-none" style={{background:C.bg, color:C.white, border:`1px solid ${C.hair}`, fontFamily:GEO}} /></div>);
}
function Overlay({ children, onClose }) {
  return (<div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{background:"rgba(0,0,0,.72)", backdropFilter:"blur(3px)"}} onClick={(e)=>e.target===e.currentTarget&&onClose()}>{children}</div>);
}
function Centered({ children, onBack }) {
  return (<div className="min-h-full flex flex-col items-center justify-center px-4 py-6" style={{background:C.bg}}>
    {onBack && <button onClick={onBack} className="self-start w-full max-w-lg mb-3 flex items-center gap-1.5" style={{color:C.mute, fontFamily:GEO}}><ChevronLeft size={18}/> უკან</button>}
    {children}</div>);
}

/* ---------------- agenda ---------------- */
const AGENDA = [
  { day:"შაბათი", tag:"ბლოკაუტი და რეფერენსი", rows:[["10:00","გახსნა და წესების გაცნობა"],["10:30","რეფერენსების შეგროვება"],["11:30","ბლოკაუტი — მოცულობითი აგება"],["13:00","სადილი"],["13:45","მასტერკლასი: მოდიფიკატორები"],["15:30","სისწრაფის მინი-კონკურსი"],["17:30","ბლოკაუტების ჩვენება"],["22:00","ღამის სტუდიო"]] },
  { day:"კვირა", tag:"დეტალები, მასალები, განათება", rows:[["10:00","დღის მიზნის დასახვა"],["10:15","დეტალიზაცია"],["11:30","მასტერკლასი: მასალები"],["13:00","სადილი"],["14:00","განათება და გარემო"],["15:30","„სხვაობების პოვნა“"],["20:00","რენდერის მომზადება"]] },
  { day:"ორშაბათი", tag:"პრეზენტაცია და შეფასება", rows:[["10:00","ნამუშევრის ჩაბარება"],["10:30","პრეზენტაციები"],["—","ჟიურის თათბირი"],["—","დაჯილდოება"]] },
];
function AgendaModal({ onClose }) {
  return (<Overlay onClose={onClose}>
    <div className="w-full max-w-2xl rounded-2xl overflow-hidden" style={{background:C.bg2, border:`1px solid ${C.hair}`, maxHeight:"88vh"}}>
      <div className="flex items-center justify-between px-6 py-4" style={{borderBottom:`1px solid ${C.hair}`}}>
        <div className="flex items-center gap-2"><FileText size={18} color={C.redSoft}/><span style={{color:C.white,fontWeight:700,fontFamily:GEO}}>ჰაკათონის აგენდა</span></div>
        <button onClick={onClose}><X color={C.mute}/></button></div>
      <div className="p-6 overflow-y-auto" style={{maxHeight:"72vh"}}>
        {AGENDA.map((d,i)=>(<div key={i} className="mb-6">
          <div className="flex items-baseline gap-3 mb-3"><span style={{color:C.red,fontWeight:700,fontFamily:GEO}}>{d.day}</span><span style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{d.tag}</span></div>
          {d.rows.map((r,j)=>(<div key={j} className="flex items-center gap-3 py-1.5">
            <span style={{background:C.red,color:"#fff",fontSize:12,fontWeight:700,padding:"3px 8px",borderRadius:6,minWidth:52,textAlign:"center"}}>{r[0]}</span>
            <span style={{color:"#E7E7EC",fontFamily:GEO,fontSize:14}}>{r[1]}</span></div>))}
        </div>))}
        <Btn variant="ghost" className="w-full" onClick={()=>alert("დემო: რეალურ საიტზე ეს ჩამოტვირთავს PDF-ს")}>
          <span className="flex items-center justify-center gap-2"><Upload size={16}/> PDF-ის ჩამოტვირთვა</span></Btn>
      </div></div></Overlay>);
}

/* ---------------- avatar picker ---------------- */
function AvatarPicker({ pic, emoji, color, name, onPic, onGoody }) {
  const pick = (e) => { const f=e.target.files[0]; if(!f) return; const r=new FileReader(); r.onload=()=>onPic(r.result); r.readAsDataURL(f); };
  return (<div className="mb-5">
    <div className="flex items-center gap-4 mb-3">
      <Avatar color={color} name={name||"?"} src={pic} emoji={emoji} size={64} />
      <div className="flex-1">
        <div style={{color:C.white,fontFamily:GEO,fontWeight:600,marginBottom:6}}>პროფილის სურათი</div>
        <label className="inline-flex items-center gap-2 px-3 py-2 rounded-xl cursor-pointer" style={{background:C.surface2,color:C.white,fontFamily:GEO,fontSize:13}}>
          <Camera size={15}/> ფაილიდან ატვირთვა<input type="file" accept="image/*" className="hidden" onChange={pick}/></label>
      </div></div>
    <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:8}}>…ან აირჩიე მხიარული ავატარი</div>
    <div className="grid grid-cols-8 gap-2">
      {GOODIES.map((g,i)=>{const sel = emoji===g.e && !pic;
        return (<button key={i} onClick={()=>onGoody(g.e,g.c)} className="flex items-center justify-center rounded-xl" style={{aspectRatio:"1", background:g.c, fontSize:20, outline: sel?`2px solid ${C.white}`:"none", outlineOffset:2, opacity: sel?1:0.9}}>{g.e}</button>);
      })}</div></div>);
}

/* ---------------- team form (create + edit) ---------------- */
function TeamForm({ mode, initial, onSubmit, onBack, takenUsernames = [] }) {
  const isEdit = mode === "edit";
  const [team, setTeam] = useState(initial?.team || "");
  const [members, setMembers] = useState(initial?.members?.length ? [...initial.members] : [""]);
  const [bio, setBio] = useState(initial?.bio || "");
  const [pic, setPic] = useState(initial?.pic || null);
  const [emoji, setEmoji] = useState(initial?.emoji || null);
  const [color, setColor] = useState(initial?.color || GOODIES[0].c);
  const [file, setFile] = useState(null);
  const [existingModel] = useState(initial?.model || null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");

  const membersClean = members.filter((m) => m.trim());
  const valid = team.trim() && membersClean.length && (isEdit ? true : (file && username.trim() && password.trim()));

  const submit = () => {
    if (!valid) { setErr("შეავსე გუნდის სახელი, წევრები, ფაილი და ანგარიში."); return; }
    if (!isEdit && takenUsernames.includes(username.trim())) { setErr("ეს მომხმარებელი უკვე დაკავებულია."); return; }
    const base = {
      team: team.trim(), members: membersClean, bio: bio.trim(),
      pic, emoji: pic ? null : emoji, color,
    };
    if (file) { base.file = file; base.model = file.name; base.size = `${(file.size/1048576).toFixed(0)} MB`; }
    else if (isEdit) { base.file = initial.file; base.model = initial.model; base.size = initial.size; }
    onSubmit(base, isEdit ? null : { username: username.trim(), password: password.trim() });
  };

  return (<Centered onBack={onBack}>
    <div className="w-full max-w-lg rounded-2xl p-6 my-6" style={{background:C.surface, border:`1px solid ${C.hair}`}}>
      <div className="mb-4"><Wordmark/></div>
      <div style={{color:C.white,fontWeight:700,fontSize:20,fontFamily:GEO,marginBottom:18}}>{isEdit?"ნამუშევრის რედაქტირება":"გუნდის რეგისტრაცია"}</div>

      <AvatarPicker pic={pic} emoji={emoji} color={color} name={team}
        onPic={(d)=>{setPic(d);}} onGoody={(e,c)=>{setEmoji(e);setColor(c);setPic(null);}} />

      <Field label="გუნდის სახელი" value={team} onChange={setTeam} />

      <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>გუნდის წევრები</div>
      {members.map((m,i)=>(<div key={i} className="flex gap-2 mb-2">
        <input value={m} onChange={(e)=>setMembers((a)=>a.map((x,j)=>j===i?e.target.value:x))} placeholder={`წევრი ${i+1}`}
          className="flex-1 px-3 py-2.5 rounded-xl outline-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/>
        {members.length>1 && <button onClick={()=>setMembers((a)=>a.filter((_,j)=>j!==i))} className="px-3 rounded-xl" style={{background:C.surface2,color:C.mute}}><Trash2 size={16}/></button>}
      </div>))}
      <button onClick={()=>setMembers((a)=>[...a,""])} className="flex items-center gap-1.5 mb-4" style={{color:C.redSoft,fontSize:13,fontFamily:GEO}}><Plus size={15}/> წევრის დამატება</button>

      <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>პროექტის ფაილი (.glb)</div>
      <label className="flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer mb-1" style={{background:C.bg, border:`1px dashed ${file?C.red:C.hair}`}}>
        <Upload size={18} color={file?C.redSoft:C.mute}/>
        <span style={{color:file?C.white:C.mute,fontSize:14,fontFamily:GEO}}>{file?file.name:(existingModel?`ახლანდელი: ${existingModel}`:"ატვირთე .glb ფაილი")}</span>
        <input type="file" accept=".glb,.gltf,.blend" className="hidden" onChange={(e)=>setFile(e.target.files[0]||null)}/></label>
      {isEdit && <div style={{color:C.mute2,fontSize:11,fontFamily:GEO,marginBottom:12}}>ცარიელი დატოვე ძველის შესანარჩუნებლად</div>}
      <div className="mb-3"/>

      <div style={{color:C.mute,fontSize:12,fontFamily:GEO,marginBottom:6}}>პროექტის აღწერა (არასავალდებულო)</div>
      <textarea value={bio} onChange={(e)=>setBio(e.target.value)} rows={2} placeholder="მოკლედ პროექტის შესახებ…"
        className="w-full px-3 py-2.5 rounded-xl outline-none mb-4 resize-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/>

      {!isEdit && (<>
        <div style={{height:1,background:C.hair,margin:"6px 0 14px"}}/>
        <div style={{color:C.white,fontWeight:600,fontFamily:GEO,marginBottom:10}}>ანგარიში (ხელახლა შესვლისთვის)</div>
        <Field label="მომხმარებელი" value={username} onChange={setUsername} placeholder="მაგ: team_render"/>
        <Field label="პაროლი" value={password} onChange={setPassword} type="password"/>
      </>)}

      {err && <div style={{color:C.redSoft,fontSize:13,fontFamily:GEO,marginBottom:10}}>{err}</div>}
      <Btn className="w-full" onClick={submit} style={{opacity:valid?1:0.5}}>
        <span className="flex items-center justify-center gap-2"><Check size={18}/> {isEdit?"ცვლილებების შენახვა":"რეგისტრაცია და ატვირთვა"}</span></Btn>
    </div></Centered>);
}

/* ---------------- student login ---------------- */
function StudentLogin({ onLogin, onRegister, onBack }) {
  const [u,setU]=useState(""),[p,setP]=useState(""),[err,setErr]=useState(false);
  return (<Centered onBack={onBack}>
    <div className="w-full max-w-sm rounded-2xl p-6" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
      <div className="mb-5"><Wordmark/></div>
      <div style={{color:C.white,fontWeight:700,fontSize:20,fontFamily:GEO,marginBottom:4}}>სტუდენტის შესვლა</div>
      <div style={{color:C.mute,fontSize:13,fontFamily:GEO,marginBottom:18}}>დაბრუნდი შენს გუნდში</div>
      <Field label="მომხმარებელი" value={u} onChange={setU}/>
      <Field label="პაროლი" value={p} onChange={setP} type="password"/>
      {err && <div style={{color:C.redSoft,fontSize:13,fontFamily:GEO,marginBottom:10}}>არასწორი მონაცემები</div>}
      <Btn className="w-full mt-1" onClick={()=>{ if(!onLogin(u,p)) setErr(true); }}>შესვლა</Btn>
      <button onClick={onRegister} className="w-full mt-3" style={{color:C.mute,fontFamily:GEO,fontSize:13}}>ახალი გუნდი? <span style={{color:C.redSoft}}>რეგისტრაცია</span></button>
    </div></Centered>);
}

/* ---------------- admin login ---------------- */
function AdminLogin({ onAuth, onBack }) {
  const [u,setU]=useState(""),[p,setP]=useState(""),[err,setErr]=useState(false);
  return (<Centered onBack={onBack}>
    <div className="w-full max-w-sm rounded-2xl p-6" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
      <div className="mb-5"><Wordmark/></div>
      <div style={{color:C.white,fontWeight:700,fontSize:20,fontFamily:GEO,marginBottom:4}}>ადმინ შესვლა</div>
      <div style={{color:C.mute,fontSize:13,fontFamily:GEO,marginBottom:18}}>ჟიურის პანელზე წვდომა</div>
      <Field label="მომხმარებელი" value={u} onChange={setU}/>
      <Field label="პაროლი" value={p} onChange={setP} type="password"/>
      {err && <div style={{color:C.redSoft,fontSize:13,fontFamily:GEO,marginBottom:10}}>არასწორი მონაცემები</div>}
      <Btn className="w-full mt-1" onClick={()=>{ if(u===ADMIN.user&&p===ADMIN.pass) onAuth(); else setErr(true); }}>შესვლა</Btn>
    </div></Centered>);
}

/* ---------------- inspect modal ---------------- */
function InspectModal({ team, onClose, onSave }) {
  const [wire,setWire]=useState(false); const [reset,setReset]=useState(0);
  const [scores,setScores]=useState(team.scores||{});
  const total=Object.values(scores).reduce((a,b)=>a+b,0);
  return (<div className="fixed inset-0 z-50 flex flex-col" style={{background:C.bg}}>
    <div className="flex items-center justify-between px-5 py-3" style={{borderBottom:`1px solid ${C.hair}`,background:C.bg2}}>
      <button onClick={onClose} className="flex items-center gap-2" style={{color:C.mute,fontFamily:GEO}}><ChevronLeft size={18}/> უკან</button>
      <div className="flex items-center gap-2"><Avatar color={team.color} name={team.team} src={team.pic} emoji={team.emoji} size={28}/><span style={{color:C.white,fontWeight:700,fontFamily:GEO}}>{team.team}</span></div>
      <div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{team.model}</div></div>
    <div className="flex-1 flex flex-col lg:flex-row min-h-0">
      <div className="relative flex-1 min-h-0" style={{background:"#0e0e14", minHeight:280}}>
        <ModelViewer file={team.file} wireframe={wire} resetSignal={reset}/>
        <div className="absolute top-4 left-4 flex gap-2">
          <IconChip active={wire} onClick={()=>setWire(w=>!w)} icon={<Grid3x3 size={16}/>} label="ბადე"/>
          <IconChip onClick={()=>setReset(r=>r+1)} icon={<RotateCcw size={16}/>} label="ხედის დაბრუნება"/></div>
        <div className="absolute bottom-4 left-4 px-3 py-2 rounded-lg" style={{background:"rgba(11,11,14,.7)",color:C.mute,fontSize:12,fontFamily:GEO}}>ჩავლება — ბრუნვა · სქროლი — მასშტაბი</div>
      </div>
      <div className="w-full lg:w-96 flex flex-col" style={{background:C.bg2,borderLeft:`1px solid ${C.hair}`}}>
        <div className="px-5 py-4 overflow-y-auto flex-1">
          <div style={{color:C.mute,fontSize:13,fontFamily:GEO,marginBottom:4}}>გუნდის წევრები</div>
          <div className="flex flex-wrap gap-1.5 mb-4">{team.members.map((m,i)=>(<span key={i} style={{background:C.surface,color:"#E7E7EC",fontSize:12,padding:"3px 9px",borderRadius:20,fontFamily:GEO}}>{m}</span>))}</div>
          {team.bio && <div className="mb-5" style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{team.bio}</div>}
          <div style={{color:C.redSoft,fontWeight:700,fontFamily:GEO,marginBottom:10}}>შეფასება</div>
          {CRITERIA.map((c,i)=>(<div key={i} className="mb-4">
            <div className="flex items-center justify-between mb-1.5"><span style={{color:C.white,fontSize:14,fontFamily:GEO}}>{i+1}. {c}</span><span style={{color:C.mute,fontSize:13,minWidth:34,textAlign:"right"}}>{scores[i]||0}/5</span></div>
            <Stars value={scores[i]||0} onChange={(v)=>setScores(s=>({...s,[i]:v}))}/></div>))}
        </div>
        <div className="px-5 py-4" style={{borderTop:`1px solid ${C.hair}`}}>
          <div className="flex items-center justify-between mb-3"><span style={{color:C.mute,fontFamily:GEO}}>ჯამური ქულა</span><span style={{color:C.white,fontWeight:800,fontSize:22}}>{total}<span style={{color:C.mute2,fontSize:15}}>/25</span></span></div>
          <Btn className="w-full" onClick={()=>onSave(team.id,scores)} disabled={Object.keys(scores).length<5} style={{opacity:Object.keys(scores).length<5?0.5:1}}>
            <span className="flex items-center justify-center gap-2"><Check size={18}/> ქულების შენახვა</span></Btn>
        </div></div>
    </div></div>);
}
function IconChip({ icon, label, active, onClick }) {
  return (<button onClick={onClick} className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold" style={{background:active?C.red:"rgba(22,22,28,.85)",color:active?"#fff":C.white,border:`1px solid ${active?C.red:C.hair}`,fontSize:13,fontFamily:GEO}}>{icon} {label}</button>);
}

/* ---------------- admin panel ---------------- */
function AdminPanel({ teams, setTeams, onAnnounce, onLogout }) {
  const [tab,setTab]=useState("feed"); const [inspect,setInspect]=useState(null);
  const [composer,setComposer]=useState(false); const [custom,setCustom]=useState("");
  const presets=[{icon:<Coffee size={16}/>,text:"სადილის დროა 🍽️"},{icon:<Clock size={16}/>,text:"დარჩა 30 წუთი ⏰"},{icon:<AlertTriangle size={16}/>,text:"ჩაბარება მალე იხურება 📢"}];
  const saveScore=(id,scores)=>{ setTeams(t=>t.map(x=>x.id===id?{...x,scores}:x)); setInspect(null); };
  const ranked=[...teams].map(t=>({...t,total:t.scores?Object.values(t.scores).reduce((a,b)=>a+b,0):null})).sort((a,b)=>(b.total??-1)-(a.total??-1));
  return (<div style={{minHeight:"100%",background:C.bg}}>
    <div className="sticky top-0 z-30" style={{background:C.bg2,borderBottom:`1px solid ${C.hair}`}}>
      <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
        <div className="flex items-center gap-3"><Wordmark size={16}/><span style={{color:C.mute2}}>·</span><span style={{color:C.mute,fontFamily:GEO,fontSize:14}}>ადმინ პანელი</span></div>
        <div className="flex items-center gap-2">
          <button onClick={()=>setComposer(v=>!v)} className="px-3 py-2 rounded-xl font-semibold flex items-center gap-2" style={{background:C.red,color:"#fff",fontFamily:GEO,fontSize:14}}><Megaphone size={16}/> გამოცხადება</button>
          <button onClick={onLogout} style={{color:C.mute}}><LogOut size={18}/></button></div></div>
      <div className="max-w-3xl mx-auto px-4 flex gap-6">{[["feed","ნამუშევრები"],["board","შედეგები"]].map(([k,l])=>(
        <button key={k} onClick={()=>setTab(k)} className="pb-3 -mb-px font-semibold" style={{color:tab===k?C.white:C.mute,borderBottom:`2px solid ${tab===k?C.red:"transparent"}`,fontFamily:GEO,fontSize:14}}>{l}</button>))}</div></div>
    {composer && (<div className="max-w-3xl mx-auto px-4 pt-4"><div className="rounded-2xl p-4" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
      <div style={{color:C.white,fontWeight:700,fontFamily:GEO,marginBottom:10}}>გამოცხადება ყველა გუნდისთვის</div>
      <div className="flex flex-wrap gap-2 mb-3">{presets.map((p,i)=>(<button key={i} onClick={()=>{onAnnounce(p.text);setComposer(false);}} className="flex items-center gap-2 px-3 py-2 rounded-xl font-semibold" style={{background:C.surface2,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO,fontSize:13}}>{p.icon} {p.text}</button>))}</div>
      <div className="flex gap-2"><input value={custom} onChange={(e)=>setCustom(e.target.value)} placeholder="საკუთარი გამოცხადება…" className="flex-1 px-3 py-2 rounded-xl outline-none" style={{background:C.bg,color:C.white,border:`1px solid ${C.hair}`,fontFamily:GEO}}/>
        <Btn onClick={()=>{if(custom.trim()){onAnnounce(custom.trim());setCustom("");setComposer(false);}}}><Send size={16}/></Btn></div></div></div>)}
    <div className="max-w-3xl mx-auto px-4 py-5">
      {tab==="feed" && teams.map((t)=>{ const tot=t.scores?Object.values(t.scores).reduce((a,b)=>a+b,0):null;
        return (<div key={t.id} className="rounded-2xl mb-4 overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
          <div className="flex items-center gap-3 p-4"><Avatar color={t.color} name={t.team} src={t.pic} emoji={t.emoji}/>
            <div className="flex-1 min-w-0"><div style={{color:C.white,fontWeight:700,fontFamily:GEO}}>{t.team}</div><div className="truncate" style={{color:C.mute,fontSize:12,fontFamily:GEO}}>{t.members.join(" · ")}</div></div>
            {tot!=null?<span style={{background:C.redDim,color:C.redSoft,fontWeight:700,padding:"5px 12px",borderRadius:20,fontSize:14}}>{tot}/25</span>:<span style={{background:C.surface2,color:C.mute,padding:"5px 12px",borderRadius:20,fontSize:12,fontFamily:GEO}}>შეუფასებელი</span>}</div>
          {t.bio && <div className="px-4 pb-3" style={{color:"#D5D5DD",fontSize:14,fontFamily:GEO}}>{t.bio}</div>}
          <button onClick={()=>setInspect(t)} className="relative w-full block" style={{height:200}}>
            <div className="w-full h-full flex items-center justify-center" style={{background:`radial-gradient(circle at 50% 40%, ${t.color}22, ${C.bg} 70%)`}}><Box size={54} color={t.color} strokeWidth={1.2}/></div>
            <div className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition" style={{background:"rgba(11,11,14,.55)"}}>
              <span className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold" style={{background:C.red,color:"#fff",fontFamily:GEO}}><Eye size={18}/> დათვალიერება</span></div>
            <div className="absolute bottom-3 right-3 px-2 py-1 rounded-md flex items-center gap-1" style={{background:"rgba(11,11,14,.7)",color:C.mute,fontSize:11}}><Box size={12}/> {t.model} · {t.size}</div></button>
          <div className="p-3"><Btn variant="ghost" className="w-full" onClick={()=>setInspect(t)}><span className="flex items-center justify-center gap-2"><Eye size={16}/> {tot!=null?"ხელახლა შეფასება":"დათვალიერება და შეფასება"}</span></Btn></div>
        </div>);})}
      {tab==="board" && (<div className="rounded-2xl overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        {ranked.map((t,i)=>(<div key={t.id} className="flex items-center gap-3 p-4" style={{borderBottom:i<ranked.length-1?`1px solid ${C.hair}`:"none"}}>
          <div style={{width:26,textAlign:"center",color:i===0?C.redSoft:C.mute,fontWeight:800}}>{i===0?<Award size={20}/>:i+1}</div>
          <Avatar color={t.color} name={t.team} src={t.pic} emoji={t.emoji} size={38}/>
          <div className="flex-1 min-w-0"><div style={{color:C.white,fontWeight:600,fontFamily:GEO}}>{t.team}</div><div className="truncate" style={{color:C.mute,fontSize:12,fontFamily:GEO}}>{t.members.length} წევრი</div></div>
          <span style={{color:t.total!=null?C.white:C.mute2,fontWeight:800,fontSize:18,fontFamily:GEO}}>{t.total!=null?`${t.total}/25`:"—"}</span></div>))}</div>)}
    </div>
    {inspect && <InspectModal team={inspect} onClose={()=>setInspect(null)} onSave={saveScore}/>}
  </div>);
}

/* ---------------- student dashboard ---------------- */
function StudentDashboard({ me, announcements, onDeleteAnn, onLogout, onEdit }) {
  const [agenda,setAgenda]=useState(false); const [bell,setBell]=useState(false);
  const tot=me.scores?Object.values(me.scores).reduce((a,b)=>a+b,0):null;
  return (<div style={{minHeight:"100%",background:C.bg}}>
    <div className="sticky top-0 z-30" style={{background:C.bg2,borderBottom:`1px solid ${C.hair}`}}>
      <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between"><Wordmark size={16}/>
        <div className="flex items-center gap-3">
          <button onClick={()=>setBell(v=>!v)} className="relative"><Bell size={20} color={C.white}/>
            {announcements.length>0 && <span className="absolute -top-1 -right-1 rounded-full" style={{width:16,height:16,background:C.red,color:"#fff",fontSize:10,display:"flex",alignItems:"center",justifyContent:"center",fontWeight:700}}>{announcements.length}</span>}</button>
          <button onClick={onLogout} style={{color:C.mute}}><LogOut size={18}/></button></div></div>
      {bell && (<div className="max-w-xl mx-auto px-4 pb-3"><div className="rounded-xl overflow-hidden" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        {announcements.length===0?<div className="p-4" style={{color:C.mute,fontFamily:GEO,fontSize:14}}>გამოცხადებები ჯერ არ არის</div>
          :announcements.map((a)=>(<div key={a.id} className="flex items-start gap-2 p-3" style={{borderBottom:`1px solid ${C.hair}`}}>
            <Megaphone size={16} color={C.redSoft} style={{marginTop:2}}/>
            <div className="flex-1"><div style={{color:C.white,fontFamily:GEO,fontSize:14}}>{a.text}</div><div style={{color:C.mute2,fontSize:11,fontFamily:GEO}}>{a.time}</div></div>
            <button onClick={()=>onDeleteAnn(a.id)} style={{color:C.mute}} title="წაშლა"><Trash2 size={15}/></button></div>))}
      </div></div>)}
    </div>
    <div className="max-w-xl mx-auto px-4 py-5">
      <div className="rounded-2xl p-5 mb-4" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        <div className="flex items-center gap-4"><Avatar color={me.color} name={me.team} src={me.pic} emoji={me.emoji} size={64}/>
          <div className="flex-1"><div style={{color:C.white,fontWeight:800,fontSize:20,fontFamily:GEO}}>{me.team}</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{me.members.length} წევრი</div></div>
          {tot!=null && <div className="text-center"><div style={{color:C.redSoft,fontWeight:800,fontSize:24}}>{tot}<span style={{color:C.mute2,fontSize:14}}>/25</span></div><div style={{color:C.mute,fontSize:11,fontFamily:GEO}}>შეფასდა</div></div>}</div>
        <div className="flex flex-wrap gap-1.5 mt-4">{me.members.map((m,i)=>(<span key={i} style={{background:C.surface2,color:"#E7E7EC",fontSize:12,padding:"4px 10px",borderRadius:20,fontFamily:GEO}}>{m}</span>))}</div>
        <Btn variant="ghost" className="w-full mt-4" onClick={onEdit}><span className="flex items-center justify-center gap-2"><Pencil size={15}/> ნამუშევრის რედაქტირება</span></Btn>
      </div>
      <div className="rounded-2xl overflow-hidden mb-4" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        <div style={{height:230,background:"#0e0e14"}}><ModelViewer file={me.file}/></div>
        <div className="p-4"><div className="flex items-center gap-2 mb-1" style={{color:C.white,fontFamily:GEO}}><Check size={16} color={C.redSoft}/> <span style={{fontWeight:600}}>ატვირთულია</span></div>
          <div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>{me.model} · {me.size}</div>
          {me.bio && <div className="mt-2" style={{color:"#D5D5DD",fontSize:14,fontFamily:GEO}}>{me.bio}</div>}</div></div>
      <button onClick={()=>setAgenda(true)} className="w-full rounded-2xl p-4 flex items-center gap-3" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
        <div className="rounded-xl p-2.5" style={{background:C.redDim}}><FileText size={20} color={C.redSoft}/></div>
        <div className="text-left flex-1"><div style={{color:C.white,fontWeight:600,fontFamily:GEO}}>ჰაკათონის აგენდა</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>3 დღის სრული განრიგი</div></div>
        <ChevronLeft size={18} color={C.mute} style={{transform:"rotate(180deg)"}}/></button>
    </div>
    {agenda && <AgendaModal onClose={()=>setAgenda(false)}/>}
  </div>);
}

/* ---------------- landing ---------------- */
function Landing({ onPick }) {
  return (<div className="min-h-full flex flex-col items-center justify-center px-4 relative overflow-hidden" style={{background:C.bg}}>
    <div style={{position:"absolute",inset:0,display:"flex",flexDirection:"column",alignItems:"center",justifyContent:"center",pointerEvents:"none"}}>
      <div style={{fontWeight:900,fontSize:"20vw",color:"#131319",lineHeight:0.82}}>SKILL</div>
      <div style={{fontWeight:900,fontSize:"20vw",color:C.redDim,lineHeight:0.82}}>WILL</div></div>
    <div className="relative z-10 w-full max-w-md text-center">
      <div className="inline-block mb-3" style={{color:C.redSoft,fontWeight:700,fontFamily:GEO,fontSize:14}}>3D მოდელირების ჰაკათონი</div>
      <div className="mb-2"><Wordmark size={40}/></div>
      <div style={{color:C.mute,fontFamily:GEO,marginBottom:32}}>ააგე კამპუსი Blender-ში</div>
      <div className="grid gap-3">
        <button onClick={()=>onPick("student")} className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
          <div className="rounded-xl p-3" style={{background:C.redDim}}><Users size={24} color={C.redSoft}/></div>
          <div><div style={{color:C.white,fontWeight:700,fontSize:17,fontFamily:GEO}}>სტუდენტი</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>შესვლა ან რეგისტრაცია</div></div></button>
        <button onClick={()=>onPick("admin")} className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
          <div className="rounded-xl p-3" style={{background:C.redDim}}><Award size={24} color={C.redSoft}/></div>
          <div><div style={{color:C.white,fontWeight:700,fontSize:17,fontFamily:GEO}}>ადმინი / ჟიური</div><div style={{color:C.mute,fontSize:13,fontFamily:GEO}}>დათვალიერება და შეფასება</div></div></button>
      </div></div></div>);
}

function Toast({ text }) {
  return (<div className="fixed z-[60] left-1/2 -translate-x-1/2 top-4 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl" style={{background:C.red,color:"#fff",fontFamily:GEO,animation:"slideDown .3s ease"}}><Megaphone size={18}/> <span style={{fontWeight:600}}>{text}</span></div>);
}

/* ================================================================ ROOT */
export default function App() {
  const [view,setView]=useState("landing"); // landing|student-login|student-reg|student|student-edit|admin-login|admin
  const [teams,setTeams]=useState(seed);
  const [accounts,setAccounts]=useState([]);
  const [me,setMe]=useState(null);
  const [announcements,setAnnouncements]=useState([]);
  const [toast,setToast]=useState(null);

  useEffect(()=>{ if(me){ const u=teams.find(t=>t.id===me.id); if(u&&u!==me) setMe(u); } },[teams]);

  const announce=(text)=>{ const a={id:Date.now(),text,time:new Date().toLocaleTimeString("ka-GE",{hour:"2-digit",minute:"2-digit"})}; setAnnouncements(x=>[a,...x]); setToast(text); setTimeout(()=>setToast(null),3200); };
  const deleteAnn=(id)=>setAnnouncements(x=>x.filter(a=>a.id!==id));

  const register=(base,cred)=>{ const id=Date.now(); const team={...base,id,scores:null}; setTeams(x=>[team,...x]); setAccounts(x=>[...x,{...cred,teamId:id}]); setMe(team); setView("student"); };
  const login=(u,p)=>{ const acc=accounts.find(a=>a.username===u&&a.password===p); if(!acc) return false; const t=teams.find(x=>x.id===acc.teamId); if(!t) return false; setMe(t); setView("student"); return true; };
  const saveEdit=(base)=>{ setTeams(x=>x.map(t=>t.id===me.id?{...t,...base}:t)); setView("student"); };

  return (<div style={{height:"100vh",overflow:"auto",fontFamily:GEO}}>
    <style>{`@keyframes slideDown{from{transform:translate(-50%,-20px);opacity:0}to{transform:translate(-50%,0);opacity:1}}
      *{scrollbar-width:thin;scrollbar-color:${C.hair} transparent}::-webkit-scrollbar{width:8px}::-webkit-scrollbar-thumb{background:${C.hair};border-radius:8px}`}</style>

    {view==="landing" && <Landing onPick={(r)=>setView(r==="student"?"student-login":"admin-login")}/>}
    {view==="student-login" && <StudentLogin onLogin={login} onRegister={()=>setView("student-reg")} onBack={()=>setView("landing")}/>}
    {view==="student-reg" && <TeamForm mode="create" onSubmit={register} onBack={()=>setView("student-login")} takenUsernames={accounts.map(a=>a.username)}/>}
    {view==="student-edit" && me && <TeamForm mode="edit" initial={me} onSubmit={saveEdit} onBack={()=>setView("student")}/>}
    {view==="student" && me && <StudentDashboard me={me} announcements={announcements} onDeleteAnn={deleteAnn} onLogout={()=>{setMe(null);setView("landing");}} onEdit={()=>setView("student-edit")}/>}
    {view==="admin-login" && <AdminLogin onAuth={()=>setView("admin")} onBack={()=>setView("landing")}/>}
    {view==="admin" && <AdminPanel teams={teams} setTeams={setTeams} onAnnounce={announce} onLogout={()=>setView("landing")}/>}

    {toast && <Toast text={toast}/>}

    <div className="fixed bottom-4 right-4 z-[70] flex items-center gap-1 px-2 py-1.5 rounded-full" style={{background:C.surface,border:`1px solid ${C.hair}`}}>
      <span style={{color:C.mute2,fontSize:11,fontFamily:GEO,padding:"0 6px"}}>დემო</span>
      {[["landing","მთავარი"],["student-login","სტუდენტი"],["admin-login","ადმინი"]].map(([v,l])=>(
        <button key={v} onClick={()=>setView(v)} className="px-2.5 py-1 rounded-full" style={{background:view.startsWith(v.split("-")[0])?C.red:"transparent",color:"#fff",fontSize:11,fontFamily:GEO}}>{l}</button>))}</div>
  </div>);
}
