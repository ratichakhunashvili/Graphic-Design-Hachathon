import React, { useState, useRef, useEffect } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import {
  Star,
  Upload,
  Bell,
  Users,
  X,
  LogOut,
  Camera,
  FileText,
  Megaphone,
  Plus,
  Trash2,
  Check,
  Eye,
  Award,
  Box,
  Grid3x3,
  RotateCcw,
  ChevronLeft,
  Send,
  Clock,
  Coffee,
  AlertTriangle,
  Pencil,
  Loader2,
  Download,
} from "lucide-react";
import {
  auth,
  db,
  storage,
  EMAIL_DOMAIN,
  ADMIN_EMAIL,
  ADMIN_USER,
} from "./firebase.js";
import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
} from "firebase/auth";
import {
  collection,
  doc,
  setDoc,
  updateDoc,
  deleteDoc,
  onSnapshot,
  query,
  orderBy,
  addDoc,
  serverTimestamp,
  arrayUnion,
} from "firebase/firestore";
import { playGoofy, unlockAudio } from "./sound.js";
import { ref, uploadBytes, getDownloadURL } from "firebase/storage";

const C = {
  bg: "#0B0B0E",
  bg2: "#101015",
  surface: "#16161C",
  surface2: "#1C1C24",
  hair: "#2A2A34",
  red: "#E4002B",
  redSoft: "#FF2E43",
  redDim: "#2C0E15",
  white: "#FFFFFF",
  mute: "#9A9AA6",
  mute2: "#6E6E7A",
};
const GEO = "'Noto Sans Georgian',system-ui,'Segoe UI',sans-serif";
const CRITERIA = [
  "მასშტაბი და პროპორცია",
  "ობიექტების განლაგება",
  "არქიტექტურული სიზუსტე",
  "მასალები და ტექსტურა",
  "კამპუსის სიზუსტე",
];
const GOODIES = [
  { e: "🐱", c: "#E4002B" },
  { e: "🤖", c: "#5B6CFF" },
  { e: "👾", c: "#18A957" },
  { e: "🦖", c: "#F0A020" },
  { e: "🐧", c: "#00B3B3" },
  { e: "🚀", c: "#8E4AE0" },
  { e: "🍕", c: "#E4002B" },
  { e: "👽", c: "#18A957" },
  { e: "🦊", c: "#F0A020" },
  { e: "💀", c: "#6E6E7A" },
  { e: "🎮", c: "#5B6CFF" },
  { e: "🔥", c: "#E4002B" },
  { e: "🐸", c: "#18A957" },
  { e: "⚡", c: "#F0A020" },
  { e: "🧠", c: "#8E4AE0" },
  { e: "🎨", c: "#00B3B3" },
];

/* ---- Firebase Storage uploads ---- */
const FN = "/.netlify/functions";
const MAX_MB = 6;
const fileUrl = (id, name, dl) => {
  if (!id) return null;
  if (/^https?:\/\//i.test(id)) return id;
  if (id.startsWith("gs://")) return id;
  return `${FN}/file?id=${encodeURIComponent(id)}${name ? `&name=${encodeURIComponent(name)}` : ""}${dl ? "&download=1" : ""}`;
};
async function uploadToDrive(team, file) {
  const safeName = `${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, "_")}`;
  const storageRef = ref(
    storage,
    `projects/${encodeURIComponent(team || "unknown")}/${safeName}`,
  );
  await uploadBytes(storageRef, file);
  return getDownloadURL(storageRef);
}
function downloadDrive(id, name) {
  const a = document.createElement("a");
  a.href = fileUrl(id, name, true);
  a.download = name || "model.glb";
  document.body.appendChild(a);
  a.click();
  a.remove();
}
async function deleteDrive(id) {
  if (!id || /^https?:\/\//i.test(id) || id.startsWith("gs://")) return;
  try {
    await fetch(fileUrl(id), { method: "DELETE" });
  } catch (e) {}
}

/* ===================== 3D VIEWER (File or remote URL) ===================== */
function ModelViewer({ src, wireframe, resetSignal }) {
  const mountRef = useRef(null);
  const api = useRef({});
  const [loading, setLoading] = useState(!!src);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    const mount = mountRef.current;
    let width = mount.clientWidth || 800,
      height = mount.clientHeight || 480;
    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#0e0e14");
    const camera = new THREE.PerspectiveCamera(50, width / height, 0.1, 8000);
    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    mount.appendChild(renderer.domElement);
    scene.add(new THREE.AmbientLight(0xffffff, 0.6));
    const dir = new THREE.DirectionalLight(0xffffff, 0.95);
    dir.position.set(12, 20, 8);
    scene.add(dir);
    const rim = new THREE.DirectionalLight(0xe4002b, 0.35);
    rim.position.set(-12, 6, -10);
    scene.add(rim);
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(200, 200),
      new THREE.MeshStandardMaterial({ color: 0x14141b, roughness: 1 }),
    );
    ground.rotation.x = -Math.PI / 2;
    scene.add(ground);
    const grid = new THREE.GridHelper(200, 100, 0x2a2a34, 0x191921);
    scene.add(grid);
    let meshes = [],
      wireOn = wireframe;
    const applyWire = () =>
      meshes.forEach((m) => {
        const mm = Array.isArray(m.material) ? m.material : [m.material];
        mm.forEach((x) => x && (x.wireframe = wireOn));
      });
    let radius = 30,
      azimuth = 0.7,
      polar = 1.02,
      auto = true,
      minR = 12,
      maxR = 60;
    const target = new THREE.Vector3(0, 2, 0);
    const updateCam = () => {
      const sp = Math.sin(polar);
      camera.position.set(
        target.x + radius * sp * Math.sin(azimuth),
        target.y + radius * Math.cos(polar),
        target.z + radius * sp * Math.cos(azimuth),
      );
      camera.lookAt(target);
    };
    const frameObj = (obj) => {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      const center = box.getCenter(new THREE.Vector3());
      const maxd = Math.max(size.x, size.y, size.z) || 10;
      target.copy(center);
      radius = maxd * 1.9 + 2;
      minR = maxd * 0.3;
      maxR = maxd * 5 + 10;
      ground.position.y = box.min.y;
      grid.position.y = box.min.y + 0.02;
      const gs = Math.max(1, (maxd * 2.2) / 200);
      grid.scale.set(gs, gs, gs);
      updateCam();
    };
    const buildProcedural = () => {
      const g = new THREE.Group();
      const addBox = (w, h, d, x, z, col) => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshStandardMaterial({ color: col, roughness: 0.85 }),
        );
        m.position.set(x, h / 2, z);
        g.add(m);
        meshes.push(m);
      };
      addBox(9, 5, 6, -6, -3, 0x3a3a46);
      addBox(5, 9, 5, 5, -6, 0x474753);
      addBox(12, 3, 5, 2, 6, 0x33333d);
      addBox(4, 4, 4, -9, 6, 0x40404b);
      addBox(3, 7, 3, 11, 1, 0x4c4c58);
      const acc = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.5, 6.2),
        new THREE.MeshStandardMaterial({ color: 0xe4002b }),
      );
      acc.position.set(-6, 0.25, -3);
      g.add(acc);
      meshes.push(acc);
      const tree = (x, z) => {
        const t = new THREE.Mesh(
          new THREE.CylinderGeometry(0.2, 0.28, 1.3, 8),
          new THREE.MeshStandardMaterial({ color: 0x5a4632 }),
        );
        t.position.set(x, 0.65, z);
        g.add(t);
        meshes.push(t);
        const l = new THREE.Mesh(
          new THREE.ConeGeometry(1.1, 2.2, 10),
          new THREE.MeshStandardMaterial({ color: 0x2f6f3f }),
        );
        l.position.set(x, 2.1, z);
        g.add(l);
        meshes.push(l);
      };
      tree(-2, 11);
      tree(9, 10);
      tree(-13, 0);
      tree(14, -4);
      scene.add(g);
      frameObj(g);
      applyWire();
    };
    const isFile = src && typeof src !== "string";
    let objUrl = isFile
      ? URL.createObjectURL(src)
      : typeof src === "string"
        ? src
        : null;
    const nm = isFile ? src.name.toLowerCase() : "";
    const canLoad =
      objUrl && (isFile ? nm.endsWith(".glb") || nm.endsWith(".gltf") : true);
    if (canLoad) {
      try {
        const loader = new GLTFLoader();
        loader.setCrossOrigin("anonymous");
        loader.load(
          objUrl,
          (gltf) => {
            scene.add(gltf.scene);
            gltf.scene.traverse((o) => {
              if (o.isMesh) meshes.push(o);
            });
            frameObj(gltf.scene);
            applyWire();
            setLoading(false);
            if (isFile && objUrl) URL.revokeObjectURL(objUrl);
          },
          undefined,
          () => {
            setFailed(true);
            setLoading(false);
            buildProcedural();
          },
        );
      } catch (e) {
        setFailed(true);
        setLoading(false);
        buildProcedural();
      }
    } else buildProcedural();
    let dragging = false,
      lx = 0,
      ly = 0;
    const dom = renderer.domElement;
    const down = (x, y) => {
      dragging = true;
      auto = false;
      lx = x;
      ly = y;
    };
    const mv = (x, y) => {
      if (!dragging) return;
      azimuth -= (x - lx) * 0.005;
      polar = Math.max(0.15, Math.min(1.5, polar - (y - ly) * 0.005));
      lx = x;
      ly = y;
      updateCam();
    };
    const up = () => (dragging = false);
    const onMD = (e) => down(e.clientX, e.clientY),
      onMM = (e) => mv(e.clientX, e.clientY);
    const onWheel = (e) => {
      e.preventDefault();
      radius = Math.max(
        minR,
        Math.min(maxR, radius + e.deltaY * 0.02 * (radius * 0.05 + 1)),
      );
      updateCam();
    };
    const onTS = (e) =>
      e.touches.length === 1 &&
      down(e.touches[0].clientX, e.touches[0].clientY);
    const onTM = (e) =>
      e.touches.length === 1 && mv(e.touches[0].clientX, e.touches[0].clientY);
    dom.addEventListener("mousedown", onMD);
    window.addEventListener("mousemove", onMM);
    window.addEventListener("mouseup", up);
    dom.addEventListener("wheel", onWheel, { passive: false });
    dom.addEventListener("touchstart", onTS, { passive: true });
    dom.addEventListener("touchmove", onTM, { passive: true });
    dom.addEventListener("touchend", up);
    let raf;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (auto) {
        azimuth += 0.0018;
        updateCam();
      }
      renderer.render(scene, camera);
    };
    loop();
    const onResize = () => {
      width = mount.clientWidth || width;
      height = mount.clientHeight || height;
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      renderer.setSize(width, height);
    };
    window.addEventListener("resize", onResize);
    setTimeout(onResize, 60);
    api.current = {
      setWire: (on) => {
        wireOn = on;
        applyWire();
      },
      reset: () => {
        auto = true;
        const box = new THREE.Box3();
        meshes.forEach((m) => box.expandByObject(m));
        if (!box.isEmpty()) {
          const s = box.getSize(new THREE.Vector3()),
            c2 = box.getCenter(new THREE.Vector3());
          const md = Math.max(s.x, s.y, s.z) || 10;
          target.copy(c2);
          radius = md * 1.9 + 2;
        }
        updateCam();
      },
    };
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener("mousemove", onMM);
      window.removeEventListener("mouseup", up);
      window.removeEventListener("resize", onResize);
      dom.removeEventListener("wheel", onWheel);
      if (isFile && objUrl) URL.revokeObjectURL(objUrl);
      renderer.dispose();
      if (dom.parentNode) dom.parentNode.removeChild(dom);
    };
  }, [src]);
  useEffect(() => {
    api.current.setWire && api.current.setWire(wireframe);
  }, [wireframe]);
  useEffect(() => {
    if (resetSignal) api.current.reset && api.current.reset();
  }, [resetSignal]);
  return (
    <div className="relative w-full h-full">
      <div
        ref={mountRef}
        className="w-full h-full"
        style={{ cursor: "grab" }}
      />
      {loading && (
        <div
          className="absolute inset-0 flex items-center justify-center"
          style={{ background: "rgba(14,14,20,.6)" }}
        >
          <div
            className="flex items-center gap-2"
            style={{ color: C.mute, fontFamily: GEO }}
          >
            <Loader2 size={18} className="animate-spin" /> მოდელი იტვირთება…
          </div>
        </div>
      )}
      {failed && (
        <div
          className="absolute bottom-3 left-1/2 -translate-x-1/2 px-3 py-1.5 rounded-lg"
          style={{
            background: C.redDim,
            color: C.redSoft,
            fontSize: 12,
            fontFamily: GEO,
          }}
        >
          წინასწარი ხედი ვერ ჩაიტვირთა — ჩამოტვირთე დასათვალიერებლად
        </div>
      )}
    </div>
  );
}

