import { useWideField } from '../media';
import { JobsControls, JobsList, JobsMap, useJobs } from '../jobs';

/**
 * Jobs: every open job of the team by place, as a list or on a map. The team decides where to go first.
 * A wide screen keeps the list in its side panel, so this screen is the map.
 */
export default function FieldJobs() {
  const wide = useWideField();
  const { view, filter } = useJobs();
  if (wide) return <JobsMap />;
  const map = view === 'map' && filter !== 'done';
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <JobsControls />
      {map ? (
        <JobsMap />
      ) : (
        <div className="px-4 pb-6 md:px-6">
          <JobsList />
        </div>
      )}
    </div>
  );
}
