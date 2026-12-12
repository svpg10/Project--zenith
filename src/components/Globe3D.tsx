import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Line2 } from 'three/examples/jsm/lines/Line2.js';
import { LineMaterial } from 'three/examples/jsm/lines/LineMaterial.js';
import { LineGeometry } from 'three/examples/jsm/lines/LineGeometry.js';
import { Body, Equator, Observer as AstroObserver, SiderealTime } from 'astronomy-engine';
import { DEFAULT_STAR_CATALOG } from '../lib/starCatalog';

export interface GlobeSat { id: string; name: string; lat: number; lng: number; altKm: number; color?: string; track?: [number, number][] }

interface Props {
  time: number;
  observer: { lat: number; lng: number };
  sats: GlobeSat[];
  selectedId?: string | null;
  onSelectSat?: (id: string) => void;
  onPickLocation?: (lat: number, lng: number) => void;
  autoRotate?: boolean;
  /** true: lit by the real Sun (day/night). false: evenly lit everywhere. */
  sunlight?: boolean;
  className?: string;
}

const EARTH_KM = 6371;
/** Earth-fixed frame: +X = (0°,0°), +Y = north pole, -Z = 90°E. Matches three's equirectangular sphere UVs. */
export function toVec(lat: number, lng: number, r = 1) {
  const la = (lat * Math.PI) / 180, lo = (lng * Math.PI) / 180;
  return new THREE.Vector3(r * Math.cos(la) * Math.cos(lo), r * Math.sin(la), -r * Math.cos(la) * Math.sin(lo));
}
function toLatLng(v: THREE.Vector3) {
  const n = v.clone().normalize();
  return { lat: (Math.asin(n.y) * 180) / Math.PI, lng: (Math.atan2(-n.z, n.x) * 180) / Math.PI };
}
/** Longitude in the Earth-fixed frame for a celestial right ascension at this moment. */
function raToLng(raHours: number, date: Date) {
  return ((((raHours - SiderealTime(date)) * 15) % 360) + 540) % 360 - 180;
}
function sunDirection(date: Date) {
  const eq = Equator(Body.Sun, date, new AstroObserver(0, 0, 0), true, true);
  return toVec(eq.dec, raToLng(eq.ra, date)).normalize();
}

