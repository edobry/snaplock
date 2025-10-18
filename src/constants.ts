// Shared constants used across the application

// URLs and Domains
export const URL = 'https://cardholder.ebtedge.com/';
export const CARDHOLDER_DOMAIN = 'cardholder.ebtedge.com';
export const OAUTH_PROVIDER_DOMAIN = 'login5.fisglobal.com';
export const OAUTH_PROVIDER_URL_PATTERN = '**/login5.fisglobal.com/**';

// UI Element IDs
export const FREEZE_BUTTON_ID = 'freezeCard';
export const UNFREEZE_BUTTON_ID = 'unfreezeCard';

// Timeouts (in milliseconds)
export const DEFAULT_TIMEOUT = 15000;
export const LOGIN_TIMEOUT = 10000;
export const NAVIGATION_TIMEOUT = 15000;
export const CLIENT_VALIDATION_DELAY = 500;
export const BUTTON_READY_TIMEOUT = 5000;
export const POST_ACTION_WAIT = 2000;

// Playwright Wait States
export const DOM_CONTENT_LOADED = 'domcontentloaded';
export const NETWORK_IDLE = 'networkidle';
export const VISIBLE_STATE = 'visible';

// Card States
export const CARD_STATE_ACTIVE = 'active';
export const CARD_STATE_FROZEN = 'frozen';
export const CARD_STATE_UNKNOWN = 'unknown';

// Action Names
export const ACTION_FREEZE = 'freeze';
export const ACTION_UNFREEZE = 'unfreeze';

// UI Element Labels
export const USER_ID_LABEL = 'User ID';
export const PASSWORD_LABEL = 'Password';
export const LOGIN_BUTTON_NAME = 'Login';
export const CONFIRM_BUTTON_NAME = 'Ok';

// File Paths
export const LOGIN_ERROR_SCREENSHOT = 'login-error.png';
export const SESSION_FILE = '.session-cookies.json';

// Session Configuration
export const SESSION_EXPIRY_HOURS = 12; // Consider session expired after 12 hours

// Browser Configuration
export const BROWSER_ARGS = [
  '--disable-blink-features=AutomationControlled',
  '--disable-dev-shm-usage', 
  '--disable-features=IsolateOrigins,site-per-process',
  '--disable-site-isolation-trials',
  '--no-sandbox',
  '--disable-setuid-sandbox',
  '--disable-web-security',
  '--disable-features=VizDisplayCompositor',
  // Additional stealth arguments for better fingerprinting evasion
  '--disable-extensions',
  '--disable-plugins',
  '--disable-default-apps',
  '--disable-background-timer-throttling',
  '--disable-backgrounding-occluded-windows',
  '--disable-renderer-backgrounding',
  '--disable-field-trial-config',
  '--disable-back-forward-cache',
  '--disable-ipc-flooding-protection',
  '--no-default-browser-check',
  '--no-first-run',
  '--window-size=1920,1080',
];

export const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36';

export const VIEWPORT = { width: 1920, height: 1080 };

export const EXTRA_HTTP_HEADERS = {
  'Accept-Language': 'en-US,en;q=0.9',
};
