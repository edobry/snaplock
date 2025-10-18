# Development Notes

This document contains implementation details and development insights for the Snaplock project.

## Project Architecture

### Core Modules

- **`src/constants.ts`** - Shared constants used across the application
- **`src/ebt.ts`** - Browser automation logic using Playwright
- **`src/session.ts`** - Session persistence using cookies
- **`src/index.ts`** - CLI interface using Commander.js

### CLI Architecture

The CLI uses a DRY approach with a `createCommand()` helper function that eliminates duplication across commands:

```typescript
createCommand('status', 'Check card status', async (config) => {
  // Command-specific logic here
});
```

This approach:
- Centralizes option definitions
- Standardizes error handling
- Eliminates ~100 lines of duplicated code
- Makes adding new commands trivial

### Browser Automation

Uses a higher-order function `withAuthenticatedBrowser()` that:
- Handles browser lifecycle (launch, context creation, teardown)
- Manages authentication (session loading or fresh login)
- Eliminates duplication across automation functions

```typescript
return withAuthenticatedBrowser(config, async (page) => {
  // Just the actual automation logic
});
```

## Feature Implementation History

### Status Checking Feature

**Overview:** Added comprehensive status checking functionality including a dedicated `status` command and pre-action validation.

**Implementation:**
- `checkButtonsAvailability(page)` - Checks button visibility to determine card state
- `getCardStatus(config)` - Exported function for status checking
- Pre-action validation in `freeze`/`unfreeze` commands
- Formatted CLI output with clear state indication

**Benefits:**
- Safety: Won't perform redundant operations
- Transparency: Always know card state before actions
- Debugging: Check status without making changes
- Code reuse: Single status logic used by all commands

### Session Persistence

**Overview:** Cookie-based session storage to reduce login frequency.

**Implementation:**
- Sessions stored in `.session-cookies.json`
- 12-hour expiry (configurable)
- Per-user session validation
- Automatic fallback to login if session invalid

**Note:** OAuth tokens from FIS Global expire quickly, limiting session reuse effectiveness. Infrastructure is in place for when sessions are valid.

### Debug Mode

**Overview:** Clean logging by default with detailed diagnostics available via `--debug` flag.

**Implementation:**
- All commands accept `--debug` flag
- Screenshots only taken in debug mode
- URL logging only in debug mode
- Helps troubleshoot authentication issues

## Refactoring History

### Constants Extraction (Latest)

**Problem:** Duplicated constants across `ebt.ts` and `session.ts`

**Solution:** Created `src/constants.ts` with all shared constants:
- URLs and domains
- Timeouts and delays
- Browser configuration
- UI element selectors
- File paths

### CLI Refactoring (Latest)

**Problem:** Massive duplication in command definitions (~130 lines for 3 commands)

**Solution:** 
- `createCommand()` helper function
- Centralized option definitions
- Shared validation and error handling
- Result: ~30 lines for same functionality

### Browser Lifecycle Refactoring

**Problem:** Duplicated browser setup/teardown across all automation functions

**Solution:** `withAuthenticatedBrowser()` higher-order function that:
- Centralizes browser launch configuration
- Handles authentication consistently
- Manages resource cleanup
- Reduces each command to just the core logic

## Code Quality Improvements

### TypeScript Usage
- Strong typing throughout with interfaces for `SnaplockConfig`, `CardStatus`
- Proper type imports and exports
- Constants typed with `typeof` for string literal types

### Error Handling
- Consistent error messages across commands
- Proper resource cleanup in all error paths
- Screenshots for debugging login failures (debug mode only)

### Security
- Environment variables handled via dotenvx
- Credentials never logged or exposed
- Session files gitignored
- Clear separation of secrets from code

## Future Development

### Adding New Commands
With the current architecture, adding new commands is simple:

```typescript
createCommand('new-feature', 'Description', async (config) => {
  return withAuthenticatedBrowser(config, async (page) => {
    // Just the automation logic for the new feature
  });
});
```

### Extending Constants
Add new constants to `src/constants.ts` and import them where needed.

### Session Improvements
The session infrastructure supports:
- Different expiry times per session type
- Session encryption (if needed)
- Multiple authentication providers


