#!/usr/bin/env bun
import { Command } from 'commander';
import { freezeCard, unfreezeCard, getCardStatus, type SnaplockConfig } from './ebt';
import { CARD_STATE_ACTIVE, CARD_STATE_FROZEN, ACTION_FREEZE, ACTION_UNFREEZE } from './constants';

// Environment variables are loaded automatically by dotenvx
// No need to manually access process.env here

const program = new Command();

// Shared option definitions to reduce duplication
const commonOptions = [
  ['--headless <boolean>', 'Run browser in headless mode', 'true'],
  ['--debug', 'Enable debug logging with detailed URLs'],
  ['--user <user>', 'EBT user ID (or set EBT_USER env var)'],
  ['--password <password>', 'EBT password (or set EBT_PASSWORD env var)'],
  ['--card-id <cardId>', 'Card ID selector (or set EBT_CARD_ID env var)'],
] as const;

// Shared error messages
const MISSING_CREDENTIALS_ERROR = `❌ Error: Missing required credentials.
Please set EBT_USER, EBT_PASSWORD, and EBT_CARD_ID environment variables
or pass them as command line options.`;

/**
 * Create a SnaplockConfig from command options and environment variables
 */
function createConfig(options: any): SnaplockConfig {
  return {
    user: options.user || process.env.EBT_USER,
    password: options.password || process.env.EBT_PASSWORD,
    cardId: options.cardId || process.env.EBT_CARD_ID,
    headless: options.headless === 'true',
    debug: options.debug || false
  };
}

/**
 * Validate that all required config fields are present
 */
function validateConfig(config: SnaplockConfig): void {
  if (!config.user || !config.password || !config.cardId) {
    console.error(MISSING_CREDENTIALS_ERROR);
    process.exit(1);
  }
}

/**
 * Create a command with common options and error handling
 */
function createCommand(name: string, description: string, action: (config: SnaplockConfig) => Promise<void>) {
  const command = program
    .command(name)
    .description(description);

  // Add all common options
  commonOptions.forEach(([flags, desc, defaultValue]) => {
    if (defaultValue) {
      command.option(flags, desc, defaultValue);
    } else {
      command.option(flags, desc);
    }
  });

  command.action(async (options) => {
    try {
      const config = createConfig(options);
      validateConfig(config);
      await action(config);
    } catch (error) {
      console.error(`❌ Failed to ${name} card:`, error);
      process.exit(1);
    }
  });

  return command;
}

program
  .name('snaplock')
  .description('CLI tool for SNAP card freeze/unfreeze automation')
  .version('1.0.0');

// Create freeze command
createCommand(ACTION_FREEZE, 'Freeze your SNAP card', async (config) => {
  console.log('🔒 Freezing card...');
  await freezeCard(config);
});

// Create unfreeze command  
createCommand(ACTION_UNFREEZE, 'Unfreeze your SNAP card', async (config) => {
  console.log('🔓 Unfreezing card...');
  await unfreezeCard(config);
});

// Create status command with custom output formatting
createCommand('status', 'Check the current status of your SNAP card', async (config) => {
  console.log('🔍 Checking card status...');
  const status = await getCardStatus(config);
  
  console.log('\n📊 Card Status Report:');
  console.log('─────────────────────');
  console.log(`State: ${status.state.toUpperCase()}`);
  console.log(`Can freeze: ${status.canFreeze ? '✓' : '✗'}`);
  console.log(`Can unfreeze: ${status.canUnfreeze ? '✓' : '✗'}`);
  
  if (status.state === CARD_STATE_ACTIVE) {
    console.log('\n💳 Your card is currently ACTIVE and can be used for transactions.');
  } else if (status.state === CARD_STATE_FROZEN) {
    console.log('\n🧊 Your card is currently FROZEN and cannot be used for transactions.');  
  } else {
    console.log('\n⚠️  Card state is unknown. Please check manually.');
  }
});

program.parse();
