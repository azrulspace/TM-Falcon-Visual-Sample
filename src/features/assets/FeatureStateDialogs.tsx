import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { TextField } from '@/components/common/FormFields';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { ASSET_CFG } from './config';
import { assetsApi, useAssetsSnapshot } from './hooks';
import { featureStateBlock, toAssetSaveError, validateFeatureState } from './rules';
import type { FeatureState } from './types';

function StateForm({ state, onClose }: { state: FeatureState | null; onClose: () => void }) {
  const { featureStates } = useAssetsSnapshot();
  const { addToast } = useToast();
  const [initial] = useState(() => ({
    code: state?.code ?? '',
    name: state?.name ?? '',
    order: state ? String(state.order) : String(featureStates.length + 1),
  }));
  const [values, setValues] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const input: FeatureState = { code: values.code, name: values.name, order: /^\d+$/.test(values.order.trim()) ? Number(values.order) : Number.NaN };
  const errors = validateFeatureState(featureStates, input, state?.code);
  const show = (field: 'code' | 'name' | 'order') => (submitted || values[field] !== initial[field] ? errors[field] : undefined);
  const set = (patch: Partial<typeof initial>) => {
    setValues((current) => ({ ...current, ...patch }));
    setError(null);
  };

  const submit = async (event?: React.FormEvent) => {
    event?.preventDefault();
    setSubmitted(true);
    if (Object.keys(errors).length || saving) return;
    setSaving(true);
    setError(null);
    try {
      const saved = await assetsApi.saveFeatureState(input, state?.code);
      addToast('success', state ? `Saved ${saved.name}.` : `Added ${saved.name}.`);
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
        <DialogTitle>{state ? 'Edit feature state' : 'Add feature state'}</DialogTitle>
        <DialogDescription className="text-xs">The code cannot change after it is saved.</DialogDescription>
      </DialogHeader>
      <TextField
        label="Code"
        value={values.code}
        disabled={Boolean(state)}
        autoFocus={!state}
        onChange={(code) => set({ code: code.toUpperCase() })}
        error={show('code')}
        counter={state ? undefined : `${values.code.trim().length} of ${ASSET_CFG.stateCodeMaxLength}`}
      />
      <TextField label="Name" value={values.name} autoFocus={Boolean(state)} onChange={(name) => set({ name })} error={show('name')} counter={`${values.name.trim().length} of ${ASSET_CFG.stateNameMaxLength}`} />
      <TextField label="Order" value={values.order} inputMode="numeric" onChange={(order) => set({ order })} error={show('order')} />
      <SaveErrorNotice error={error} onRetry={() => void submit()} />
      <DialogFooter>
        <Button type="button" variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" className="h-9 px-4 text-xs font-semibold" disabled={saving}>
          {saving ? 'Saving' : state ? 'Save changes' : 'Add'}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Add or edit a feature state. `target` is null to add one. */
export function FeatureStateDialog({ open, target, onClose }: { open: boolean; target: FeatureState | null; onClose: () => void }) {
  return (
    <Dialog open={open} onOpenChange={(next) => !next && onClose()}>
      {open && (
        <ResponsiveDialogContent>
          <StateForm key={target?.code ?? 'new'} state={target} onClose={onClose} />
        </ResponsiveDialogContent>
      )}
    </Dialog>
  );
}

function DeleteState({ state, onClose }: { state: FeatureState; onClose: () => void }) {
  const snapshot = useAssetsSnapshot();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const blocked = featureStateBlock(snapshot, state);
  const usedByAssets = snapshot.assets.some((asset) => !asset.deleted && asset.featureStateCode === state.code);

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      await assetsApi.deleteFeatureState(state.code);
      addToast('success', `Deleted ${state.name}.`);
      onClose();
    } catch (caught) {
      setError(toAssetSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>{blocked ? 'This feature state cannot be deleted' : 'Delete feature state'}</DialogTitle>
        <DialogDescription className="text-xs text-foreground">{blocked ?? `Delete ${state.name}? This cannot be undone.`}</DialogDescription>
      </DialogHeader>
      <SaveErrorNotice error={error} onRetry={remove} />
      <DialogFooter>
        <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
          {blocked ? 'Close' : 'Cancel'}
        </Button>
        {blocked ? (
          <Button className="h-9 px-4 text-xs font-semibold" onClick={() => navigate(`${usedByAssets ? '/assets' : '/cables'}?featureState=${encodeURIComponent(state.code)}`)}>
            {usedByAssets ? 'View assets' : 'View cables'}
          </Button>
        ) : (
          <Button variant="destructive" className="h-9 px-4 text-xs font-semibold" onClick={remove} disabled={saving}>
            {saving ? 'Deleting' : error && !error.conflict ? 'Retry' : 'Delete'}
          </Button>
        )}
      </DialogFooter>
    </div>
  );
}

export function DeleteFeatureStateDialog({ target, onClose }: { target: FeatureState | null; onClose: () => void }) {
  return (
    <Dialog open={target !== null} onOpenChange={(next) => !next && onClose()}>
      {target && (
        <ResponsiveDialogContent>
          <DeleteState key={target.code} state={target} onClose={onClose} />
        </ResponsiveDialogContent>
      )}
    </Dialog>
  );
}
