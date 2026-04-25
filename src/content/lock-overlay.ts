import type { Platform } from "../shared/types";

const HOST_ID = "ai-chat-vault-overlay-host";
const PAGE_STYLE_ID = "ai-chat-vault-overlay-page-style";
const LOCKED_ATTRIBUTE = "data-ai-chat-vault-locked";

export interface LockOverlayOptions {
  platform: Platform;
  passwordConfigured: boolean;
  title: string;
  onUnlock: (password: string) => Promise<{ ok: boolean; error?: string }>;
}

export class LockOverlay {
  private host: HTMLDivElement | null = null;
  private statusMessage: HTMLParagraphElement | null = null;
  private titleValue: HTMLParagraphElement | null = null;
  private passwordInput: HTMLInputElement | null = null;
  private submitButton: HTMLButtonElement | null = null;
  private options: LockOverlayOptions | null = null;

  attach(options: LockOverlayOptions): void {
    this.options = options;
    this.ensurePageLockStyle();
    this.ensureHost();
    this.render(options);
    this.setPageLocked(true);
  }

  detach(): void {
    this.setPageLocked(false);
    this.host?.remove();
    this.host = null;
    this.statusMessage = null;
    this.titleValue = null;
    this.passwordInput = null;
    this.submitButton = null;
    this.options = null;
  }

  private ensurePageLockStyle(): void {
    if (document.getElementById(PAGE_STYLE_ID)) {
      return;
    }

    const style = document.createElement("style");
    style.id = PAGE_STYLE_ID;
    style.textContent = `
      html[${LOCKED_ATTRIBUTE}="true"] {
        overflow: hidden !important;
        background: #0b1020 !important;
      }

      html[${LOCKED_ATTRIBUTE}="true"] body {
        overflow: hidden !important;
      }

      html[${LOCKED_ATTRIBUTE}="true"] body > * {
        visibility: hidden !important;
      }

      html[${LOCKED_ATTRIBUTE}="true"] #${HOST_ID} {
        visibility: visible !important;
      }
    `;

    document.documentElement.appendChild(style);
  }

  private ensureHost(): void {
    if (this.host) {
      return;
    }

    const host = document.createElement("div");
    host.id = HOST_ID;
    host.style.position = "fixed";
    host.style.inset = "0";
    host.style.zIndex = "2147483647";

    const shadowRoot = host.attachShadow({ mode: "open" });
    shadowRoot.innerHTML = `
      <style>
        :host {
          all: initial;
        }

        .overlay {
          position: fixed;
          inset: 0;
          display: grid;
          place-items: center;
          padding: 24px;
          background:
            radial-gradient(circle at top, rgba(103, 80, 164, 0.24), transparent 34%),
            linear-gradient(180deg, rgba(8, 11, 21, 0.96), rgba(8, 11, 21, 0.98));
          backdrop-filter: blur(12px);
          font-family: system-ui, sans-serif;
          color: #f5f7fb;
        }

        .card {
          width: min(420px, 100%);
          box-sizing: border-box;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 18px;
          padding: 24px;
          background: rgba(15, 18, 30, 0.96);
          box-shadow: 0 24px 80px rgba(0, 0, 0, 0.48);
        }

        .eyebrow {
          margin: 0 0 10px;
          color: #9fb1d1;
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }

        h1 {
          margin: 0 0 8px;
          font-size: 24px;
          line-height: 1.2;
        }

        .copy {
          margin: 0;
          color: #c7d0df;
          line-height: 1.5;
        }

        .meta {
          margin: 18px 0 0;
          padding: 14px 16px;
          border-radius: 12px;
          background: rgba(255, 255, 255, 0.05);
          color: #d9e2f0;
        }

        .meta-label {
          display: block;
          font-size: 12px;
          color: #8ea0be;
          text-transform: uppercase;
          letter-spacing: 0.08em;
          margin-bottom: 6px;
        }

        .meta-value {
          margin: 0;
          font-size: 14px;
          word-break: break-word;
        }

        form {
          margin-top: 18px;
        }

        label {
          display: block;
          font-size: 13px;
          color: #d8dfee;
          margin-bottom: 8px;
        }

        input {
          width: 100%;
          box-sizing: border-box;
          border: 1px solid rgba(255, 255, 255, 0.14);
          border-radius: 12px;
          padding: 13px 14px;
          background: rgba(255, 255, 255, 0.06);
          color: #f5f7fb;
          font: inherit;
          outline: none;
        }

        input:focus {
          border-color: rgba(111, 160, 255, 0.7);
          box-shadow: 0 0 0 3px rgba(111, 160, 255, 0.16);
        }

        input:disabled {
          opacity: 0.7;
          cursor: not-allowed;
        }

        button {
          width: 100%;
          margin-top: 12px;
          border: 0;
          border-radius: 12px;
          padding: 13px 14px;
          background: linear-gradient(135deg, #4c7dff, #6b5cff);
          color: #ffffff;
          font: inherit;
          font-weight: 600;
          cursor: pointer;
        }

        button:disabled {
          opacity: 0.65;
          cursor: not-allowed;
        }

        .status {
          min-height: 20px;
          margin: 12px 0 0;
          font-size: 13px;
          color: #ffb4b4;
        }

        .status[data-variant="muted"] {
          color: #9fb1d1;
        }
      </style>
      <div class="overlay">
        <section class="card" aria-live="polite">
          <p class="eyebrow">AI Chat Vault</p>
          <h1>Private chat locked</h1>
          <p class="copy">
            This chat is hidden until the vault session is unlocked on this browser.
          </p>
          <div class="meta">
            <span class="meta-label">Chat</span>
            <p class="meta-value" id="vaultChatTitle"></p>
          </div>
          <form id="vaultUnlockForm">
            <label for="vaultPasswordInput">Vault password</label>
            <input id="vaultPasswordInput" name="password" type="password" autocomplete="current-password" />
            <button id="vaultUnlockButton" type="submit">Unlock chat</button>
            <p class="status" id="vaultStatusMessage"></p>
          </form>
        </section>
      </div>
    `;

    const form = shadowRoot.getElementById("vaultUnlockForm") as HTMLFormElement;
    this.titleValue = shadowRoot.getElementById("vaultChatTitle") as HTMLParagraphElement;
    this.passwordInput = shadowRoot.getElementById("vaultPasswordInput") as HTMLInputElement;
    this.submitButton = shadowRoot.getElementById("vaultUnlockButton") as HTMLButtonElement;
    this.statusMessage = shadowRoot.getElementById("vaultStatusMessage") as HTMLParagraphElement;

    form.addEventListener("submit", (event) => {
      event.preventDefault();
      void this.handleSubmit();
    });

    document.documentElement.appendChild(host);
    this.host = host;
  }

