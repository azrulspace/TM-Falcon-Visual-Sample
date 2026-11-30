import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { AccessDenied } from '@/components/common/AccessDenied';
import { PrototypeNotice } from '@/components/common/PrototypeNotice';
import { useToast } from '@/contexts/ToastContext';
import { SITE_MESSAGES } from '@/features/sites/config';
import { sitesApi, useCanManageSites, useSites } from '@/features/sites/hooks';
import { averageCentre } from '@/features/sites/rules';
import { SiteForm } from '@/features/sites/SiteForm';
import { sitesPreview } from '@/features/sites/store';

/** New site (section 5.2). */
export default function SiteNew() {
  const canManage = useCanManageSites();
  const { sites } = useSites();
  const { addToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    document.title = 'New site | Falcon';
  }, []);

  if (!canManage) return <AccessDenied pageTitle="New site" message={SITE_MESSAGES.accessDenied} />;

  return (
    <div className="mx-auto w-full max-w-3xl pb-16">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-foreground">New site</h1>
        <PrototypeNotice available={sitesPreview} />
      </div>
      <SiteForm
        sites={sites}
        initialCentre={averageCentre(sites)}
        submitLabel="Create site"
        savingLabel="Creating site"
        disabled={!sitesPreview}
        onSubmit={async (input) => {
          const site = await sitesApi.createSite(input);
          addToast('success', 'Site created.');
          navigate('/settings/sites', { state: { highlightId: site.id } });
        }}
        onCancel={() => navigate('/settings/sites')}
      />
    </div>
  );
}