const earthVert = `
varying vec2 vUv; varying vec3 vPos;
void main(){ vUv = uv; vPos = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
// Earth is not rotated in the scene, so object space is world space.
const earthFrag = `
uniform sampler2D dayTex; uniform sampler2D nightTex; uniform sampler2D bumpTex; uniform sampler2D waterTex; uniform vec3 sunDir; uniform float useSun;
varying vec2 vUv; varying vec3 vPos;
void main(){
  vec3 p = normalize(vPos);
  // terrain relief: tilt the normal along the height map's slope
  vec3 east = normalize(vec3(p.z, 0.0, -p.x) + 1e-5);
  vec3 north = normalize(cross(p, east));
  vec2 px = vec2(1.0 / 2048.0, 1.0 / 1024.0);
  float h0 = texture2D(bumpTex, vUv).r;
  float hx = texture2D(bumpTex, vUv + vec2(px.x, 0.0)).r - h0;
  float hy = texture2D(bumpTex, vUv + vec2(0.0, px.y)).r - h0;
  vec3 n = normalize(p - 3.5 * (hx * east + hy * north));

  float dGeo = dot(p, sunDir);
  float d = dot(n, sunDir);
  float day = smoothstep(-0.15, 0.2, dGeo);
  float water = texture2D(waterTex, vUv).r;

  vec3 albedo = texture2D(dayTex, vUv).rgb;
  albedo = mix(vec3(dot(albedo, vec3(0.3, 0.59, 0.11))), albedo, 1.25); // a touch more colour
  vec3 dayC = albedo * (0.12 + 1.05 * max(d, 0.0));
  // night side: earthshine keeps continents readable, city lights where it is dark
  vec3 lights = texture2D(nightTex, vUv).rgb * vec3(1.0, 0.82, 0.55) * 1.8;
  vec3 nightC = albedo * vec3(0.030, 0.040, 0.065) * (0.7 + 0.6 * max(dot(n, -sunDir), 0.0)) + lights * (1.0 - water * 0.8);

  vec3 col = mix(nightC, dayC, day);
  // sunlight off: even light from the camera, so relief still reads but there is no night side
  vec3 flatC = albedo * (0.35 + 0.75 * max(dot(n, normalize(cameraPosition)), 0.0));
  col = mix(flatC, col, useSun);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`;
// Thin atmosphere limb; physical, not decoration
const atmoFrag = `
varying vec3 vN; varying vec3 vView;
void main(){ float f = pow(1.0 - abs(dot(vN, vView)), 3.0); gl_FragColor = vec4(0.45, 0.65, 1.0, f * 0.55); }`;
const atmoVert = `
varying vec3 vN; varying vec3 vView;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vView = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`;

export default function Globe3D({ time, observer, sats, selectedId, onSelectSat, onPickLocation, autoRotate = false, sunlight = true, className }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const api = useRef<{ update: (p: Props) => void; focus: (lat: number, lng: number, showTerminator?: boolean) => void } | null>(null);
  const propsRef = useRef<Props>({ time, observer, sats, selectedId, onSelectSat, onPickLocation, autoRotate, sunlight });
  propsRef.current = { time, observer, sats, selectedId, onSelectSat, onPickLocation, autoRotate, sunlight };

  useEffect(() => {
    const host = hostRef.current!;
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);
    renderer.domElement.style.display = 'block';

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(38, 1, 0.01, 200);
    const sun0 = sunDirection(new Date(time));
    camera.position.copy(toVec(observer.lat, observer.lng, 1).add(sun0.multiplyScalar(sunlight ? 0.9 : 0)).setLength(3.4));

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 1.6;
    controls.maxDistance = 7;
    controls.rotateSpeed = 0.5;
    controls.autoRotateSpeed = 0.35;

    // Earth
    const loader = new THREE.TextureLoader();
    const dayTex = loader.load(import.meta.env.BASE_URL + 'textures/earth-blue-marble.jpg');
    const nightTex = loader.load(import.meta.env.BASE_URL + 'textures/earth-night.jpg');
    const bumpTex = loader.load(import.meta.env.BASE_URL + 'textures/earth-topology.png');
    const waterTex = loader.load(import.meta.env.BASE_URL + 'textures/earth-water.png');
    dayTex.colorSpace = nightTex.colorSpace = THREE.SRGBColorSpace;
    dayTex.anisotropy = nightTex.anisotropy = 4;
    const earthMat = new THREE.ShaderMaterial({ uniforms: { dayTex: { value: dayTex }, nightTex: { value: nightTex }, bumpTex: { value: bumpTex }, waterTex: { value: waterTex }, sunDir: { value: new THREE.Vector3(1, 0, 0) }, useSun: { value: 1 } }, vertexShader: earthVert, fragmentShader: earthFrag });
    const earth = new THREE.Mesh(new THREE.SphereGeometry(1, 128, 64), earthMat);
    scene.add(earth);
    scene.add(new THREE.Mesh(new THREE.SphereGeometry(1.025, 96, 48),
      new THREE.ShaderMaterial({ vertexShader: atmoVert, fragmentShader: atmoFrag, transparent: true, depthWrite: false, side: THREE.FrontSide })));

    // Stars: the catalog's real bright stars plus a seeded faint field, on a sphere that turns with sidereal time
    const starGroup = new THREE.Group();
    scene.add(starGroup);
    const faint: number[] = [];
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 1800; i++) {
      const u = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - u * u);
      faint.push(60 * s * Math.cos(t), 60 * u, 60 * s * Math.sin(t));
    }
    const faintGeo = new THREE.BufferGeometry();
    faintGeo.setAttribute('position', new THREE.Float32BufferAttribute(faint, 3));
    scene.add(new THREE.Points(faintGeo, new THREE.PointsMaterial({ color: 0xd8d8d8, size: 1.2, sizeAttenuation: false, transparent: true, opacity: 0.7 })));
    const brightGeo = new THREE.BufferGeometry();
    const brightMat = new THREE.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: false });
    starGroup.add(new THREE.Points(brightGeo, brightMat));

    // A ring that breathes out of the selected satellite, so it is easy to find
    const pulseMat = new THREE.MeshBasicMaterial({ color: 0xff6f59, transparent: true, side: THREE.DoubleSide, depthWrite: false });
    const pulse = new THREE.Mesh(new THREE.RingGeometry(0.028, 0.036, 48), pulseMat);
    pulse.visible = false;
    scene.add(pulse);

    // Satellites and tracks
    const satGroup = new THREE.Group();
    scene.add(satGroup);
    const trackMats: LineMaterial[] = [];
    let satMeshes: THREE.Mesh[] = [];

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();

    const update = (p: Props) => {
      const date = new Date(p.time);
      earthMat.uniforms.sunDir.value.copy(sunDirection(date));
      earthMat.uniforms.useSun.value = p.sunlight === false ? 0 : 1;
      const pts: number[] = [];
      for (const s of DEFAULT_STAR_CATALOG.stars) { const v = toVec(s.dec, raToLng(s.ra, date), 58); pts.push(v.x, v.y, v.z); }
      brightGeo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      // the faint field turns with the sky too
      scene.children.forEach((c) => { if (c instanceof THREE.Points && c.geometry === faintGeo) c.rotation.y = (SiderealTime(date) / 24) * Math.PI * 2; });

      satGroup.traverse((o) => {
        if (o instanceof THREE.Mesh || o instanceof Line2) { o.geometry.dispose(); (o.material as THREE.Material).dispose(); }
      });
      satGroup.clear();
      trackMats.length = 0;
      satMeshes = [];
      // only the followed satellite gets a marker and track; the rest are not drawn
      const selSat = p.sats.find((x) => x.id === p.selectedId);
      for (const s of selSat ? [selSat] : []) {
        const r = 1 + s.altKm / EARTH_KM;
        const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.022, 12, 10), new THREE.MeshBasicMaterial({ color: 0xff6f59 }));
        mesh.position.copy(toVec(s.lat, s.lng, r));
        mesh.userData.id = s.id;
        satGroup.add(mesh);
        satMeshes.push(mesh);
        if (s.track && s.track.length > 1) {
          const g = new LineGeometry();
          g.setPositions(s.track.flatMap(([la, lo]) => toVec(la, lo, r).toArray()));
          const m = new LineMaterial({ color: 0xffc23d, linewidth: 2.5 });
          m.resolution.set(host.clientWidth, host.clientHeight);
          trackMats.push(m);
          satGroup.add(new Line2(g, m));
        }
      }
      pulse.visible = !!selSat;
      if (selSat) pulse.position.copy(toVec(selSat.lat, selSat.lng, 1 + selSat.altKm / EARTH_KM));
      controls.autoRotate = !!p.autoRotate;
    };

    const focus = (lat: number, lng: number, showTerminator = true) => {
      const sun = sunDirection(new Date(propsRef.current.time));
      const target = toVec(lat, lng, 1).add(showTerminator && propsRef.current.sunlight !== false ? sun.multiplyScalar(0.9) : new THREE.Vector3()).setLength(camera.position.length());
      const start = camera.position.clone();
      const t0 = performance.now();
      const step = () => {
        const k = Math.min(1, (performance.now() - t0) / 900);
        const e = 1 - Math.pow(1 - k, 3);
        camera.position.copy(start.clone().lerp(target, e).setLength(start.length() + (target.length() - start.length()) * e));
        if (k < 1) requestAnimationFrame(step);
      };
      step();
    };
    api.current = { update, focus };
    update(propsRef.current);

    // Click: a satellite selects it, the Earth moves the observer. A drag is not a click.
    let down = { x: 0, y: 0 };
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
    const onUp = (e: PointerEvent) => {
      if (Math.hypot(e.clientX - down.x, e.clientY - down.y) > 5) return;
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.set(((e.clientX - rect.left) / rect.width) * 2 - 1, -((e.clientY - rect.top) / rect.height) * 2 + 1);
      raycaster.setFromCamera(pointer, camera);
      raycaster.params.Points = { threshold: 0.02 };
      const hitSat = raycaster.intersectObjects(satMeshes)[0];
      if (hitSat && propsRef.current.onSelectSat) { propsRef.current.onSelectSat(hitSat.object.userData.id); return; }
      const hitEarth = raycaster.intersectObject(earth)[0];
      if (hitEarth && propsRef.current.onPickLocation) { const { lat, lng } = toLatLng(hitEarth.point); propsRef.current.onPickLocation(lat, lng); }
    };
    renderer.domElement.addEventListener('pointerdown', onDown);
    renderer.domElement.addEventListener('pointerup', onUp);

    const resize = () => {
      const w = host.clientWidth, h = host.clientHeight;
      renderer.setSize(w, h, false);
      renderer.domElement.style.width = '100%';
      renderer.domElement.style.height = '100%';
      camera.aspect = w / Math.max(h, 1);
      camera.updateProjectionMatrix();
      // portrait canvases: back off so the whole Earth fits the width (never closer than the 3.4 default)
      camera.position.setLength(camera.aspect < 1 ? Math.min(7, Math.max(3.4, 3.4 * 0.95 / camera.aspect)) : 3.4);
      trackMats.forEach((m) => m.resolution.set(w, h));
    };
    const ro = new ResizeObserver(resize);
    ro.observe(host);
    resize();

    // Render only while on screen and the tab is visible; the off-screen check is one rect read per frame
    let raf = 0;
    const loop = () => {
      raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      const r = host.getBoundingClientRect();
      if (r.bottom < 0 || r.top > window.innerHeight || r.width === 0) return;
      controls.update();
      if (pulse.visible) {
        const k = (performance.now() % 1600) / 1600;
        pulse.lookAt(camera.position);
        pulse.scale.setScalar(1 + k * 2.4);
        pulseMat.opacity = 1 - k;
      }
      renderer.render(scene, camera);
    };
    loop();

    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      renderer.domElement.removeEventListener('pointerdown', onDown);
      renderer.domElement.removeEventListener('pointerup', onUp);
      controls.dispose();
      renderer.dispose();
      dayTex.dispose(); nightTex.dispose(); bumpTex.dispose(); waterTex.dispose();
      host.removeChild(renderer.domElement);
      api.current = null;
    };
    // the scene is built once; later prop changes go through update()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => { api.current?.update(propsRef.current); }, [time, observer.lat, observer.lng, sats, selectedId, autoRotate, sunlight]);
  useEffect(() => { api.current?.focus(observer.lat, observer.lng); }, [observer.lat, observer.lng]);
  // Swing to a satellite when it is picked, then leave the camera to the user
  useEffect(() => {
    const s = propsRef.current.sats.find((x) => x.id === selectedId);
    if (s) api.current?.focus(s.lat, s.lng, false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedId]);

  return <div ref={hostRef} className={className ?? 'w-full h-full'} />;
}