  private render(options: LockOverlayOptions): void {
    if (!this.host || !this.titleValue || !this.passwordInput || !this.submitButton || !this.statusMessage) {
      return;
    }

    const formattedPlatform = options.platform.charAt(0).toUpperCase() + options.platform.slice(1);
    this.titleValue.textContent = options.title || `${formattedPlatform} chat`;
    this.passwordInput.disabled = !options.passwordConfigured;
    this.submitButton.disabled = !options.passwordConfigured;
    this.passwordInput.value = "";
    this.setStatus(
      options.passwordConfigured
        ? "Enter your vault password to unlock this session."
        : "A vault password has not been set up yet.",
      options.passwordConfigured ? "muted" : "error"
    );

    if (options.passwordConfigured) {
      queueMicrotask(() => {
        this.passwordInput?.focus();
      });
    }
  }

  private setPageLocked(isLocked: boolean): void {
    document.documentElement.setAttribute(LOCKED_ATTRIBUTE, isLocked ? "true" : "false");
  }

  private setStatus(message: string, variant: "muted" | "error"): void {
    if (!this.statusMessage) {
      return;
    }

    this.statusMessage.textContent = message;
    this.statusMessage.dataset.variant = variant;
  }

  private async handleSubmit(): Promise<void> {
    if (!this.options || !this.passwordInput || !this.submitButton) {
      return;
    }

    if (!this.options.passwordConfigured) {
      this.setStatus("A vault password has not been set up yet.", "error");
      return;
    }

    const password = this.passwordInput.value.trim();

    if (!password) {
      this.setStatus("Enter your vault password.", "error");
      this.passwordInput.focus();
      return;
    }

    this.passwordInput.disabled = true;
    this.submitButton.disabled = true;
    this.setStatus("Unlocking vault session...", "muted");

    try {
      const result = await this.options.onUnlock(password);

      if (!result.ok) {
        this.setStatus(result.error ?? "Unable to unlock the vault session.", "error");
        this.passwordInput.disabled = false;
        this.submitButton.disabled = false;
        this.passwordInput.select();
        return;
      }

      this.setStatus("Vault unlocked.", "muted");
    } catch {
      this.setStatus("Unable to unlock the vault session.", "error");
      this.passwordInput.disabled = false;
      this.submitButton.disabled = false;
    }
  }
}
