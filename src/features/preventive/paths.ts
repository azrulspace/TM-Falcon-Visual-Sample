/** Addresses of the protection requests of Animal and rodent. */
export const ANIMAL_HOME = '/threats/animal';
export const REQUESTS_PATH = '/threats/animal/preventive/requests';

export const requestPath = (id: string) => `${REQUESTS_PATH}/${encodeURIComponent(id)}`;
export const recordInstallationPath = (id: string) => `${requestPath(id)}/record`;
/** Opens the new request form with this event chosen. */
export const newRequestPath = (eventId: string) => `${REQUESTS_PATH}?new=1&event=${encodeURIComponent(eventId)}`;
export const SCHEDULE_PATH = '/threats/animal/preventive/schedule';
export const INVENTORY_PATH = '/threats/animal/deterrent/inventory';
