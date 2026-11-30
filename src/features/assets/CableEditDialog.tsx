import { useState } from 'react';
import { SelectInput, TextAreaField, TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { useSites } from '@/features/sites/hooks';
import { ASSET_CFG } from './config';
import { assetsApi, useFeatureStates } from './hooks';
import { toAssetSaveError } from './rules';
import type { Cable } from './types';

function CableForm({ cable, onClose }: { cable: Cable; onClose: () => void }) {
  const { sites } = useSites();
  const { featureStates } = useFeatureStates();
  const { addToast } = useToast();
  const [initial] = useState(() => ({ className: cable.className ?? '', siteId: cable.siteId, featureStateCode: cable.featureStateCode ?? '', note: cable.note }));
  const [values, setValues] = useState(initial);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const dirty = JSON.stringify(values) !== JSON.stringify(initial);
  const set = (patch: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  };
  const noteTooLong = values.note.length > ASSET_CFG.noteMaxLength;

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    if (saving || noteTooLong) return;
    setSaving(true);
    setError(null);
    try {
      await assetsApi.updateCable(cable.id, { className: values.className || null, siteId: values.siteId, featureStateCode: values.featureStateCode || null, note: values.note });
      addToast('success', 'Cable saved.');
      onClose();
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form noValidate onSubmit={submit} className="space-y-3 text-xs">
      <DialogHeader>
        <DialogTitle>
          Edit <span className="font-mono">{cable.code}</span>
        </DialogTitle>
        <DialogDescription className="text-xs">The code and the shape of a cable cannot change.</DialogDescription>
      </DialogHeader>
      <TextField label="Class" value={values.className} onChange={(className) => set({ className: className.slice(0, ASSET_CFG.codeMaxLength) })} />
      <SelectInput label="Site" value={values.siteId} onChange={(siteId) => set({ siteId })} options={sites.map((site) => ({ value: site.id, label: site.name }))} />
      <SelectInput
        label="Feature state"
        value={values.featureStateCode}
        onChange={(featureStateCode) => set({ featureStateCode })}
        options={[{ value: '', label: 'Not set' }, ...featureStates.map((state) => ({ value: state.code, label: state.name }))]}
      />
      <TextAreaField
        label="Note"
        value={values.note}
        onChange={(note) => set({ note })}
        counter={`${values.note.length} of ${ASSET_CFG.noteMaxLength}`}
        error={noteTooLong ? `Notes can have up to ${ASSET_CFG.noteMaxLength} characters.` : undefined}
      />
      <SaveErrorNotice error={error} onRetry={() => void submit()} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" className="h-9 px-4 text-xs font-semibold" disabled={saving || !dirty || noteTooLong}>
          {saving ? 'Saving' : 'Save changes'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Edits the metadata of a cable: Class, Site, Feature state and Note. */
export function CableEditDialog({ cable, open, onClose }: { cable: Cable; open: boolean; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && (
        <ResponsiveDialogContent>
          <CableForm key={cable.id} cable={cable} onClose={onClose} />
        </ResponsiveDialogContent>
      )}
    </Dialog>
  );
}
