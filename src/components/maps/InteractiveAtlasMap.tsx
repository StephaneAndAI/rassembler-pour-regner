import { useRef, useState } from 'react';
import { ZoomIn, ZoomOut, RotateCcw, MapPin } from 'lucide-react';
import type { GameState, MapScale } from '../../engine/types';
import { PARIS_POWER_HUBS } from '../../engine/constants';
import worldData from '../../data/maps/worldPaths.json';
import franceData from '../../data/maps/francePaths.json';
import parisData from '../../data/maps/parisPaths.json';

interface InteractiveAtlasMapProps {
  game: GameState;
  onSelectTarget: (scale: MapScale, code: string) => void;
  onChangeScale: (scale: MapScale) => void;
}

export function InteractiveAtlasMap({
  game,
  onSelectTarget,
  onChangeScale,
}: InteractiveAtlasMapProps) {
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const dragRef = useRef<{ active: boolean; x: number; y: number }>({ active: false, x: 0, y: 0 });

  const scale = game.activeScale;
  const selected = game.selectedMapTarget;

  const resetView = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  };

  const handleZoom = (delta: number) => {
    setZoom((z) => Math.max(1, Math.min(4, Number((z + delta).toFixed(2)))));
  };

  const crisisByRegion = new Map<string, string>();
  for (const c of game.activeCrises) {
    for (const rc of c.regionCodes) {
      crisisByRegion.set(rc, c.type);
    }
  }

  const crisisColor = (type: string | undefined): string | null => {
    switch (type) {
      case 'gilets_jaunes':
      case 'manifestations':
        return '#FACC15';
      case 'incendies':
      case 'secheresse':
        return '#EF4444';
      case 'inondations':
        return '#38BDF8';
      case 'pandemie':
        return '#A855F7';
      default:
        return null;
    }
  };

  const viewBox =
    scale === 'international'
      ? worldData.viewBox
      : scale === 'paris'
        ? parisData.viewBox
        : franceData.viewBox;

  return (
    <div
      data-testid="interactive-atlas-map"
      data-scale={scale}
      className="relative overflow-hidden rounded-2xl border border-slate-800 bg-[#070B14]"
    >
      {/* Zoom controls */}
      <div className="absolute right-3 top-3 z-10 flex flex-col gap-1.5">
        <button
          type="button"
          aria-label="Zoom avant"
          data-testid="map-zoom-in"
          onClick={() => handleZoom(0.5)}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800"
        >
          <ZoomIn className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Zoom arrière"
          data-testid="map-zoom-out"
          onClick={() => handleZoom(-0.5)}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800"
        >
          <ZoomOut className="h-4 w-4" />
        </button>
        <button
          type="button"
          aria-label="Réinitialiser la vue"
          data-testid="map-zoom-reset"
          onClick={resetView}
          className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90 text-slate-200 hover:bg-slate-800"
        >
          <RotateCcw className="h-4 w-4" />
        </button>
      </div>

      {/* Legend */}
      <div className="absolute bottom-3 left-3 z-10 flex flex-wrap items-center gap-2 rounded-lg border border-slate-800 bg-slate-950/85 px-2.5 py-1.5 text-[11px] text-slate-300">
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-yellow-400" /> Gilets Jaunes
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-red-500" /> Incendies/Crise
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-sky-400" /> Inondations
        </span>
        <span className="flex items-center gap-1">
          <span className="h-2.5 w-2.5 rounded-full bg-purple-500" /> Pandémie
        </span>
      </div>

      <svg
        viewBox={viewBox}
        role="img"
        aria-label={`Carte interactive — échelle ${scale}`}
        className="h-[340px] w-full select-none touch-none sm:h-[420px]"
        onPointerDown={(e) => {
          dragRef.current = { active: true, x: e.clientX - pan.x, y: e.clientY - pan.y };
        }}
        onPointerMove={(e) => {
          if (!dragRef.current.active || zoom <= 1) return;
          setPan({
            x: Math.max(-220, Math.min(220, e.clientX - dragRef.current.x)),
            y: Math.max(-180, Math.min(180, e.clientY - dragRef.current.y)),
          });
        }}
        onPointerUp={() => {
          dragRef.current.active = false;
        }}
        onPointerLeave={() => {
          dragRef.current.active = false;
        }}
      >
        <g transform={`translate(${pan.x}, ${pan.y}) scale(${zoom})`}>
          {/* SCALE 1: INTERNATIONAL (177 COUNTRIES + 8 DOSSIERS) */}
          {scale === 'international' && (
            <g data-testid="world-map-layer">
              {worldData.countries.map((c) => {
                const isFrance = c.id === '250';
                return (
                  <path
                    key={c.id}
                    d={c.d}
                    fill={isFrance ? '#1D4ED8' : '#1E293B'}
                    stroke="#334155"
                    strokeWidth={0.6}
                    className="cursor-pointer transition-colors hover:fill-sky-900"
                    onClick={() => {
                      if (isFrance) {
                        onChangeScale('national');
                      } else {
                        onSelectTarget('international', c.id);
                      }
                    }}
                  >
                    <title>{c.name}</title>
                  </path>
                );
              })}

              {worldData.dossiers.map((anchor) => {
                const dossier = game.presidency.dossiers.find((d) => d.id === anchor.id);
                if (!dossier) return null;
                const fill =
                  dossier.status === 'war' || dossier.status === 'crisis'
                    ? '#EF4444'
                    : dossier.status === 'tense'
                      ? '#F59E0B'
                      : '#10B981';
                return (
                  <g
                    key={anchor.id}
                    transform={`translate(${anchor.xy[0]}, ${anchor.xy[1]})`}
                    className="cursor-pointer"
                    data-testid={`world-dossier-pin-${anchor.id}`}
                    onClick={() => onSelectTarget('international', anchor.id)}
                  >
                    <circle r={22} fill="transparent" />
                    <circle r={10} fill={fill} opacity={0.25} className="animate-pulse-ring" />
                    <circle
                      r={6}
                      fill={fill}
                      stroke={selected === anchor.id ? '#FFFFFF' : '#090D16'}
                      strokeWidth={2}
                    />
                    <title>{`${dossier.title} (${dossier.zoneLabel} — Tension ${dossier.tension}%)`}</title>
                  </g>
                );
              })}
            </g>
          )}

          {/* SCALE 2: NATIONAL FRANCE (18 REGIONS + 5 DROM INSETS) */}
          {scale === 'national' && (
            <g data-testid="france-map-layer">
              <path
                d={franceData.compositionBorders}
                fill="none"
                stroke="#334155"
                strokeDasharray="4 4"
                strokeWidth={1.2}
              />
              {franceData.regions.map((r) => {
                const cType = crisisByRegion.get(r.code);
                const cColor = crisisColor(cType);
                const isSel = selected === r.code;
                const fill = cColor
                  ? cColor
                  : isSel
                    ? '#0284C7'
                    : r.code === '11'
                      ? '#1E3A8A'
                      : '#1E293B';
                return (
                  <g key={r.code}>
                    <path
                      d={r.d}
                      data-testid={`france-region-${r.code}`}
                      fill={fill}
                      fillOpacity={cColor ? 0.72 : 0.95}
                      stroke={isSel ? '#38BDF8' : '#475569'}
                      strokeWidth={isSel ? 2.2 : 1}
                      className="cursor-pointer transition-colors hover:fill-sky-800"
                      onClick={() => {
                        onSelectTarget('national', r.code);
                      }}
                    >
                      <title>{r.name}</title>
                    </path>
                    {cColor && (
                      <circle
                        cx={r.centroid[0]}
                        cy={r.centroid[1]}
                        r={12}
                        fill={cColor}
                        opacity={0.45}
                        className="animate-pulse-ring pointer-events-none"
                      />
                    )}
                  </g>
                );
              })}

              {/* Campaign visit markers */}
              {game.campaign.visits.slice(0, 5).map((v) => {
                const reg = franceData.regions.find((r) => r.code === v.regionCode);
                if (!reg) return null;
                return (
                  <circle
                    key={v.id}
                    cx={reg.centroid[0]}
                    cy={reg.centroid[1]}
                    r={5}
                    fill="#38BDF8"
                    stroke="#090D16"
                    strokeWidth={1.5}
                    className="pointer-events-none"
                  />
                );
              })}
            </g>
          )}

          {/* SCALE 3: PARIS (20 ARRONDISSEMENTS + 12 POWER HUBS) */}
          {scale === 'paris' && (
            <g data-testid="paris-map-layer">
              {parisData.arrondissements.map((arr) => (
                <path
                  key={arr.code}
                  d={arr.d}
                  fill="#162033"
                  stroke="#334155"
                  strokeWidth={1.2}
                >
                  <title>{arr.name}</title>
                </path>
              ))}

              {parisData.hubs.map((hub) => {
                const meta = PARIS_POWER_HUBS.find((h) => h.id === hub.id);
                if (!meta) return null;
                const isSel = selected === hub.id;
                const fill =
                  meta.category === 'executive'
                    ? '#38BDF8'
                    : meta.category === 'parliament'
                      ? '#F59E0B'
                      : meta.category === 'media'
                        ? '#A855F7'
                        : meta.category === 'street'
                          ? '#EF4444'
                          : '#10B981';
                return (
                  <g
                    key={hub.id}
                    transform={`translate(${hub.xy[0]}, ${hub.xy[1]})`}
                    className="cursor-pointer"
                    data-testid={`paris-hub-${hub.id}`}
                    onClick={() => onSelectTarget('paris', hub.id)}
                  >
                    <circle r={22} fill="transparent" />
                    <circle
                      r={isSel ? 9 : 6.5}
                      fill={fill}
                      stroke={isSel ? '#FFFFFF' : '#090D16'}
                      strokeWidth={2}
                    />
                    <text
                      y={-12}
                      textAnchor="middle"
                      fill="#E2E8F0"
                      fontSize={10}
                      fontWeight={600}
                      className="pointer-events-none select-none"
                    >
                      {meta.shortName}
                    </text>
                    <title>{`${meta.name} (${meta.arrondissement}) — ${meta.roleFr}`}</title>
                  </g>
                );
              })}
            </g>
          )}
        </g>
      </svg>

      {/* Quick drill-down hint */}
      <div className="flex items-center justify-between border-t border-slate-800 bg-[#0b1120] px-3 py-1.5 text-[11px] text-slate-400">
        <span className="flex items-center gap-1">
          <MapPin className="h-3.5 w-3.5 text-sky-400" />
          {scale === 'international'
            ? 'Cliquez sur la France pour zoomer au niveau national, ou sur un point géopolitique.'
            : scale === 'national'
              ? '18 régions (dont 5 DROM en encart). Cliquez une région pour organiser un déplacement.'
              : '12 lieux de pouvoir parisiens (Élysée, Matignon, Assemblée, Bercy, Studios TV…).'}
        </span>
        <span className="tabular-nums text-slate-500">Zoom {zoom.toFixed(1)}×</span>
      </div>
    </div>
  );
}