/* ===================== primitives ===================== */
function Wordmark({ size = 18 }) {
  return (
    <span style={{ fontWeight: 800, fontSize: size }}>
      <span style={{ color: C.white }}>SKILL</span>
      <span style={{ color: C.red }}>WILL</span>
    </span>
  );
}
function Avatar({ color = "#E4002B", name = "?", src, emoji, size = 44 }) {
  if (src)
    return (
      <img
        src={src}
        alt=""
        style={{
          width: size,
          height: size,
          borderRadius: size,
          objectFit: "cover",
        }}
      />
    );
  return (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: size,
        background: color,
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        color: "#fff",
        fontWeight: 700,
        fontSize: emoji ? size * 0.5 : size * 0.42,
      }}
    >
      {emoji || (name || "?").trim().slice(0, 1).toUpperCase()}
    </div>
  );
}
function Stars({ value, onChange, size = 26 }) {
  const [h, setH] = useState(0);
  return (
    <div className="flex gap-1">
      {[1, 2, 3, 4, 5].map((n) => {
        const on = (h || value) >= n;
        return (
          <button
            key={n}
            onClick={() => onChange(n)}
            onMouseEnter={() => setH(n)}
            onMouseLeave={() => setH(0)}
            style={{ lineHeight: 0 }}
          >
            <Star
              size={size}
              strokeWidth={1.5}
              color={on ? C.redSoft : C.hair}
              fill={on ? C.red : "transparent"}
              style={{
                transition: "transform .08s",
                transform: h === n ? "scale(1.15)" : "none",
              }}
            />
          </button>
        );
      })}
    </div>
  );
}
function Btn({
  children,
  onClick,
  variant = "solid",
  className = "",
  style = {},
  ...p
}) {
  const s =
    variant === "solid"
      ? { background: C.red, color: "#fff" }
      : variant === "ghost"
        ? {
            background: "transparent",
            color: C.white,
            border: `1px solid ${C.hair}`,
          }
        : { background: C.surface2, color: C.white };
  return (
    <button
      onClick={onClick}
      className={`px-4 py-2 rounded-xl font-semibold transition ${className}`}
      style={{ ...s, fontFamily: GEO, ...style }}
      {...p}
    >
      {children}
    </button>
  );
}
function Field({ label, value, onChange, type = "text", placeholder }) {
  return (
    <div className="mb-3">
      <div
        style={{
          color: C.mute,
          fontSize: 12,
          fontFamily: GEO,
          marginBottom: 6,
        }}
      >
        {label}
      </div>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full px-3 py-2.5 rounded-xl outline-none"
        style={{
          background: C.bg,
          color: C.white,
          border: `1px solid ${C.hair}`,
          fontFamily: GEO,
        }}
      />
    </div>
  );
}
function Overlay({ children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      style={{ background: "rgba(0,0,0,.72)", backdropFilter: "blur(3px)" }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {children}
    </div>
  );
}
function Centered({ children, onBack }) {
  return (
    <div
      className="min-h-full flex flex-col items-center justify-center px-4 py-6"
      style={{ background: C.bg }}
    >
      {onBack && (
        <button
          onClick={onBack}
          className="self-start w-full max-w-lg mb-3 flex items-center gap-1.5"
          style={{ color: C.mute, fontFamily: GEO }}
        >
          <ChevronLeft size={18} /> უკან
        </button>
      )}
      {children}
    </div>
  );
}
function Splash() {
  return (
    <div
      className="min-h-full flex items-center justify-center"
      style={{ background: C.bg }}
    >
      <div
        className="flex items-center gap-2"
        style={{ color: C.mute, fontFamily: GEO }}
      >
        <Loader2 className="animate-spin" size={20} /> იტვირთება…
      </div>
    </div>
  );
}

/* ===================== agenda ===================== */
const AGENDA = [
  {
    day: "შაბათი",
    tag: "ბლოკაუტი და რეფერენსი",
    rows: [
      ["10:00", "გახსნა და წესების გაცნობა"],
      ["10:30", "რეფერენსების შეგროვება"],
      ["11:30", "ბლოკაუტი — მოცულობითი აგება"],
      ["13:00", "სადილი"],
      ["13:45", "მასტერკლასი: მოდიფიკატორები"],
      ["15:30", "სისწრაფის მინი-კონკურსი"],
      ["17:30", "ბლოკაუტების ჩვენება"],
      ["22:00", "ღამის სტუდიო"],
    ],
  },
  {
    day: "კვირა",
    tag: "დეტალები, მასალები, განათება",
    rows: [
      ["10:00", "დღის მიზნის დასახვა"],
      ["10:15", "დეტალიზაცია"],
      ["11:30", "მასტერკლასი: მასალები"],
      ["13:00", "სადილი"],
      ["14:00", "განათება და გარემო"],
      ["15:30", "„სხვაობების პოვნა“"],
      ["20:00", "რენდერის მომზადება"],
    ],
  },
  {
    day: "ორშაბათი",
    tag: "პრეზენტაცია და შეფასება",
    rows: [
      ["10:00", "ნამუშევრის ჩაბარება"],
      ["10:30", "პრეზენტაციები"],
      ["—", "ჟიურის თათბირი"],
      ["—", "დაჯილდოება"],
    ],
  },
];
function AgendaModal({ onClose }) {
  return (
    <Overlay onClose={onClose}>
      <div
        className="w-full max-w-2xl rounded-2xl overflow-hidden"
        style={{
          background: C.bg2,
          border: `1px solid ${C.hair}`,
          maxHeight: "88vh",
        }}
      >
        <div
          className="flex items-center justify-between px-6 py-4"
          style={{ borderBottom: `1px solid ${C.hair}` }}
        >
          <div className="flex items-center gap-2">
            <FileText size={18} color={C.redSoft} />
            <span style={{ color: C.white, fontWeight: 700, fontFamily: GEO }}>
              ჰაკათონის აგენდა
            </span>
          </div>
          <button onClick={onClose}>
            <X color={C.mute} />
          </button>
        </div>
        <div className="p-6 overflow-y-auto" style={{ maxHeight: "72vh" }}>
          {AGENDA.map((d, i) => (
            <div key={i} className="mb-6">
              <div className="flex items-baseline gap-3 mb-3">
                <span
                  style={{ color: C.red, fontWeight: 700, fontFamily: GEO }}
                >
                  {d.day}
                </span>
                <span style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
                  {d.tag}
                </span>
              </div>
              {d.rows.map((r, j) => (
                <div key={j} className="flex items-center gap-3 py-1.5">
                  <span
                    style={{
                      background: C.red,
                      color: "#fff",
                      fontSize: 12,
                      fontWeight: 700,
                      padding: "3px 8px",
                      borderRadius: 6,
                      minWidth: 52,
                      textAlign: "center",
                    }}
                  >
                    {r[0]}
                  </span>
                  <span
                    style={{ color: "#E7E7EC", fontFamily: GEO, fontSize: 14 }}
                  >
                    {r[1]}
                  </span>
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    </Overlay>
  );
}

/* ===================== avatar picker ===================== */
function AvatarPicker({ mode, emoji, color, preview, name, onGoody, onPhoto }) {
  const pick = (e) => {
    const f = e.target.files[0];
    if (!f) return;
    const r = new FileReader();
    r.onload = () => onPhoto(f, r.result);
    r.readAsDataURL(f);
  };
  const showImg = mode === "photo" && preview;
  return (
    <div className="mb-5">
      <div className="flex items-center gap-4 mb-3">
        <Avatar
          color={color}
          name={name || "?"}
          src={showImg ? preview : null}
          emoji={mode === "emoji" ? emoji : null}
          size={64}
        />
        <div className="flex-1">
          <div
            style={{
              color: C.white,
              fontFamily: GEO,
              fontWeight: 600,
              marginBottom: 6,
            }}
          >
            პროფილის სურათი
          </div>
          <label
            className="inline-flex items-center gap-2 px-3 py-2 rounded-xl cursor-pointer"
            style={{
              background: C.surface2,
              color: C.white,
              fontFamily: GEO,
              fontSize: 13,
            }}
          >
            <Camera size={15} /> ფაილიდან ატვირთვა
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={pick}
            />
          </label>
        </div>
      </div>
      <div
        style={{
          color: C.mute,
          fontSize: 12,
          fontFamily: GEO,
          marginBottom: 8,
        }}
      >
        …ან აირჩიე მხიარული ავატარი
      </div>
      <div className="grid grid-cols-8 gap-2">
        {GOODIES.map((g, i) => {
          const sel = mode === "emoji" && emoji === g.e;
          return (
            <button
              key={i}
              onClick={() => onGoody(g.e, g.c)}
              className="flex items-center justify-center rounded-xl"
              style={{
                aspectRatio: "1",
                background: g.c,
                fontSize: 20,
                outline: sel ? `2px solid ${C.white}` : "none",
                outlineOffset: 2,
                opacity: sel ? 1 : 0.9,
              }}
            >
              {g.e}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/* ===================== team form (create + edit) ===================== */
function TeamForm({ mode, initial, onSubmit, onBack, busy }) {
  const isEdit = mode === "edit";
  const rnd = GOODIES[Math.floor(Math.random() * GOODIES.length)];
  const [team, setTeam] = useState(initial?.team || "");
  const [members, setMembers] = useState(
    initial?.members?.length ? [...initial.members] : [""],
  );
  const [bio, setBio] = useState(initial?.bio || "");
  const [avatarMode, setAvatarMode] = useState(
    initial?.avatarFileId ? "photo" : "emoji",
  );
  const [emoji, setEmoji] = useState(initial?.emoji || rnd.e);
  const [color, setColor] = useState(initial?.color || rnd.c);
  const [picFile, setPicFile] = useState(null);
  const [picPreview, setPicPreview] = useState(
    initial?.avatarFileId ? fileUrl(initial.avatarFileId) : null,
  );
  const [modelFile, setModelFile] = useState(null);
  const [blendFile, setBlendFile] = useState(null);
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState("");
  const membersClean = members.filter((m) => m.trim());
  const valid =
    team.trim() &&
    membersClean.length &&
    (isEdit ? true : modelFile && username.trim() && password.trim());
  const pickModel = (f) => {
    if (!f) {
      setModelFile(null);
      return;
    }
    if (f.size > MAX_MB * 1048576) {
      setErr(
        `ფაილი ძალიან დიდია (${(f.size / 1048576).toFixed(1)}MB). მაქსიმუმი ${MAX_MB}MB — შეამცირე glTF ექსპორტში Draco კომპრესიითა და 2K ტექსტურებით.`,
      );
      return;
    }
    setErr("");
    setModelFile(f);
  };
  const pickBlend = (f) => {
    if (!f) {
      setBlendFile(null);
      return;
    }
    if (f.size > MAX_MB * 1048576) {
      setErr(
        `.blend ძალიან დიდია (${(f.size / 1048576).toFixed(1)}MB). ამ ვერსიაში მაქსიმუმი ${MAX_MB}MB.`,
      );
      return;
    }
    setErr("");
    setBlendFile(f);
  };
  const submit = () => {
    if (!valid) {
      setErr("შეავსე გუნდის სახელი, წევრები, პროექტის ფაილი და ანგარიში.");
      return;
    }
    onSubmit(
      {
        team: team.trim(),
        members: membersClean,
        bio: bio.trim(),
        avatarMode,
        emoji,
        color,
        picFile: avatarMode === "photo" ? picFile : null,
        keepAvatarFileId:
          avatarMode === "photo" && !picFile && initial?.avatarFileId
            ? initial.avatarFileId
            : null,
        modelFile,
        blendFile,
        username: username.trim(),
        password: password.trim(),
      },
      setErr,
    );
  };
  return (
    <Centered onBack={onBack}>
      <div
        className="w-full max-w-lg rounded-2xl p-6 my-6"
        style={{ background: C.surface, border: `1px solid ${C.hair}` }}
      >
        <div className="mb-4">
          <Wordmark />
        </div>
        <div
          style={{
            color: C.white,
            fontWeight: 700,
            fontSize: 20,
            fontFamily: GEO,
            marginBottom: 18,
          }}
        >
          {isEdit ? "ნამუშევრის რედაქტირება" : "გუნდის რეგისტრაცია"}
        </div>
        <AvatarPicker
          mode={avatarMode}
          emoji={emoji}
          color={color}
          preview={picPreview}
          name={team}
          onGoody={(e, c) => {
            setAvatarMode("emoji");
            setEmoji(e);
            setColor(c);
          }}
          onPhoto={(f, p) => {
            setAvatarMode("photo");
            setPicFile(f);
            setPicPreview(p);
          }}
        />
        <Field label="გუნდის სახელი" value={team} onChange={setTeam} />
        <div
          style={{
            color: C.mute,
            fontSize: 12,
            fontFamily: GEO,
            marginBottom: 6,
          }}
        >
          გუნდის წევრები
        </div>
        {members.map((m, i) => (
          <div key={i} className="flex gap-2 mb-2">
            <input
              value={m}
              onChange={(e) =>
                setMembers((a) =>
                  a.map((x, j) => (j === i ? e.target.value : x)),
                )
              }
              placeholder={`წევრი ${i + 1}`}
              className="flex-1 px-3 py-2.5 rounded-xl outline-none"
              style={{
                background: C.bg,
                color: C.white,
                border: `1px solid ${C.hair}`,
                fontFamily: GEO,
              }}
            />
            {members.length > 1 && (
              <button
                onClick={() => setMembers((a) => a.filter((_, j) => j !== i))}
                className="px-3 rounded-xl"
                style={{ background: C.surface2, color: C.mute }}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
        ))}
        <button
          onClick={() => setMembers((a) => [...a, ""])}
          className="flex items-center gap-1.5 mb-4"
          style={{ color: C.redSoft, fontSize: 13, fontFamily: GEO }}
        >
          <Plus size={15} /> წევრის დამატება
        </button>
        <div
          style={{
            color: C.mute,
            fontSize: 12,
            fontFamily: GEO,
            marginBottom: 6,
          }}
        >
          პროექტის ფაილი (.glb · მაქს. {MAX_MB}MB)
        </div>
        <label
          className="flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer mb-3"
          style={{
            background: C.bg,
            border: `1px dashed ${modelFile ? C.red : C.hair}`,
          }}
        >
          <Upload size={18} color={modelFile ? C.redSoft : C.mute} />
          <span
            style={{
              color: modelFile ? C.white : C.mute,
              fontSize: 14,
              fontFamily: GEO,
            }}
          >
            {modelFile
              ? modelFile.name
              : initial?.model
                ? `ახლანდელი: ${initial.model}`
                : "ატვირთე .glb ფაილი"}
          </span>
          <input
            type="file"
            accept=".glb,.gltf"
            className="hidden"
            onChange={(e) => pickModel(e.target.files[0] || null)}
          />
        </label>
        <div
          style={{
            color: C.mute,
            fontSize: 12,
            fontFamily: GEO,
            marginBottom: 6,
          }}
        >
          Blender-ის ფაილი (.blend) — არასავალდებულო
        </div>
        <label
          className="flex items-center gap-3 px-4 py-3 rounded-xl cursor-pointer mb-4"
          style={{
            background: C.bg,
            border: `1px dashed ${blendFile ? C.red : C.hair}`,
          }}
        >
          <Upload size={18} color={blendFile ? C.redSoft : C.mute} />
          <span
            style={{
              color: blendFile ? C.white : C.mute,
              fontSize: 14,
              fontFamily: GEO,
            }}
          >
            {blendFile
              ? blendFile.name
              : initial?.blend
                ? `ახლანდელი: ${initial.blend}`
                : "ატვირთე .blend (სურვილისამებრ)"}
          </span>
          <input
            type="file"
            accept=".blend"
            className="hidden"
            onChange={(e) => pickBlend(e.target.files[0] || null)}
          />
        </label>
        <div
          style={{
            color: C.mute,
            fontSize: 12,
            fontFamily: GEO,
            marginBottom: 6,
          }}
        >
          პროექტის აღწერა (არასავალდებულო)
        </div>
        <textarea
          value={bio}
          onChange={(e) => setBio(e.target.value)}
          rows={2}
          placeholder="მოკლედ პროექტის შესახებ…"
          className="w-full px-3 py-2.5 rounded-xl outline-none mb-4 resize-none"
          style={{
            background: C.bg,
            color: C.white,
            border: `1px solid ${C.hair}`,
            fontFamily: GEO,
          }}
        />
        {!isEdit && (
          <>
            <div
              style={{ height: 1, background: C.hair, margin: "6px 0 14px" }}
            />
            <div
              style={{
                color: C.white,
                fontWeight: 600,
                fontFamily: GEO,
                marginBottom: 10,
              }}
            >
              ანგარიში (ხელახლა შესვლისთვის)
            </div>
            <Field
              label="მომხმარებელი"
              value={username}
              onChange={setUsername}
              placeholder="მაგ: team_render"
            />
            <Field
              label="პაროლი"
              value={password}
              onChange={setPassword}
              type="password"
            />
          </>
        )}
        {err && (
          <div
            style={{
              color: C.redSoft,
              fontSize: 13,
              fontFamily: GEO,
              marginBottom: 10,
            }}
          >
            {err}
          </div>
        )}
        <Btn
          className="w-full"
          onClick={submit}
          disabled={busy || !valid}
          style={{ opacity: busy || !valid ? 0.5 : 1 }}
        >
          <span className="flex items-center justify-center gap-2">
            {busy ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <Check size={18} />
            )}{" "}
            {busy
              ? "იტვირთება…"
              : isEdit
                ? "ცვლილებების შენახვა"
                : "რეგისტრაცია და ატვირთვა"}
          </span>
        </Btn>
      </div>
    </Centered>
  );
}

/* ===================== logins ===================== */
function StudentLogin({ onLogin, onRegister, onBack }) {
  const [u, setU] = useState(""),
    [p, setP] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    setErr("");
    const e = await onLogin(u, p);
    setBusy(false);
    if (e) setErr(e);
  };
  return (
    <Centered onBack={onBack}>
      <div
        className="w-full max-w-sm rounded-2xl p-6"
        style={{ background: C.surface, border: `1px solid ${C.hair}` }}
      >
        <div className="mb-5">
          <Wordmark />
        </div>
        <div
          style={{
            color: C.white,
            fontWeight: 700,
            fontSize: 20,
            fontFamily: GEO,
            marginBottom: 4,
          }}
        >
          სტუდენტის შესვლა
        </div>
        <div
          style={{
            color: C.mute,
            fontSize: 13,
            fontFamily: GEO,
            marginBottom: 18,
          }}
        >
          დაბრუნდი შენს გუნდში
        </div>
        <Field label="მომხმარებელი" value={u} onChange={setU} />
        <Field label="პაროლი" value={p} onChange={setP} type="password" />
        {err && (
          <div
            style={{
              color: C.redSoft,
              fontSize: 13,
              fontFamily: GEO,
              marginBottom: 10,
            }}
          >
            {err}
          </div>
        )}
        <Btn
          className="w-full mt-1"
          onClick={go}
          disabled={busy}
          style={{ opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "…" : "შესვლა"}
        </Btn>
        <button
          onClick={onRegister}
          className="w-full mt-3"
          style={{ color: C.mute, fontFamily: GEO, fontSize: 13 }}
        >
          ახალი გუნდი? <span style={{ color: C.redSoft }}>რეგისტრაცია</span>
        </button>
      </div>
    </Centered>
  );
}
function AdminLogin({ onLogin, onBack }) {
  const [u, setU] = useState(""),
    [p, setP] = useState(""),
    [err, setErr] = useState(""),
    [busy, setBusy] = useState(false);
  const go = async () => {
    setBusy(true);
    setErr("");
    const e = await onLogin(u, p);
    setBusy(false);
    if (e) setErr(e);
  };
  return (
    <Centered onBack={onBack}>
      <div
        className="w-full max-w-sm rounded-2xl p-6"
        style={{ background: C.surface, border: `1px solid ${C.hair}` }}
      >
        <div className="mb-5">
          <Wordmark />
        </div>
        <div
          style={{
            color: C.white,
            fontWeight: 700,
            fontSize: 20,
            fontFamily: GEO,
            marginBottom: 4,
          }}
        >
          ადმინ შესვლა
        </div>
        <div
          style={{
            color: C.mute,
            fontSize: 13,
            fontFamily: GEO,
            marginBottom: 18,
          }}
        >
          ჟიურის პანელზე წვდომა
        </div>
        <Field label="მომხმარებელი" value={u} onChange={setU} />
        <Field label="პაროლი" value={p} onChange={setP} type="password" />
        {err && (
          <div
            style={{
              color: C.redSoft,
              fontSize: 13,
              fontFamily: GEO,
              marginBottom: 10,
            }}
          >
            {err}
          </div>
        )}
        <Btn
          className="w-full mt-1"
          onClick={go}
          disabled={busy}
          style={{ opacity: busy ? 0.6 : 1 }}
        >
          {busy ? "…" : "შესვლა"}
        </Btn>
      </div>
    </Centered>
  );
}

/* ===================== inspect modal ===================== */
function InspectModal({ team, onClose, onSave }) {
  const [wire, setWire] = useState(false);
  const [reset, setReset] = useState(0);
  const [scores, setScores] = useState(team.scores || {});
  const total = Object.values(scores).reduce((a, b) => a + b, 0);
  return (
    <div
      className="fixed inset-0 z-50 flex flex-col"
      style={{ background: C.bg }}
    >
      <div
        className="flex items-center justify-between px-5 py-3"
        style={{ borderBottom: `1px solid ${C.hair}`, background: C.bg2 }}
      >
        <button
          onClick={onClose}
          className="flex items-center gap-2"
          style={{ color: C.mute, fontFamily: GEO }}
        >
          <ChevronLeft size={18} /> უკან
        </button>
        <div className="flex items-center gap-2">
          <Avatar
            color={team.color}
            name={team.team}
            src={fileUrl(team.avatarFileId)}
            emoji={team.emoji}
            size={28}
          />
          <span style={{ color: C.white, fontWeight: 700, fontFamily: GEO }}>
            {team.team}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => downloadDrive(team.modelFileId, team.model)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
            style={{
              background: C.surface2,
              color: C.white,
              fontFamily: GEO,
              fontSize: 13,
            }}
          >
            <Download size={15} /> .glb
          </button>
          {team.blendFileId && (
            <button
              onClick={() => downloadDrive(team.blendFileId, team.blend)}
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg"
              style={{
                background: C.surface2,
                color: C.white,
                fontFamily: GEO,
                fontSize: 13,
              }}
            >
              <Download size={15} /> .blend
            </button>
          )}
        </div>
      </div>
      <div className="flex-1 flex flex-col lg:flex-row min-h-0">
        <div
          className="relative flex-1 min-h-0"
          style={{ background: "#0e0e14", minHeight: 280 }}
        >
          <ModelViewer
            src={fileUrl(team.modelFileId)}
            wireframe={wire}
            resetSignal={reset}
          />
          <div className="absolute top-4 left-4 flex gap-2">
            <IconChip
              active={wire}
              onClick={() => setWire((w) => !w)}
              icon={<Grid3x3 size={16} />}
              label="ბადე"
            />
            <IconChip
              onClick={() => setReset((r) => r + 1)}
              icon={<RotateCcw size={16} />}
              label="ხედის დაბრუნება"
            />
          </div>
          <div
            className="absolute bottom-4 left-4 px-3 py-2 rounded-lg"
            style={{
              background: "rgba(11,11,14,.7)",
              color: C.mute,
              fontSize: 12,
              fontFamily: GEO,
            }}
          >
            ჩავლება — ბრუნვა · სქროლი — მასშტაბი
          </div>
        </div>
        <div
          className="w-full lg:w-96 flex flex-col"
          style={{ background: C.bg2, borderLeft: `1px solid ${C.hair}` }}
        >
          <div className="px-5 py-4 overflow-y-auto flex-1">
            <div
              style={{
                color: C.mute,
                fontSize: 13,
                fontFamily: GEO,
                marginBottom: 4,
              }}
            >
              გუნდის წევრები
            </div>
            <div className="flex flex-wrap gap-1.5 mb-4">
              {team.members.map((m, i) => (
                <span
                  key={i}
                  style={{
                    background: C.surface,
                    color: "#E7E7EC",
                    fontSize: 12,
                    padding: "3px 9px",
                    borderRadius: 20,
                    fontFamily: GEO,
                  }}
                >
                  {m}
                </span>
              ))}
            </div>
            {team.bio && (
              <div
                className="mb-5"
                style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}
              >
                {team.bio}
              </div>
            )}
            <div
              style={{
                color: C.redSoft,
                fontWeight: 700,
                fontFamily: GEO,
                marginBottom: 10,
              }}
            >
              შეფასება
            </div>
            {CRITERIA.map((c, i) => (
              <div key={i} className="mb-4">
                <div className="flex items-center justify-between mb-1.5">
                  <span
                    style={{ color: C.white, fontSize: 14, fontFamily: GEO }}
                  >
                    {i + 1}. {c}
                  </span>
                  <span
                    style={{
                      color: C.mute,
                      fontSize: 13,
                      minWidth: 34,
                      textAlign: "right",
                    }}
                  >
                    {scores[i] || 0}/5
                  </span>
                </div>
                <Stars
                  value={scores[i] || 0}
                  onChange={(v) => setScores((s) => ({ ...s, [i]: v }))}
                />
              </div>
            ))}
          </div>
          <div
            className="px-5 py-4"
            style={{ borderTop: `1px solid ${C.hair}` }}
          >
            <div className="flex items-center justify-between mb-3">
              <span style={{ color: C.mute, fontFamily: GEO }}>
                ჯამური ქულა
              </span>
              <span style={{ color: C.white, fontWeight: 800, fontSize: 22 }}>
                {total}
                <span style={{ color: C.mute2, fontSize: 15 }}>/25</span>
              </span>
            </div>
            <Btn
              className="w-full"
              onClick={() => onSave(team.id, scores)}
              disabled={Object.keys(scores).length < 5}
              style={{ opacity: Object.keys(scores).length < 5 ? 0.5 : 1 }}
            >
              <span className="flex items-center justify-center gap-2">
                <Check size={18} /> ქულების შენახვა
              </span>
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}
function IconChip({ icon, label, active, onClick }) {
  return (
    <button
      onClick={onClick}
      className="flex items-center gap-1.5 px-3 py-2 rounded-lg font-semibold"
      style={{
        background: active ? C.red : "rgba(22,22,28,.85)",
        color: active ? "#fff" : C.white,
        border: `1px solid ${active ? C.red : C.hair}`,
        fontSize: 13,
        fontFamily: GEO,
      }}
    >
      {icon} {label}
    </button>
  );
}

/* ===================== admin panel ===================== */
function AdminPanel({ teams, onAnnounce, onGrade, onDelete, onLogout }) {
  const [tab, setTab] = useState("feed");
  const [inspect, setInspect] = useState(null);
  const [composer, setComposer] = useState(false);
  const [custom, setCustom] = useState("");
  const [confirmDel, setConfirmDel] = useState(null);
  const presets = [
    { icon: <Coffee size={16} />, text: "სადილის დროა 🍽️" },
    { icon: <Clock size={16} />, text: "დარჩა 30 წუთი ⏰" },
    { icon: <AlertTriangle size={16} />, text: "ჩაბარება მალე იხურება 📢" },
  ];
  const ranked = [...teams]
    .map((t) => ({
      ...t,
      total: t.scores
        ? Object.values(t.scores).reduce((a, b) => a + b, 0)
        : null,
    }))
    .sort((a, b) => (b.total ?? -1) - (a.total ?? -1));
  return (
    <div style={{ minHeight: "100%", background: C.bg }}>
      <div
        className="sticky top-0 z-30"
        style={{ background: C.bg2, borderBottom: `1px solid ${C.hair}` }}
      >
        <div className="max-w-3xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Wordmark size={16} />
            <span style={{ color: C.mute2 }}>·</span>
            <span style={{ color: C.mute, fontFamily: GEO, fontSize: 14 }}>
              ადმინ პანელი
            </span>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setComposer((v) => !v)}
              className="px-3 py-2 rounded-xl font-semibold flex items-center gap-2"
              style={{
                background: C.red,
                color: "#fff",
                fontFamily: GEO,
                fontSize: 14,
              }}
            >
              <Megaphone size={16} /> გამოცხადება
            </button>
            <button onClick={onLogout} style={{ color: C.mute }}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
        <div className="max-w-3xl mx-auto px-4 flex gap-6">
          {[
            ["feed", "ნამუშევრები"],
            ["board", "შედეგები"],
          ].map(([k, l]) => (
            <button
              key={k}
              onClick={() => setTab(k)}
              className="pb-3 -mb-px font-semibold"
              style={{
                color: tab === k ? C.white : C.mute,
                borderBottom: `2px solid ${tab === k ? C.red : "transparent"}`,
                fontFamily: GEO,
                fontSize: 14,
              }}
            >
              {l}
            </button>
          ))}
        </div>
      </div>
      {composer && (
        <div className="max-w-3xl mx-auto px-4 pt-4">
          <div
            className="rounded-2xl p-4"
            style={{ background: C.surface, border: `1px solid ${C.hair}` }}
          >
            <div
              style={{
                color: C.white,
                fontWeight: 700,
                fontFamily: GEO,
                marginBottom: 10,
              }}
            >
              გამოცხადება ყველა გუნდისთვის
            </div>
            <div className="flex flex-wrap gap-2 mb-3">
              {presets.map((p, i) => (
                <button
                  key={i}
                  onClick={() => {
                    onAnnounce(p.text);
                    setComposer(false);
                  }}
                  className="flex items-center gap-2 px-3 py-2 rounded-xl font-semibold"
                  style={{
                    background: C.surface2,
                    color: C.white,
                    border: `1px solid ${C.hair}`,
                    fontFamily: GEO,
                    fontSize: 13,
                  }}
                >
                  {p.icon} {p.text}
                </button>
              ))}
            </div>
            <div className="flex gap-2">
              <input
                value={custom}
                onChange={(e) => setCustom(e.target.value)}
                placeholder="საკუთარი გამოცხადება…"
                className="flex-1 px-3 py-2 rounded-xl outline-none"
                style={{
                  background: C.bg,
                  color: C.white,
                  border: `1px solid ${C.hair}`,
                  fontFamily: GEO,
                }}
              />
              <Btn
                onClick={() => {
                  if (custom.trim()) {
                    onAnnounce(custom.trim());
                    setCustom("");
                    setComposer(false);
                  }
                }}
              >
                <Send size={16} />
              </Btn>
            </div>
          </div>
        </div>
      )}
      <div className="max-w-3xl mx-auto px-4 py-5">
        {tab === "feed" && teams.length === 0 && (
          <div
            className="text-center py-16"
            style={{ color: C.mute, fontFamily: GEO }}
          >
            ჯერ არცერთი ნამუშევარი არ არის ატვირთული
          </div>
        )}
        {tab === "feed" &&
          teams.map((t) => {
            const tot = t.scores
              ? Object.values(t.scores).reduce((a, b) => a + b, 0)
              : null;
            return (
              <div
                key={t.id}
                className="rounded-2xl mb-4 overflow-hidden"
                style={{ background: C.surface, border: `1px solid ${C.hair}` }}
              >
                <div className="flex items-center gap-3 p-4">
                  <Avatar
                    color={t.color}
                    name={t.team}
                    src={fileUrl(t.avatarFileId)}
                    emoji={t.emoji}
                  />
                  <div className="flex-1 min-w-0">
                    <div
                      style={{
                        color: C.white,
                        fontWeight: 700,
                        fontFamily: GEO,
                      }}
                    >
                      {t.team}
                    </div>
                    <div
                      className="truncate"
                      style={{ color: C.mute, fontSize: 12, fontFamily: GEO }}
                    >
                      {t.members.join(" · ")}
                    </div>
                  </div>
                  {tot != null ? (
                    <span
                      style={{
                        background: C.redDim,
                        color: C.redSoft,
                        fontWeight: 700,
                        padding: "5px 12px",
                        borderRadius: 20,
                        fontSize: 14,
                      }}
                    >
                      {tot}/25
                    </span>
                  ) : (
                    <span
                      style={{
                        background: C.surface2,
                        color: C.mute,
                        padding: "5px 12px",
                        borderRadius: 20,
                        fontSize: 12,
                        fontFamily: GEO,
                      }}
                    >
                      შეუფასებელი
                    </span>
                  )}
                </div>
                {t.bio && (
                  <div
                    className="px-4 pb-3"
                    style={{ color: "#D5D5DD", fontSize: 14, fontFamily: GEO }}
                  >
                    {t.bio}
                  </div>
                )}
                <button
                  onClick={() => setInspect(t)}
                  className="relative w-full block"
                  style={{ height: 200 }}
                >
                  <div
                    className="w-full h-full flex items-center justify-center"
                    style={{
                      background: `radial-gradient(circle at 50% 40%, ${t.color}22, ${C.bg} 70%)`,
                    }}
                  >
                    <Box size={54} color={t.color} strokeWidth={1.2} />
                  </div>
                  <div
                    className="absolute inset-0 flex items-center justify-center opacity-0 hover:opacity-100 transition"
                    style={{ background: "rgba(11,11,14,.55)" }}
                  >
                    <span
                      className="flex items-center gap-2 px-4 py-2 rounded-xl font-semibold"
                      style={{
                        background: C.red,
                        color: "#fff",
                        fontFamily: GEO,
                      }}
                    >
                      <Eye size={18} /> დათვალიერება
                    </span>
                  </div>
                  <div
                    className="absolute bottom-3 right-3 px-2 py-1 rounded-md flex items-center gap-1"
                    style={{
                      background: "rgba(11,11,14,.7)",
                      color: C.mute,
                      fontSize: 11,
                    }}
                  >
                    <Box size={12} /> {t.model} · {t.size}
                  </div>
                </button>
                <div className="p-3 flex gap-2">
                  <Btn
                    variant="ghost"
                    className="flex-1"
                    onClick={() => setInspect(t)}
                  >
                    <span className="flex items-center justify-center gap-2">
                      <Eye size={16} /> შეფასება
                    </span>
                  </Btn>
                  <button
                    onClick={() => downloadDrive(t.modelFileId, t.model)}
                    className="px-3 rounded-xl"
                    style={{ background: C.surface2, color: C.white }}
                    title="ჩამოტვირთვა (.glb)"
                  >
                    <Download size={17} />
                  </button>
                  <button
                    onClick={() => setConfirmDel(t)}
                    className="px-3 rounded-xl"
                    style={{ background: C.redDim, color: C.redSoft }}
                    title="წაშლა"
                  >
                    <Trash2 size={17} />
                  </button>
                </div>
              </div>
            );
          })}
        {tab === "board" && (
          <div
            className="rounded-2xl overflow-hidden"
            style={{ background: C.surface, border: `1px solid ${C.hair}` }}
          >
            {ranked.length === 0 ? (
              <div
                className="p-8 text-center"
                style={{ color: C.mute, fontFamily: GEO }}
              >
                ჯერ არაფერია
              </div>
            ) : (
              ranked.map((t, i) => (
                <div
                  key={t.id}
                  className="flex items-center gap-3 p-4"
                  style={{
                    borderBottom:
                      i < ranked.length - 1 ? `1px solid ${C.hair}` : "none",
                  }}
                >
                  <div
                    style={{
                      width: 26,
                      textAlign: "center",
                      color: i === 0 ? C.redSoft : C.mute,
                      fontWeight: 800,
                    }}
                  >
                    {i === 0 ? <Award size={20} /> : i + 1}
                  </div>
                  <Avatar
                    color={t.color}
                    name={t.team}
                    src={fileUrl(t.avatarFileId)}
                    emoji={t.emoji}
                    size={38}
                  />
                  <div className="flex-1 min-w-0">
                    <div
                      style={{
                        color: C.white,
                        fontWeight: 600,
                        fontFamily: GEO,
                      }}
                    >
                      {t.team}
                    </div>
                    <div
                      className="truncate"
                      style={{ color: C.mute, fontSize: 12, fontFamily: GEO }}
                    >
                      {t.members.length} წევრი
                    </div>
                  </div>
                  <span
                    style={{
                      color: t.total != null ? C.white : C.mute2,
                      fontWeight: 800,
                      fontSize: 18,
                      fontFamily: GEO,
                    }}
                  >
                    {t.total != null ? `${t.total}/25` : "—"}
                  </span>
                </div>
              ))
            )}
          </div>
        )}
      </div>
      {inspect && (
        <InspectModal
          team={inspect}
          onClose={() => setInspect(null)}
          onSave={(id, s) => {
            onGrade(id, s);
            setInspect(null);
          }}
        />
      )}
      {confirmDel && (
        <Overlay onClose={() => setConfirmDel(null)}>
          <div
            className="w-full max-w-sm rounded-2xl p-6"
            style={{ background: C.surface, border: `1px solid ${C.hair}` }}
          >
            <div
              style={{
                color: C.white,
                fontWeight: 700,
                fontFamily: GEO,
                marginBottom: 8,
              }}
            >
              პროექტის წაშლა?
            </div>
            <div
              style={{
                color: C.mute,
                fontSize: 14,
                fontFamily: GEO,
                marginBottom: 18,
              }}
            >
              „{confirmDel.team}“-ის ნამუშევარი და ფაილები სამუდამოდ წაიშლება.
            </div>
            <div className="flex gap-2">
              <Btn
                variant="ghost"
                className="flex-1"
                onClick={() => setConfirmDel(null)}
              >
                გაუქმება
              </Btn>
              <Btn
                className="flex-1"
                onClick={() => {
                  onDelete(confirmDel);
                  setConfirmDel(null);
                }}
              >
                წაშლა
              </Btn>
            </div>
          </div>
        </Overlay>
      )}
    </div>
  );
}

/* ===================== student dashboard ===================== */
function StudentDashboard({ me, announcements, onDismiss, onLogout, onEdit }) {
  const [agenda, setAgenda] = useState(false);
  const [bell, setBell] = useState(false);
  const tot = me.scores
    ? Object.values(me.scores).reduce((a, b) => a + b, 0)
    : null;
  const visible = announcements.filter(
    (a) => !(me.dismissed || []).includes(a.id),
  );
  return (
    <div style={{ minHeight: "100%", background: C.bg }}>
      <div
        className="sticky top-0 z-30"
        style={{ background: C.bg2, borderBottom: `1px solid ${C.hair}` }}
      >
        <div className="max-w-xl mx-auto px-4 py-3 flex items-center justify-between">
          <Wordmark size={16} />
          <div className="flex items-center gap-3">
            <button onClick={() => setBell((v) => !v)} className="relative">
              <Bell size={20} color={C.white} />
              {visible.length > 0 && (
                <span
                  className="absolute -top-1 -right-1 rounded-full"
                  style={{
                    width: 16,
                    height: 16,
                    background: C.red,
                    color: "#fff",
                    fontSize: 10,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontWeight: 700,
                  }}
                >
                  {visible.length}
                </span>
              )}
            </button>
            <button onClick={onLogout} style={{ color: C.mute }}>
              <LogOut size={18} />
            </button>
          </div>
        </div>
        {bell && (
          <div className="max-w-xl mx-auto px-4 pb-3">
            <div
              className="rounded-xl overflow-hidden"
              style={{ background: C.surface, border: `1px solid ${C.hair}` }}
            >
              {visible.length === 0 ? (
                <div
                  className="p-4"
                  style={{ color: C.mute, fontFamily: GEO, fontSize: 14 }}
                >
                  გამოცხადებები არ არის
                </div>
              ) : (
                visible.map((a) => (
                  <div
                    key={a.id}
                    className="flex items-start gap-2 p-3"
                    style={{ borderBottom: `1px solid ${C.hair}` }}
                  >
                    <Megaphone
                      size={16}
                      color={C.redSoft}
                      style={{ marginTop: 2 }}
                    />
                    <div className="flex-1">
                      <div
                        style={{
                          color: C.white,
                          fontFamily: GEO,
                          fontSize: 14,
                        }}
                      >
                        {a.text}
                      </div>
                    </div>
                    <button
                      onClick={() => onDismiss(a.id)}
                      style={{ color: C.mute }}
                      title="წაშლა"
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </div>
      <div className="max-w-xl mx-auto px-4 py-5">
        <div
          className="rounded-2xl p-5 mb-4"
          style={{ background: C.surface, border: `1px solid ${C.hair}` }}
        >
          <div className="flex items-center gap-4">
            <Avatar
              color={me.color}
              name={me.team}
              src={fileUrl(me.avatarFileId)}
              emoji={me.emoji}
              size={64}
            />
            <div className="flex-1">
              <div
                style={{
                  color: C.white,
                  fontWeight: 800,
                  fontSize: 20,
                  fontFamily: GEO,
                }}
              >
                {me.team}
              </div>
              <div style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
                {me.members.length} წევრი
              </div>
            </div>
            {tot != null && (
              <div className="text-center">
                <div
                  style={{ color: C.redSoft, fontWeight: 800, fontSize: 24 }}
                >
                  {tot}
                  <span style={{ color: C.mute2, fontSize: 14 }}>/25</span>
                </div>
                <div style={{ color: C.mute, fontSize: 11, fontFamily: GEO }}>
                  შეფასდა
                </div>
              </div>
            )}
          </div>
          <div className="flex flex-wrap gap-1.5 mt-4">
            {me.members.map((m, i) => (
              <span
                key={i}
                style={{
                  background: C.surface2,
                  color: "#E7E7EC",
                  fontSize: 12,
                  padding: "4px 10px",
                  borderRadius: 20,
                  fontFamily: GEO,
                }}
              >
                {m}
              </span>
            ))}
          </div>
          <Btn variant="ghost" className="w-full mt-4" onClick={onEdit}>
            <span className="flex items-center justify-center gap-2">
              <Pencil size={15} /> ნამუშევრის რედაქტირება
            </span>
          </Btn>
        </div>
        <div
          className="rounded-2xl overflow-hidden mb-4"
          style={{ background: C.surface, border: `1px solid ${C.hair}` }}
        >
          <div style={{ height: 230, background: "#0e0e14" }}>
            <ModelViewer src={fileUrl(me.modelFileId)} />
          </div>
          <div className="p-4">
            <div
              className="flex items-center gap-2 mb-1"
              style={{ color: C.white, fontFamily: GEO }}
            >
              <Check size={16} color={C.redSoft} />{" "}
              <span style={{ fontWeight: 600 }}>ატვირთულია</span>
            </div>
            <div style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
              {me.model} · {me.size}
            </div>
            {me.bio && (
              <div
                className="mt-2"
                style={{ color: "#D5D5DD", fontSize: 14, fontFamily: GEO }}
              >
                {me.bio}
              </div>
            )}
          </div>
        </div>
        <button
          onClick={() => setAgenda(true)}
          className="w-full rounded-2xl p-4 flex items-center gap-3"
          style={{ background: C.surface, border: `1px solid ${C.hair}` }}
        >
          <div className="rounded-xl p-2.5" style={{ background: C.redDim }}>
            <FileText size={20} color={C.redSoft} />
          </div>
          <div className="text-left flex-1">
            <div style={{ color: C.white, fontWeight: 600, fontFamily: GEO }}>
              ჰაკათონის აგენდა
            </div>
            <div style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
              3 დღის სრული განრიგი
            </div>
          </div>
          <ChevronLeft
            size={18}
            color={C.mute}
            style={{ transform: "rotate(180deg)" }}
          />
        </button>
      </div>
      {agenda && <AgendaModal onClose={() => setAgenda(false)} />}
    </div>
  );
}

/* ===================== landing ===================== */
function Landing({ onPick }) {
  return (
    <div
      className="min-h-full flex flex-col items-center justify-center px-4 relative overflow-hidden"
      style={{ background: C.bg }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            fontWeight: 900,
            fontSize: "20vw",
            color: "#131319",
            lineHeight: 0.82,
          }}
        >
          SKILL
        </div>
        <div
          style={{
            fontWeight: 900,
            fontSize: "20vw",
            color: C.redDim,
            lineHeight: 0.82,
          }}
        >
          WILL
        </div>
      </div>
      <div className="relative z-10 w-full max-w-md text-center">
        <div
          className="inline-block mb-3"
          style={{
            color: C.redSoft,
            fontWeight: 700,
            fontFamily: GEO,
            fontSize: 14,
          }}
        >
          3D მოდელირების ჰაკათონი
        </div>
        <div className="mb-2">
          <Wordmark size={40} />
        </div>
        <div style={{ color: C.mute, fontFamily: GEO, marginBottom: 32 }}>
          ააგე კამპუსი Blender-ში
        </div>
        <div className="grid gap-3">
          <button
            onClick={() => onPick("student")}
            className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]"
            style={{ background: C.surface, border: `1px solid ${C.hair}` }}
          >
            <div className="rounded-xl p-3" style={{ background: C.redDim }}>
              <Users size={24} color={C.redSoft} />
            </div>
            <div>
              <div
                style={{
                  color: C.white,
                  fontWeight: 700,
                  fontSize: 17,
                  fontFamily: GEO,
                }}
              >
                სტუდენტი
              </div>
              <div style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
                შესვლა ან რეგისტრაცია
              </div>
            </div>
          </button>
          <button
            onClick={() => onPick("admin")}
            className="rounded-2xl p-5 flex items-center gap-4 text-left transition hover:scale-[1.02]"
            style={{ background: C.surface, border: `1px solid ${C.hair}` }}
          >
            <div className="rounded-xl p-3" style={{ background: C.redDim }}>
              <Award size={24} color={C.redSoft} />
            </div>
            <div>
              <div
                style={{
                  color: C.white,
                  fontWeight: 700,
                  fontSize: 17,
                  fontFamily: GEO,
                }}
              >
                ადმინი / ჟიური
              </div>
              <div style={{ color: C.mute, fontSize: 13, fontFamily: GEO }}>
                დათვალიერება და შეფასება
              </div>
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
function Toast({ text }) {
  return (
    <div
      className="fixed z-[60] left-1/2 -translate-x-1/2 top-4 flex items-center gap-2 px-4 py-3 rounded-xl shadow-xl"
      style={{
        background: C.red,
        color: "#fff",
        fontFamily: GEO,
        animation: "slideDown .3s ease",
      }}
    >
      <Megaphone size={18} /> <span style={{ fontWeight: 600 }}>{text}</span>
    </div>
  );
}

/* ===================== ROOT ===================== */
export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [authUser, setAuthUser] = useState(null);
  const [role, setRole] = useState(null);
  const [view, setView] = useState("landing");
  const [me, setMe] = useState(null);
  const [teams, setTeams] = useState([]);
  const [announcements, setAnnouncements] = useState([]);
  const [toast, setToast] = useState(null);
  const [busy, setBusy] = useState(false);
  const annSeen = useRef(new Set());
  const annInit = useRef(false);

  useEffect(
    () =>
      onAuthStateChanged(auth, (u) => {
        setAuthUser(u);
        if (!u) {
          setRole(null);
          setMe(null);
          annInit.current = false;
          annSeen.current = new Set();
        } else {
          setRole(u.email === ADMIN_EMAIL ? "admin" : "student");
        }
        setAuthReady(true);
      }),
    [],
  );

  useEffect(() => {
    if (!authUser || !role) return;
    if (role === "admin") {
      return onSnapshot(collection(db, "teams"), (snap) =>
        setTeams(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      );
    }
    return onSnapshot(doc(db, "teams", authUser.uid), (d) =>
      setMe(d.exists() ? { id: d.id, ...d.data() } : null),
    );
  }, [authUser, role]);

  useEffect(() => {
    if (!authUser) return;
    const q = query(
      collection(db, "announcements"),
      orderBy("createdAt", "desc"),
    );
    return onSnapshot(q, (snap) => {
      const items = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
      if (annInit.current && role === "student") {
        const fresh = items.filter((i) => !annSeen.current.has(i.id));
        if (fresh.length) {
          playGoofy();
          setToast(fresh[0].text);
          setTimeout(() => setToast(null), 3500);
        }
      }
      annSeen.current = new Set(items.map((i) => i.id));
      annInit.current = true;
      setAnnouncements(items);
    });
  }, [authUser, role]);

  const mapErr = (e) =>
    e.code === "auth/email-already-in-use"
      ? "ეს მომხმარებელი უკვე დაკავებულია"
      : e.code === "auth/weak-password"
        ? "პაროლი ძალიან სუსტია (მინ. 6 სიმბოლო)"
        : "შეცდომა: " + (e.code || e.message);

  const register = async (p, setErr) => {
    setBusy(true);
    try {
      unlockAudio();
      const cred = await createUserWithEmailAndPassword(
        auth,
        `${p.username}@${EMAIL_DOMAIN}`,
        p.password,
      );
      const uid = cred.user.uid;
      const modelFileId = await uploadToDrive(p.team, p.modelFile);
      let avatarFileId = null;
      if (p.avatarMode === "photo" && p.picFile)
        avatarFileId = await uploadToDrive(p.team, p.picFile);
      let blendFileId = null;
      if (p.blendFile) blendFileId = await uploadToDrive(p.team, p.blendFile);
      await setDoc(doc(db, "teams", uid), {
        ownerUid: uid,
        team: p.team,
        members: p.members,
        bio: p.bio,
        emoji: p.avatarMode === "photo" ? null : p.emoji,
        color: p.color,
        avatarFileId,
        model: p.modelFile.name,
        size: `${(p.modelFile.size / 1048576).toFixed(1)} MB`,
        modelFileId,
        blend: blendFileId ? p.blendFile.name : null,
        blendFileId,
        scores: null,
        dismissed: [],
        createdAt: serverTimestamp(),
      });
      setView("landing");
    } catch (e) {
      setErr(mapErr(e));
    } finally {
      setBusy(false);
    }
  };
  const saveEdit = async (p, setErr) => {
    setBusy(true);
    try {
      const uid = authUser.uid;
      const patch = {
        team: p.team,
        members: p.members,
        bio: p.bio,
        color: p.color,
        emoji: p.avatarMode === "photo" ? null : p.emoji,
      };
      if (p.avatarMode === "photo") {
        if (p.picFile)
          patch.avatarFileId = await uploadToDrive(p.team, p.picFile);
        else patch.avatarFileId = p.keepAvatarFileId || null;
      } else patch.avatarFileId = null;
      if (p.modelFile) {
        patch.modelFileId = await uploadToDrive(p.team, p.modelFile);
        patch.model = p.modelFile.name;
        patch.size = `${(p.modelFile.size / 1048576).toFixed(1)} MB`;
      }
      if (p.blendFile) {
        patch.blendFileId = await uploadToDrive(p.team, p.blendFile);
        patch.blend = p.blendFile.name;
      }
      await updateDoc(doc(db, "teams", uid), patch);
      setView("landing");
    } catch (e) {
      setErr(mapErr(e));
    } finally {
      setBusy(false);
    }
  };
  const loginStudent = async (u, p) => {
    try {
      unlockAudio();
      await signInWithEmailAndPassword(auth, `${u}@${EMAIL_DOMAIN}`, p);
      return null;
    } catch (e) {
      return "არასწორი მონაცემები";
    }
  };
  const loginAdmin = async (u, p) => {
    try {
      unlockAudio();
      const c = await signInWithEmailAndPassword(
        auth,
        `${u}@${EMAIL_DOMAIN}`,
        p,
      );
      if (c.user.email !== ADMIN_EMAIL) {
        await signOut(auth);
        return "ეს ანგარიში ადმინი არ არის";
      }
      return null;
    } catch (e) {
      return "არასწორი მონაცემები";
    }
  };
  const logout = () => {
    signOut(auth);
    setView("landing");
  };
  const grade = (id, scores) => updateDoc(doc(db, "teams", id), { scores });
  const announce = (text) =>
    addDoc(collection(db, "announcements"), {
      text,
      createdBy: ADMIN_USER,
      createdAt: serverTimestamp(),
    });
  const dismiss = (id) =>
    updateDoc(doc(db, "teams", authUser.uid), { dismissed: arrayUnion(id) });
  const deleteProject = async (t) => {
    try {
      await deleteDoc(doc(db, "teams", t.id));
      for (const id of [t.modelFileId, t.blendFileId, t.avatarFileId])
        if (id) await deleteDrive(id);
    } catch (e) {}
  };

  if (!authReady) return <Splash />;
  if (role === "admin")
    return (
      <Frame>
        <AdminPanel
          teams={teams}
          onAnnounce={announce}
          onGrade={grade}
          onDelete={deleteProject}
          onLogout={logout}
        />
        {toast && <Toast text={toast} />}
      </Frame>
    );
  if (role === "student") {
    if (view === "student-edit" && me)
      return (
        <Frame>
          <TeamForm
            mode="edit"
            initial={me}
            onSubmit={saveEdit}
            onBack={() => setView("landing")}
            busy={busy}
          />
          {toast && <Toast text={toast} />}
        </Frame>
      );
    if (me)
      return (
        <Frame>
          <StudentDashboard
            me={me}
            announcements={announcements}
            onDismiss={dismiss}
            onLogout={logout}
            onEdit={() => setView("student-edit")}
          />
          {toast && <Toast text={toast} />}
        </Frame>
      );
    return (
      <Frame>
        <Splash />
      </Frame>
    );
  }
  return (
    <Frame>
      {view === "landing" && (
        <Landing
          onPick={(r) =>
            setView(r === "student" ? "student-login" : "admin-login")
          }
        />
      )}
      {view === "student-login" && (
        <StudentLogin
          onLogin={loginStudent}
          onRegister={() => setView("student-reg")}
          onBack={() => setView("landing")}
        />
      )}
      {view === "student-reg" && (
        <TeamForm
          mode="create"
          onSubmit={register}
          onBack={() => setView("student-login")}
          busy={busy}
        />
      )}
      {view === "admin-login" && (
        <AdminLogin onLogin={loginAdmin} onBack={() => setView("landing")} />
      )}
      {toast && <Toast text={toast} />}
    </Frame>
  );
}
function Frame({ children }) {
  return (
    <div style={{ height: "100vh", overflow: "auto", fontFamily: GEO }}>
      <style>{`@keyframes slideDown{from{transform:translate(-50%,-20px);opacity:0}to{transform:translate(-50%,0);opacity:1}}*{scrollbar-width:thin;scrollbar-color:${C.hair} transparent}::-webkit-scrollbar{width:8px}::-webkit-scrollbar-thumb{background:${C.hair};border-radius:8px}`}</style>
      {children}
    </div>
  );
}
