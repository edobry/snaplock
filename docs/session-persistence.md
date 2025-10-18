# Session Persistence

This document explains how session persistence works in Snaplock to reduce the need for repeated logins.

## Overview

Snaplock implements cookie-based session persistence to avoid logging in for every command. After a successful login, browser cookies are saved to a file and reused for subsequent commands.

## How It Works

### 1. Session Storage

After successful authentication, cookies are saved to `.session-cookies.json`:

```json
{
  "cookies": [...],  // All browser cookies from authenticated session
  "timestamp": 1234567890,  // When session was created
  "userId": "username"  // User the session belongs to
}
```

### 2. Session Reuse

When running a command:

1. **Load Session**: Check for `.session-cookies.json`
2. **Validate User**: Ensure session belongs to current user
3. **Check Expiry**: Session expires after 12 hours
4. **Test Validity**: Attempt to load authenticated page
5. **Use or Refresh**: Use if valid, otherwise perform new login

### 3. Session File Location

- **File**: `.session-cookies.json` (in project root)
- **Security**: File is gitignored
- **Permissions**: Only readable by file owner

## Usage

Session persistence works automatically - no configuration needed:

```bash
# First run - performs login
$ bun run status
launching browser...
logging in...
session saved
✓ Status check complete

# Subsequent runs - reuse session (if valid)
$ bun run status
launching browser...
loaded saved session
using saved session (skipping login)
✓ Status check complete
```

## Current Limitations

### OAuth Session Expiry

The EBT Edge system uses OAuth authentication through FIS Global, which has very short-lived sessions:

**Issue**: OAuth tokens expire quickly (often within minutes), making session reuse limited.

**Result**: Most commands will need to log in each time, but the session persistence infrastructure is in place for when sessions are valid.

**Why**: OAuth security tokens from the FIS identity provider expire rapidly for security. Browser cookies alone don't capture all the session state.

### What Gets Saved

✅ **Saved**:
- All browser cookies
- Session timestamp
- User identifier

❌ **Not Saved** (causes quick expiry):
- OAuth access tokens (server-side)
- OAuth refresh tokens
- Server-side session state
- LocalStorage/SessionStorage data

## Session Management

###Clear Saved Session

To force a fresh login:

```bash
rm .session-cookies.json
```

Or add a `clear-session` command to do this.

### Session Debug Mode

Use `--debug` flag to see session activity:

```bash
$ bun run src/index.ts status --debug
launching browser...
loaded saved session
checking saved session validity...
[DEBUG] Current URL: https://login5.fisglobal.com/...
saved session is invalid, logging in...
```

## Performance Impact

Even with quick OAuth expiry, session persistence provides benefits:

**Without Session Persistence**:
- Every command: ~15 seconds (full OAuth flow)

**With Session Persistence** (when session is valid):
- First command: ~15 seconds (login + save session)
- Subsequent commands: ~5-8 seconds (session reuse)

**Current Reality**:
- Most commands: ~15 seconds (OAuth tokens expire quickly)
- Occasionally: ~5-8 seconds (if session still valid)

## Future Enhancements

Potential improvements to session persistence:

### 1. Capture Additional State

Save browser's LocalStorage and SessionStorage:

```typescript
const localStorage = await page.evaluate(() => {
  return JSON.stringify(window.localStorage);
});
```

### 2. Token Refresh Flow

Implement OAuth refresh token handling if FIS provides refresh tokens.

### 3. Background Session Keepalive

Periodically refresh session in background:

```bash
# Cron job to keep session alive
*/5 * * * * cd /path/to/snaplock && bun run status > /dev/null
```

### 4. Session Pooling

For multiple users, maintain separate session files:
- `.session-{username}.json`

### 5. Session Diagnostics

Add command to check session status:

```bash
bun run session-status
# Output:
# Session: Valid
# Created: 2 minutes ago
# Expires: in 10 hours
# User: YEVAGOL
```

## Security Considerations

### File Permissions

`.session-cookies.json` contains authentication cookies:

- ⚠️ **Keep secure**: Don't commit to git (already gitignored)
- ⚠️ **File permissions**: Only user-readable
- ⚠️ **Sensitive data**: Contains session tokens

### Session Sharing

Don't share `.session-cookies.json`:
- Contains your authentication
- Anyone with this file can access your account
- Sessions expire, but while valid they grant full access

### Multi-User Systems

On shared systems:
- Each user gets their own session file
- File permissions prevent other users from reading
- Sessions are user-specific

## Implementation Details

### Code Structure

**src/session.ts**: Session management module
- `saveSession()`: Save cookies after login
- `loadSession()`: Load cookies from file  
- `isSessionValid()`: Test if session still works
- `clearSession()`: Delete saved session

**src/ebt.ts**: Integration
- `ensureAuthenticated()`: Handles session logic
- Tries saved session first
- Falls back to login if needed
- Saves session after successful login

### Session Validation

Current validation approach:

```typescript
async function isSessionValid(context, url) {
  const page = await context.newPage();
  await page.goto(url);
  const currentUrl = page.url();
  
  // Valid if we stay on cardholder site
  return currentUrl.includes('cardholder.ebtedge.com');
  
  // Invalid if redirected to OAuth login
  // return currentUrl.includes('login5.fisglobal.com');
}
```

### Why Validation Fails

OAuth sessions expire quickly:
1. Navigate to site with cookies loaded
2. Site checks OAuth token with FIS
3. FIS says "token expired"
4. Site redirects to OAuth login page
5. Session marked as invalid

## Troubleshooting

### Session Always Invalid

**Symptom**: "saved session is invalid" on every run

**Causes**:
- OAuth tokens expire quickly (normal behavior)
- System clock skew
- Cookies not saving correctly

**Debug**:
```bash
# Check if session file exists
ls -la .session-cookies.json

# Check session age
cat .session-cookies.json | grep timestamp

# Run with debug mode
bun run src/index.ts status --debug
```

### Session File Permissions

**Error**: "Failed to load session"

**Fix**:
```bash
chmod 600 .session-cookies.json
```

### Wrong User Session

**Error**: "saved session is for different user"

**Fix**: Remove old session:
```bash
rm .session-cookies.json
```

## Conclusion

Session persistence is implemented and functional, but limited by OAuth token expiry. The infrastructure is in place for session reuse, and will provide significant speed improvements when sessions are valid.

For now, expect most commands to require login, but enjoy faster execution on the occasional session hit!


