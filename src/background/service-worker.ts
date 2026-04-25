import type { RuntimeMessage, RuntimeResponse } from "../shared/messages";
import { verifyPassword } from "../shared/crypto";
import { getPopupStatus, getVaultSettings, lockSession, markSessionUnlocked, upsertLockedChat } from "../shared/storage";

chrome.runtime.onInstalled.addListener(() => {
  console.info("AI Chat Vault installed.");
});

chrome.runtime.onMessage.addListener((message: RuntimeMessage, _sender, sendResponse) => {
  void (async () => {
    switch (message.type) {
      case "GET_POPUP_STATUS": {
        sendResponse({ ok: true, status: await getPopupStatus(message.context) } satisfies RuntimeResponse);
        return;
      }

      case "LOCK_CURRENT_CHAT": {
        const settings = await getVaultSettings();

        if (!settings.passwordHash || !settings.salt) {
          sendResponse({
            ok: false,
            error: "Set up a vault password before locking chats."
          } satisfies RuntimeResponse);
          return;
        }

        await upsertLockedChat(message.context);
        await lockSession();
        sendResponse({
          ok: true,
          message: "Chat marked as locked and vault session locked."
        } satisfies RuntimeResponse);
        return;
      }

      case "LOCK_SESSION": {
        await lockSession();
        sendResponse({ ok: true, message: "Vault session locked." } satisfies RuntimeResponse);
        return;
      }

      case "REQUEST_SESSION_UNLOCK": {
        const settings = await getVaultSettings();

        if (!settings.passwordHash || !settings.salt) {
          sendResponse({
            ok: false,
            error: "Vault password is not set up yet."
          } satisfies RuntimeResponse);
          return;
        }

        if (!message.password) {
          sendResponse({
            ok: false,
            error: "Password is required."
          } satisfies RuntimeResponse);
          return;
        }

        const isValid = await verifyPassword(message.password, settings.salt, settings.passwordHash);

        if (!isValid) {
          sendResponse({
            ok: false,
            error: "Incorrect password."
          } satisfies RuntimeResponse);
          return;
        }

        await markSessionUnlocked();
        sendResponse({ ok: true, message: "Vault unlocked." } satisfies RuntimeResponse);
        return;
      }

      default: {
        sendResponse({ ok: false, error: "Unsupported message." } satisfies RuntimeResponse);
      }
    }
  })().catch((error: unknown) => {
    const messageText = error instanceof Error ? error.message : "Unknown background error.";
    sendResponse({ ok: false, error: messageText } satisfies RuntimeResponse);
  });

  return true;
});
