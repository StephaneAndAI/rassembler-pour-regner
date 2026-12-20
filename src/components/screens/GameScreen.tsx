import { useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Building2,
  Coins,
  Compass,
  Flame,
  Globe2,
  HeartPulse,
  Landmark,
  Leaf,
  Megaphone,
  MessageSquareText,
  Newspaper,
  Radio,
  Scale,
  Shield,
  TrendingUp,
  Tv,
  Users,
} from 'lucide-react';
import type { MapScale, MinisterialPoleId } from '../../engine/types';
import { FRENCH_REGIONS, PARIS_POWER_HUBS } from '../../engine/constants';
import { LAWS_CATALOG, computeMajoritySeats } from '../../engine/presidency';
import { MINISTERIAL_POLES } from '../../data/cabinetPool';
import { interpolatePersonTokens, resolvePerson } from '../../data/personRegistry';
import type { GameStoreHook } from '../../store/useGameStore';
import { AppShell } from '../layout/AppShell';
import { Badge } from '../common/Badge';
import { MetricGauge } from '../common/MetricGauge';
import { InteractiveAtlasMap } from '../maps/InteractiveAtlasMap';
import { DecisionModal, FreeTextModal } from '../modals/DecisionModal';

export function GameScreen({ storeHook }: { storeHook: GameStoreHook }) {
  const game = storeHook((s) => s.game);
  const personNameMode = storeHook((s) => s.preferences.personNameMode);
  const setActiveScale = storeHook((s) => s.setActiveScale);
  const dispatchAction = storeHook((s) => s.dispatchAction);

  const [freeTextOpen, setFreeTextOpen] = useState(false);
  const [selectedRegion, setSelectedRegion] = useState('11');
  const [govTab, setGovTab] = useState<'parliament' | 'cabinet' | 'bercy' | 'diplomacy'>('parliament');
  const [debateFreeText, setDebateFreeText] = useState('');

  const ind = game.indicators;
  const intl = game.international;
  const d = game.metricsDeltaTick;
  const isPresidency = game.phase === 'presidency';
  const activeDecision = game.pendingDecisions[0] ?? null;

  const scales: ReadonlyArray<{ id: MapScale; label: string; badge: number }> = [
    {
      id: 'international',
      label: 'Monde',
      badge: game.presidency.dossiers.filter((dos) => dos.pendingAction || dos.tension >= 70).length,
    },
    {
      id: 'national',
      label: 'France',
      badge: game.activeCrises.filter((c) => c.scale === 'national').length,
    },
    {
      id: 'paris',
      label: 'Paris',
      badge: game.pendingDecisions.length + game.activeRumors.length,
    },
  ];

  const leftPanel = (
    <section
      data-testid="metrics-panel"
      aria-label="Jauges nationales et piliers internationaux"
      className="space-y-3"
    >
      <div className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Indicateurs nationaux
        </h2>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
          <MetricGauge testId="gauge-popularite" label="Popularité" value={ind.popularite} delta={d.popularite} icon={<Users className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-financesPubliques" label="Finances publiques" value={ind.financesPubliques} delta={d.financesPubliques} icon={<Coins className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-economie" label="Économie & Emploi" value={ind.economie} delta={d.economie} icon={<TrendingUp className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-tensionSociale" label="Tension sociale" value={ind.tensionSociale} delta={d.tensionSociale} inverted icon={<Flame className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-sante" label="Santé publique" value={ind.santePublique} delta={d.santePublique} icon={<HeartPulse className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-securite" label="Sécurité intérieure" value={ind.securite} delta={d.securite} icon={<Shield className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-ecologie" label="Écologie & Climat" value={ind.ecologie} delta={d.ecologie} icon={<Leaf className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-credibilite" label="Crédibilité" value={ind.credibilite} delta={d.credibilite} icon={<Scale className="h-3.5 w-3.5" />} compact />
        </div>
      </div>

      <div className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3">
        <h2 className="mb-2.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          Piliers internationaux
        </h2>
        <div className="space-y-2">
          <MetricGauge testId="gauge-unionEuropeenne" label="Union européenne" value={intl.relationsUE} delta={d.relationsUE} accent="cyan" icon={<Globe2 className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-alliancesOccidentales" label="Alliances & Défense" value={intl.alliancesDefense} delta={d.alliancesDefense} accent="cyan" icon={<Shield className="h-3.5 w-3.5" />} compact />
          <MetricGauge testId="gauge-influenceMondiale" label="Influence mondiale" value={intl.influenceMondiale} delta={d.influenceMondiale} accent="cyan" icon={<Activity className="h-3.5 w-3.5" />} compact />
        </div>
      </div>
    </section>
  );

  const selectedRegionMeta = FRENCH_REGIONS.find((r) => r.code === selectedRegion) ?? FRENCH_REGIONS[0];
  const selectedParisHub =
    game.activeScale === 'paris' && game.selectedMapTarget
      ? PARIS_POWER_HUBS.find((h) => h.id === game.selectedMapTarget)
      : null;

  const centerPanel = (
    <div className="space-y-3">
      {/* Scale Switcher + Free-Text Action Button */}
      <div
        data-testid="scale-switcher"
        role="group"
        aria-label="Sélecteur d’échelle cartographique"
        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#111827]/95 p-2"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {scales.map((sc) => {
            const active = game.activeScale === sc.id;
            return (
              <button
                key={sc.id}
                type="button"
                data-testid={`scale-btn-${sc.id}`}
                aria-pressed={active}
                onClick={() => setActiveScale(sc.id)}
                className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3.5 text-xs font-semibold transition sm:text-sm ${
                  active
                    ? 'border-sky-400 bg-sky-950/70 text-sky-200'
                    : 'border-slate-700 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
                }`}
              >
                <span>{sc.label}</span>
                <span
                  data-testid={`scale-badge-${sc.id}`}
                  className="tabular-nums rounded-full bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200"
                >
                  {sc.badge}
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          data-testid="open-free-text-btn"
          onClick={() => setFreeTextOpen(true)}
          className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-sky-400/70 bg-sky-700 px-3.5 text-xs font-semibold text-white hover:bg-sky-600"
        >
          <MessageSquareText className="h-4 w-4" />
          <span>Saisie libre</span>
        </button>
      </div>

      {/* Offline Interactive Multi-Scale SVG Atlas */}
      <InteractiveAtlasMap
        game={game}
        onChangeScale={(sc) => setActiveScale(sc)}
        onSelectTarget={(sc, code) => {
          setActiveScale(sc, code);
          if (sc === 'national') setSelectedRegion(code);
        }}
      />

      {selectedParisHub && (
        <div className="rounded-xl border border-sky-500/30 bg-sky-950/25 px-3.5 py-2.5 text-xs text-sky-100">
          <strong>{selectedParisHub.name}</strong> ({selectedParisHub.arrondissement}) —{' '}
          {selectedParisHub.roleFr}
        </div>
      )}

      {/* Active Crises Banner */}
      {game.activeCrises.length > 0 && (
        <div className="space-y-2">
          {game.activeCrises.map((crisis) => (
            <div
              key={crisis.id}
              data-testid={`active-crisis-${crisis.type}`}
              className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-red-500/50 bg-red-950/35 px-3.5 py-2.5 text-xs text-red-100"
            >
              <div className="flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 shrink-0 text-red-400" />
                <div>
                  <span className="font-bold">{crisis.title}</span> — {crisis.descriptionFr}
                </div>
              </div>
              <Badge tone="crimson">Sévérité {crisis.severity}%</Badge>
            </div>
          ))}
        </div>
      )}

      {/* PHASE-SPECIFIC COMMAND CONSOLE */}
      {!isPresidency ? (
        <div className="rounded-2xl border border-slate-800 bg-[#111827]/95 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold uppercase tracking-wider text-sky-300">
                QG de Campagne 2027 — {game.player.partyName}
              </h2>
              <p className="text-xs text-slate-400">
                Région ciblée : <strong className="text-slate-200">{selectedRegionMeta.name}</strong> ({selectedRegionMeta.capital})
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Badge tone="cyan">
                Sondage : <strong className="tabular-nums ml-1">{game.campaign.playerPoll.toFixed(1)} %</strong>
              </Badge>
              <Badge tone={game.campaign.parrainages.total >= 500 ? 'emerald' : 'amber'}>
                Parrainages :{' '}
                <strong className="tabular-nums ml-1">
                  {game.campaign.parrainages.total}/500 ({game.campaign.parrainages.departmentsCount}/30 dép.)
                </strong>
              </Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <button
              type="button"
              data-testid="action-campaign-visit"
              onClick={() =>
                void dispatchAction(
                  { type: 'CAMPAIGN_VISIT', regionCode: selectedRegion, theme: 'usine' },
                  `Déplacement en ${selectedRegionMeta.name}`,
                )
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-sky-400 hover:bg-slate-800"
            >
              <Compass className="h-4 w-4 text-sky-400" />
              <span>Visite terrain</span>
            </button>

            <button
              type="button"
              data-testid="action-meet-mayors"
              onClick={() =>
                void dispatchAction(
                  {
                    type: 'CAMPAIGN_MEET_MAYORS',
                    departmentCode: selectedRegionMeta.sampleDeptCodes[0] ?? '75',
                  },
                  'Convaincre des maires (parrainages)',
                )
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-emerald-500/40 bg-emerald-950/30 px-3 text-xs font-semibold text-emerald-100 hover:bg-emerald-950/60"
            >
              <Building2 className="h-4 w-4 text-emerald-400" />
              <span>Convaincre maires</span>
            </button>

            <button
              type="button"
              data-testid="action-media-tv"
              onClick={() =>
                void dispatchAction({ type: 'CAMPAIGN_MEDIA', channel: 'tv' }, 'Plateau TV 20h')
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-purple-400 hover:bg-slate-800"
            >
              <Tv className="h-4 w-4 text-purple-400" />
              <span>Plateau TV</span>
            </button>

            <button
              type="button"
              data-testid="action-media-radio"
              onClick={() =>
                void dispatchAction({ type: 'CAMPAIGN_MEDIA', channel: 'radio' }, 'Matinale Radio')
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-sky-400 hover:bg-slate-800"
            >
              <Radio className="h-4 w-4 text-sky-400" />
              <span>Matinale Radio</span>
            </button>

            <button
              type="button"
              data-testid="action-rally"
              onClick={() =>
                void dispatchAction(
                  { type: 'CAMPAIGN_RALLY', regionCode: selectedRegion },
                  `Grand meeting (${selectedRegionMeta.capital})`,
                )
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-amber-400 hover:bg-slate-800"
            >
              <Megaphone className="h-4 w-4 text-amber-400" />
              <span>Grand meeting</span>
            </button>

            <button
              type="button"
              onClick={() =>
                void dispatchAction(
                  { type: 'CAMPAIGN_MEET_GROUP', group: 'syndicats' },
                  'Rencontre corps intermédiaires',
                )
              }
              className="flex min-h-11 items-center justify-center gap-1.5 rounded-xl border border-slate-700 bg-slate-900 px-3 text-xs font-semibold text-slate-100 hover:border-sky-400 hover:bg-slate-800"
            >
              <Users className="h-4 w-4 text-sky-400" />
              <span>Corps intermédiaires</span>
            </button>
          </div>

          {/* Live 2027 Polling Barometer */}
          <div className="rounded-xl border border-slate-800 bg-[#0b1120] p-3">
            <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-300">
              Baromètre Présidentielle 2027 (Top 6)
            </h3>
            <div className="space-y-1.5">
              {[
                {
                  id: 'player',
                  name: `${game.player.name} (Vous)`,
                  party: game.player.partyName,
                  poll: game.campaign.playerPoll,
                  color: game.player.accentColor,
                },
                ...game.campaign.rivals.map((r) => {
                  const p = resolvePerson(r.personId, personNameMode);
                  return {
                    id: r.personId,
                    name: p.displayName,
                    party: p.shortParty,
                    poll: r.currentPoll,
                    color: p.accentColor,
                  };
                }),
              ]
                .sort((a, b) => b.poll - a.poll)
                .slice(0, 6)
                .map((row) => (
                  <div key={row.id} className="flex items-center gap-2 text-xs">
                    <span className="w-40 truncate font-medium text-slate-200">{row.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded-full bg-slate-800">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${Math.min(100, row.poll * 2.2)}%`, backgroundColor: row.color }}
                      />
                    </div>
                    <span className="tabular-nums w-12 text-right font-semibold text-slate-100">
                      {row.poll.toFixed(1)} %
                    </span>
                  </div>
                ))}
            </div>
          </div>
        </div>
      ) : (
        /* PRESIDENCY 2027-2032 GOVERNANCE CONSOLE */
        <div className="rounded-2xl border border-slate-800 bg-[#111827]/95 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-sm font-bold uppercase tracking-wider text-amber-300">
              Palais de l’Élysée — Quinquennat 2027–2032
            </h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['parliament', 'Parlement & Lois'],
                  ['cabinet', 'PM & Cabinet'],
                  ['bercy', 'Bercy (Impôts)'],
                  ['diplomacy', 'UE & Monde'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  data-testid={`gov-tab-${id}`}
                  onClick={() => setGovTab(id)}
                  className={`min-h-9 rounded-lg border px-3 text-xs font-semibold ${
                    govTab === id
                      ? 'border-sky-400 bg-sky-950/70 text-sky-200'
                      : 'border-slate-700 bg-slate-900 text-slate-300'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {govTab === 'parliament' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1120] p-3 text-xs">
                <span>
                  Base parlementaire :{' '}
                  <strong className="tabular-nums text-white">
                    {computeMajoritySeats(game)} / 577 députés
                  </strong>{' '}
                  (majorité absolue : 289)
                </span>
                <button
                  type="button"
                  data-testid="btn-dissolve-assemblee"
                  onClick={() => void dispatchAction({ type: 'DISSOLVE_ASSEMBLEE' }, 'Dissolution Art. 12')}
                  className="rounded-lg border border-amber-500/50 bg-amber-950/40 px-3 py-1.5 text-xs font-semibold text-amber-200 hover:bg-amber-950/70"
                >
                  Dissoudre l’Assemblée (Art. 12)
                </button>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {LAWS_CATALOG.map((law) => (
                  <div
                    key={law.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-slate-800 bg-[#0b1120] p-2.5 text-xs"
                  >
                    <div>
                      <div className="font-semibold text-slate-100">{law.title}</div>
                      <p className="text-[11px] text-slate-400">{law.summaryFr}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void dispatchAction({ type: 'PROPOSE_LAW', lawId: law.id }, law.title)
                      }
                      className="shrink-0 rounded-lg border border-sky-500/50 bg-sky-950/50 px-2.5 py-1.5 font-semibold text-sky-200 hover:bg-sky-800"
                    >
                      Déposer
                    </button>
                  </div>
                ))}
              </div>

              {game.presidency.activeLawId && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-sky-500/50 bg-sky-950/35 p-3 text-xs">
                  <span className="font-semibold text-sky-100">
                    Texte en séance :{' '}
                    {game.presidency.laws.find((l) => l.id === game.presidency.activeLawId)?.title}
                  </span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      data-testid="btn-vote-law"
                      onClick={() =>
                        void dispatchAction({ type: 'VOTE_ACTIVE_LAW', use493: false }, 'Vote Assemblée')
                      }
                      className="rounded-lg bg-emerald-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Soumettre au vote
                    </button>
                    <button
                      type="button"
                      data-testid="btn-vote-493"
                      onClick={() =>
                        void dispatchAction({ type: 'VOTE_ACTIVE_LAW', use493: true }, 'Engagement 49.3')
                      }
                      className="rounded-lg bg-red-600 px-3 py-1.5 font-semibold text-white"
                    >
                      Engager le 49.3
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}

          {govTab === 'cabinet' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {MINISTERIAL_POLES.map((pole) => {
                const member = game.presidency.cabinet[pole.id as MinisterialPoleId];
                const person = resolvePerson(member.personId, personNameMode);
                return (
                  <div
                    key={pole.id}
                    className="rounded-xl border border-slate-800 bg-[#0b1120] p-3 text-xs"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-bold text-slate-100">{pole.shortLabel}</span>
                      <Badge tone={member.loyalty >= 50 ? 'emerald' : 'crimson'}>
                        Loyauté {member.loyalty}%
                      </Badge>
                    </div>
                    <div className="mt-1 text-sky-300 font-medium">
                      {person.displayName} ({person.shortParty})
                    </div>
                    <div className="mt-2 flex gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchAction(
                            { type: 'ORDER_CABINET', poleId: pole.id, order: 'manage_crisis' },
                            `Ordre à ${person.displayName}`,
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-400"
                      >
                        Gérer crise
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          void dispatchAction(
                            { type: 'ORDER_CABINET', poleId: pole.id, order: 'defend_law' },
                            `Mission médiatique (${person.displayName})`,
                          )
                        }
                        className="rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-1 text-[11px] text-slate-200 hover:border-sky-400"
                      >
                        Défendre au JT
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {govTab === 'bercy' && (
            <div className="space-y-3 text-xs">
              <div className="flex flex-wrap gap-3 rounded-xl border border-slate-800 bg-[#0b1120] p-3">
                <span>
                  Déficit : <strong className="tabular-nums text-amber-300">{game.presidency.fiscal.deficitPctGdp} % PIB</strong>
                </span>
                <span>
                  TVA : <strong className="tabular-nums text-white">{game.presidency.fiscal.tvaRatePct} %</strong>
                </span>
                <span>
                  IS : <strong className="tabular-nums text-white">{game.presidency.fiscal.corporateTaxPct} %</strong>
                </span>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  data-testid="btn-tax-hike"
                  onClick={() =>
                    void dispatchAction(
                      { type: 'UPDATE_FISCAL', field: 'tvaRatePct', delta: 2 },
                      'Hausse TVA (+2 pts)',
                    )
                  }
                  className="min-h-11 rounded-xl border border-red-500/50 bg-red-950/40 px-4 font-semibold text-red-100 hover:bg-red-950/70"
                >
                  Augmenter la TVA (+2 pts — Risque Gilets Jaunes)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void dispatchAction(
                      { type: 'UPDATE_FISCAL', field: 'tvaRatePct', delta: -1 },
                      'Baisse TVA (-1 pt)',
                    )
                  }
                  className="min-h-11 rounded-xl border border-emerald-500/50 bg-emerald-950/40 px-4 font-semibold text-emerald-100"
                >
                  Baisser la TVA (-1 pt)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    void dispatchAction({ type: 'EXECUTIVE_DECREE', kind: 'emergency_fund' }, 'Fonds d’urgence social')
                  }
                  className="min-h-11 rounded-xl border border-sky-500/50 bg-sky-950/40 px-4 font-semibold text-sky-100"
                >
                  Décret Fonds d’urgence (apaiser les ronds-points)
                </button>
              </div>
            </div>
          )}

          {govTab === 'diplomacy' && (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {game.presidency.dossiers.map((dos) => (
                <div
                  key={dos.id}
                  className="rounded-xl border border-slate-800 bg-[#0b1120] p-3 text-xs"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-100">{dos.title}</span>
                    <Badge tone={dos.tension >= 70 ? 'crimson' : dos.tension >= 45 ? 'amber' : 'emerald'}>
                      Tension {dos.tension}%
                    </Badge>
                  </div>
                  <p className="mt-1 text-[11px] text-slate-400">{dos.summaryFr}</p>
                  <div className="mt-2 flex gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        void dispatchAction(
                          { type: 'DIPLOMACY_ACTION', dossierId: dos.id, stance: 'compromise' },
                          `Négociation : ${dos.title}`,
                        )
                      }
                      className="rounded-lg border border-sky-500/40 bg-sky-950/40 px-2.5 py-1 text-[11px] text-sky-200"
                    >
                      Compromis UE
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void dispatchAction(
                          { type: 'DIPLOMACY_ACTION', dossierId: dos.id, stance: 'firm' },
                          `Fermeté : ${dos.title}`,
                        )
                      }
                      className="rounded-lg border border-amber-500/40 bg-amber-950/40 px-2.5 py-1 text-[11px] text-amber-200"
                    >
                      Ligne ferme
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );

  const rightPanel = (
    <div className="space-y-3">
      {/* Satirical Press Card (Le Volatile Déchaîné) */}
      {game.lastSatiricalIssue && (
        <section
          data-testid="satirical-press-card"
          className="rounded-xl border border-amber-500/40 bg-amber-950/20 p-3.5"
        >
          <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider text-amber-300">
            <span>Le Volatile Déchaîné</span>
            <span className="tabular-nums">N° {game.lastSatiricalIssue.issueNumber}</span>
          </div>
          <h3 className="mt-1.5 text-sm font-extrabold leading-snug text-amber-100">
            « {interpolatePersonTokens(game.lastSatiricalIssue.headline, personNameMode)} »
          </h3>
          <p className="mt-1 text-xs italic text-amber-200/80">
            {interpolatePersonTokens(game.lastSatiricalIssue.subhead, personNameMode)}
          </p>
        </section>
      )}

      {/* Active Rumors */}
      {game.activeRumors.length > 0 && (
        <section className="rounded-xl border border-purple-500/40 bg-purple-950/20 p-3.5">
          <h2 className="text-xs font-bold uppercase tracking-wider text-purple-300">
            Rumeurs & Scandales ({game.activeRumors.length})
          </h2>
          <div className="mt-2 space-y-2">
            {game.activeRumors.map((r) => (
              <div key={r.id} className="rounded-lg border border-purple-500/30 bg-[#0b1120] p-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-purple-100">{r.title}</span>
                  <Badge tone="violet">Stade {r.stage}/3</Badge>
                </div>
                <p className="mt-1 text-[11px] text-slate-300">{r.summaryFr}</p>
                <button
                  type="button"
                  onClick={() =>
                    void dispatchAction(
                      { type: 'SUPPRESS_RUMOR', rumorId: r.id, strategy: 'counter_fire' },
                      `Étouffer : ${r.title}`,
                    )
                  }
                  className="mt-2 rounded-lg border border-purple-400/50 bg-purple-900/50 px-2.5 py-1 text-[11px] font-semibold text-purple-100 hover:bg-purple-800"
                >
                  Étouffer la rumeur maintenant
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Flash Info */}
      <section
        data-testid="news-feed-panel"
        aria-label="Fil d’actualités"
        className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3.5"
      >
        <div className="mb-2 flex items-center justify-between">
          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
            <Newspaper className="h-4 w-4 text-sky-400" />
            Flash Info
          </span>
          <span className="tabular-nums text-xs text-slate-400">{game.newsFeed.length}</span>
        </div>
        <ul className="space-y-2">
          {game.newsFeed.slice(0, 5).map((item) => (
            <li key={item.id} data-testid="news-item" className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
              <div className="text-xs font-semibold text-slate-100">
                {interpolatePersonTokens(item.title, personNameMode)}
              </div>
              <p className="mt-0.5 text-[11px] leading-relaxed text-slate-300">
                {interpolatePersonTokens(item.bodyFr, personNameMode)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      {/* Chronicle */}
      <section
        data-testid="chronicle-panel"
        aria-label="Chronique causale"
        className="rounded-xl border border-slate-800 bg-[#111827]/95 p-3.5"
      >
        <h2 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-300">
          <Landmark className="h-4 w-4 text-amber-400" />
          Chronique des décisions
        </h2>
        <ul className="space-y-2">
          {game.chronicle.slice(0, 5).map((entry) => (
            <li key={entry.id} data-testid="chronicle-entry" className="rounded-lg border border-slate-800 bg-[#0d1424] p-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-semibold text-sky-300">{entry.title}</span>
                <span className="tabular-nums text-slate-400">J{entry.day}</span>
              </div>
              <p className="mt-0.5 text-[11px] text-slate-300">{entry.detailFr}</p>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );

  return (
    <>
      <AppShell
        storeHook={storeHook}
        leftPanel={leftPanel}
        centerPanel={centerPanel}
        rightPanel={rightPanel}
      />

      {activeDecision && (
        <DecisionModal
          decision={activeDecision}
          game={game}
          personNameMode={personNameMode}
          onChoose={(decisionId, choiceId) =>
            void dispatchAction(
              { type: 'RESOLVE_DECISION', decisionId, choiceId },
              activeDecision.title,
            )
          }
          onSubmitFreeText={(text, mode, decisionId) =>
            void dispatchAction(
              { type: 'SUBMIT_FREE_TEXT', text, analysisMode: mode, decisionId },
              'Réponse libre',
            )
          }
        />
      )}

      {/* Between-Rounds Debate Modal */}
      {game.campaign.debate?.active && (
        <div
          data-testid="debate-modal"
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4 backdrop-blur-sm"
        >
          <div className="w-full max-w-2xl rounded-2xl border border-purple-500/50 bg-[#111827] p-6 shadow-2xl">
            <Badge tone="violet">
              Débat télévisé d’entre-deux-tours — Manche {game.campaign.debate.currentRound + 1} /{' '}
              {game.campaign.debate.rounds.length}
            </Badge>
            <h2 className="mt-2 text-lg font-bold text-white">
              {game.campaign.debate.rounds[game.campaign.debate.currentRound]?.theme}
            </h2>
            <p className="mt-2 rounded-xl border border-slate-800 bg-[#0b1120] p-3 text-xs italic text-amber-200">
              {game.campaign.debate.rounds[game.campaign.debate.currentRound]?.opponentQuoteFr}
            </p>
            <p className="mt-2 text-sm text-slate-200">
              {game.campaign.debate.rounds[game.campaign.debate.currentRound]?.promptFr}
            </p>
            <div className="mt-4 space-y-2">
              {game.campaign.debate.rounds[game.campaign.debate.currentRound]?.choices.map((ch) => (
                <button
                  key={ch.id}
                  type="button"
                  onClick={() =>
                    void dispatchAction({ type: 'ANSWER_DEBATE_ROUND', choiceId: ch.id }, 'Réplique débat')
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900 p-3 text-left text-xs text-slate-100 hover:border-purple-400"
                >
                  <div className="font-semibold">{ch.labelFr}</div>
                  <div className="text-slate-400">{ch.descriptionFr}</div>
                </button>
              ))}
            </div>
            <div className="mt-3 flex gap-2">
              <input
                type="text"
                value={debateFreeText}
                onChange={(e) => setDebateFreeText(e.target.value)}
                placeholder="Ou tapez votre propre réplique libre..."
                className="min-h-10 flex-1 rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
              />
              <button
                type="button"
                disabled={debateFreeText.trim().length < 4}
                onClick={() => {
                  void dispatchAction(
                    { type: 'ANSWER_DEBATE_ROUND', freeText: debateFreeText },
                    'Réplique libre débat',
                  );
                  setDebateFreeText('');
                }}
                className="rounded-lg bg-purple-600 px-4 text-xs font-semibold text-white disabled:opacity-40"
              >
                Répliquer
              </button>
            </div>
          </div>
        </div>
      )}

      <FreeTextModal
        open={freeTextOpen}
        onClose={() => setFreeTextOpen(false)}
        game={game}
        personNameMode={personNameMode}
        onSubmit={(text, mode) =>
          void dispatchAction({ type: 'SUBMIT_FREE_TEXT', text, analysisMode: mode }, 'Action saisie libre')
        }
      />
    </>
  );
}
