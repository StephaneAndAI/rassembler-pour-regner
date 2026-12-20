import { useState } from 'react';
import { BookOpen, Clock, Landmark, MessageSquareText, Save, ShieldCheck } from 'lucide-react';
import { ResponsiveSheet } from './ResponsiveSheet';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';

type CodexSectionId =
  | 've_republique'
  | 'parlement'
  | 'saisie_libre'
  | 'horloge'
  | 'sauvegarde';

interface CodexSection {
  id: CodexSectionId;
  label: string;
  icon: typeof Landmark;
  summary: string;
  points: readonly string[];
}

const CODEX_SECTIONS: readonly CodexSection[] = [
  {
    id: 've_republique',
    label: 'Ve République & 2027',
    icon: Landmark,
    summary:
      'La campagne présidentielle débute le 4 janvier 2027 et mène jusqu’au quinquennat 2027–2032.',
    points: [
      'Course aux 500 parrainages de maires et d’élus : minimum 30 départements et plafond strict de 50 signatures par département avant le 12 mars 2027.',
      '1er tour le 18 avril 2027 : seuls les 2 premiers candidats accèdent au second tour.',
      'Débat télévisé d’entre-deux-tours le 28 avril 2027, 2nd tour le 2 mai 2027, investiture à l’Élysée le 13 mai 2027.',
      'Les 3 échelles tactiques (Monde, France 18 régions dont 5 DROM, Paris 12 lieux de pouvoir) fonctionnent 100 % hors-ligne.',
    ],
  },
  {
    id: 'parlement',
    label: 'Parlement, 49.3 & Cabinet',
    icon: ShieldCheck,
    summary:
      'À votre arrivée à l’Élysée, l’Assemblée nationale (577 députés) est fragmentée sans majorité absolue (289 sièges).',
    points: [
      'Dissolution (Article 12) : vous pouvez convoquer des législatives anticipées (délai constitutionnel d’un an entre deux dissolutions) ou bâtir une coalition / pacte de non-censure.',
      'Navette parlementaire avec le Sénat (348 sénateurs) et contrôle du Conseil constitutionnel (Article 61).',
      'Article 49.3 : illimité pour les lois budgétaires (PLF / PLFSS), limité à une fois par session pour les autres lois, avec risque de motion de censure (289 voix = démission obligatoire du Premier ministre, Article 50).',
      'Cabinet : vous pilotez 1 Premier ministre et 5 pôles clés (Bercy, Beauvau, Quai d’Orsay, Santé & Social, Écologie & Énergie). Chaque ministre possède une loyauté et des lignes rouges.',
    ],
  },
  {
    id: 'saisie_libre',
    label: 'Saisie libre & 3 Modes',
    icon: MessageSquareText,
    summary:
      'Trois modes d’interaction complémentaires structurent vos arbitrages politiques.',
    points: [
      'Saisie libre : écrivez vos propositions en français naturel. Un moteur sémantique local (< 5 ms, hors-ligne) analyse vos axes, vos promesses et vos effets budgétaires.',
      'Alerte du Cabinet : toute mesure radicale, contradictoire avec vos promesses ou franchissant une ligne rouge ministérielle déclenche une confirmation « Êtes-vous sûr ? ».',
      'Réponses guidées (2 à 4 choix) et hybrides : débats télévisés, visites de terrain, interviews médias et dossiers diplomatiques.',
      'Réponses en conséquences (1 choix obligatoire, modale bloquante) : obligations logiques ou constitutionnelles comme l’Article 50 ou le plan ORSEC.',
    ],
  },
  {
    id: 'horloge',
    label: 'Horloge, Vitesses & Rumeurs',
    icon: Clock,
    summary:
      'Choisissez votre cadence : ralentir pour tout contrôler ou accélérer au risque de laisser des crises s’emballer.',
    points: [
      '5 vitesses : Pause (Espace), Lent 5 s/jour (1), Normal 2,5 s/jour (2), Rapide 1,2 s/jour (3), Ultra 0,5 s/jour (4).',
      'En mode Lent ou Normal, l’auto-pause configurable vous alerte sur les flashs info, rumeurs naissantes, crises et dates clés.',
      'En mode Rapide ou Ultra, les pauses mineures sont ignorées : une rumeur négligée évolue vite de Rumeur naissante → Polémique → Scandale d’État.',
      'Les décisions obligatoires mettent toujours l’horloge en pause automatiquement, quelle que soit la vitesse.',
    ],
  },
  {
    id: 'sauvegarde',
    label: 'Sauvegarde auto & Difficultés',
    icon: Save,
    summary:
      'Votre progression est sécurisée automatiquement à chaque étape critique, sur navigateur comme sur mobile.',
    points: [
      'Sauvegarde automatique systématique à la fin de chaque jour simulé ET immédiatement après chaque décision du joueur.',
      '3 emplacements manuels disponibles dans toutes les difficultés + export/import JSON pour partager ou archiver vos parties.',
      'Option facultative « Mode sans retour arrière » disponible dans les réglages si vous souhaitez un défi sans rechargement manuel.',
      'Règle Pandémie : strictement 0 % en Facile et Moyen ; environ 1 chance sur 5 (~20 %) uniquement en Difficile et Extrême.',
    ],
  },
];

export interface OnboardingCodexModalProps {
  storeHook?: GameStoreHook;
}

export function OnboardingCodexModal({ storeHook = useGameStore }: OnboardingCodexModalProps) {
  const open = storeHook((s) => s.isCodexOpen);
  const openCodex = storeHook((s) => s.openCodex);
  const [activeId, setActiveId] = useState<CodexSectionId>('ve_republique');

  const activeSection =
    CODEX_SECTIONS.find((sec) => sec.id === activeId) ?? CODEX_SECTIONS[0];

  return (
    <ResponsiveSheet
      open={open}
      onClose={() => openCodex(false)}
      title="Codex de la Ve République"
      subtitle="Guide stratégique et règles constitutionnelles de Rassembler pour Régner"
      testId="codex-modal"
      closeTestId="codex-close-btn"
      maxWidthClass="max-w-3xl"
    >
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3" role="tablist" aria-label="Chapitres du Codex">
        {CODEX_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          const selected = sec.id === activeSection.id;
          return (
            <button
              key={sec.id}
              type="button"
              role="tab"
              aria-selected={selected}
              data-testid={`codex-tab-${sec.id}`}
              onClick={() => setActiveId(sec.id)}
              className={`inline-flex min-h-11 items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium transition sm:text-sm ${
                selected
                  ? 'border-sky-400/70 bg-sky-950/70 text-sky-200'
                  : 'border-slate-700/80 bg-slate-900/70 text-slate-300 hover:bg-slate-800'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{sec.label}</span>
            </button>
          );
        })}
      </div>

      <div role="tabpanel" className="mt-4 space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-slate-800 bg-[#0d1424] p-4">
          <BookOpen className="mt-0.5 h-5 w-5 shrink-0 text-sky-400" aria-hidden="true" />
          <p className="text-sm leading-relaxed text-slate-200">{activeSection.summary}</p>
        </div>

        <ul className="space-y-2.5">
          {activeSection.points.map((pt, idx) => (
            <li
              key={idx}
              className="flex items-start gap-2.5 rounded-lg border border-slate-800/80 bg-slate-900/50 p-3 text-sm leading-relaxed text-slate-200"
            >
              <span
                aria-hidden="true"
                className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-sky-400"
              />
              <span>{pt}</span>
            </li>
          ))}
        </ul>
      </div>
    </ResponsiveSheet>
  );
}
