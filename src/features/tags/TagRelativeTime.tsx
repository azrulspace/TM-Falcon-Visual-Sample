import { useEffect, useState } from 'react';
import { RelativeTime } from '@/components/common/RelativeTime';

export function TagRelativeTime({ date }: { date: string }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  return <RelativeTime date={date} now={Math.max(now, Date.parse(date))} />;
}
