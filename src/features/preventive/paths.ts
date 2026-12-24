/** Addresses of the protection requests of Animal and rodent. */
export const ANIMAL_HOME = '/threats/animal';
export const REQUESTS_PATH = '/threats/animal/protection/requests';

export const requestPath = (id: string) => `${REQUESTS_PATH}/${encodeURIComponent(id)}`;
export const recordInstallationPath = (id: string) => `${requestPath(id)}/record`;
/** The calendar of the approved requests, on the Requests page. */
export const SCHEDULE_PATH = `${REQUESTS_PATH}?view=calendar`;
/** Rollers and cables, the one list of everything that is installed. */
export const INVENTORY_PATH = '/threats/animal/protection/inventory';
export const EFFECTIVENESS_PATH = '/threats/animal/protection/effectiveness';
/** The before and after comparison of one roller. */
export const impactPath = (rollerCode: string) => `${EFFECTIVENESS_PATH}/${encodeURIComponent(rollerCode)}`;
