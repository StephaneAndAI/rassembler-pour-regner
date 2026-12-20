import type {
  CabinetMemberState,
  IdeologyVector,
  MinisterialPoleId,
  PolicyDomainId,
} from '../engine/types';

export interface CabinetCandidateTemplate {
  personId: string;
  eligiblePoles: MinisterialPoleId[];
  compass: IdeologyVector;
  redLineDomains: PolicyDomainId[];
  parliamentaryReachGroups: string[];
  traitFr: string;
}

export const MINISTERIAL_POLES: ReadonlyArray<{
  id: MinisterialPoleId;
  label: string;
  shortLabel: string;
  parisHubId: string;
  descriptionFr: string;
}> = [
  { id: 'pm', label: 'Premier ministre (Matignon)', shortLabel: 'Matignon', parisHubId: 'matignon', descriptionFr: 'Chef du gouvernement, coordonne la majorité et subit la motion de censure (Art. 50).' },
  { id: 'bercy', label: 'Économie & Finances (Bercy)', shortLabel: 'Bercy', parisHubId: 'bercy', descriptionFr: 'Budget, fiscalité, dette, spread OAT et négociations déficit UE.' },
  { id: 'beauvau', label: 'Intérieur & Sécurité (Beauvau)', shortLabel: 'Beauvau', parisHubId: 'beauvau', descriptionFr: 'Maintien de l’ordre, gestion des émeutes/manifestations, sécurité civile (ORSEC).' },
  { id: 'quai_dorsay', label: 'Europe & Affaires étrangères', shortLabel: "Quai d'Orsay", parisHubId: 'quai_dorsay', descriptionFr: 'Diplomatie, UE, guerres, alliances et sommets internationaux.' },
  { id: 'sante_social', label: 'Santé, Travail & Solidarités', shortLabel: 'Santé & Social', parisHubId: 'elysee', descriptionFr: 'Hôpital public, pandémies, dialogue social, retraites et pouvoir d’achat.' },
  { id: 'ecologie_energie', label: 'Écologie, Climat & Énergie', shortLabel: 'Écologie', parisHubId: 'elysee', descriptionFr: 'Transition climatique, sécheresses/incendies, inondations, nucléaire et énergie.' },
];

