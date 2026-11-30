import React from 'react';
import { MapPin, Layers, Cpu } from 'lucide-react';
import { TabNav, type TabNavItem } from '@/components/common/TabNav';
import { useAssets } from '@/contexts/AssetsContext';

export interface AssetsModuleTabsProps {
  activeTab: 'poles' | 'cable_spans' | 'devices';
  polesCount: number;
  cableSpansCount: number;
  devicesCount?: number;
}

export const AssetsModuleTabs: React.FC<AssetsModuleTabsProps> = ({
  activeTab,
  polesCount,
  cableSpansCount,
  devicesCount,
}) => {
  const { richDevices } = useAssets();
  const resolvedDevicesCount = devicesCount ?? richDevices.length;

  const tabs: TabNavItem<AssetsModuleTabsProps['activeTab']>[] = [
    {
      key: 'poles',
      label: 'Poles',
      count: polesCount,
      route: '/assets/poles',
      icon: <MapPin className="size-3.5 shrink-0" />,
    },
    {
      key: 'cable_spans',
      label: 'Cable spans',
      count: cableSpansCount,
      route: '/assets/cable-spans',
      icon: <Layers className="size-3.5 shrink-0" />,
    },
    {
      key: 'devices',
      label: 'Devices',
      count: resolvedDevicesCount,
      route: '/assets/inventory',
      icon: <Cpu className="size-3.5 shrink-0" />,
    },
  ];

  return <TabNav label="Assets and devices modules" tabs={tabs} activeKey={activeTab} />;
};
