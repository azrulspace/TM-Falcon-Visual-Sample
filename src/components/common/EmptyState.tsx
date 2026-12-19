import type { ElementType, ReactNode } from 'react';

interface EmptyStateProps {
  icon?: ElementType<{ className?: string }>;
  title: string;
  description: ReactNode;
  action?: ReactNode;
}

/** Centred empty state: icon, title, explanation and an optional action. */
export function EmptyState({ icon: Icon, title, description, action }: EmptyStateProps) {
  return (
    <div className="empty_state flex flex-col items-center justify-center text-center p-12">
      <div className="w-10 h-10 rounded-full bg-tertiary text-icon-brand flex items-center justify-center mb-4">
        {Icon && <Icon className="w-5 h-5" />}
      </div>
      <div className="text_md font-semibold text-primary mb-1">{title}</div>
      <div className="text_sm text-tertiary max-w-[40ch] mb-4">{description}</div>
      {action && <div>{action}</div>}
    </div>
  );
}
