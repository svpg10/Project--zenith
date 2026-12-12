import { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Compass, 
  Eye, 
  Orbit, 
  Globe as GlobeIcon, 
  Play, 
  Pause, 
  FastForward, 
  Check, 
  Sparkles, 
  BookOpen, 
  Calendar, 
  MapPin, 
  Maximize2,
  ShieldAlert,
  Volume2,
  VolumeX,
  Sun,
  Moon
} from 'lucide-react';

import SearchBar from './components/SearchBar';
import Globe3D, { GlobeSat } from './components/Globe3D';
import SkyView from './components/SkyView';
import ObjectPanel from './components/ObjectPanel';
import ObjectCard from './components/ObjectCard';
import AtmosphericSuitability from './components/AtmosphericSuitability';
import FunFactPanel from './components/FunFactPanel';
import { synth } from './lib/synth';
import ZenithMark from './components/ZenithMark';

import { Observer, CelestialObject, ObsLog } from './types';
import { useObserver } from './context/ObserverContext';
import { getIssPositionAtTime, getIssFuturePath } from './lib/satellite';
import { getSunriseSunset } from './lib/astronomy';
import { getSatellitePosition } from './lib/satellite_helper';

// Pre-populated sample log to look pristine out of the box
const DEFAULT_LOGS: ObsLog[] = [
  {
    id: "sample-log-1",
    objectName: "Venus",
    timestamp: new Date().toLocaleDateString() + " 21:04 UTC",
    latitude: 19.8206,
    longitude: -155.4681,
    content: "**Astronomic Class & Coordinates**: Terrestrial Planet (Inferior) | Magnitude -4.4\n\n**Current Viewing Status**: Visible at 28.4° altitude on bearing 272° W. Standing out spectacularly in the early dusk, well clear of the horizon haze.\n\n**Cosmic Insight**: Covered in dense, reflective carbon dioxide clouds, Venus reflects 70% of sunlight. It spins retrogradely, meaning the sun rises in the west.\n\n**Astronomer's Note**: Retained superb crescent detail tonight. Atmosphere is exceptionally steady at high levels, showing crisp termination bounds.",
    generationType: "static_fallback"
  }
];

function calculateSatelliteAltAz(
  obsLat: number,
  obsLng: number,
  satLat: number,
  satLng: number,
  satAltKm: number
) {
  const rEarth = 6371;
  const rObs = rEarth;
  const rSat = rEarth + satAltKm;
  
  const lat1Rad = (obsLat * Math.PI) / 180;
  const lng1Rad = (obsLng * Math.PI) / 180;
  const lat2Rad = (satLat * Math.PI) / 180;
  const lng2Rad = (satLng * Math.PI) / 180;
  
  const cosTheta = Math.sin(lat1Rad) * Math.sin(lat2Rad) + 
                    Math.cos(lat1Rad) * Math.cos(lat2Rad) * Math.cos(lng2Rad - lng1Rad);
  const theta = Math.acos(Math.max(-1, Math.min(1, cosTheta)));
  
  const y = Math.sin(lng2Rad - lng1Rad) * Math.cos(lat2Rad);
  const x = Math.cos(lat1Rad) * Math.sin(lat2Rad) - Math.sin(lat1Rad) * Math.cos(lat2Rad) * Math.cos(lng2Rad - lng1Rad);
  
  let bearingRad = Math.atan2(y, x);
  if (bearingRad < 0) bearingRad += 2 * Math.PI;
  const azimuth = (bearingRad * 180) / Math.PI;
  
  const dSq = rObs * rObs + rSat * rSat - 2 * rObs * rSat * cosTheta;
  const d = Math.sqrt(dSq);
  
  const numElev = rSat * cosTheta - rObs;
  const denElev = rSat * Math.sin(theta);
  const elevRad = Math.atan2(numElev, Math.max(0.0001, denElev));
  const altitude = (elevRad * 180) / Math.PI;
  
  return {
    altitude: parseFloat(altitude.toFixed(2)),
    azimuth: parseFloat(azimuth.toFixed(2)),
    rangeKm: parseFloat(d.toFixed(1))
  };
}

