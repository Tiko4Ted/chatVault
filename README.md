# chatVault

`chatVault` is a Manifest V3 TypeScript browser extension that adds a local privacy layer to AI chat apps by letting you lock specific chats instead of locking everything.

It currently targets:

- ChatGPT: `https://chatgpt.com/*`
- Claude: `https://claude.ai/*`
- Gemini: `https://gemini.google.com/*`

The extension stores locked chat metadata locally and blocks selected chats behind a password overlay on browsers where the extension is installed.

## What It Does

- Lets you create a local vault password from the extension settings page
- Detects the current platform and current chat from the page URL
- Lets you lock only the chats you choose
- Blocks locked chats with a full-page overlay
- Requires the vault password to unlock the session
- Protects locked chat titles in sidebars
- Persists locked chat metadata in `chrome.storage.local`

## Important Security Note

This is a privacy layer, not an impossible-to-bypass security system.

Protection only works:

- in browsers where the extension is installed
- on supported websites
- while the extension is enabled

It does not protect chats in other browsers, other devices, or environments where the extension is missing.

## Current Project Status

Implemented:

- Manifest V3 extension structure
- TypeScript build setup
- vault password setup UI
- platform detection
- chat ID extraction
- local storage service
- lock overlay
- popup actions for locking/unlocking
- sidebar title protection
- content-script error handling

Not finished yet:

- password change flow
- auto-lock timeout
- backup import/export

## Local Development

Install dependencies:

```bash
npm install
```

Build the extension:

```bash
npm run build
```

Type-check the project:

```bash
npm run typecheck
```

## Load In Chrome

1. Build the project with `npm run build`
2. Open `chrome://extensions`
3. Enable `Developer mode`
4. Click `Load unpacked`
5. Select the `dist` folder

When you change the code:

1. Run `npm run build`
2. Go back to `chrome://extensions`
3. Click reload on the extension card

## First-Time Setup

1. Load the unpacked extension from `dist`
2. Open the extension popup
3. Click `Settings`
4. Create and confirm your vault password
5. Return to a supported chat and use `Lock This Chat`

## How To Use

1. Open a supported AI site and navigate to a specific chat
2. Click the extension popup
3. Click `Lock This Chat`
4. Refresh the chat
5. Enter the vault password when prompted

Current behavior:

- locking a chat also locks the vault session immediately
- the next refresh of that locked chat should show the password overlay
- other chats should remain unlocked unless they were explicitly locked

## Manual Test Flow

1. Open the options page and create a password
2. Open Chat A on ChatGPT, Claude, or Gemini
3. Lock Chat A from the popup
4. Refresh Chat A and confirm the password overlay appears
5. Unlock Chat A with your password
6. Open Chat B on the same platform
7. Confirm Chat B is still unlocked
8. Return to Chat A and confirm it remains protected when the session is locked

## Project Structure

```text
src/
  background/
  content/
  options/
  popup/
  shared/
scripts/
manifest.json
```

Key modules:

- `src/shared/platforms.ts`: platform detection and chat ID parsing
- `src/shared/storage.ts`: typed `chrome.storage.local` access
- `src/shared/crypto.ts`: password hashing and verification
- `src/background/service-worker.ts`: background message handling
- `src/content/lock-overlay.ts`: full-page lock UI
- `src/content/sidebar-protection.ts`: sidebar title redaction

## Privacy Constraints

The extension is designed to avoid storing sensitive chat content.

Stored data is limited to:

- platform
- chat ID
- chat URL
- title
- timestamps
- password hash
- salt
- vault settings
- vault session state

It does not intentionally store:

- full prompts
- AI responses
- attachments
- full conversation history
