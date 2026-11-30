import { useMemo } from 'react';
import { Boxes, Cable as CableIcon, Upload } from 'lucide-react';
import { CommandGroup, CommandItem, CommandSeparator } from '@/components/ui/command';
import { useAssetPermissions, useAssetsSnapshot } from './hooks';
import { assetPath, cablePath } from './paths';
import { assetsPreview } from './store';

const LIMIT = 8;
const item = 'flex cursor-pointer items-center gap-2';

/** Global search entries of the asset register: assets by code or name, cables by code, and Import. */
export function RegisterCommands({ query, onNavigate }: { query: string; onNavigate: (route: string) => void }) {
  const { assets, cables } = useAssetsSnapshot();
  const { canAdmin } = useAssetPermissions();
  const needle = query.trim().toLowerCase();
  // Thousands of records are matched here, so only a few reach the list.
  const found = useMemo(() => {
    if (needle.length < 2) return { assets: [], cables: [] };
    const first = <T,>(records: T[], matches: (record: T) => boolean) => {
      const result: T[] = [];
      for (const record of records) if (matches(record) && result.push(record) === LIMIT) break;
      return result;
    };
    return {
      assets: first(assets, (asset) => !asset.deleted && (asset.code.toLowerCase().includes(needle) || asset.name.toLowerCase().includes(needle))),
      cables: first(cables, (cable) => !cable.deleted && cable.code.toLowerCase().includes(needle)),
    };
  }, [assets, cables, needle]);
  if (!assetsPreview) return null;
  return (
    <>
      <CommandGroup heading="Asset register">
        <CommandItem value="Assets register" onSelect={() => onNavigate('/assets')} className={item}>
          <Boxes className="size-4 shrink-0 text-primary" />
          <span className="text-xs font-semibold text-foreground">Assets</span>
        </CommandItem>
        {canAdmin && (
          <CommandItem value="Import NEPS files" onSelect={() => onNavigate('/assets/import')} className={item}>
            <Upload className="size-4 shrink-0 text-primary" />
            <span className="text-xs font-semibold text-foreground">Import NEPS files</span>
          </CommandItem>
        )}
        {found.assets.map((asset) => (
          <CommandItem key={asset.id} value={`asset ${asset.code} ${asset.name} ${asset.id}`} onSelect={() => onNavigate(assetPath(asset.id))} className={item}>
            <Boxes className="size-4 shrink-0 text-muted-foreground" />
            <span className="font-mono text-xs font-semibold text-foreground">{asset.code}</span>
            {asset.name !== asset.code && <span className="text-xs text-muted-foreground">{asset.name}</span>}
          </CommandItem>
        ))}
        {found.cables.map((cable) => (
          <CommandItem key={cable.id} value={`cable ${cable.code} ${cable.id}`} onSelect={() => onNavigate(cablePath(cable.id))} className={item}>
            <CableIcon className="size-4 shrink-0 text-muted-foreground" />
            <span className="font-mono text-xs font-semibold text-foreground">{cable.code}</span>
            <span className="text-xs text-muted-foreground">{cable.categoryCode}</span>
          </CommandItem>
        ))}
      </CommandGroup>
      <CommandSeparator />
    </>
  );
}