export default function App() {
  const { globalObserverLocation, setGlobalObserverLocation } = useObserver();

  // Map globalObserverLocation from context to target Observer format smoothly
  const observer: Observer = {
    name: globalObserverLocation.name,
    latitude: globalObserverLocation.lat,
    longitude: globalObserverLocation.lng,
    elevationM: globalObserverLocation.elevationM
  };

  const setObserver = (newObs: Observer) => {
    setGlobalObserverLocation({
      name: newObs.name,
      lat: newObs.latitude,
      lng: newObs.longitude,
      elevationM: newObs.elevationM
    });
  };

  // Time machine values
  const [currentTime, setCurrentTime] = useState<number>(Date.now());
  const [timeOffsetHours, setTimeOffsetHours] = useState<number>(0);

  // Computed active warped simulation time
  const activeTime = useMemo(() => {
    return currentTime + (timeOffsetHours * 3600 * 1000);
  }, [currentTime, timeOffsetHours]);

  // Calculate sunrise/sunset for current location and date
  const { sunrise, sunset } = useMemo(() => {
    const dateStr = new Date(activeTime).toDateString();
    return getSunriseSunset(observer.latitude, observer.longitude, dateStr);
  }, [observer.latitude, observer.longitude, activeTime]);

  const [timeMultiplier, setTimeMultiplier] = useState<number>(1); // 1 = Realtime, 10 = Fast, 300 = Warp
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  // Telemetries spectrum state
  const [planets, setPlanets] = useState<CelestialObject[]>([]);
  const [satellites, setSatellites] = useState<CelestialObject[]>([]);
  const [iss, setIss] = useState<CelestialObject | null>(null);
  
  // Selections
  const [selectedObject, setSelectedObject] = useState<CelestialObject | null>(null);
  const selectedObjectIdRef = useRef<string | null>(null);
  const hasSetInitialSelectionRef = useRef(false);

  useEffect(() => {
    selectedObjectIdRef.current = selectedObject?.id || null;
  }, [selectedObject]);

  const [activeFilter, setActiveFilter] = useState<'all' | 'planets' | 'constellations' | 'satellites'>('all');
  
  // Custom States for 4 New Features:
  const [bortleScale, setBortleScale] = useState<number>(3); // Feature 1: Bortle Light Pollution scale (Class 1 to 9)
  const [sunlight, setSunlight] = useState(true);
  const [nightVision, setNightVision] = useState<boolean>(false); // Night Vision mode state
  const [soundEnabled, setSoundEnabled] = useState<boolean>(false);

  // Play sonar lock chime on sound-enabled target selections
  useEffect(() => {
    if (soundEnabled && selectedObject) {
      synth.playSonarLock();
    }
  }, [selectedObject?.id, soundEnabled]);

  const prevVisibleRef = useRef<boolean | null>(null);

  // Play chimes when the selected object crosses the local horizon
  useEffect(() => {
    if (!soundEnabled || !selectedObject || !selectedObject.localCoordinates) {
      prevVisibleRef.current = null;
      return;
    }
    const isCurrentlyVisible = selectedObject.localCoordinates.altitude > 0;
    if (prevVisibleRef.current !== null && isCurrentlyVisible !== prevVisibleRef.current) {
      synth.playHorizonChirp(isCurrentlyVisible);
    }
    prevVisibleRef.current = isCurrentlyVisible;
  }, [selectedObject?.localCoordinates?.altitude, soundEnabled, selectedObject?.id]);
  
  // Logs & Tabs swaps
  const [savedLogs, setSavedLogs] = useState<ObsLog[]>(DEFAULT_LOGS);

  // Weather query state
  const [cloudCover, setCloudCover] = useState<number | null>(null);
  const [temperature, setTemperature] = useState<number | null>(null);
  const [humidity, setHumidity] = useState<number | null>(null);

  // Fetch current cloud cover when the globalObserverLocation coordinates shift
  useEffect(() => {
    if (
      typeof globalObserverLocation.lat !== 'number' || 
      typeof globalObserverLocation.lng !== 'number' || 
      isNaN(globalObserverLocation.lat) || 
      isNaN(globalObserverLocation.lng)
    ) {
      return;
    }
    let active = true;
    const fetchWeather = async () => {
      try {
        const { lat, lng } = globalObserverLocation;
        let data: { cloudCover?: number; temperature?: number; humidity?: number } | null = null;
        try {
          if (!import.meta.env.VITE_STATIC) {
            const res = await fetch(`/api/weather?lat=${lat}&lng=${lng}`);
            if (res.ok) data = await res.json();
          }
        } catch {}
        // no server (GitHub Pages): ask Open-Meteo directly, it allows browser requests
        if (!data) {
          const om = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,relative_humidity_2m,cloud_cover`);
          if (om.ok) {
            const c = (await om.json()).current ?? {};
            data = { cloudCover: c.cloud_cover, temperature: c.temperature_2m, humidity: c.relative_humidity_2m };
          }
        }
        if (data && active) {
          if (typeof data.cloudCover === 'number') {
            setCloudCover(data.cloudCover);
          }
          if (typeof data.temperature === 'number') {
            setTemperature(data.temperature);
          }
          if (typeof data.humidity === 'number') {
            setHumidity(data.humidity);
          }
        }
      } catch (err) {
        console.error("Failed to fetch location weather:", err);
      }
    };
    fetchWeather();
    return () => {
      active = false;
    };
  }, [globalObserverLocation.lat, globalObserverLocation.lng]);

  // Ground station calendar clock incrementer
  useEffect(() => {
    if (timeMultiplier === 0) return; // Paused

    // perf: real time only needs 1 tick/s; warp ticks faster so motion stays fluid
    const intervalMs = timeMultiplier === 1 ? 1000 : 100;
    const multiplier = timeMultiplier === 300 ? 600 : timeMultiplier;
    const stepMs = intervalMs * multiplier;

    timerRef.current = setInterval(() => {
      setCurrentTime((prev) => prev + stepMs);
    }, intervalMs);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [timeMultiplier]);

  // Main telemetry fetching mechanism
  useEffect(() => {
    // High performance mode: if time is running, compute positions locally
    // in 20fps instead of saturating the network with repetitive back-to-back requests.
    if (timeMultiplier !== 0) {
      // one recompute per frame: calling it synchronously here set 4 states after every slider step,
      // and fast key repeats stacked those nested sync commits past React's update-depth limit
      const raf = requestAnimationFrame(() => executeLocalBackupTelemetry(activeTime));
      return () => cancelAnimationFrame(raf);
    }

    const fetchTelemetry = async () => {
      try {
        const queryParams = `?t=${activeTime}&lat=${observer.latitude}&lng=${observer.longitude}`;
        
        const [planetsRes, satellitesRes, issRes] = await Promise.all([
          fetch(`/api/planets${queryParams}`).then(r => r.json()),
          fetch(`/api/satellites${queryParams}`).then(r => r.json()),
          fetch(`/api/iss${queryParams}`).then(r => r.json())
        ]);

        if (planetsRes?.planets) {
          setPlanets(planetsRes.planets);
        }
        if (satellitesRes?.satellites) {
          setSatellites(satellitesRes.satellites);
        }
        if (issRes) {
          setIss(issRes);
        }

        // Keep current selected object updated with live recalculations
        const latestSelectedId = selectedObjectIdRef.current;
        if (latestSelectedId) {
          if (latestSelectedId === 'iss' && issRes) {
            setSelectedObject(issRes);
          } else if (planetsRes?.planets && planetsRes.planets.some((p: any) => p.id === latestSelectedId)) {
            const updated = planetsRes.planets.find((p: any) => p.id === latestSelectedId);
            if (updated) setSelectedObject(updated);
          } else if (satellitesRes?.satellites && satellitesRes.satellites.some((s: any) => s.id === latestSelectedId)) {
            const updated = satellitesRes.satellites.find((s: any) => s.id === latestSelectedId);
            if (updated) setSelectedObject(updated);
          } else {
            // If it's a constellation, do not overwrite it with null
          }
          hasSetInitialSelectionRef.current = true;
        } else if (issRes && !hasSetInitialSelectionRef.current) {
          // Default to ISS initially
          setSelectedObject(issRes);
          selectedObjectIdRef.current = 'iss';
          hasSetInitialSelectionRef.current = true;
        }

      } catch (err) {
        console.warn("Express server endpoints loading. Executing local telemetry calculation backup...", err);
        // Robust Client-Side calculation fallback in case of connection or boot delay
        executeLocalBackupTelemetry(activeTime);
      }
    };

    const debounceTimer = setTimeout(() => {
      fetchTelemetry();
    }, 150);

    return () => clearTimeout(debounceTimer);
  }, [activeTime, observer.latitude, observer.longitude]);

  // Real-time ISS tracking background poll mechanism (triggered every 5 seconds)
  useEffect(() => {
    // Disabled background poll during time ticks to prevent duplicate server queries, network flooding,
    // and telemetry state conflicts. Client-side SGP4 recalculations handle this cleanly at 20fps.
    return;
  }, []);

  // Client-side math calculators as a bulletproof loading backup
  const executeLocalBackupTelemetry = (time: number = activeTime) => {
    // Planets ra/dec estimations
    const mockPlanets = [
      { id: "sun", name: "Sun", type: "star" as const, color: "#FDB813", size: 12, ra: 45, dec: 15, magnitude: -26.74, description: "The star at the center of the Solar System." },
      { id: "moon", name: "Moon", type: "satellite" as const, color: "#f4eedf", size: 8, ra: 120, dec: 5, magnitude: -12.74, description: "Earth's only natural satellite in synchronous rotation." },
      { id: "mars", name: "Mars", type: "planet" as const, color: "#E27B58", size: 5, ra: 210, dec: -10, magnitude: -1.5, description: "The dusty, cold desert world with a thin atmospheric shell." },
      { id: "venus", name: "Venus", type: "planet" as const, color: "#E3BB76", size: 6, ra: 85, dec: 22, magnitude: -4.4, description: "The hottest world in our solar matrix, shrouded in thick yellow clouds." },
      { id: "jupiter", name: "Jupiter", type: "planet" as const, color: "#D4A373", size: 10, ra: 315, dec: -15, magnitude: -2.7, description: "The massive gas giant star system, famous for its Galilean moons." }
    ].map(p => {
      const altAz = calculateLocalAltAz(observer.latitude, observer.longitude, p.ra, p.dec, time);
      return { ...p, localCoordinates: altAz };
    });

    setPlanets(mockPlanets);

    // ISS Orbit tracking
    const issPos = getIssPositionAtTime(time);
    const issAltAz = calculateSatelliteAltAz(
      observer.latitude,
      observer.longitude,
      issPos.latitude,
      issPos.longitude,
      issPos.altitude || 418.5
    );

    const mockIss: CelestialObject = {
      id: "iss",
      name: "ISS (International Space Station)",
      type: "satellite",
      color: "#ef4444",
      size: 7,
      coordinates: issPos,
      localCoordinates: issAltAz,
      description: "Joint human orbital structure flying at 418km height.",
      magnitude: -2.0,
      inclination: 51.64,
      period: 5560,
      altitude: 418.5
    };

    setIss(mockIss);

    // Mock Satellites
    const mockSats = [
      { id: "mangalyaan", name: "Mangalyaan (Mars Orbiter)", color: "#f87171", lat: 10, lng: -45, magnitude: 3.8, description: "India's landmark Mars Orbiter Mission (MOM).", inclination: 19.2, period: 5520, altitude: 430 },
      { id: "aditya-l1", name: "Aditya-L1 Solar Probe", color: "#fbbf24", lat: -15, lng: 30, magnitude: 4.2, description: "India's first space-based observatory probing solar wind.", inclination: 7.3, period: 6100, altitude: 950 },
      { id: "cartosat-3", name: "Cartosat-3", color: "#38bdf8", lat: 45, lng: 110, magnitude: 2.5, description: "Advanced Indian earth observation satellite carrying high-precision optical mapping sensors.", inclination: 97.9, period: 5820, altitude: 509 },
      { id: "aryabhata", name: "Aryabhata", color: "#7cc4ff", lat: 25, lng: 75, magnitude: 4.5, description: "India's historic first satellite launched in 1975.", inclination: 50.7, period: 5780, altitude: 560 },
      { id: "hst", name: "Hubble Space Telescope", color: "#93C5FD", lat: 20, lng: -140, magnitude: 1.5, description: "Fabulous cosmic observatory orbiting Earth since 1990.", inclination: 28.47, period: 5760, altitude: 540 },
      { id: "starlink-1", name: "Starlink Tracker-A", color: "#A7F3D0", lat: 51, lng: -10, magnitude: 2.8, description: "SpaceX telecommunication satellite constellation component.", inclination: 53.0, period: 5400, altitude: 550 },
      { id: "starlink-2", name: "Starlink Tracker-B", color: "#A7F3D0", lat: 51.5, lng: -12, magnitude: 3.0, description: "SpaceX telecommunication satellite constellation component.", inclination: 53.0, period: 5400, altitude: 545 },
      { id: "noaa-19", name: "NOAA-19 Weather", color: "#FDE68A", lat: -35, lng: 120, magnitude: 3.5, description: "Polar-orbiting environmental weather tracking satellite.", inclination: 99.2, period: 5940, altitude: 860 },
      { id: "envisat", name: "Envisat Spacecraft", color: "#F3A7F2", lat: -60, lng: 15, magnitude: 2.1, description: "Large active research spacecraft monitoring climate change parameters.", inclination: 98.54, period: 6000, altitude: 790 },
      { id: "tiangong", name: "Tiangong Space Station", color: "#f43f5e", lat: 39, lng: 116, magnitude: 1.5, description: "China's multi-module space station in low Earth orbit, active since 2021.", inclination: 41.5, period: 5500, altitude: 389 },
      { id: "jwst", name: "James Webb Telescope", color: "#fb7185", lat: -2, lng: -60, magnitude: 5.5, description: "NASA/ESA/CSA premier infrared cosmic observatory.", inclination: 39.0, period: 6300, altitude: 1500 },
      { id: "iridium-180", name: "Iridium-180 Link", color: "#eab308", lat: 70, lng: -80, magnitude: 2.9, description: "Active communications satellite in low Earth orbit.", inclination: 86.4, period: 6010, altitude: 780 },
      { id: "aqua", name: "Aqua satellite", color: "#22c55e", lat: -50, lng: -120, magnitude: 3.2, description: "NASA scientific research satellite tracking global water cycles.", inclination: 98.2, period: 5930, altitude: 705 },
      { id: "terra", name: "Terra satellite", color: "#10b981", lat: 35, lng: -100, magnitude: 3.1, description: "NASA flagship Earth observation satellite monitoring land cover.", inclination: 98.3, period: 5940, altitude: 713 },
      { id: "meteosat-11", name: "Meteosat-11", color: "#06b6d4", lat: 0, lng: 0, magnitude: 4.8, description: "EUMETSAT high-orbit weather satellite providing continuous scans.", inclination: 1.3, period: 5120, altitude: 3578 }
    ].map((s, idx) => {
      const seed = idx + 1;
      const pos = getSatellitePosition(s.inclination, s.period, s.altitude, seed, time);

      const localCoords = calculateSatelliteAltAz(
        observer.latitude,
        observer.longitude,
        pos.latitude,
        pos.longitude,
        s.altitude
      );

      return {
        id: s.id,
        name: s.name,
        type: "satellite" as const,
        color: s.color,
        size: s.id === 'tiangong' ? 6 : 4,
        coordinates: { latitude: parseFloat(pos.latitude.toFixed(4)), longitude: parseFloat(pos.longitude.toFixed(4)) },
        localCoordinates: localCoords,
        description: s.description,
        magnitude: s.magnitude,
        inclination: s.inclination,
        period: s.period,
        altitude: s.altitude
      };
    });

    setSatellites(mockSats);

    // Set Selection
    const latestSelectedId = selectedObjectIdRef.current;
    let newSelectedObj: CelestialObject | null = null;
    if (latestSelectedId === 'iss') {
      newSelectedObj = mockIss;
    } else if (latestSelectedId) {
      newSelectedObj = mockSats.find(s => s.id === latestSelectedId) || 
                       mockPlanets.find(p => p.id === latestSelectedId) || 
                       null;
    }

    if (newSelectedObj) {
      setSelectedObject(newSelectedObj);
    } else if (!selectedObject && !hasSetInitialSelectionRef.current) {
      setSelectedObject(mockIss);
      selectedObjectIdRef.current = "iss";
    }
    hasSetInitialSelectionRef.current = true;
  };

  const calculateLocalAltAz = (lat: number, lng: number, ra: number, dec: number, time: number) => {
    const timeHr = (time / 3600000) % 24;
    const localSider = (timeHr * 15 + lng + 180) % 360;
    let ha = localSider - ra;
    if (ha < 0) ha += 360;
    
    const latRad = (lat * Math.PI) / 180;
    const decRad = (dec * Math.PI) / 180;
    const haRad = (ha * Math.PI) / 180;

    const sinAlt = Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad) * Math.cos(haRad);
    const alt = Math.asin(sinAlt) * 180 / Math.PI;

    return {
      altitude: parseFloat(alt.toFixed(1)),
      azimuth: parseFloat((ha % 360).toFixed(1))
    };
  };

  // Add observation log triggered by ObjectCard (Gemini)
  const handleAddNewLog = (object: CelestialObject, logContent: string, genType: 'zenith' | 'static_fallback' | 'intel') => {
    const newLog: ObsLog = {
      id: `log-${Date.now()}`,
      objectName: object.name,
      timestamp: new Date().toLocaleDateString() + " " + new Date().toLocaleTimeString('en-US', { hour12: false, hour: '2-digit', minute: '2-digit' }) + " UTC",
      latitude: observer.latitude,
      longitude: observer.longitude,
      content: logContent,
      generationType: genType
    };

    setSavedLogs(prev => [newLog, ...prev]);
  };

  // Handles clicking any node on Star map, Globe, or Lists
  const handleSelectObject = (obj: CelestialObject | null) => {
    if (obj && selectedObject && selectedObject.id === obj.id) {
      setSelectedObject(null);
      selectedObjectIdRef.current = null;
    } else {
      setSelectedObject(obj);
      selectedObjectIdRef.current = obj?.id || null;
    }
  };

  const fmtCoord = (v: number, pos: string, neg: string) => `${Math.abs(v).toFixed(2)}° ${v >= 0 ? pos : neg}`;
  const speeds: { value: number; label: string; icon?: typeof Play }[] = [
    { value: 0, label: 'Pause', icon: Pause },
    { value: 1, label: 'Live', icon: Play },
    { value: 10, label: '10×', icon: FastForward },
    { value: 300, label: 'Warp' },
  ];

  // Globe data: positions every tick, orbit tracks once a minute
  const trackMinute = Math.floor(activeTime / 60000);
  const tracks = useMemo(() => {
    const t0 = trackMinute * 60000;
    const out: Record<string, [number, number][]> = { iss: getIssFuturePath(t0) };
    satellites.forEach((s, idx) => {
      if (!s.period || !s.inclination) return;
      const pts: [number, number][] = [];
      for (let k = 0; k <= 90; k++) {
        const p = getSatellitePosition(s.inclination, s.period, s.altitude ?? 500, idx + 1, t0 + (k / 90 - 0.5) * s.period * 1000);
        pts.push([p.latitude, p.longitude]);
      }
      out[s.id] = pts;
    });
    return out;
  }, [trackMinute, satellites.length]);
  const globeSats: GlobeSat[] = useMemo(() => {
    const list = [...(iss ? [iss] : []), ...satellites];
    return list.filter((s) => s.coordinates).map((s) => ({
      id: s.id, name: s.name, color: s.color,
      lat: s.coordinates!.latitude, lng: s.coordinates!.longitude,
      altKm: s.id === 'iss' ? (s.coordinates as any).altitude ?? 420 : s.altitude ?? 500,
      // only the selected object and the ISS draw their orbit, so the globe stays readable
      track: s.id === selectedObject?.id || s.id === 'iss' ? tracks[s.id] : undefined,
    }));
  }, [iss, satellites, tracks, selectedObject?.id]);

  return (
    <div className={`min-h-screen flex flex-col font-sans ${nightVision ? 'night-vision' : ''}`} id="zenith-app-root">
      <div className="relative">
        {/* One stage: the live Earth fills the screen, everything that changes it sits on it */}
        <section className="relative h-[680px] md:h-[88svh] md:min-h-[640px] md:max-h-[940px] overflow-hidden bg-[#03070f]" aria-label="3D globe">
          {/* starts below the header so the logo and status line never sit on the globe or its orbit ring */}
          <div className="absolute inset-x-0 top-28 bottom-0 lg:right-[420px] xl:right-[460px]">
          <Globe3D
            time={activeTime}
            observer={{ lat: observer.latitude, lng: observer.longitude }}
            sats={globeSats}
            sunlight={sunlight}
            selectedId={selectedObject?.id ?? null}
            onSelectSat={(id) => {
              const obj = id === 'iss' ? iss : satellites.find((s) => s.id === id);
              if (obj) handleSelectObject(obj);
            }}
            onPickLocation={(lat, lng) => setObserver({ name: `Pinned spot (${lat.toFixed(2)}, ${lng.toFixed(2)})`, latitude: lat, longitude: lng, elevationM: 100 })}
          />
          </div>
          <span className="shooting-star" aria-hidden="true" />

          <div className="pointer-events-none absolute inset-x-0 top-0 lg:right-[420px] xl:right-[460px] px-4 pt-6 flex flex-col items-center text-center gap-2">
            <a href={import.meta.env.BASE_URL} className="pointer-events-auto flex items-center gap-2" aria-label="Zenith home">
              <ZenithMark size={34} />
              <span className="font-display text-[30px] leading-none font-semibold">zenith</span>
            </a>
            <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 text-sm">
              <span className="flex items-center gap-1.5">
                <MapPin className="w-3.5 h-3.5 text-yolk" />
                <span className="text-chalk">{observer.name}</span>
              </span>
              <span className="flex items-center gap-2 text-chalk font-semibold tabular-nums">
                {timeMultiplier === 1 && timeOffsetHours === 0 && <span className="live-dot" title="Live" />}
                {new Date(activeTime).toUTCString().slice(17, 25)} UTC
              </span>
              <span className="text-haze hidden sm:flex items-center gap-3">
                <span className="flex items-center gap-1"><Sun className="w-3.5 h-3.5 text-yolk" />{sunrise}</span>
                <span className="flex items-center gap-1"><Moon className="w-3.5 h-3.5" />{sunset}</span>
              </span>
            </div>
            <p className="text-xs text-haze">Drag to spin. Click a dot to follow it, or the Earth to stand there.</p>
          </div>

          {/* Clock, night vision and time travel: one bar along the bottom of the globe */}
          <div className="absolute inset-x-3 bottom-3 md:inset-x-6 md:bottom-6 lg:right-[444px] xl:right-[484px] flex flex-col gap-3 rounded-2xl border-2 border-line bg-night/85 px-4 py-3" id="temporal-warp-panel">
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-1 rounded-full border-2 border-line bg-night/90 p-1" role="group" aria-label="Clock speed">
                {speeds.map(({ value, label, icon: Icon }) => (
                  <button
                    key={value}
                    onClick={() => setTimeMultiplier(value)}
                    aria-pressed={timeMultiplier === value}
                    className={`flex items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer ${
                      timeMultiplier === value ? 'bg-yolk text-night' : 'text-haze hover:text-chalk'
                    }`}
                    title={value === 0 ? 'Freeze the sky' : value === 1 ? 'Real time' : `Run the sky ${value === 300 ? '600' : value}× faster`}
                  >
                    {Icon && <Icon className="w-3.5 h-3.5" />}
                    {label}
                  </button>
                ))}
              </div>
              <button
                onClick={() => setSunlight(!sunlight)}
                aria-pressed={sunlight}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  sunlight ? 'border-yolk text-yolk bg-night/90' : 'border-line bg-night/90 text-haze hover:text-chalk'
                }`}
                title={sunlight ? 'Showing day and night as they are right now. Click to light the whole Earth evenly' : 'Earth evenly lit. Click to show real day and night'}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>{sunlight ? 'Sunlight on' : 'Sunlight off'}</span>
              </button>
              <button
                onClick={() => setNightVision(!nightVision)}
                aria-pressed={nightVision}
                className={`flex items-center gap-1.5 rounded-full border-2 px-3 py-2 text-xs font-semibold transition-colors cursor-pointer ${
                  nightVision ? 'border-coral bg-coral text-night' : 'border-line bg-night/90 text-haze hover:text-chalk'
                }`}
                title="Turn the screen red to keep your eyes adjusted to the dark"
              >
                <Eye className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Night vision</span>
              </button>
            </div>
            <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
            <div className="flex items-baseline gap-2 shrink-0 sm:w-40">
              <span className="font-display text-lg font-semibold">Time travel</span>
              <span className={`text-sm font-semibold ${timeOffsetHours === 0 ? 'text-mint' : 'text-yolk'}`}>
                {timeOffsetHours === 0 ? 'Now' : `${timeOffsetHours > 0 ? '+' : '−'}${Math.abs(timeOffsetHours).toFixed(1)} h`}
              </span>
            </div>
            <div className="flex-1 flex flex-col gap-0.5">
              <input
                type="range" min="-12" max="12" step="0.1"
                value={timeOffsetHours}
                onChange={(e) => setTimeOffsetHours(parseFloat(e.target.value))}
                className="zrange w-full"
                style={{ ['--p' as string]: `${((timeOffsetHours + 12) / 24) * 100}%` }}
                id="time-warp-slider"
                aria-label="Shift the sky up to 12 hours back or forward"
              />
              <div className="flex justify-between text-xs text-haze"><span>12 h ago</span><span>Now</span><span>12 h ahead</span></div>
            </div>
            <button
              onClick={() => setTimeOffsetHours(0)}
              disabled={timeOffsetHours === 0}
              className="zbtn zbtn-yolk !py-1.5 !px-4 text-sm cursor-pointer self-start sm:self-auto disabled:opacity-40 disabled:cursor-not-allowed disabled:shadow-none"
              id="reset-warp-btn"
            >
              Back to now
            </button>
            </div>
          </div>
        </section>

        <aside className="px-4 md:px-8 pt-6 lg:p-0 lg:absolute lg:top-6 lg:right-6 lg:bottom-6 lg:w-[384px] xl:w-[424px] lg:overflow-y-auto" aria-label="Selected object">
          <div key={selectedObject?.id ?? 'none'} className="animate-swap">
          <ObjectCard
            object={selectedObject}
            observer={observer}
            onGenerateLog={handleAddNewLog}
            savedLogs={savedLogs}
            temperature={temperature}
            humidity={humidity}
            currentTime={activeTime}
            bortleScale={bortleScale}
          />
          </div>
        </aside>
      </div>

      {/* Two unequal columns, mirroring the stage above: wide content left, the sky chart right */}
      <main className="flex-1 px-4 md:px-8 pt-6 pb-8 max-w-[1600px] mx-auto w-full flex flex-col gap-6 lg:grid lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start" id="dashboard-main-grid">
      {(bortleScale >= 5 || (cloudCover !== null && cloudCover > 60)) && (
        <div className="lg:col-span-2">
          <div className="flex flex-col gap-2">
            {cloudCover !== null && cloudCover > 60 && (
              <div className="flex items-center gap-3 rounded-2xl border-2 border-coral/60 bg-coral/10 px-4 py-2.5 text-sm" id="weather-cloud-warning">
                <ShieldAlert className="w-4 h-4 text-coral shrink-0" />
                <span>It's {cloudCover}% cloudy here right now, so most of what's on the map will be hidden.</span>
              </div>
            )}
            {bortleScale >= 5 && (
              <div className="flex flex-wrap items-center gap-3 rounded-2xl border-2 border-yolk/60 bg-yolk/10 px-4 py-2.5 text-sm" id="dark-sky-alert-prompt">
                <ShieldAlert className="w-4 h-4 text-yolk shrink-0" />
                <span className="flex-1 min-w-[200px]">Bortle class {bortleScale} means a lot of glare. Only the brightest stars will show.</span>
                <button
                  onClick={() => { setObserver({ name: "Mauna Kea Observatory, Hawaii", latitude: 19.8206, longitude: -155.4681, elevationM: 4205 }); setBortleScale(1); }}
                  className="zbtn zbtn-yolk !py-1.5 !px-4 text-xs cursor-pointer"
                >
                  Move to Mauna Kea
                </button>
              </div>
            )}
          </div>
        </div>
      )}
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className="order-1 lg:order-none"><ObjectPanel
            planets={planets}
            satellites={satellites}
            iss={iss}
            selectedObjectId={selectedObject?.id || null}
            onSelectObject={handleSelectObject}
            activeFilter={activeFilter}
            setActiveFilter={setActiveFilter}
          /></div>
          <div className="order-3 lg:order-none"><FunFactPanel object={selectedObject} savedLogs={savedLogs} onGenerateLog={handleAddNewLog} /></div>
          <div className="order-6 lg:order-none"><SearchBar onLocationChange={setObserver} currentObserver={observer} /></div>
        </div>
        <div className="contents lg:flex lg:flex-col lg:gap-6">
          <div className="order-2 lg:order-none"><SkyView
            observer={observer}
            planets={planets}
            satellites={satellites}
            iss={iss}
            selectedObjectId={selectedObject?.id || null}
            onSelectObject={handleSelectObject}
            currentTime={activeTime}
            bortleScale={bortleScale}
            setBortleScale={setBortleScale}
            timeMultiplier={timeMultiplier}
          /></div>
          <div className="order-4 lg:order-none"><AtmosphericSuitability bortleScale={bortleScale} temperature={temperature} humidity={humidity} /></div>
        </div>
      </main>


      <footer className="px-4 md:px-8 py-5 border-t-2 border-line text-sm text-haze">
        <div className="max-w-[1600px] mx-auto flex flex-wrap items-center justify-between gap-2">
          <span>Observing from {observer.name}</span>
          <span>© {new Date().getFullYear()} Zenith. <a href={import.meta.env.BASE_URL} className="underline decoration-2 underline-offset-4 hover:text-chalk">About</a></span>
        </div>
      </footer>
    </div>
  );
}
