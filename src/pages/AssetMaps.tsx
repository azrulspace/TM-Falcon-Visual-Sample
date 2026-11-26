import { useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ShieldOff, ArrowLeft } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useAppContext } from '@/contexts/AppContext';
import { getRoleFromAccountLabel, getAssetMapPermissions } from '@/lib/permissions';

export default function AssetMaps() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { accountLabel } = useAppContext();

  const role = getRoleFromAccountLabel(accountLabel);
  const simulateNoPermission = searchParams.get('permission') === 'denied';
  const permissions = getAssetMapPermissions(role, simulateNoPermission);

  useEffect(() => {
    const prevTitle = document.title;
    document.title = 'Asset Maps · FALCON';
    return () => {
      document.title = prevTitle;
    };
  }, []);

  if (!permissions.canViewAssetMaps) {
    return (
      <div
        className="w-full h-full flex items-center justify-center p-6 bg-background text-foreground"
        data-testid="asset-maps-no-permission"
      >
        <h1 className="sr-only">Asset Maps</h1>
        <div className="max-w-md w-full rounded-xl border border-border bg-card p-6 text-center space-y-3">
          <div className="size-10 rounded-lg bg-muted border border-border flex items-center justify-center mx-auto text-muted-foreground">
            <ShieldOff className="size-5" />
          </div>
          <h2 className="text-sm font-semibold text-foreground">No permission to view Asset Maps</h2>
          <p className="text-xs text-muted-foreground leading-relaxed">
            {permissions.viewDisabledReason}
          </p>
          <div className="pt-1">
            <Button
              size="sm"
              variant="outline"
              onClick={() => navigate('/overview')}
              className="gap-1.5 text-xs cursor-pointer"
            >
              <ArrowLeft className="size-3.5" />
              <span>Return to Overview</span>
            </Button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div
      className="w-full h-full min-h-0 flex flex-col relative overflow-hidden bg-background text-foreground"
      data-testid="asset-maps-page"
    >
      <h1 className="sr-only">Asset Maps</h1>
    </div>
  );
}
