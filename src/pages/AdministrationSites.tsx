import { Link } from 'react-router-dom';
import { useAssets } from '@/contexts/AssetsContext';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel } from '@/lib/permissions';
import { tagPermissions } from '@/features/tags/model';

export default function AdministrationSites() {
  const { sites, poles } = useAssets();
  const { accountLabel } = useAppContext();
  if (!tagPermissions(getRoleFromAccountLabel(accountLabel)).canViewManagement)
    return <h1 className="text-2xl font-semibold">Access denied</h1>;
  return (
    <section className="space-y-5">
      <h1 className="text-2xl font-semibold">Sites</h1>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card">
        {sites.map((site) => (
          <li
            key={site.id}
            className="flex min-h-11 items-center justify-between px-5 text-sm"
          >
            <span>{site.name}</span>
            <Link
              className="text-primary underline"
              to={'/assets/poles?site=' + encodeURIComponent(site.name)}
            >
              {
                poles.filter(
                  (pole) =>
                    pole.siteId === site.id && pole.lifecycle !== 'Deleted',
                ).length
              }{' '}
              poles
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
