// Entry point of oauth-callback.html: completes the login the editor started and returns to the app.
import { finishLogin, LoginError } from '@/core/auth/login'
import { saveToken } from '@/core/auth/storage'
import { browserStorage } from './browser-storage'
import { loginSettings } from './settings'

const status = document.getElementById('status')
const back = document.getElementById('back')

async function complete() {
  try {
    const token = await finishLogin(
      new URLSearchParams(window.location.search),
      browserStorage('sessionStorage'),
      loginSettings(window.location.origin, import.meta.env.BASE_URL),
    )
    if (!saveToken(browserStorage('localStorage'), token)) {
      throw new LoginError('This browser would not keep the login. Check that site data is allowed, then log in again.')
    }
    window.location.replace(import.meta.env.BASE_URL)
  } catch (error) {
    if (status) status.textContent = error instanceof LoginError ? error.message : 'The login failed. Start it again from the editor.'
    if (back) back.hidden = false
  }
}

void complete()
