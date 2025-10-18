import { chromium, type Page, type BrowserContext, type Browser } from 'playwright';
import { loadSession, saveSession, isSessionValid } from './session';
import {
  URL,
  CARDHOLDER_DOMAIN,
  OAUTH_PROVIDER_DOMAIN,
  FREEZE_BUTTON_ID,
  UNFREEZE_BUTTON_ID,
  OAUTH_PROVIDER_URL_PATTERN,
  DEFAULT_TIMEOUT,
  LOGIN_TIMEOUT,
  NAVIGATION_TIMEOUT,
  CLIENT_VALIDATION_DELAY,
  BUTTON_READY_TIMEOUT,
  DOM_CONTENT_LOADED,
  NETWORK_IDLE,
  VISIBLE_STATE,
  CARD_STATE_ACTIVE,
  CARD_STATE_FROZEN,
  CARD_STATE_UNKNOWN,
  ACTION_FREEZE,
  ACTION_UNFREEZE,
  USER_ID_LABEL,
  PASSWORD_LABEL,
  LOGIN_BUTTON_NAME,
  CONFIRM_BUTTON_NAME,
  LOGIN_ERROR_SCREENSHOT,
  BROWSER_ARGS,
  USER_AGENT,
  VIEWPORT,
  EXTRA_HTTP_HEADERS,
  POST_ACTION_WAIT,
} from './constants';

/**
 * Launch browser with optimized configuration for headless automation
 */
async function launchBrowser(headless: boolean = true): Promise<Browser> {
  return await chromium.launch({
    // Use Chrome instead of Chromium for better compatibility
    headless,
    channel: 'chrome',
    args: BROWSER_ARGS,
  });
}

/**
 * Create browser context with enhanced settings to avoid detection
 */
async function createBrowserContext(browser: Browser): Promise<BrowserContext> {
  const context = await browser.newContext({
    viewport: VIEWPORT,
    userAgent: USER_AGENT,
    extraHTTPHeaders: EXTRA_HTTP_HEADERS,
    // Additional stealth options
    javaScriptEnabled: true,
    acceptDownloads: false,
    ignoreHTTPSErrors: false,
    // Set realistic timezone
    timezoneId: 'America/New_York',
    // Set realistic locale
    locale: 'en-US',
    // Enable images and other resources for realistic fingerprinting
    colorScheme: 'light',
  });
  
  // Set timeouts for all operations  
  context.setDefaultTimeout(DEFAULT_TIMEOUT);
  context.setDefaultNavigationTimeout(NAVIGATION_TIMEOUT);
  
  // Add realistic permissions
  await context.grantPermissions([]);
  
  // Override navigator properties to look more realistic
  await context.addInitScript(() => {
    // Remove webdriver property
    delete (globalThis.navigator as any).webdriver;
    
    // Override plugins
    Object.defineProperty(globalThis.navigator, 'plugins', {
      get: () => [1, 2, 3, 4, 5],
    });
    
    // Override languages to be more realistic
    Object.defineProperty(globalThis.navigator, 'languages', {
      get: () => ['en-US', 'en'],
    });
    
    // Override platform
    Object.defineProperty(globalThis.navigator, 'platform', {
      get: () => 'MacIntel',
    });
    
    // Override hardwareConcurrency
    Object.defineProperty(globalThis.navigator, 'hardwareConcurrency', {
      get: () => 8,
    });
  });
  
  return context;
}

/**
 * Higher-order function that handles browser lifecycle and provides an authenticated page
 * Eliminates duplication of browser setup/teardown across all commands
 */
async function withAuthenticatedBrowser<T>(
  config: SnaplockConfig,
  pageHandler: (page: Page) => Promise<T>
): Promise<T> {
  console.log('launching browser...');
  const browser = await launchBrowser(config.headless ?? true);
  
  try {
    const context = await createBrowserContext(browser);
    const page = await ensureAuthenticated(context, config.user, config.password, config.debug);
    
    // Select the card - this is common to all operations
    console.log('selecting card...');
    await page.locator(`#${config.cardId}`).click();
    
    // Execute the actual page operations
    const result = await pageHandler(page);
    
    await context.close();
    return result;
  } finally {
    await browser.close();
  }
}

