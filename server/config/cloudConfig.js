/**
 * Public OAuth client identifiers for Cloud Import.
 *
 * SECURITY:
 * - Only PUBLIC identifiers (Dropbox App Key / Google Client ID) may be placed here.
 * - NEVER put GOOGLE_DRIVE_CLIENT_SECRET, DROPBOX_APP_SECRET, or any private secret in this file.
 * - Dropbox uses Authorization Code + PKCE (S256), which works securely without a client secret.
 * - Google Drive Authorization Code exchange requires GOOGLE_DRIVE_CLIENT_SECRET on the server.
 */
export const PUBLIC_CLOUD_CONFIG = {
  dropboxAppKey: '',
  googleDriveClientId: '',
};
