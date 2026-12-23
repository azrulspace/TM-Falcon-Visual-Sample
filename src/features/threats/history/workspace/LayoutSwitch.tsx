import { useSearchParams } from 'react-router-dom';
import { SegmentedRadio } from '@/components/common/SegmentedRadio';

export type HistoryLayout = 'current' | 'workspace' | 'explore';
const KEY = 'falcon_history_layout';

/** The layout of History and patterns: the address wins, then the last choice in this tab, then the workspace. */
export function useHistoryLayout(): HistoryLayout {
  const [params] = useSearchParams();
  const asked = params.get('layout');
  if (asked === 'current' || asked === 'workspace' || asked === 'explore') return asked;
  const saved = sessionStorage.getItem(KEY);
  return saved === 'current' || saved === 'explore' ? saved : 'workspace';
}

/** Switches between the current page and the workspace and Explorer variations, for review side by side. */
export function LayoutSwitch() {
  const layout = useHistoryLayout();
  const [, setParams] = useSearchParams();
  return (
    <SegmentedRadio
      label="Layout"
      value={layout}
      onChange={(next) => {
        sessionStorage.setItem(KEY, next);
        setParams(new URLSearchParams({ layout: next }));
      }}
      options={[
        { value: 'current', label: 'Current' },
        { value: 'workspace', label: 'Workspace' },
        { value: 'explore', label: 'Explorer' },
      ]}
    />
  );
}
