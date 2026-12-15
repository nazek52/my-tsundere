"use client";

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { VRM, VRMLoaderPlugin, VRMUtils } from "@pixiv/three-vrm";
import { moodToExpression, type ExpressionName } from "@/lib/mood";
import type { Mood } from "@/lib/types";

interface Props {
  mood: Mood;
  speaking: boolean;
  flash: ExpressionName | null;
  loadingText: string;
  errorText: string;
  /** Снимок лица (PNG data URL) для аватарки в чате. */
  onPortrait?: (url: string) => void;
}

/**
 * 3D-персонаж: модель Сэндагая Сибу (VRoid Project, CC0), формат VRM.
 * Настроение задаёт выражение лица, во время ответа двигается рот, есть дыхание и моргание.
 */
export default function Avatar3D({ mood, speaking, flash, loadingText, errorText, onPortrait }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const stateRef = useRef({ mood, speaking, flash });
  const portraitRef = useRef(onPortrait);
  useEffect(() => {
    portraitRef.current = onPortrait;
  }, [onPortrait]);
  const [status, setStatus] = useState<"loading" | "ready" | "error">("loading");

  useEffect(() => {
    stateRef.current = { mood, speaking, flash };
  }, [mood, speaking, flash]);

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

    let vrm: VRM | null = null;
    let disposed = false;
    const smileMorphs: { mesh: THREE.Mesh; mouth: number; brow: number; eye: number }[] = [];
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
        // морфы лица VRoid, которых нет в стандартных выражениях: улыбка только ртом, «улыбающиеся» глаза и брови
        // в этой модели имена морфов лежат в extras примитивов, и GLTFLoader их не подхватывает:
        // берём их из исходного JSON и сопоставляем по количеству морфов
        type GltfMesh = { extras?: { targetNames?: string[] }; primitives: { extras?: { targetNames?: string[] } }[] };
        const jsonMeshes = ((gltf.parser.json as { meshes?: GltfMesh[] }).meshes ?? []);
        const nameLists = jsonMeshes
          .map((jm) => jm.extras?.targetNames ?? jm.primitives[0]?.extras?.targetNames)
          .filter((n): n is string[] => Array.isArray(n) && n.some((x) => x.endsWith("Fcl_MTH_Fun")));
        vrm.scene.traverse((o) => {
          const mesh = o as THREE.Mesh;
          const dict = mesh.morphTargetDictionary;
          if (!dict || !mesh.morphTargetInfluences) return;
          const count = mesh.morphTargetInfluences.length;
          const names = nameLists.find((n) => n.length === count);
          const idx = (suffix: string) => {
            const named = Object.keys(dict).find((k) => k.endsWith(suffix));
            if (named !== undefined) return dict[named];
            return names ? names.findIndex((n) => n.endsWith(suffix)) : -1;
          };
          const smile = { mesh, mouth: idx("Fcl_MTH_Fun"), brow: idx("Fcl_BRW_Fun"), eye: idx("Fcl_EYE_Joy") };
          if (smile.mouth >= 0) smileMorphs.push(smile);
        });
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
    const current: Record<string, number> = {};
    const headPose = { x: -0.02, y: 0, z: 0 };
    let talk = 0;
    let smile = 0;
    let raf = 0;
    const tick = () => {
      raf = requestAnimationFrame(tick);
      const dt = clock.getDelta();
      const t = clock.elapsedTime;
      if (vrm) {
        const h = vrm.humanoid;
        const { mood: m, speaking: sp, flash: fl } = stateRef.current;
        // естественная поза: руки вниз и чуть согнуты, вес переносится с ноги на ногу
        const breath = Math.sin(t * 1.6);
        const sway = Math.sin(t * 0.55);
        h.getNormalizedBoneNode("leftUpperArm")?.rotation.set(0, -0.18, 1.22 + breath * 0.015);
        h.getNormalizedBoneNode("rightUpperArm")?.rotation.set(0, 0.18, -1.22 - breath * 0.015);
        h.getNormalizedBoneNode("leftLowerArm")?.rotation.set(0, -0.55 - sway * 0.04, 0.12);
        h.getNormalizedBoneNode("rightLowerArm")?.rotation.set(0, 0.55 - sway * 0.04, -0.12);
        h.getNormalizedBoneNode("leftHand")?.rotation.set(0.3, 0, 0.2);
        h.getNormalizedBoneNode("rightHand")?.rotation.set(0.3, 0, -0.2);
        const hips = h.getNormalizedBoneNode("hips");
        if (hips) hips.rotation.z = sway * 0.025;
        const spine = h.getNormalizedBoneNode("spine");
        if (spine) {
          spine.rotation.x = breath * 0.012;
          spine.rotation.z = -sway * 0.02;
        }
        const chest = h.getNormalizedBoneNode("chest");
        // бодрая — расправляет плечи, уставшая — сутулится
        if (chest) chest.rotation.x = THREE.MathUtils.lerp(chest.rotation.x, m.energy < -0.3 ? 0.08 : -0.02, 0.03);

        // сглаживание не зависит от частоты кадров
        const k = (rate: number) => 1 - Math.exp(-dt * rate);
        pointer.sx = THREE.MathUtils.lerp(pointer.sx, pointer.x, k(2.5));
        pointer.sy = THREE.MathUtils.lerp(pointer.sy, pointer.y, k(2.5));
        lookTarget.position.set(pointer.sx * 0.9, pointer.sy * 0.5, 0);
        const head = h.getNormalizedBoneNode("neck");
        if (head) {
          // базовая поза головы сглаживается отдельно, а лёгкие колебания добавляются сверху,
          // поэтому они не накапливаются и голова не дёргается
          const baseX = (m.valence < -0.2 ? 0.1 : -0.02) - pointer.sy * 0.05;
          const baseY = pointer.sx * 0.1;
          const baseZ = m.valence > 0.3 ? 0.05 : 0;
          headPose.x = THREE.MathUtils.lerp(headPose.x, baseX, k(2));
          headPose.y = THREE.MathUtils.lerp(headPose.y, baseY, k(2));
          headPose.z = THREE.MathUtils.lerp(headPose.z, baseZ, k(1.5));
          talk = THREE.MathUtils.lerp(talk, sp ? 1 : 0, k(3));
          const nod = Math.sin(t * 2.6) * 0.012 * talk;
          head.rotation.x = headPose.x + nod;
          head.rotation.y = headPose.y + Math.sin(t * 0.45) * 0.025;
          head.rotation.z = headPose.z + Math.sin(t * 0.33) * 0.018;
        }

        // выражение лица из настроения (плавно)
        const target = moodToExpression(m, fl) as Record<string, number>;
        const em = vrm.expressionManager;
        if (em) {
          for (const name of ["happy", "sad", "angry", "relaxed", "surprised"]) {
            current[name] = THREE.MathUtils.lerp(current[name] ?? 0, target[name] ?? 0, k(5));
            // у этой модели «удивление» записано как своё выражение с именем Surprised
            const key = em.getExpression(name) ? name : name.charAt(0).toUpperCase() + name.slice(1);
            em.setValue(key, current[name]);
          }
          // моргание
          if (t > nextBlink && blinkT < 0) blinkT = 0;
          if (blinkT >= 0) {
            blinkT += dt;
            const v = blinkT < 0.08 ? blinkT / 0.08 : Math.max(0, 1 - (blinkT - 0.08) / 0.1);
            em.setValue("blink", v * (1 - (current.happy ?? 0) * 0.6));
            if (blinkT > 0.2) {
              blinkT = -1;
              nextBlink = t + 2 + Math.random() * 3;
            }
          }
          // «речь»: рот открывается, пока печатается ответ
          const aa = sp ? Math.max(0, Math.sin(t * 14) * 0.5 + Math.sin(t * 9.3) * 0.3) : 0;
          current.aa = THREE.MathUtils.lerp(current.aa ?? 0, aa, 0.4);
          em.setValue("aa", current.aa);
        }
        vrm.update(dt);
        // постоянная мягкая улыбка: зависит от настроения, при сильной радости её заменяет выражение happy
        const strong = current.happy ?? 0;
        const smileTarget = fl === "happy" ? 1 : m.valence > -0.15 ? THREE.MathUtils.clamp(0.55 + m.valence * 0.7, 0, 1) : 0;
        smile = THREE.MathUtils.lerp(smile, smileTarget, k(3));
        const free = Math.max(0, 1 - strong * 1.4);
        const mouthOpen = current.aa ?? 0;
        for (const sm of smileMorphs) {
          const inf = sm.mesh.morphTargetInfluences!;
          inf[sm.mouth] = smile * free * (1 - mouthOpen * 0.6);
          if (sm.brow >= 0) inf[sm.brow] = smile * 0.5 * free;
          if (sm.eye >= 0) inf[sm.eye] = smile * 0.3 * free;
        }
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
          {status === "loading" ? (
            <span className="animate-pulse">{loadingText}</span>
          ) : (
            <span>{errorText}</span>
          )}
        </div>
      )}
    </div>
  );
}