/**
 * Check if we have a valid session, or perform login if needed
 * Returns an authenticated page ready to use (already navigated to the main page)
 */
const ensureAuthenticated = async (context: BrowserContext, user: string, password: string, debug: boolean = false): Promise<Page> => {
  // Try to load saved session
  const sessionLoaded = await loadSession(context, user);
  
  if (sessionLoaded) {
    console.log('checking saved session validity...');
    const valid = await isSessionValid(context, URL);
    
    if (valid) {
      console.log('using saved session (skipping login)');
      // Create a page with the loaded session and navigate to main page
      const page = await context.newPage();
      await page.goto(URL, { waitUntil: DOM_CONTENT_LOADED });
      
      // Wait a moment for any potential redirects
      await page.waitForTimeout(POST_ACTION_WAIT);
      
      // Check if we got redirected to OAuth login despite valid JWT
      const currentUrl = page.url();
      if (currentUrl.includes(OAUTH_PROVIDER_DOMAIN)) {
        console.log('saved session rejected by server despite valid JWT, logging in...');
        await doLogin(page, user, password, debug);
        await saveSession(context, user);
      }
      
      return page;
    } else {
      console.log('saved session is invalid (OAuth tokens expired), logging in...');
    }
  }
  
  // No valid session, perform login
  const page = await context.newPage();
  await page.goto(URL, { waitUntil: DOM_CONTENT_LOADED });
  await doLogin(page, user, password, debug);
  
  // Save session after successful login
  await saveSession(context, user);
  
  // Return the authenticated page (doLogin leaves us on the authenticated page)
  // Don't navigate again - we're already there
  return page;
};

const doLogin = async (page: Page, user: string, password: string, debug: boolean = false) => {
  console.log('logging in...');
  
  try {
    // The page auto-redirects to the OAuth provider
    // We need to wait for this redirect to complete before filling in credentials
    console.log('waiting for auto-redirect to OAuth provider...');
    await page.waitForURL(OAUTH_PROVIDER_URL_PATTERN, {
      timeout: LOGIN_TIMEOUT,
      waitUntil: DOM_CONTENT_LOADED
    });
    console.log('redirected to OAuth provider');
    
    // Now we're on the OAuth login page - fill in credentials
    console.log('filling credentials...');
    const userIdField = page.getByLabel(USER_ID_LABEL);
    const passwordField = page.getByLabel(PASSWORD_LABEL);
    const loginButton = page.getByRole('button', { name: LOGIN_BUTTON_NAME });
    
    await userIdField.clear();
    await userIdField.fill(user);
    
    await passwordField.clear();
    await passwordField.fill(password);
    
    // Wait a moment for any client-side validation
    await page.waitForTimeout(CLIENT_VALIDATION_DELAY);
    
    console.log('submitting login...');
    // Make sure the button is enabled and clickable
    await loginButton.waitFor({ state: VISIBLE_STATE, timeout: BUTTON_READY_TIMEOUT });
    
    // Click login and wait for navigation to start
    await Promise.all([
      page.waitForURL(`**/${CARDHOLDER_DOMAIN}/**`, { timeout: NAVIGATION_TIMEOUT, waitUntil: DOM_CONTENT_LOADED }),
      loginButton.click()
    ]);
    
    const currentUrl = page.url();
    if (debug) {
      console.log(`[DEBUG] Current URL: ${currentUrl}`);
    }
    
    // Check if we successfully navigated back to the cardholder site
    if (!currentUrl.includes(CARDHOLDER_DOMAIN)) {
      throw new Error(`Login failed - unexpected URL: ${currentUrl}`);
    }
    
    console.log('login completed successfully');
    // Give the page a moment to fully load after OAuth redirect
    await page.waitForLoadState(NETWORK_IDLE, { timeout: LOGIN_TIMEOUT });
    
  } catch (error) {
    console.error('Login failed:', error);
    if (debug) {
      console.error('[DEBUG] Current URL:', page.url());
      // Take screenshot for debugging only when debug mode is enabled
      await page.screenshot({ path: LOGIN_ERROR_SCREENSHOT, fullPage: true });
    }
    throw error;
  }
};

