import { useState, useEffect } from 'react';
import { Sparkles, RefreshCw, Loader2, Database } from 'lucide-react';
import { CelestialObject, ObsLog } from '../types';

interface FunFactPanelProps {
  object: CelestialObject | null;
  savedLogs: ObsLog[];
  onGenerateLog: (object: CelestialObject, logContent: string, genType: 'zenith' | 'static_fallback' | 'intel') => void;
}

function getScientificFallbackFact(name: string): string {
  const n = name.toLowerCase();
  if (n.includes('sun')) {
    return "The Sun is a nearly perfect sphere of hot plasma, heated to incandescence by nuclear fusion reactions in its core. It radiates energy mainly as visible light, ultraviolet, and infrared radiation, providing the primary energy source for life on Earth.";
  }
  if (n.includes('moon')) {
    return "Earth's Moon is in synchronous rotation, meaning it always shows the same face to us. The dark plains are volcanic maria, while the lighter highlands represent the ancient lunar crust. It is crucial in stabilizing Earth's axial tilt and driving tidal currents.";
  }
  if (n.includes('venus')) {
    return "Venus is covered by an extremely dense atmosphere of carbon dioxide and sulfuric acid, causing a runaway greenhouse effect that makes it the hottest planet in the Solar System. It rotates retrogradely and extremely slowly.";
  }
  if (n.includes('mars')) {
    return "Mars is a cold desert world with a thin carbon dioxide atmosphere. It hosts Olympus Mons, the largest volcano in the Solar System, and Valles Marineris, a canyon system dwarfing the Grand Canyon. Iron oxide dust gives its surface its signature reddish tint.";
  }
  if (n.includes('jupiter')) {
    return "Jupiter is a massive gas giant over twice as massive as all other planets combined. It features a prominent storm system called the Great Red Spot, which has raged for centuries, and possesses dozens of moons, including the volcanically active Io and icy Europa.";
  }
  if (n.includes('iss') || n.includes('international space station')) {
    return "The International Space Station serves as a microgravity and space environment research laboratory in low Earth orbit. It orbits Earth roughly every 90 minutes at an altitude of 420 kilometers, hosting international scientific collaborations.";
  }
  if (n.includes('hubble') || n.includes('hst')) {
    return "The Hubble Space Telescope has been orbiting Earth since 1990, capturing ultra-deep optical, ultraviolet, and near-infrared views of the cosmos, free from atmospheric distortions. It has helped determine the rate of expansion of the universe.";
  }
  if (n.includes('mangalyaan')) {
    return "India's Mars Orbiter Mission (MOM), also called Mangalyaan, was launched in 2013 by ISRO. It made India the first nation to reach Martian orbit on its maiden attempt, studying the Martian atmosphere and surface morphology.";
  }
  if (n.includes('aditya')) {
    return "Aditya-L1 is India's first dedicated space mission to study the Sun. Positioned at the Lagrange Point 1 (L1), it provides continuous, unobstructed views of the solar corona, chromosphere, and solar wind particles.";
  }
  if (n.includes('cartosat')) {
    return "Cartosat-3 is an advanced earth observation satellite built by ISRO. It features a high spatial resolution of 25 cm, providing critical imagery for urban planning, infrastructure development, and disaster management.";
  }
  if (n.includes('aryabhata')) {
    return "Aryabhata was India's historic first satellite, launched in 1975. Named after the legendary 5th-century Indian astronomer, it conducted experiments in X-ray astronomy, aeronomy, and solar physics.";
  }
  if (n.includes('starlink')) {
    return "Starlink is a satellite constellation operated by SpaceX, providing global high-speed, low-latency broadband internet. Utilizing optical laser links in low Earth orbit, it aims to connect remote and underserved regions.";
  }
  return `Spectroscopic telemetry for ${name} shows stable albedo reflectance signatures. Thermal emission levels are within nominal parameters. Ground station reception remains clear.`;
}

