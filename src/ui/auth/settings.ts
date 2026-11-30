import { config } from '@/core/config'
import { callbackUrl, type LoginSettings } from '@/core/auth/login'

/** The login settings for this deployment. The redirect URI is the callback page of the running app. */
export function loginSettings(origin: string, baseUrl: string): LoginSettings {
  return {
    webUrl: config.osmWebUrl,
    clientId: config.osmClientId,
    redirectUri: callbackUrl(origin, baseUrl),
    scope: config.osmScopes,
  }
}
