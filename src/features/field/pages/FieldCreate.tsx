import { Navigate, useSearchParams } from 'react-router-dom';
import { CreateOptions } from '../CreateOptions';
import { FIELD_PATHS } from '../paths';

/** The choices of the + button as a page, for a link or an app shortcut. An old link with a street opens the report. */
export default function FieldCreate() {
  const street = useSearchParams()[0].get('street');
  if (street) return <Navigate to={FIELD_PATHS.newEvent({ street })} replace />;
  return (
    <div className="animate-in fade-in duration-200">
      <CreateOptions />
    </div>
  );
}
