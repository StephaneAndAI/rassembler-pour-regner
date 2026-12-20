import { useState, type ChangeEvent } from 'react';
import { Download, FolderOpen, HardDrive, RotateCcw, Save, ShieldAlert, Trash2, Upload } from 'lucide-react';
import { formatDateFr } from '../../engine/clock';
import { DEFAULT_MANUAL_SLOT_IDS, StorageValidationError } from '../../platform/storage';
import { useGameStore, type GameStoreHook } from '../../store/useGameStore';
import { Badge } from '../common/Badge';
import { ConfirmDialog } from '../common/ConfirmDialog';
import { ResponsiveSheet } from '../common/ResponsiveSheet';

export interface SaveLoadModalProps {
  storeHook?: GameStoreHook;
}

const DIFFICULTY_LABEL_FR: Record<string, string> = {
  facile: 'Facile',
  moyen: 'Moyen',
  difficile: 'Difficile',
  extreme: 'Extrême',
};

export function SaveLoadModal({ storeHook = useGameStore }: SaveLoadModalProps) {
  const open = storeHook((s) => s.isSaveModalOpen);
  const openSaveModal = storeHook((s) => s.openSaveModal);
  const screen = storeHook((s) => s.screen);
  const autoSaveMeta = storeHook((s) => s.autoSaveMeta);
  const manualSlots = storeHook((s) => s.manualSlots);
  const noRollbackMode = storeHook((s) => s.preferences.noRollbackMode);

  const resumeAutoSave = storeHook((s) => s.resumeAutoSave);
  const saveManualSlot = storeHook((s) => s.saveManualSlot);
  const loadManualSlot = storeHook((s) => s.loadManualSlot);
  const deleteManualSlot = storeHook((s) => s.deleteManualSlot);
  const exportCurrentSaveJson = storeHook((s) => s.exportCurrentSaveJson);
  const importSaveJson = storeHook((s) => s.importSaveJson);

  const [pasteJson, setPasteJson] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<{
    kind: 'overwrite' | 'delete';
    slotId: string;
    slotNumber: number;
  } | null>(null);

  const canSaveCurrent = screen === 'game' || screen === 'endgame';

  const handleExport = () => {
    setImportError(null);
    try {
      const json = exportCurrentSaveJson();
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `rassembler-pour-regner-save.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setImportError(
        err instanceof Error ? err.message : 'Erreur lors de l’export de la sauvegarde.',
      );
    }
  };

  const runImport = async (raw: string) => {
    setImportError(null);
    try {
      await importSaveJson(raw);
      setPasteJson('');
    } catch (err) {
      if (err instanceof StorageValidationError) {
        setImportError(err.message);
      } else {
        setImportError('Fichier de sauvegarde invalide ou corrompu.');
      }
    }
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      await runImport(text);
    } catch {
      setImportError('Impossible de lire le fichier sélectionné.');
    } finally {
      event.target.value = '';
    }
  };

  const handleSlotSaveClick = (slotId: string, slotNumber: number, hasExisting: boolean) => {
    if (hasExisting) {
      setConfirmAction({ kind: 'overwrite', slotId, slotNumber });
    } else {
      void saveManualSlot(slotId, `Emplacement ${slotNumber}`);
    }
  };

  const handleClose = () => {
    setConfirmAction(null);
    openSaveModal(false);
  };

  return (
    <>
      <ResponsiveSheet
        open={open}
        onClose={handleClose}
        title="Sauvegardes & Export JSON"
        subtitle="Sauvegarde automatique fin de journée et post-décision + 3 emplacements manuels"
        testId="saveload-modal"
        closeTestId="saveload-close-btn"
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-5">
          {noRollbackMode ? (
            <div
              data-testid="no-rollback-notice"
              role="note"
              className="flex items-start gap-2.5 rounded-xl border border-amber-500/40 bg-amber-950/40 p-3 text-xs text-amber-200"
            >
              <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                <strong>Mode sans retour arrière actif :</strong> les emplacements manuels sont
                verrouillés. La sauvegarde automatique et l’export JSON restent pleinement
                opérationnels.
              </span>
            </div>
          ) : null}

          {/* Dedicated Auto-Save Slot */}
          <section
            data-testid="save-slot-autosave"
            aria-label="Sauvegarde automatique"
            className="rounded-xl border border-emerald-500/40 bg-[#0d1424] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <RotateCcw className="h-4 w-4 text-emerald-400" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-slate-100">
                  Sauvegarde automatique (fin de journée & post-décision)
                </h3>
              </div>
              {autoSaveMeta ? (
                <Badge tone="emerald">
                  {autoSaveMeta.trigger === 'post_decision' ? 'Post-décision' : 'Fin de journée'}
                </Badge>
              ) : (
                <Badge tone="slate">Vide</Badge>
              )}
            </div>

            {autoSaveMeta ? (
              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3">
                <div className="space-y-0.5 text-xs text-slate-300">
                  <div className="font-medium text-slate-100">
                    {autoSaveMeta.playerName} — {autoSaveMeta.partyName}
                  </div>
                  <div className="tabular-nums">
                    {formatDateFr(autoSaveMeta.currentDate)} (Jour {autoSaveMeta.day}) •{' '}
                    {DIFFICULTY_LABEL_FR[autoSaveMeta.difficulty] ?? autoSaveMeta.difficulty} •
                    Popularité {autoSaveMeta.popularite} %
                  </div>
                </div>

                <button
                  type="button"
                  data-testid="save-slot-autosave-load"
                  onClick={() => void resumeAutoSave()}
                  className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-emerald-500/60 bg-emerald-950/70 px-4 text-sm font-medium text-emerald-200 transition hover:bg-emerald-900/70"
                >
                  <FolderOpen className="h-4 w-4" aria-hidden="true" />
                  <span>Reprendre</span>
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-300">
                Aucune sauvegarde automatique enregistrée pour le moment.
              </p>
            )}
          </section>

          {/* 3 Manual Slots */}
          <section aria-label="Emplacements manuels" className="space-y-2.5">
            <div className="flex items-center gap-2">
              <HardDrive className="h-4 w-4 text-sky-400" aria-hidden="true" />
              <h3 className="text-sm font-semibold text-slate-100">
                Emplacements manuels (toutes difficultés)
              </h3>
            </div>

            <div className="space-y-2.5">
              {DEFAULT_MANUAL_SLOT_IDS.map((slotId, index) => {
                const slotNum = index + 1;
                const meta = manualSlots.find((m) => m.slotId === slotId) ?? null;

                return (
                  <div
                    key={slotId}
                    data-testid={`save-slot-${slotNum}`}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-800 bg-slate-900/60 p-3.5"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold text-slate-100">
                          Emplacement {slotNum}
                        </span>
                        {meta ? (
                          <Badge tone="cyan">
                            {DIFFICULTY_LABEL_FR[meta.difficulty] ?? meta.difficulty}
                          </Badge>
                        ) : (
                          <Badge tone="slate">Libre</Badge>
                        )}
                      </div>
                      {meta ? (
                        <div className="tabular-nums text-xs text-slate-300">
                          {meta.playerName} • {formatDateFr(meta.currentDate)} (Jour {meta.day}) •
                          Popularité {meta.popularite} %
                        </div>
                      ) : (
                        <p className="text-xs text-slate-300">Emplacement disponible</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-testid={`save-slot-${slotNum}-save`}
                        disabled={!canSaveCurrent || noRollbackMode}
                        onClick={() => handleSlotSaveClick(slotId, slotNum, meta !== null)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-sky-500/50 bg-sky-950/60 px-3 text-xs font-medium text-sky-200 transition hover:bg-sky-900/70 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <Save className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Sauvegarder</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`save-slot-${slotNum}-load`}
                        disabled={!meta || noRollbackMode}
                        onClick={() => void loadManualSlot(slotId)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 text-xs font-medium text-slate-200 transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:opacity-45"
                      >
                        <FolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Charger</span>
                      </button>

                      <button
                        type="button"
                        data-testid={`save-slot-${slotNum}-delete`}
                        disabled={!meta}
                        aria-label={`Supprimer l’emplacement ${slotNum}`}
                        onClick={() =>
                          setConfirmAction({ kind: 'delete', slotId, slotNumber: slotNum })
                        }
                        className="flex min-h-11 min-w-11 items-center justify-center rounded-lg border border-red-500/40 bg-red-950/40 text-[#f87171] transition hover:bg-red-900/50 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        <Trash2 className="h-4 w-4" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Export / Import JSON */}
          <section
            aria-label="Export et import JSON"
            className="space-y-3 rounded-xl border border-slate-800 bg-[#0d1424] p-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-slate-100">
                Export / Import JSON (Bêta & transfert)
              </h3>
              <button
                type="button"
                data-testid="save-export-json-btn"
                onClick={handleExport}
                className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-sky-500/50 bg-sky-950/60 px-3.5 text-xs font-medium text-sky-200 transition hover:bg-sky-900/70"
              >
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Exporter en JSON</span>
              </button>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-medium text-slate-200">
                Importer un fichier `.json`
                <input
                  type="file"
                  accept="application/json,.json"
                  data-testid="save-import-json-input"
                  onChange={(e) => void handleFileChange(e)}
                  className="mt-1.5 block min-h-11 w-full cursor-pointer rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-200 file:mr-3 file:rounded-md file:border-0 file:bg-slate-800 file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-sky-200"
                />
              </label>

              <div className="flex flex-col gap-2 sm:flex-row">
                <textarea
                  value={pasteJson}
                  onChange={(e) => setPasteJson(e.target.value)}
                  rows={2}
                  aria-label="Coller un contenu JSON de sauvegarde"
                  placeholder="Ou collez directement un export JSON ici…"
                  className="w-full rounded-lg border border-slate-700 bg-slate-950 px-3 py-2 font-mono text-xs text-slate-100 placeholder:text-slate-400 focus:border-sky-400 focus:outline-none"
                />
                <button
                  type="button"
                  data-testid="save-import-json-btn"
                  disabled={pasteJson.trim().length === 0}
                  onClick={() => void runImport(pasteJson)}
                  className="inline-flex min-h-11 shrink-0 items-center justify-center gap-1.5 rounded-lg border border-emerald-500/50 bg-emerald-950/60 px-4 text-xs font-medium text-emerald-200 transition hover:bg-emerald-900/70 disabled:cursor-not-allowed disabled:opacity-45"
                >
                  <Upload className="h-4 w-4" aria-hidden="true" />
                  <span>Importer</span>
                </button>
              </div>
            </div>

            {importError ? (
              <div
                data-testid="save-import-error"
                role="alert"
                className="rounded-lg border border-red-500/50 bg-red-950/60 px-3 py-2 text-xs font-medium text-[#f87171]"
              >
                {importError}
              </div>
            ) : null}
          </section>
        </div>
      </ResponsiveSheet>

      <ConfirmDialog
        open={open && confirmAction !== null}
        title={
          confirmAction?.kind === 'delete'
            ? `Supprimer l’emplacement ${confirmAction.slotNumber} ?`
            : `Écraser l’emplacement ${confirmAction?.slotNumber ?? ''} ?`
        }
        description={
          confirmAction?.kind === 'delete'
            ? 'Cette sauvegarde manuelle sera définitivement effacée de cet appareil.'
            : 'La sauvegarde actuelle de cet emplacement sera remplacée par votre partie en cours.'
        }
        confirmLabel={confirmAction?.kind === 'delete' ? 'Supprimer' : 'Écraser'}
        tone={confirmAction?.kind === 'delete' ? 'danger' : 'warning'}
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (!confirmAction) return;
          const target = confirmAction;
          setConfirmAction(null);
          if (target.kind === 'delete') {
            void deleteManualSlot(target.slotId);
          } else {
            void saveManualSlot(target.slotId, `Emplacement ${target.slotNumber}`);
          }
        }}
      />
    </>
  );
}
