import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ResponsiveDialogContent } from '@/components/common/ResponsiveDialogContent';
import { SaveErrorNotice, type SaveError } from '@/components/common/SaveErrorNotice';
import { Button } from '@/components/ui/button';
import { Dialog, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { useToast } from '@/contexts/ToastContext';
import { describeSiteInUse, holdsRecords, toSiteSaveError } from './rules';
import { sitesApi } from './store';
import type { Site } from './types';

function DeleteForm({ site, onClose }: { site: Site; onClose: () => void }) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<SaveError | null>(null);
  const inUse = holdsRecords(site.baselineStats);

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      await sitesApi.deleteSite(site.id);
      addToast('success', 'Site deleted.');
      onClose();
    } catch (caught) {
      setError(toSiteSaveError(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4 text-xs">
      <DialogHeader>
        <DialogTitle>{inUse ? 'This site cannot be deleted' : 'Delete site'}</DialogTitle>
        <DialogDescription className="text-xs text-foreground">
          {inUse ? describeSiteInUse(site.name, site.baselineStats) : `Delete ${site.name}? This cannot be undone.`}
        </DialogDescription>
      </DialogHeader>
      <SaveErrorNotice error={error} onRetry={remove} />
      <DialogFooter>
        {inUse ? (
          <>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose}>
              Close
            </Button>
            <Button className="h-9 px-4 text-xs font-semibold" onClick={() => navigate(`/assets/poles?siteId=${encodeURIComponent(site.id)}`)}>
              View assets
            </Button>
          </>
        ) : (
          <>
            <Button variant="outline" className="h-9 px-3.5 text-xs" onClick={onClose} disabled={saving}>
              Cancel
            </Button>
            <Button variant="destructive" className="h-9 px-4 text-xs font-semibold" onClick={remove} disabled={saving}>
              {saving ? 'Deleting' : error && !error.conflict ? 'Retry' : 'Delete site'}
            </Button>
          </>
        )}
      </DialogFooter>
    </div>
  );
}

/** Delete or explain why a site cannot be deleted (section 5.5). */
export function DeleteSiteDialog({ site, onClose }: { site: Site | null; onClose: () => void }) {
  return (
    <Dialog open={site !== null} onOpenChange={(open) => !open && onClose()}>
      {site && (
        <ResponsiveDialogContent finalFocus={() => document.getElementById(`site-delete-${site.id}`) ?? document.getElementById('new-site-button')}>
          <DeleteForm key={site.id} site={site} onClose={onClose} />
        </ResponsiveDialogContent>
      )}
    </Dialog>
  );
}
