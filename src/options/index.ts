import { generateSalt, hashPassword } from "../shared/crypto";
import { getVaultSettings, saveVaultSession, saveVaultSettings } from "../shared/storage";

const MIN_PASSWORD_LENGTH = 8;

const passwordStatus = document.getElementById("passwordStatus") as HTMLDivElement;
const passwordForm = document.getElementById("passwordForm") as HTMLFormElement;
const passwordInput = document.getElementById("passwordInput") as HTMLInputElement;
const confirmPasswordInput = document.getElementById("confirmPasswordInput") as HTMLInputElement;
const savePasswordButton = document.getElementById("savePasswordButton") as HTMLButtonElement;
const messageBanner = document.getElementById("messageBanner") as HTMLDivElement;

function setBanner(message: string, variant: "muted" | "success" | "error"): void {
  messageBanner.textContent = message;
  messageBanner.dataset.variant = variant;
}

function setBusy(isBusy: boolean): void {
  passwordInput.disabled = isBusy;
  confirmPasswordInput.disabled = isBusy;
  savePasswordButton.disabled = isBusy;
}

async function refreshPasswordStatus(): Promise<void> {
  const settings = await getVaultSettings();
  const isConfigured = Boolean(settings.passwordHash && settings.salt);

  passwordStatus.dataset.state = isConfigured ? "configured" : "missing";
  passwordStatus.textContent = isConfigured
    ? "Vault password configured"
    : "No vault password configured";
}

function validatePassword(password: string, confirmPassword: string): string | null {
  if (!password || !confirmPassword) {
    return "Enter and confirm your vault password.";
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return `Use at least ${MIN_PASSWORD_LENGTH} characters.`;
  }

  if (password !== confirmPassword) {
    return "Passwords do not match.";
  }

  return null;
}

passwordForm.addEventListener("submit", (event) => {
  event.preventDefault();

  void (async () => {
    const password = passwordInput.value.trim();
    const confirmPassword = confirmPasswordInput.value.trim();
    const validationError = validatePassword(password, confirmPassword);

    if (validationError) {
      setBanner(validationError, "error");
      return;
    }

    setBusy(true);
    setBanner("Saving vault password...", "muted");

    try {
      const currentSettings = await getVaultSettings();
      const salt = generateSalt();
      const passwordHash = await hashPassword(password, salt);

      await saveVaultSettings({
        ...currentSettings,
        passwordHash,
        salt
      });

      await saveVaultSession({
        isUnlocked: false,
        unlockedAt: null,
        lastActivityAt: new Date().toISOString()
      });

      passwordInput.value = "";
      confirmPasswordInput.value = "";
      await refreshPasswordStatus();
      setBanner("Vault password saved. Locked chats will now require this password.", "success");
    } catch (error) {
      const message = error instanceof Error ? error.message : "Unable to save vault password.";
      setBanner(message, "error");
    } finally {
      setBusy(false);
    }
  })();
});

void refreshPasswordStatus()
  .then(() => {
    setBanner("Set a password here, then return to the popup and lock chats normally.", "muted");
  })
  .catch((error) => {
    const message = error instanceof Error ? error.message : "Unable to load vault settings.";
    setBanner(message, "error");
  });
