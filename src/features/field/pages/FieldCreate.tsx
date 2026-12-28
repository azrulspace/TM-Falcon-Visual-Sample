import { Navigate, useSearchParams } from 'react-router-dom';
import { CreateOptions } from '../CreateOptions';
import { FIELD_PATHS } from '../paths';

/** New: everything a field person can send, on one screen. An old link with a street opens the report. */
export default function FieldCreate() {
  const street = useSearchParams()[0].get('street');
  if (street) return <Navigate to={FIELD_PATHS.newEvent({ street })} replace />;
  return (
    <div className="px-4 pb-6 pt-2 md:px-6 lg:max-w-2xl">
      <CreateOptions />
    </div>
  );
}
