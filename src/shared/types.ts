export type Platform = "chatgpt" | "claude" | "gemini";

export interface ChatContext {
  platform: Platform | null;
  chatId: string | null;
  chatUrl: string;
  title: string;
}

export interface LockedChat {
  platform: Platform;
  chatId: string;
  chatUrl: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}

export interface VaultSettings {
  passwordHash: string | null;
  salt: string | null;
  autoLockMinutes: number;
}

export interface VaultSession {
  isUnlocked: boolean;
  unlockedAt: string | null;
  lastActivityAt: string | null;
}

export interface VaultState {
  settings: VaultSettings;
  lockedChats: LockedChat[];
  session: VaultSession;
}

export interface PopupStatus {
  platform: Platform | null;
  chatId: string | null;
  isLocked: boolean;
  isSessionUnlocked: boolean;
  passwordConfigured: boolean;
}

export type SupportedPlatform = Platform;
export type LockedChatRecord = LockedChat;
export type VaultConfig = VaultSettings;
