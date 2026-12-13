import NOT_FOUND from '../errors/notFound.js';

// Handler for requests that match no route (HTTP adapter `setNotFound`).
export default async () => ({ status: NOT_FOUND.statusCode, body: NOT_FOUND });