export default function FunFactPanel({ object, savedLogs, onGenerateLog }: FunFactPanelProps) {
  const [loading, setLoading] = useState(false);
  const [errorStatus, setErrorStatus] = useState<string | null>(null);

  // Find existing logs for this object
  const objectLogs = object ? savedLogs.filter(log => log.objectName === object.name) : [];
  const [showAll, setShowAll] = useState(false);
  useEffect(() => setShowAll(false), [object?.id]);
  const latest = objectLogs[0];
  // split into sentences: the first is the hook, the rest become short facts
  const sentences = latest ? latest.content.replace(/\s+/g, ' ').trim().split(/(?<=[.!?])\s+(?=[A-Z0-9])/) : [];
  const lead = sentences[0] ?? '';
  const facts = sentences.slice(1);
  const sourceBadge = (log: ObsLog) => log.generationType === 'intel'
    ? <span className="text-mint text-xs font-semibold">Probe intel</span>
    : log.generationType === 'zenith'
      ? <span className="text-yolk text-xs font-semibold">From Wikipedia</span>
      : <span className="text-haze text-xs font-semibold">Preset data</span>;

  const handleRequestTelemetry = async () => {
    if (!object) return;
    setLoading(true);
    setErrorStatus(null);
    
    try {
      const response = import.meta.env.VITE_STATIC ? null : await fetch(`/api/intel?name=${encodeURIComponent(object.name)}`).catch(() => null);
      if (response?.ok) {
        const data = await response.json();
        onGenerateLog(object, data.content, data.generationType || 'intel');
        return;
      }
      // no server (GitHub Pages): Wikipedia's summary API allows browser requests
      const title = object.name.replace(/\s*\(.*\)\s*$/, '').trim();
      const wiki = await fetch(`https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(title)}`).catch(() => null);
      const extract = wiki?.ok ? (await wiki.json()).extract : null;
      onGenerateLog(object, extract || getScientificFallbackFact(object.name), extract ? 'zenith' : 'static_fallback');
    } catch (err: any) {
      console.error(err);
      onGenerateLog(object, getScientificFallbackFact(object.name), 'static_fallback');
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch fun fact (telemetry) on selection to directly provide fun fact
  useEffect(() => {
    if (object && objectLogs.length === 0 && !loading) {
      handleRequestTelemetry();
    }
  }, [object?.id, objectLogs.length]);

  if (!object) {
    return (
      <div className="bg-slate-950/60 border border-slate-900 rounded-xl p-5 shadow-2xl tabular-nums text-center text-slate-500 flex flex-col items-center justify-center" id="empty-fun-fact-panel">
        <Sparkles className="w-8 h-8 text-slate-700 mb-2" />
        <p className="text-sm font-semibold text-chalk">Nothing picked yet</p>
        <p className="text-xs text-slate-500 mt-1 max-w-[280px] leading-relaxed">Pick a planet, satellite or star group to read about it here.</p>
      </div>
    );
  }

  return (
    <div className="bg-slate-950/60 border border-slate-900 rounded-xl p-5 shadow-2xl tabular-nums " id="fun-fact-panel">
      <div className="flex items-center justify-between mb-2.5 border-b border-slate-900/60 pb-2">
        <div className="flex items-center gap-1.5 text-slate-300 text-sm font-semibold ">
          <Sparkles className="w-4 h-4 text-indigo-400 " />
          <span>About this object</span>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={handleRequestTelemetry}
            disabled={loading}
            className="text-xs tabular-nums font-semibold text-indigo-400 hover:text-indigo-300 transition-colors flex items-center gap-1 cursor-pointer bg-slate-900/40 px-2 py-0.5 rounded border border-indigo-500/20 disabled:opacity-50"
            title="Look it up again"
          >
            <RefreshCw className={`w-2.5 h-2.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <span className="text-xs text-slate-500 font-semibold ">{objectLogs.length} saved</span>
        </div>
      </div>

      {loading && objectLogs.length === 0 ? (
        <div className="flex items-center gap-2 py-6 text-sm text-haze">
          <Loader2 className="w-4 h-4 animate-spin text-yolk" />
          Looking up {object.name}…
        </div>
      ) : latest ? (
        // Read like a field note: the hook first, then short facts, the rest one click away
        <div className="flex flex-col gap-3" id={`log-${latest.id}`}>
          <p className="font-display text-xl leading-snug text-chalk select-text">{lead}</p>
          {facts.length > 0 && (
            <ul className="flex flex-col gap-2 text-sm leading-relaxed text-chalk/85 select-text">
              {(showAll ? facts : facts.slice(0, 2)).map((f, i) => (
                <li key={i} className="flex gap-3">
                  <span className="mt-[9px] h-1.5 w-1.5 shrink-0 rounded-full bg-yolk" aria-hidden="true" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-haze">
            <span className="flex items-center gap-2">{sourceBadge(latest)}<span>{latest.timestamp}</span></span>
            {facts.length > 2 && (
              <button onClick={() => setShowAll(!showAll)} className="font-semibold text-yolk hover:text-chalk cursor-pointer" aria-expanded={showAll}>
                {showAll ? 'Show less' : `Read ${facts.length - 2} more`}
              </button>
            )}
          </div>
          {objectLogs.length > 1 && (
            <details className="text-xs text-haze">
              <summary className="cursor-pointer font-semibold hover:text-chalk">Earlier notes ({objectLogs.length - 1})</summary>
              <div className="mt-2 flex flex-col gap-2 max-h-48 overflow-y-auto pr-1">
                {objectLogs.slice(1).map((log) => (
                  <p key={log.id} id={`log-${log.id}`} className="leading-relaxed text-chalk/75">
                    <span className="text-haze">{log.timestamp}. </span>{log.content}
                  </p>
                ))}
              </div>
            </details>
          )}
        </div>
      ) : (
        <p className="py-4 text-sm text-haze">Nothing saved for {object.name} yet. Press Refresh to look it up.</p>
      )}

      {errorStatus && (
        <p className="text-xs tabular-nums text-red-400/90 mt-2 bg-red-950/20 border border-red-900/30 p-2 rounded">
          ERROR: {errorStatus}
        </p>
      )}
    </div>
  );
}
