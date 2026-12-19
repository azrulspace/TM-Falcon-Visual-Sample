import { MapPopupShell } from '@/components/overview/popups/MapPopupShell';
import { PopupField } from '@/components/overview/popups/PopupField';
import { usePopupPlacement } from '@/components/overview/popups/usePopupPlacement';
import { cn } from '@/lib/utils';
import { MAP_INFO_LAYERS } from './config';
import type { MapInfoData } from './hooks';
import { coversDistrict, dayLabel, floodDates, formatDay, formatPeriod, hasEnded } from './rules';
import type { MapInfoPick } from './types';

export interface MapInfoPopupProps {
  pick: MapInfoPick;
  info: MapInfoData;
  dayIndex: number;
  anchorScreenPos: { x: number; y: number } | null;
  containerSize: { width: number; height: number };
  panelOpen: boolean;
  onClose: () => void;
}

const dotOf = (tone: string) => MAP_INFO_LAYERS.forecast.legend.find((row) => row.key === tone)?.dot;

/** Popup of a picked district (forecast or warnings) or flooded place. */
export function MapInfoPopup({ pick, info, dayIndex, anchorScreenPos, containerSize, panelOpen, onClose }: MapInfoPopupProps) {
  const { popupRef, placement, maxHeight } = usePopupPlacement(pick, anchorScreenPos, containerSize, panelOpen);
  const shell = { popupRef, side: placement.side, tailOffset: placement.tailOffset, maxHeight, onClose, plainId: true, style: { left: placement.x, top: placement.y } };

  if (pick.layer === 'floods') {
    const place = info.floods.find((item) => item.id === pick.id);
    if (!place) return null;
    const dates = floodDates(place.properties.dates);
    return (
      <MapPopupShell {...shell} typeChip="Flood" id={dates.length === 1 ? 'Reported once' : `Reported ${dates.length} times`}>
        <dl>
          <PopupField label={dates.length === 1 ? 'Date of the report' : 'Dates of the reports, newest first'}>
            <ul className="grid grid-cols-3 gap-x-3 gap-y-1.5 font-mono tabular-nums">
              {dates.map((date) => (
                <li key={date}>{formatDay(date)}</li>
              ))}
            </ul>
          </PopupField>
        </dl>
        <p className="text-muted-foreground">From news reports. The place and date can be wrong.</p>
      </MapPopupShell>
    );
  }

  const district = info.districts.find((item) => item.id === pick.id)?.properties;
  if (!district) return null;

  if (pick.layer === 'warnings') {
    const warnings = info.warnings.filter((warning) => coversDistrict(warning, district));
    if (warnings.length === 0) return null;
    return (
      <MapPopupShell {...shell} typeChip="District" id={district.name} subtitle={district.state}>
        <dl className="space-y-3">
          {warnings.map((warning) => (
            <PopupField key={warning.id} label={hasEnded(warning, info.now) ? 'No longer in force' : new Date(warning.validFrom) > info.now ? 'Starts later' : 'In force'}>
              <p>{warning.title}</p>
              <p className="font-normal text-muted-foreground">{formatPeriod(warning.validFrom, warning.validTo)}</p>
            </PopupField>
          ))}
        </dl>
      </MapPopupShell>
    );
  }

  const week = info.forecast?.[district.code ?? ''] ?? [];
  const day = week.find((item) => item.date === info.days[dayIndex]);
  if (!day) return null;
  return (
    <MapPopupShell {...shell} typeChip="District" id={district.name} subtitle={district.state}>
      <dl className="space-y-3">
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <PopupField label={dayLabel(day.date, dayIndex)}>{day.summary}</PopupField>
          <PopupField label="Temperature">
            <span className="font-mono tabular-nums">{`${day.minTemp}° to ${day.maxTemp}°`}</span>
          </PopupField>
        </div>
        <div className="grid grid-cols-3 gap-3 border-t border-border pt-3">
          <PopupField label="Morning">{day.morning}</PopupField>
          <PopupField label="Afternoon">{day.afternoon}</PopupField>
          <PopupField label="Night">{day.night}</PopupField>
        </div>
      </dl>
      <ul aria-label="Next days" className="space-y-1.5 border-t border-border pt-3">
        {info.days.map((date, index) => {
          const item = week.find((entry) => entry.date === date);
          return (
            item && (
              <li key={date} className={cn('grid grid-cols-[4.5rem_1fr_auto] items-center gap-2', index === dayIndex ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
                <span>{dayLabel(date, index)}</span>
                <span className="flex min-w-0 items-center gap-2">
                  <span aria-hidden="true" className={cn('size-2 shrink-0 rounded-full', dotOf(item.tone))} />
                  <span className="truncate">{item.summary}</span>
                </span>
                <span className="font-mono tabular-nums">{`${item.minTemp}° to ${item.maxTemp}°`}</span>
              </li>
            )
          );
        })}
      </ul>
    </MapPopupShell>
  );
}
