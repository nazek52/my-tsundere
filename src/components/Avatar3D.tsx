"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { BASE_INTENSITY, currentEmotion, type Emotion, type EmotionState } from "@/lib/emotion";
import type { Mood } from "@/lib/types";

interface Props {
  mood: Mood;
  speaking: boolean;
  emotion?: EmotionState;
  loadingText: string;
  errorText: string;
  /** Снимок лица (PNG data URL) для аватарки в чате. */
  onPortrait?: (url: string) => void;
}

/**
 * Лицо собирается из отдельных морфов модели VRoid (брови, глаза, рот), а не из готовых
 * пресетов VRM: так эмоции получаются ярче, а злость не путается с грустью.
 * Значения — вес морфа при силе эмоции 1.
 */
const FACE: Record<Emotion, Record<string, number>> = {
  neutral: {},
  joy: { MTH_Joy: 1, EYE_Joy: 0.75, BRW_Joy: 1 },
  sadness: { BRW_Sorrow: 1, EYE_Sorrow: 0.9, MTH_Sorrow: 1 },
  crying: { BRW_Sorrow: 1, EYE_Sorrow: 1, MTH_Sorrow: 0.7, MTH_O: 0.25, EYE_Close: 0.25 },
  anger: { BRW_Angry: 1, EYE_Angry: 1, MTH_Angry: 1 },
  disgust: { BRW_Angry: 0.75, EYE_Joy_L: 0.6, EYE_Angry: 0.35, MTH_Sorrow: 0.6, MTH_E: 0.45 },
  flirt: { MTH_Fun: 1, BRW_Fun: 0.9, EYE_Joy: 0.3 },
  // смущение: робкая улыбка, глаза прищурены и опущены, сильный румянец
  embarrassed: { BRW_Sorrow: 0.35, EYE_Joy: 0.5, MTH_Fun: 0.7 },
  // обида: сердитые брови, надутые губы, без румянца и без улыбки
  offended: { BRW_Angry: 1, EYE_Angry: 0.7, MTH_U: 0.95 },
  surprise: { BRW_Surprised: 1, EYE_Surprised: 1, MTH_Surprised: 0.9 },
};
const FACE_KEYS = [...new Set(["MTH_Fun", "BRW_Fun", "EYE_Joy", "EYE_Close_R", ...Object.values(FACE).flatMap((f) => Object.keys(f))])];

/** Поза головы (наклон вперёд x, поворот y, наклон вбок z) и взгляд для каждой эмоции. */
const HEAD: Record<Emotion, { x: number; y: number; z: number; gx: number; gy: number }> = {
  neutral: { x: 0, y: 0, z: 0, gx: 0, gy: 0 },
  joy: { x: -0.05, y: 0, z: 0.07, gx: 0, gy: 0 },
  sadness: { x: 0.16, y: 0, z: -0.04, gx: 0, gy: -0.5 },
  crying: { x: 0.24, y: 0, z: 0.05, gx: 0, gy: -0.7 },
  anger: { x: 0.08, y: 0, z: 0, gx: 0, gy: 0 },
  disgust: { x: -0.1, y: 0.16, z: -0.08, gx: 0.3, gy: 0 },
  flirt: { x: 0.04, y: 0, z: 0.16, gx: 0, gy: 0 },
  embarrassed: { x: 0.18, y: -0.08, z: 0.14, gx: -0.25, gy: -0.8 },
  offended: { x: -0.12, y: -0.5, z: -0.06, gx: -1.0, gy: 0.15 },
  surprise: { x: -0.1, y: 0, z: 0, gx: 0, gy: 0.2 },
};

/** Румянец: непрозрачность при силе эмоции 1. */
const BLUSH: Partial<Record<Emotion, number>> = { embarrassed: 1, flirt: 0.55, crying: 0.45 };

/** Кости рук: обычная поза и «руки скрещены на груди» (для обиды). */
type Pose = Record<string, [number, number, number]>;
const ARMS_IDLE: Pose = {
  leftUpperArm: [0, -0.18, 1.22],
  rightUpperArm: [0, 0.18, -1.22],
  leftLowerArm: [0, -0.55, 0.12],
  rightLowerArm: [0, 0.55, -0.12],
  leftHand: [0.3, 0, 0.2],
  rightHand: [0.3, 0, -0.2],
};
const ARMS_CROSSED: Pose = {
  // плечи выведены вперёд, чтобы предплечья лежали перед грудью, а не проходили сквозь неё
  leftUpperArm: [0.2, -0.95, 1.05],
  rightUpperArm: [0.2, 0.97, -1.05],
  leftLowerArm: [0, -1.95, 0.15],
  rightLowerArm: [0, 1.95, -0.25],
  leftHand: [0, 0, -0.15],
  rightHand: [0, 0, 0.15],
};

function makeBlushTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  const r = g.createRadialGradient(32, 32, 2, 32, 32, 30);
  r.addColorStop(0, "rgba(255,90,140,0.9)");
  r.addColorStop(1, "rgba(255,90,140,0)");
  g.fillStyle = r;
  g.fillRect(0, 0, 64, 64);
  // штрихи румянца в аниме-стиле
  g.strokeStyle = "rgba(230,60,110,0.6)";
  g.lineWidth = 2.5;
  for (let i = -1; i <= 1; i++) {
    g.beginPath();
    g.moveTo(32 + i * 9 + 4, 25);
    g.lineTo(32 + i * 9 - 4, 39);
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTearTexture() {
  const c = document.createElement("canvas");
  c.width = 16;
  c.height = 128;
  const g = c.getContext("2d")!;
  const lg = g.createLinearGradient(0, 0, 0, 128);
  lg.addColorStop(0, "rgba(150,210,255,0.95)");
  lg.addColorStop(0.7, "rgba(170,220,255,0.7)");
  lg.addColorStop(1, "rgba(170,220,255,0)");
  g.fillStyle = lg;
  g.beginPath();
  g.roundRect(4, 0, 8, 128, 4);
  g.fill();
  g.fillStyle = "rgba(255,255,255,0.9)";
  g.fillRect(6, 4, 2, 50);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export default function Avatar3D({ mood, speaking, emotion, loadingText, errorText, onPortrait }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ mood, speaking, emotion });
  const portraitRef = useRef(onPortrait);
  useEffect(() => {
    portraitRef.current = onPortrait;
  }, [onPortrait]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    stateRef.current = { mood, speaking, emotion };
  }, [mood, speaking, emotion]);

  useEffect(() => {
    const mount = mountRef.current;
    if (!mount) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
    } catch {
      // WebGL недоступен: показываем сообщение, чат продолжает работать
      queueMicrotask(() => setStatus("error"));
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(28, 1, 0.1, 20);
    camera.position.set(0, 1.25, 2.35);
    camera.lookAt(0, 1.08, 0);
    const light = new THREE.DirectionalLight(0xffffff, 2.2);
    light.position.set(0.5, 1.5, 1.5);
    scene.add(light, new THREE.AmbientLight(0xffffff, 0.9));

    const lookTarget = new THREE.Object3D();
    camera.add(lookTarget);
    scene.add(camera);

    // румянец и слёзы — полупрозрачные плоскости, прикреплённые к голове
    const blushMat = new THREE.MeshBasicMaterial({ map: makeBlushTexture(), transparent: true, opacity: 0, depthWrite: false, depthTest: false });
    const cheeks = [new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.024), blushMat), new THREE.Mesh(new THREE.PlaneGeometry(0.034, 0.024), blushMat)];
    const tearTex = makeTearTexture();
    tearTex.wrapT = THREE.RepeatWrapping;
    const tearMat = new THREE.MeshBasicMaterial({ map: tearTex, transparent: true, opacity: 0, depthWrite: false });
    const tears = [new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.06), tearMat), new THREE.Mesh(new THREE.PlaneGeometry(0.012, 0.06), tearMat)];
    const faceFx = new THREE.Group();
    faceFx.add(...cheeks, ...tears);
    for (const m of [...cheeks, ...tears]) m.renderOrder = 10;
    // положение в системе координат головы (модель развёрнута на 180°, лицо смотрит в −z головы)
    cheeks[0].position.set(0.034, 0.024, -0.083);
    cheeks[1].position.set(-0.034, 0.024, -0.083);
    cheeks[0].rotation.y = Math.PI - 0.45;
    cheeks[1].rotation.y = Math.PI + 0.45;
    tears[0].position.set(0.03, 0.005, -0.094);
    tears[1].position.set(-0.03, 0.005, -0.094);
    for (const tr of tears) tr.rotation.y = Math.PI;

    let vrm: VRM | null = null;
    let disposed = false;
    const morphs: Record<string, { inf: number[]; i: number }[]> = {};
    const loader = new GLTFLoader();
    loader.register((parser) => new VRMLoaderPlugin(parser));
    loader.load(
      "/models/aya.vrm",
      (gltf) => {
        if (disposed) return;
        vrm = gltf.userData.vrm as VRM;
        VRMUtils.removeUnnecessaryVertices(gltf.scene);
        VRMUtils.combineSkeletons(gltf.scene);
        VRMUtils.rotateVRM0(vrm);
        vrm.scene.traverse((o) => (o.frustumCulled = false));
        if (vrm.lookAt) vrm.lookAt.target = lookTarget;
        // в этой модели имена морфов лежат в extras примитивов, и GLTFLoader их не подхватывает:
        // берём их из исходного JSON и сопоставляем по количеству морфов
        type GltfMesh = { extras?: { targetNames?: string[] }; primitives: { extras?: { targetNames?: string[] } }[] };
        const jsonMeshes = (gltf.parser.json as { meshes?: GltfMesh[] }).meshes ?? [];
        const nameLists = jsonMeshes
          .map((jm) => jm.extras?.targetNames ?? jm.primitives[0]?.extras?.targetNames)
          .filter((n): n is string[] => Array.isArray(n) && n.some((x) => x.endsWith("Fcl_MTH_Fun")));
        vrm.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          const dict = mesh.morphTargetDictionary;
          const inf = mesh.morphTargetInfluences;
          if (!dict || !inf) return;
          const names = nameLists.find((n) => n.length === inf.length);
          for (const key of FACE_KEYS) {
            const named = Object.keys(dict).find((k) => k.endsWith(`Fcl_${key}`));
            const i = named !== undefined ? dict[named] : names ? names.findIndex((n) => n.endsWith(`Fcl_${key}`)) : -1;
            if (i >= 0) (morphs[key] ??= []).push({ inf, i });
          }
        });
        vrm.humanoid.getRawBoneNode("head")?.add(faceFx);
        scene.add(vrm.scene);
        setStatus("ready");
      },
      undefined,
      () => !disposed && setStatus("error"),
    );

    const resize = () => {
      const w = mount.clientWidth;
      const h = mount.clientHeight;
      renderer.setSize(w, h);
      camera.aspect = w / Math.max(h, 1);
      // широкая и низкая сцена (телефон): крупный план лица, иначе — по пояс
      if (camera.aspect > 1.2) {
        camera.position.set(0, 1.36, 1.25);
        camera.lookAt(0, 1.3, 0);
      } else {
        camera.position.set(0, 1.25, 2.35);
        camera.lookAt(0, 1.08, 0);
      }
      camera.updateProjectionMatrix();
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(mount);

    // взгляд следит за курсором (или пальцем)
    const pointer = { x: 0, y: 0, sx: 0, sy: 0 };
    const onPointer = (e: PointerEvent) => {
      pointer.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onPointer);

    // снимок лица для аватарки
    let frames = 0;
    const takePortrait = () => {
      const size = 192;
      const rt = new THREE.WebGLRenderTarget(size, size, { samples: 4 });
      rt.texture.colorSpace = THREE.SRGBColorSpace;
      const pc = new THREE.PerspectiveCamera(20, 1, 0.1, 10);
      pc.position.set(0, 1.43, 0.95);
      pc.lookAt(0, 1.4, 0);
      renderer.setRenderTarget(rt);
      renderer.setClearColor(0x000000, 0);
      renderer.clear();
      renderer.render(scene, pc);
      const px = new Uint8Array(size * size * 4);
      renderer.readRenderTargetPixels(rt, 0, 0, size, size, px);
      renderer.setRenderTarget(null);
      rt.dispose();
      const c = document.createElement("canvas");
      c.width = c.height = size;
      const ctx = c.getContext("2d");
      if (!ctx) return;
      const img = ctx.createImageData(size, size);
      for (let y = 0; y < size; y++) img.data.set(px.subarray((size - 1 - y) * size * 4, (size - y) * size * 4), y * size * 4);
      ctx.putImageData(img, 0, 0);
      portraitRef.current?.(c.toDataURL("image/png"));
    };

    const clock = new THREE.Clock();
    let nextBlink = 2;
    let blinkT = -1;
    const face: Record<string, number> = {};
    const headPose = { x: -0.02, y: 0, z: 0, gx: 0, gy: 0 };
    let talk = 0;
    let cross = 0;
    let blushV = 0;
    let tearV = 0;
    let aa = 0;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = Math.min(clock.getDelta(), 0.1);
      const t = clock.elapsedTime;
      if (vrm) {
        const h = vrm.humanoid;
        const { mood: m, speaking: sp, emotion: rawEmo } = stateRef.current;
        const emo = currentEmotion(rawEmo);
        // эмоции показываем ярко: даже средняя сила даёт выразительное лицо
        // фоновая радость — это спокойная улыбка, а не вспышка
        const base = emo.name === "neutral" || (emo.name === "joy" && emo.intensity <= BASE_INTENSITY);
        const I = base ? 0 : Math.min(1, 0.35 + emo.intensity * 0.85);
        // сглаживание не зависит от частоты кадров
        const k = (rate: number) => 1 - Math.exp(-dt * rate);

        // --- руки: обычная поза или скрещены на груди (обида)
        cross = THREE.MathUtils.lerp(cross, emo.name === "offended" ? 1 : 0, k(4));
        const breath = Math.sin(t * 1.6);
        const sway = Math.sin(t * 0.55);
        for (const bone of Object.keys(ARMS_IDLE)) {
          const a = ARMS_IDLE[bone];
          const b = ARMS_CROSSED[bone];
          const node = h.getNormalizedBoneNode(bone as Parameters<typeof h.getNormalizedBoneNode>[0]);
          if (!node) continue;
          node.rotation.set(
            THREE.MathUtils.lerp(a[0], b[0], cross),
            THREE.MathUtils.lerp(a[1], b[1], cross),
            THREE.MathUtils.lerp(a[2], b[2], cross),
          );
        }
        // дыхание и лёгкое покачивание рук
        const free = 1 - cross;
        const lu = h.getNormalizedBoneNode("leftUpperArm");
        const ru = h.getNormalizedBoneNode("rightUpperArm");
        const ll = h.getNormalizedBoneNode("leftLowerArm");
        const rl = h.getNormalizedBoneNode("rightLowerArm");
        if (lu) lu.rotation.z += breath * 0.015 * free;
        if (ru) ru.rotation.z -= breath * 0.015 * free;
        if (ll) ll.rotation.y -= sway * 0.04 * free;
        if (rl) rl.rotation.y -= sway * 0.04 * free;
        const hips = h.getNormalizedBoneNode("hips");
        if (hips) hips.rotation.z = sway * 0.025;
        const spine = h.getNormalizedBoneNode("spine");
        // всхлипы: плечи и грудь мелко вздрагивают
        const sob = emo.name === "crying" ? Math.max(0, Math.sin(t * 9)) * 0.03 * I : 0;
        if (spine) {
          spine.rotation.x = breath * 0.012 + sob;
          spine.rotation.z = -sway * 0.02;
        }
        const chest = h.getNormalizedBoneNode("chest");
        const slouch = m.energy < -0.3 || emo.name === "sadness" || emo.name === "crying" ? 0.1 : emo.name === "offended" ? -0.06 : -0.02;
        if (chest) chest.rotation.x = THREE.MathUtils.lerp(chest.rotation.x, slouch, k(2));

        // --- голова и взгляд
        pointer.sx = THREE.MathUtils.lerp(pointer.sx, pointer.x, k(2.5));
        pointer.sy = THREE.MathUtils.lerp(pointer.sy, pointer.y, k(2.5));
        const hp = HEAD[emo.name];
        const turnsAway = emo.name === "offended" || emo.name === "embarrassed" || emo.name === "crying";
        const follow = 1 - Math.min(1, I * 1.2) * (turnsAway ? 1 : 0.3);
        const moodTilt = m.valence < -0.2 ? 0.08 : -0.02;
        headPose.x = THREE.MathUtils.lerp(headPose.x, moodTilt * (1 - I) + hp.x * I - pointer.sy * 0.05 * follow, k(3));
        headPose.y = THREE.MathUtils.lerp(headPose.y, hp.y * I + pointer.sx * 0.1 * follow, k(3));
        headPose.z = THREE.MathUtils.lerp(headPose.z, hp.z * I + (m.valence > 0.3 ? 0.04 : 0) * (1 - I), k(2.5));
        headPose.gx = THREE.MathUtils.lerp(headPose.gx, hp.gx * I + pointer.sx * 0.9 * follow, k(4));
        headPose.gy = THREE.MathUtils.lerp(headPose.gy, hp.gy * I + pointer.sy * 0.5 * follow, k(4));
        lookTarget.position.set(headPose.gx, headPose.gy, 0);
        const head = h.getNormalizedBoneNode("neck");
        if (head) {
          // базовая поза сглаживается отдельно, лёгкие колебания добавляются сверху —
          // они не накапливаются, поэтому голова не дёргается
          talk = THREE.MathUtils.lerp(talk, sp ? 1 : 0, k(3));
          const nod = Math.sin(t * 2.6) * 0.012 * talk;
          head.rotation.x = headPose.x + nod + sob * 0.6;
          head.rotation.y = headPose.y + Math.sin(t * 0.45) * 0.025;
          head.rotation.z = headPose.z + Math.sin(t * 0.33) * 0.018;
        }

        // --- выражение лица
        // без яркой эмоции — мягкая улыбка, зависящая от настроения
        const smile = (base ? 0.85 : m.valence > -0.15 ? THREE.MathUtils.clamp(0.55 + m.valence * 0.7, 0, 1) : 0) * (1 - I);
        const recipe = FACE[emo.name];
        // флирт — периодически подмигивает правым глазом
        const wink = emo.name === "flirt" ? Math.max(0, Math.sin(t * 1.6)) ** 12 : 0;
        for (const key of FACE_KEYS) {
          let target = (recipe[key] ?? 0) * I;
          if (key === "MTH_Fun") target = Math.max(target, smile);
          if (key === "BRW_Fun") target = Math.max(target, smile * 0.5);
          if (key === "EYE_Joy") target = Math.max(target, smile * 0.3);
          if (key === "EYE_Close_R") target = Math.max(target, wink * I);
          face[key] = THREE.MathUtils.lerp(face[key] ?? 0, target, key === "EYE_Close_R" ? k(30) : k(7));
        }

        const em = vrm.expressionManager;
        if (em) {
          // моргание (слабее, когда глаза и так прищурены)
          if (t > nextBlink && blinkT < 0) blinkT = 0;
          if (blinkT >= 0) {
            blinkT += dt;
            const v = blinkT < 0.08 ? blinkT / 0.08 : Math.max(0, 1 - (blinkT - 0.08) / 0.1);
            em.setValue("blink", v * (1 - (face.EYE_Joy ?? 0)));
            if (blinkT > 0.2) {
              blinkT = -1;
              nextBlink = t + 2 + Math.random() * 3;
            }
          }
          // «речь»: рот открывается, пока печатается ответ
          const open = sp ? Math.max(0, Math.sin(t * 14) * 0.5 + Math.sin(t * 9.3) * 0.3) : 0;
          aa = THREE.MathUtils.lerp(aa, open, k(25));
          em.setValue("aa", aa);
        }
        vrm.update(dt);
        // морфы эмоций пишем после vrm.update, чтобы стандартные выражения их не перетёрли
        for (const key of FACE_KEYS) {
          const v = THREE.MathUtils.clamp((face[key] ?? 0) * (key.startsWith("MTH_") ? 1 - aa * 0.5 : 1), 0, 1);
          for (const mm of morphs[key] ?? []) mm.inf[mm.i] = v;
        }

        // румянец и слёзы
        blushV = THREE.MathUtils.lerp(blushV, (BLUSH[emo.name] ?? 0) * I, k(2));
        blushMat.opacity = blushV;
        tearV = THREE.MathUtils.lerp(tearV, emo.name === "crying" ? 0.9 : 0, k(1.5));
        tearMat.opacity = tearV;
        tearTex.offset.y = (t * 0.6) % 1;
        for (const ch of cheeks) ch.visible = blushV > 0.01;
        for (const tr of tears) tr.visible = tearV > 0.01;

        if (++frames === 20) takePortrait();
      }
      renderer.render(scene, camera);
    };
    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener("pointermove", onPointer);
      if (vrm) VRMUtils.deepDispose(vrm.scene);
      renderer.dispose();
      mount.removeChild(renderer.domElement);
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      <div ref={mountRef} className="absolute inset-0" aria-label="3D персонаж Ая" />
      {status !== "ready" && (
        <div className="absolute inset-0 flex items-center justify-center p-4 text-center text-sm font-semibold text-white drop-shadow">
          {status === "loading" ? <span className="animate-pulse">{loadingText}</span> : <span>{errorText}</span>}
        </div>
      )}
    </div>
  );
}