export interface SnaplockConfig {
  user: string;
  password: string;
  cardId: string;
  headless?: boolean;
  debug?: boolean;
}

export interface CardStatus {
  canFreeze: boolean;
  canUnfreeze: boolean;
  state: typeof CARD_STATE_ACTIVE | typeof CARD_STATE_FROZEN | typeof CARD_STATE_UNKNOWN;
}

async function checkButtonsAvailability(page: Page): Promise<CardStatus> {
  const freezeButton = page.locator(`#${FREEZE_BUTTON_ID}`);
  const unfreezeButton = page.locator(`#${UNFREEZE_BUTTON_ID}`);
  
  const canFreeze = await freezeButton.isVisible();
  const canUnfreeze = await unfreezeButton.isVisible();
  
  let state: CardStatus['state'] = CARD_STATE_UNKNOWN;
  if (canFreeze && !canUnfreeze) {
    state = CARD_STATE_ACTIVE;
  } else if (!canFreeze && canUnfreeze) {
    state = CARD_STATE_FROZEN;
  }
  
  return { canFreeze, canUnfreeze, state };
}


export async function getCardStatus(config: SnaplockConfig): Promise<CardStatus> {
  return withAuthenticatedBrowser(config, async (page) => {
    console.log('checking card status...');
    return await checkButtonsAvailability(page);
  });
}

export const doFreezeAction = (actionName: string, buttonId: string, expectedStateName: typeof CARD_STATE_ACTIVE | typeof CARD_STATE_FROZEN) => async (config: SnaplockConfig) => {
  return withAuthenticatedBrowser(config, async (page) => {
    console.log('checking current card status...');
    const status = await checkButtonsAvailability(page);
    
    // Check if the button we need is available
    const button = page.locator(`#${buttonId}`);
    const isButtonAvailable = await button.isVisible();
    
    if (!isButtonAvailable) {
      console.log(`ℹ️  Card is already ${actionName === ACTION_FREEZE ? CARD_STATE_FROZEN : 'unfrozen'}. Current state: ${status.state}`);
      return;
    }

    console.log(`Card is currently ${status.state}. Proceeding with ${actionName}...`);
    await button.click();
    await page.getByRole('button', { name: CONFIRM_BUTTON_NAME }).click();
    
    console.log(`✓ ${actionName} action completed!`);
    
    // Wait for page to update after action
    await page.waitForTimeout(POST_ACTION_WAIT);
    
    // Verify the action was successful by checking post-action status
    console.log('verifying action was successful...');
    const postActionStatus = await checkButtonsAvailability(page);
    
    const expectedFinalState = actionName === ACTION_FREEZE ? CARD_STATE_FROZEN : CARD_STATE_ACTIVE;
    if (postActionStatus.state === expectedFinalState) {
      console.log(`✅ Confirmed: Card is now ${postActionStatus.state.toUpperCase()}`);
      
      // Show the same status report format as the status command
      console.log('\n📊 Updated Card Status:');
      console.log('─────────────────────');
      console.log(`State: ${postActionStatus.state.toUpperCase()}`);
      console.log(`Can freeze: ${postActionStatus.canFreeze ? '✓' : '✗'}`);
      console.log(`Can unfreeze: ${postActionStatus.canUnfreeze ? '✓' : '✗'}`);
      
      if (postActionStatus.state === CARD_STATE_ACTIVE) {
        console.log('\n💳 Your card is now ACTIVE and can be used for transactions.');
      } else if (postActionStatus.state === CARD_STATE_FROZEN) {
        console.log('\n🧊 Your card is now FROZEN and cannot be used for transactions.');
      }
    } else {
      console.log(`⚠️  Warning: Expected card to be ${expectedFinalState} but it appears to be ${postActionStatus.state}`);
      console.log('The action may not have completed successfully. Please check manually or try again.');
    }
  });
};

export const freezeCard = doFreezeAction(ACTION_FREEZE, FREEZE_BUTTON_ID, CARD_STATE_ACTIVE);
export const unfreezeCard = doFreezeAction(ACTION_UNFREEZE, UNFREEZE_BUTTON_ID, CARD_STATE_FROZEN);
