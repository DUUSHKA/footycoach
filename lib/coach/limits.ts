// Request limits shared by the browser (to stay under them) and the routes (to enforce them).
// No `server-only`: both sides import this.
export const MAX_TURNS = 20;
export const MAX_USER_CHARS = 1000;
export const MAX_ASSISTANT_CHARS = 4000;
/** A captured frame's base64 length. */
export const MAX_FRAME_BASE64 = 300 * 1024;
