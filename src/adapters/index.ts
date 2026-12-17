import { blipAdapter } from "./blip"
import { botconversaAdapter } from "./botconversa"
import type { ChatAdapter } from "./types"
import { whatsappAdapter } from "./whatsapp"

const adapters: ChatAdapter[] = [botconversaAdapter, whatsappAdapter, blipAdapter]

export const getAdapter = (hostname: string): ChatAdapter | null =>
  adapters.find(({ hosts }) => hosts.some((host) => hostname === host || hostname.endsWith(`.${host}`))) ?? null