export const CABINET_POOL: readonly CabinetCandidateTemplate[] = [
  { personId: 'bardella', eligiblePoles: ['pm'], compass: { economie: -5, social: 85, ecologie: -55, europe: -70, autorite: 85 }, redLineDomains: ['immigration_identite', 'fiscalite', 'europe_souverainete'], parliamentaryReachGroups: ['rn', 'udr', 'dr'], traitFr: 'Très populaire auprès des médias, exige une ligne ferme sur l’immigration.' },
  { personId: 'tanguy', eligiblePoles: ['bercy', 'pm'], compass: { economie: -20, social: 75, ecologie: -40, europe: -65, autorite: 75 }, redLineDomains: ['finances_publiques', 'europe_souverainete'], parliamentaryReachGroups: ['rn', 'udr'], traitFr: 'Souverainiste budgétaire, refuse la tutelle de Bruxelles.' },
  { personId: 'chenu', eligiblePoles: ['beauvau', 'pm'], compass: { economie: -10, social: 80, ecologie: -50, europe: -70, autorite: 85 }, redLineDomains: ['securite_justice', 'immigration_identite'], parliamentaryReachGroups: ['rn', 'udr'], traitFr: 'Redoutable communicant parlementaire.' },
  { personId: 'aliot', eligiblePoles: ['beauvau'], compass: { economie: -5, social: 80, ecologie: -50, europe: -65, autorite: 85 }, redLineDomains: ['securite_justice'], parliamentaryReachGroups: ['rn', 'udr'], traitFr: 'Maire expérimenté, ligne régalienne classique.' },
  { personId: 'ciotti', eligiblePoles: ['beauvau', 'pm'], compass: { economie: 60, social: 85, ecologie: -50, europe: -40, autorite: 90 }, redLineDomains: ['fiscalite', 'securite_justice', 'immigration_identite'], parliamentaryReachGroups: ['udr', 'rn', 'dr'], traitFr: 'Intransigeant sur la sécurité et contre toute hausse d’impôt.' },
  { personId: 'knafo', eligiblePoles: ['bercy', 'quai_dorsay'], compass: { economie: 75, social: 95, ecologie: -75, europe: -80, autorite: 85 }, redLineDomains: ['finances_publiques', 'fiscalite', 'europe_souverainete'], parliamentaryReachGroups: ['udr', 'rn'], traitFr: 'Ultra-libérale et souverainiste, allergique à la dépense publique.' },
  { personId: 'wauquiez', eligiblePoles: ['pm', 'bercy', 'beauvau'], compass: { economie: 60, social: 65, ecologie: -35, europe: 15, autorite: 75 }, redLineDomains: ['fiscalite', 'finances_publiques'], parliamentaryReachGroups: ['dr', 'hor', 'epr'], traitFr: 'Droite rigoureuse, surveille le déficit et refuse les taxes sur le capital.' },
  { personId: 'bertrand', eligiblePoles: ['pm', 'sante_social', 'beauvau'], compass: { economie: 25, social: 45, ecologie: -15, europe: 35, autorite: 60 }, redLineDomains: ['pouvoir_achat_travail', 'fiscalite'], parliamentaryReachGroups: ['dr', 'hor', 'liot', 'epr', 'soc'], traitFr: 'Passerelle droite sociale, allergique aux alliances extrêmes.' },
  { personId: 'barnier', eligiblePoles: ['pm', 'quai_dorsay', 'ecologie_energie'], compass: { economie: 40, social: 45, ecologie: 10, europe: 75, autorite: 50 }, redLineDomains: ['europe_souverainete', 'finances_publiques'], parliamentaryReachGroups: ['dr', 'epr', 'modem', 'hor', 'liot'], traitFr: 'Négociateur chevronné à Bruxelles, stabilise la relation UE.' },
  { personId: 'dati', eligiblePoles: ['beauvau', 'sante_social'], compass: { economie: 45, social: 55, ecologie: -20, europe: 30, autorite: 70 }, redLineDomains: ['securite_justice'], parliamentaryReachGroups: ['dr', 'epr', 'hor'], traitFr: 'Combative en plateau, n’accepte aucun désaveu public.' },
  { personId: 'lecornu', eligiblePoles: ['pm', 'beauvau', 'quai_dorsay'], compass: { economie: 35, social: 25, ecologie: 10, europe: 65, autorite: 55 }, redLineDomains: ['defense_diplomatie'], parliamentaryReachGroups: ['epr', 'modem', 'hor', 'dr', 'liot'], traitFr: 'Survivant parlementaire éprouvé, grand sens du compromis.' },
  { personId: 'bayrou', eligiblePoles: ['pm', 'sante_social'], compass: { economie: 20, social: 10, ecologie: 20, europe: 85, autorite: 25 }, redLineDomains: ['finances_publiques', 'institutions_democratie'], parliamentaryReachGroups: ['modem', 'epr', 'hor', 'liot', 'soc'], traitFr: 'Obsédé par la dette et la proportionnelle.' },
  { personId: 'darmanin', eligiblePoles: ['beauvau', 'pm'], compass: { economie: 25, social: 55, ecologie: -15, europe: 45, autorite: 80 }, redLineDomains: ['securite_justice'], parliamentaryReachGroups: ['epr', 'hor', 'dr'], traitFr: 'Ferme sur l’ordre public, ambitieux politiquement.' },
  { personId: 'lescure', eligiblePoles: ['bercy', 'ecologie_energie'], compass: { economie: 35, social: -10, ecologie: 30, europe: 80, autorite: 20 }, redLineDomains: ['finances_publiques', 'economie_industrie'], parliamentaryReachGroups: ['epr', 'modem', 'hor', 'soc'], traitFr: 'Technicien de Bercy respecté par les marchés et Bruxelles.' },
  { personId: 'barrot', eligiblePoles: ['quai_dorsay', 'bercy'], compass: { economie: 25, social: -10, ecologie: 25, europe: 90, autorite: 20 }, redLineDomains: ['europe_souverainete', 'defense_diplomatie'], parliamentaryReachGroups: ['modem', 'epr', 'hor', 'soc'], traitFr: 'Pro-européen convaincu, ferme sur l’Ukraine.' },
  { personId: 'vautrin', eligiblePoles: ['pm', 'sante_social', 'quai_dorsay'], compass: { economie: 35, social: 30, ecologie: 5, europe: 55, autorite: 50 }, redLineDomains: ['defense_diplomatie', 'sante_hopital'], parliamentaryReachGroups: ['epr', 'hor', 'dr', 'modem'], traitFr: 'Gestionnaire solide, appréciée des élus locaux.' },
  { personId: 'nunez', eligiblePoles: ['beauvau'], compass: { economie: 10, social: 25, ecologie: 0, europe: 40, autorite: 70 }, redLineDomains: ['institutions_democratie'], parliamentaryReachGroups: ['epr', 'modem', 'hor', 'dr', 'soc', 'liot'], traitFr: 'Technocrate républicain, démissionne si un ordre viole l’État de droit.' },
  { personId: 'cazeneuve', eligiblePoles: ['pm', 'beauvau'], compass: { economie: -20, social: -20, ecologie: 25, europe: 75, autorite: 35 }, redLineDomains: ['societe_laicite', 'securite_justice'], parliamentaryReachGroups: ['soc', 'liot', 'modem', 'epr', 'eco'], traitFr: 'Profil de consensus centre-gauche, limite le risque de censure.' },
  { personId: 'delga', eligiblePoles: ['pm', 'ecologie_energie', 'sante_social'], compass: { economie: -35, social: -35, ecologie: 40, europe: 65, autorite: 15 }, redLineDomains: ['logement_territoires', 'energie_nucleaire'], parliamentaryReachGroups: ['soc', 'eco', 'liot', 'epr'], traitFr: 'Défend les territoires, la ruralité et le mix nucléaire-renouvelables.' },
  { personId: 'vallaud', eligiblePoles: ['pm', 'bercy', 'sante_social'], compass: { economie: -50, social: -55, ecologie: 50, europe: 60, autorite: -10 }, redLineDomains: ['retraites_social', 'pouvoir_achat_travail'], parliamentaryReachGroups: ['soc', 'eco', 'gdr', 'lfi'], traitFr: 'Voix parlementaire socialiste, ligne sociale stricte sur les retraites.' },
  { personId: 'castets', eligiblePoles: ['pm', 'bercy'], compass: { economie: -65, social: -65, ecologie: 65, europe: 30, autorite: -30 }, redLineDomains: ['finances_publiques', 'sante_hopital'], parliamentaryReachGroups: ['lfi', 'soc', 'eco', 'gdr'], traitFr: 'Défenseure des services publics, refuse austérité et 49.3.' },
  { personId: 'tondelier', eligiblePoles: ['pm', 'ecologie_energie'], compass: { economie: -55, social: -80, ecologie: 95, europe: 65, autorite: -45 }, redLineDomains: ['ecologie_climat', 'agriculture_ruralite'], parliamentaryReachGroups: ['eco', 'lfi', 'soc', 'gdr'], traitFr: 'Inflexible sur le climat, menace de claquer la porte au moindre recul vert.' },
  { personId: 'ruffin', eligiblePoles: ['pm', 'sante_social', 'bercy'], compass: { economie: -75, social: -45, ecologie: 50, europe: -25, autorite: -35 }, redLineDomains: ['pouvoir_achat_travail', 'economie_industrie'], parliamentaryReachGroups: ['lfi', 'gdr', 'soc', 'eco'], traitFr: 'Défend les travailleurs et l’industrie, hostile au libre-échange.' },
  { personId: 'bompard', eligiblePoles: ['pm', 'beauvau'], compass: { economie: -85, social: -80, ecologie: 75, europe: -35, autorite: -70 }, redLineDomains: ['retraites_social', 'securite_justice'], parliamentaryReachGroups: ['lfi', 'eco', 'gdr'], traitFr: 'Loyal au programme de rupture, très exposé à la censure sans majorité gauche.' },
];

