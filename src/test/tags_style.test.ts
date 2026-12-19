import assert from 'node:assert/strict';
import test from 'node:test';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

function tsxFiles(directory: string): string[] {
  return readdirSync(directory).flatMap((name) => {
    const path = join(directory, name);
    if (statSync(path).isDirectory()) return tsxFiles(path);
    return path.endsWith('.tsx') ? [path] : [];
  });
}

test('Tag, site and asset screens use the project style contract', () => {
  const files = [
    ...tsxFiles('src/features/tags'),
    ...tsxFiles('src/features/sites'),
    ...tsxFiles('src/features/assets'),
    ...tsxFiles('src/features/eventRisk'),
    ...tsxFiles('src/features/threats'),
    ...tsxFiles('src/features/manualEvents'),
    ...tsxFiles('src/features/preventive'),
    ...tsxFiles('src/features/field'),
    ...tsxFiles('src/features/mapInfo'),
    'src/pages/CreateEvent.tsx',
    'src/pages/ThreatPage.tsx',
    'src/pages/AssetRegister.tsx',
    'src/pages/AssetRecordPage.tsx',
    'src/pages/AssetFormPage.tsx',
    'src/pages/CableRegister.tsx',
    'src/pages/CableRecordPage.tsx',
    'src/pages/ProtectionRegister.tsx',
    'src/pages/ImportRegister.tsx',
    'src/pages/ImportRecordPage.tsx',
    'src/pages/FeatureStateRegister.tsx',
    'src/pages/CategoryRegister.tsx',
    'src/pages/ProtectionFormPage.tsx',
    'src/components/common/FormFields.tsx',
    'src/components/common/DiscardChangesDialog.tsx',
    'src/pages/TagManagement.tsx',
    'src/pages/Sites.tsx',
    'src/pages/SiteNew.tsx',
    'src/pages/SiteEdit.tsx',
    'src/components/common/ResponsiveDialogContent.tsx',
    'src/components/common/SaveErrorNotice.tsx',
    'src/components/common/TableParts.tsx',
    'src/components/common/AccessDenied.tsx',
    'src/components/common/PrototypeNotice.tsx',
  ];
  const forbidden =
    /#[0-9a-fA-F]{3,8}\b|\b(?:backdrop-blur|ExternalLink|shadow-(?:sm|md|lg|xl|2xl))\b|\b(?:bg-(?:popover|card|background|muted)|border-border)\/\d+\b|\btext-(?:base|lg|xl|3xl|4xl|5xl|\[\d+px\])/;
  for (const file of files) assert.doesNotMatch(readFileSync(file, 'utf8'), forbidden, file);
});
