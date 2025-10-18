import { type BrowserContext } from 'playwright';
import { existsSync } from 'fs';
import { SESSION_FILE, SESSION_EXPIRY_HOURS, CARDHOLDER_DOMAIN, DOM_CONTENT_LOADED } from './constants';

interface SessionData {
  cookies: any[];
  timestamp: number;
  userId: string;
}

/**
 * Save browser cookies to a file for session reuse
 */
export async function saveSession(context: BrowserContext, userId: string): Promise<void> {
  try {
    const cookies = await context.cookies();
    const sessionData: SessionData = {
      cookies,
      timestamp: Date.now(),
      userId
    };
    
    await Bun.write(SESSION_FILE, JSON.stringify(sessionData, null, 2));
    console.log('session saved');
  } catch (error) {
    console.error('Failed to save session:', error);
  }
}

/**
 * Load saved cookies into the browser context
 */
export async function loadSession(context: BrowserContext, userId: string): Promise<boolean> {
  try {
    if (!existsSync(SESSION_FILE)) {
      return false;
    }

    const file = Bun.file(SESSION_FILE);
    const sessionData: SessionData = await file.json();
    
    // Check if session is for the same user
    if (sessionData.userId !== userId) {
      console.log('saved session is for different user, ignoring');
      return false;
    }
    
    // Check if session has expired
    const hoursSinceCreated = (Date.now() - sessionData.timestamp) / (1000 * 60 * 60);
    if (hoursSinceCreated > SESSION_EXPIRY_HOURS) {
      console.log('saved session has expired');
      return false;
    }
    
    // Load cookies into context
    await context.addCookies(sessionData.cookies);
    console.log('loaded saved session');
    return true;
  } catch (error) {
    console.error('Failed to load session:', error);
    return false;
  }
}

/**
 * Check if the loaded session is still valid by examining JWT tokens
 * instead of making a network request that might interfere with the session
 */
export async function isSessionValid(context: BrowserContext, url: string): Promise<boolean> {
  try {
    // Get all cookies from the context
    const allCookies = await context.cookies();
    
    // Look for the JWT id_token which contains expiration info
    const idTokenCookie = allCookies.find(c => c.name === 'id_token');
    const accessTokenCookie = allCookies.find(c => c.name === 'access_token');
    
    if (!idTokenCookie || !accessTokenCookie) {
      return false;
    }
    
    // Decode JWT token to check expiration
    try {
      const payload = JSON.parse(Buffer.from(idTokenCookie.value.split('.')[1], 'base64').toString());
      const currentTime = Math.floor(Date.now() / 1000);
      const isExpired = currentTime > payload.exp;
      
      if (isExpired) {
        return false;
      }
      
      const timeRemaining = payload.exp - currentTime;
      return true;
      
    } catch (jwtError) {
      return false;
    }
    
  } catch (error) {
    return false;
  }
}

/**
 * Clear saved session
 */
export async function clearSession(): Promise<void> {
  try {
    if (existsSync(SESSION_FILE)) {
      await Bun.write(SESSION_FILE, '');
      console.log('session cleared');
    }
  } catch (error) {
    console.error('Failed to clear session:', error);
  }
}
