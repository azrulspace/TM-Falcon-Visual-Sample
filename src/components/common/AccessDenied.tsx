import { useNavigate } from 'react-router-dom';
import { ArrowLeft, ShieldOff } from 'lucide-react';
import { Button } from '@/components/ui/button';

/** Shown when a role opens a page it may not see. */
export function AccessDenied({ pageTitle, message = 'You do not have access to this page.' }: { pageTitle: string; message?: string }) {
  const navigate = useNavigate();
  return (
    <div className="flex w-full items-center justify-center p-6">
      <h1 className="sr-only">{pageTitle}</h1>
      <div className="w-full max-w-md space-y-3 rounded-xl border border-border bg-card p-6 text-center">
        <div className="mx-auto flex size-10 items-center justify-center rounded-lg border border-border bg-muted text-muted-foreground">
          <ShieldOff className="size-5" />
        </div>
        <h2 className="text-sm font-semibold text-foreground">Access denied</h2>
        <p className="text-xs text-muted-foreground">{message}</p>
        <Button size="sm" variant="outline" onClick={() => navigate('/overview')} className="gap-1.5 text-xs">
          <ArrowLeft className="size-3.5" />
          Back to Overview
        </Button>
      </div>
    </div>
  );
}
