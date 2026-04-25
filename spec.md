# AI Chat Vault - Product Specification

## Goal
Build a browser extension that lets users lock selected AI chats on ChatGPT, Claude, and Gemini.

The extension must not lock every chat by default. It should allow users to mark specific chats as private. When a locked chat is opened, the extension displays a password screen before the chat content is visible.

## Important limitation
The lock only works on devices and browsers where the extension is installed.

Cloud sync can sync locked chat IDs across devices, but it cannot protect chats on a browser where the extension is not installed.

## Supported platforms
- ChatGPT: https://chatgpt.com/*
- Claude: https://claude.ai/*
- Gemini: https://gemini.google.com/*

## MVP features
1. User creates a local vault password.
2. User can lock the current AI chat.
3. User can unlock a locked chat using the password.
4. Locked chats show a full-screen overlay.
5. Locked chat titles in the sidebar are blurred or replaced with "Locked Chat".
6. Auto-lock after inactivity.
7. Store locked chats locally.
8. Use Manifest V3.

## Data stored locally
Each locked chat should store:
- platform
- chatId
- chatUrl
- title
- createdAt
- updatedAt

Example:
{
  "platform": "chatgpt",
  "chatId": "abc123",
  "chatUrl": "https://chatgpt.com/c/abc123",
  "title": "Client strategy notes",
  "createdAt": "2026-04-25T10:00:00Z"
}

## Password handling
Do not store the raw password.

Store:
- password hash
- salt
- encrypted vault data

Use Web Crypto API where possible.

## Extension behavior
When user visits ChatGPT, Claude, or Gemini:
1. Detect current platform.
2. Detect current chat ID from URL.
3. Check if chat is locked.
4. If locked and vault session is not unlocked, inject lock overlay.
5. Hide or blur page content behind overlay.
6. After correct password, remove overlay.

## Popup behavior
The popup should show:
- current platform
- current chat lock status
- "Lock this chat" button
- "Unlock session" button
- "Lock now" button
- settings link

## Options page
The options page should allow:
- change password
- set auto-lock timeout
- view locked chats
- remove locked chats
- export local backup
- import backup

## V2 features
- Cloud sync account
- Device list
- encrypted sync
- recovery phrase
- panic hotkey
- biometric unlock using WebAuthn
- enterprise version with force-install support

## Security positioning
This is a privacy layer, not an impossible-to-bypass security system.

A user can bypass protection by:
- disabling the extension
- using another browser
- using another device without the extension
- opening the AI platform in an unsupported browser

The product must clearly explain this.