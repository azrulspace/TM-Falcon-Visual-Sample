import type { ResolvedEntity } from '@/lib/selection';
import { EMPTY_VALUE } from '@/lib/utils';
import { PopupField } from './PopupField';

/** Details of an asset, a roller or a cable of the network: code, name, category, class, state and site. */
export function NetworkPopupContent({ entity }: { entity: ResolvedEntity }) {
  const data = entity.data ?? {};
  const text = (key: string) => String(data[key] ?? EMPTY_VALUE);
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-3" data-testid="network-popup-content">
      <PopupField label="Code">
        <span className="font-mono">{text('code')}</span>
      </PopupField>
      <PopupField label="Name">
        <span className="font-mono">{text('name')}</span>
      </PopupField>
      <PopupField label="Category">{text('category')}</PopupField>
      {data.cableClass && <PopupField label="Class">{text('cableClass')}</PopupField>}
      <PopupField label="Feature state">{text('featureState')}</PopupField>
      <PopupField label="Site">{text('site')}</PopupField>
    </dl>
  );
}
