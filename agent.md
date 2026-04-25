# AI Chat Vault - Agent Instructions

You are building a browser extension using Manifest V3.

## Development style
Work in small steps. Do not build everything at once.

Use TypeScript.

Prioritize:
- clear file structure
- readable code
- modular services
- safe defaults
- simple UI
- no over-engineering

## Do not
- Do not claim the extension is impossible to bypass.
- Do not store raw passwords.
- Do not request unnecessary permissions.
- Do not scrape message contents.
- Do not upload chat content anywhere.
- Do not build cloud sync in MVP.

## Build order
1. Create Manifest V3 extension skeleton.
2. Add platform detection.
3. Add current chat ID extraction.
4. Add local storage service.
5. Add password setup.
6. Add lock overlay.
7. Add "Lock this chat" popup action.
8. Add sidebar title protection.
9. Add auto-lock timer.
10. Add options page.

## Code standards
Use these modules:

- storage.ts: all chrome.storage logic
- crypto.ts: password hashing and verification
- platforms.ts: platform detection and chat ID parsing
- lock-overlay.ts: full-screen lock UI
- sidebar-protection.ts: blur/replace locked chat titles
- service-worker.ts: background event handling

## Security rules
The vault password must be hashed with a salt.

Locked chat metadata may be stored locally, but sensitive values should be minimized.

Never collect full AI chat content.

## MVP success criteria
The extension works like this:

1. User opens ChatGPT.
2. User opens a specific chat.
3. User clicks extension popup.
4. User clicks "Lock this chat".
5. User reloads the chat.
6. Extension blocks the chat with password overlay.
7. User enters correct password.
8. Chat becomes visible.