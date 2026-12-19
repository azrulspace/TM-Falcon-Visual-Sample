import { useLocation, useNavigate } from 'react-router-dom';
import { HelpCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';

export default function PlannedPage() {
  const location = useLocation();
  const navigate = useNavigate();

  const title = location.pathname.split('/').pop()?.replace(/-/g, ' ').replace(/\b\w/g, l => l.toUpperCase()) || 'Planned Page';

  return (
    <div>
      <div className="mb-6">
        <h1 className="h2 mt-2">{title}</h1>
        <p className="text_sm text-tertiary max-w-[720px] mt-1">This page is planned for a future release.</p>
      </div>
      <div className="app_card mt-6 flex flex-col items-center justify-center p-12 text-center">
        <div className="w-16 h-16 bg-secondary rounded-full flex items-center justify-center mb-4">
          <HelpCircle className="w-8 h-8 text-quaternary" />
        </div>
        <h4 className="h4 mb-2">Planned page</h4>
        <p className="text_md text-tertiary mb-6">The {title} screen is not part of this prototype.</p>
        <Button variant="outline" className="min-h-[44px] px-6 text-sm" onClick={() => navigate('/overview')}>Back to Overview</Button>
      </div>
    </div>
  );
}
