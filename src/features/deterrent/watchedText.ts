/** How long a person watched, for example "30 minutes" or "2 hours". */
export const watchedText = (minutes: number) => (minutes < 60 ? `${minutes} minutes` : minutes === 60 ? '1 hour' : `${minutes / 60} hours`);
