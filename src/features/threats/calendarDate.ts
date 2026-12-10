import { formatEventDate } from '@/lib/dateTime';

/** A calendar date (year month day) as shown in the threat pages. */
export const calendarDate = (value: string) => formatEventDate(`${value}T09:00:00+08:00`).split(',').slice(0, 2).join(',');
