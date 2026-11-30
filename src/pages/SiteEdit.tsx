import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { History, Info, MapPinOff } from 'lucide-react';
import { AccessDenied } from '@/components/common/AccessDenied';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { TableError, TableLoading } from '@/components/common/TableParts';
import { Button } from '@/components/ui/button';
import { useToast } from '@/contexts/ToastContext';
import { SITE_MESSAGES } from '@/features/sites/config';
import { EventGroupingCard } from '@/features/sites/EventGroupingCard';
import { sitesApi, useCanManageSites, useSiteAudit, useSites, useSitesLoad } from '@/features/sites/hooks';
import { SiteForm } from '@/features/sites/SiteForm';
import { SiteHistoryDialog } from '@/features/sites/SiteHistoryDialog';
import { TaggedAssetsRow } from '@/features/sites/TaggedAssetsRow';
import { sitesPreview } from '@/features/sites/store';

/** Edit site (section 5.3). The system site opens read only. */
export default function SiteEdit() {
  const { id = '' } = useParams();
  const canManage = useCanManageSites();
  const { sites } = useSites();
  const site = sites.find((item) => item.id === id);
  const audit = useSiteAudit(id);
  const load = useSitesLoad();
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [historyOpen, setHistoryOpen] = useState(false);
  const historyRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    document.title = site ? `Edit ${site.name} | Falcon` : 'Site not found | Falcon';
  }, [site]);

  if (!canManage) return <AccessDenied pageTitle="Edit site" message={SITE_MESSAGES.accessDenied} />;

  if (!site) {
    return (
      <div className="flex w-full items-center justify-center p-6">
        <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-6 text-center">
          <div className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
            <MapPinOff className="size-5" />
          </div>
          <h1 className="text-sm font-semibold text-foreground">Site not found</h1>
          <p className="text-xs text-muted-foreground">{SITE_MESSAGES.unknownSite}</p>
          <Link to="/settings/sites" className="inline-block text-xs text-link hover:text-link-hover hover:underline">
            Back to Sites
          </Link>
        </div>
      </div>
    );
  }

  const disabled = site.isSystem || !sitesPreview;

  return (
    <div className="mx-auto w-full max-w-3xl space-y-4 pb-16">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold tracking-tight text-foreground">Edit {site.name}</h1>
            <PrototypeNotice available={sitesPreview} />
          </div>
          <p className="mt-1 text-xs text-muted-foreground">Change the name or the centre point. Devices, assets and cables stay on this site.</p>
        </div>
        <Button ref={historyRef} variant="outline" size="sm" className="h-8 gap-1.5 px-3 text-xs" onClick={() => setHistoryOpen(true)}>
          <History className="size-3.5" />
          History
        </Button>
      </div>

      {site.isSystem && (
        <div role="status" className="flex items-center gap-2 rounded-lg border border-status-info-border bg-status-info-tint px-3 py-2 text-xs text-status-info">
          <Info className="size-4 shrink-0" />
          {SITE_MESSAGES.systemSite}
        </div>
      )}

      {load.status === 'loading' ? (
        <TableLoading label="Loading site" rows={4} />
      ) : load.status === 'error' ? (
        <TableError message={load.message ?? 'Unable to load sites. Try again.'} onRetry={load.retry} />
      ) : (
        <>
          <SiteForm
            // A saved change (here or in another tab) restarts the form from the stored values.
            key={`${site.id}:${site.name}:${site.lat}:${site.lng}`}
            sites={sites}
            site={site}
            initialCentre={{ lat: site.lat, lng: site.lng }}
            submitLabel="Save changes"
            savingLabel="Saving"
            disabled={disabled}
            note={(moved) => (moved ? 'Devices, assets and cables stay on this site.' : undefined)}
            onSubmit={async (input) => {
              await sitesApi.updateSite(site.id, input);
              addToast('success', 'Site saved.');
            }}
            onCancel={() => navigate('/settings/sites')}
          />
          <TaggedAssetsRow site={site} />
          <EventGroupingCard key={`${site.id}:${site.groupingDistanceM}:${site.relatedWindowMin}`} site={site} disabled={disabled} />
        </>
      )}

      <SiteHistoryDialog open={historyOpen} onOpenChange={setHistoryOpen} title={`History of ${site.name}`} entries={audit} finalFocus={historyRef} />
    </div>
  );
}