export function compassDistance(a: IdeologyVector, b: IdeologyVector): number {
  const keys: Array<keyof IdeologyVector> = ['economie', 'social', 'ecologie', 'europe', 'autorite'];
  let sumSq = 0;
  for (const k of keys) {
    const diff = (a[k] - b[k]) / 200; // normalized 0..1
    sumSq += diff * diff;
  }
  return Math.sqrt(sumSq / keys.length); // 0..1
}

export function buildDefaultCabinetForCompass(
  playerCompass: IdeologyVector,
  day: number,
): Record<MinisterialPoleId, CabinetMemberState> {
  const used = new Set<string>();
  const result = {} as Record<MinisterialPoleId, CabinetMemberState>;

  for (const pole of MINISTERIAL_POLES) {
    const candidates = CABINET_POOL.filter(
      (c) => c.eligiblePoles.includes(pole.id) && !used.has(c.personId),
    );
    const ranked = [...candidates].sort(
      (a, b) => compassDistance(playerCompass, a.compass) - compassDistance(playerCompass, b.compass),
    );
    const chosen = ranked[0] ?? CABINET_POOL[0];
    used.add(chosen.personId);
    const dist = compassDistance(playerCompass, chosen.compass);
    result[pole.id] = {
      poleId: pole.id,
      poleLabel: pole.label,
      personId: chosen.personId,
      compass: { ...chosen.compass },
      loyalty: Math.round(Math.max(45, Math.min(92, 88 - dist * 45))),
      warningStage: 0,
      redLineDomains: [...chosen.redLineDomains],
      appointedDay: day,
      ordersExecuted: 0,
      lastOrderDay: -1,
    };
  }

  return result;
}
