import type { ChatContext, PopupStatus } from "./types";

export type RuntimeMessage =
  | { type: "GET_CHAT_CONTEXT" }
  | { type: "GET_POPUP_STATUS"; context: ChatContext }
  | { type: "LOCK_CURRENT_CHAT"; context: ChatContext }
  | { type: "LOCK_SESSION" }
  | { type: "REQUEST_SESSION_UNLOCK"; password?: string }
  | { type: "REFRESH_LOCK_STATE" };

export type RuntimeResponse =
  | { ok: true; context: ChatContext }
  | { ok: true; status: PopupStatus }
  | { ok: true; message?: string }
  | { ok: false; error: string };
