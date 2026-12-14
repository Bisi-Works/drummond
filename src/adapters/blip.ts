import { cleanText, readComposerText, setComposerText } from "./dom"
import type { ChatAdapter, ChatAuthor, ChatMessage } from "./types"

// Mapeamento do DOM do Blip Desk (Vue 2 + componentes `bds-*`), feito em 14/12/2026.
//
// A URL fica em `/chat` qualquer que seja o ticket aberto; o ticket vem do item ativo da lista.
// As mensagens e o campo ficam no DOM normal (só os `bds-*` têm shadow DOM, e o texto deles está
// no light DOM).
//
//   article#<ticketId>-chat-list-item.chat-list-item.active   ticket aberto na lista
//   span#customer-name                                        nome do contato no cabeçalho
//   .message-list__segments
//     .blip-message-group                                     uma mensagem
//       .blip-card-group.left | .right                        cliente | nossa conta (vendedor/bot)
//         .blip-relative#<id>                                 `wamid.…` (cliente), `fwd:…` (vendedor
//                                                             pelo Desk), `activecampaign:…` (template
//                                                             de campanha), UUID solto (bot)
//           .blip-container.plain-text | .reply-card | .ticket | .media-link.<tipo>
//             .bubble                                         corpo (quebras como "\n" no texto)
//               .title-template                               "Modelo de mensagem: <nome>"
//               .in-reply-to-message-container / .replied-text   citação / resposta
//           .notification                                     "7 de Dez de 2026 16:34"
//   textarea#text-input                                       campo de texto (v-model)
//   .action-buttons > div                                     ícones ab | anexo | emoji

const SELECTORS = {
  composer: "textarea#text-input",
  composerFrame: ".pane-chat-message-input__container",
  buttonAnchor: ".pane-chat-message-input .action-buttons > div",
  message: ".blip-message-group",
  contactName: "#customer-name",
  activeTicket: "article.chat-list-item.active"
}

const QUOTE_PREVIEW_LENGTH = 80

// shortcut: autoria pelo prefixo do id, conferido em poucos tickets; se um vendedor aparecer como
// bot (ou o contrário), olhar a foto/remetente no `$store` da página.
const authorOf = (side: "left" | "right", id: string): ChatAuthor => {
  if (side === "left") return "cliente"
  if (id.startsWith("fwd:") || id.startsWith("activecampaign:")) return "vendedor"
  return "bot"
}

const mediaMarker = (container: Element) => {
  if (container.classList.contains("audio")) return "[áudio]"
  if (container.classList.contains("image")) return "[imagem]"
  if (container.classList.contains("video")) return "[vídeo]"
  return "[documento]"
}

const bubbleText = (bubble: Element) => {
  const copy = bubble.cloneNode(true) as Element
  copy.querySelectorAll(".title-template, .reply-container, .in-reply-to-message-container").forEach((e) => e.remove())
  return cleanText(copy.textContent)
}

const readMessage = (group: Element): Omit<ChatMessage, "id"> | null => {
  const card = group.querySelector(".blip-card-group")
  const container = group.querySelector(".blip-container:not(.card-group-container)")
  if (!card || !container) return null
  const time = cleanText(group.querySelector(".notification")?.textContent) || undefined

  // Evento do ticket ("Chatbot X encaminhou a conversa para atendimento Ticket #123").
  if (container.classList.contains("ticket")) {
    // Título e número ficam em blocos separados, sem espaço entre eles no `textContent`.
    const text = Array.from(container.children, (child) => cleanText(child.textContent).replace(/\s+/g, " "))
    return { author: "sistema", text: text.filter(Boolean).join(" "), time }
  }

  const id = group.querySelector(".blip-relative")?.id ?? ""
  const author = authorOf(card.classList.contains("right") ? "right" : "left", id)
  const bubble = group.querySelector(".bubble")
  const replied = group.querySelector(".replied-text")
  let text = container.classList.contains("media-link")
    ? mediaMarker(container)
    : cleanText(replied?.textContent) || (bubble ? bubbleText(bubble) : "")
  if (!text) return null

  const quote = cleanText(group.querySelector(".in-reply-to-message-container")?.textContent).replace(/\s+/g, " ")
  if (quote) {
    const cut = quote.length > QUOTE_PREVIEW_LENGTH ? `${quote.slice(0, QUOTE_PREVIEW_LENGTH)}…` : quote
    text = `(em resposta a: "${cut}") ${text}`
  }
  const audio = text === "[áudio]"
  return {
    author,
    text,
    time,
    ...(id && { messageKey: id }),
    ...(id.startsWith("activecampaign:") && { template: true }),
    ...(audio && { audio: true })
  }
}

export const readBlipConversation = (root: ParentNode, limit: number): ChatMessage[] =>
  Array.from(root.querySelectorAll(SELECTORS.message))
    .map(readMessage)
    .filter((m): m is Omit<ChatMessage, "id"> => m !== null)
    .slice(-limit)
    .map((m, index) => ({ id: index + 1, ...m }))

export const readBlipContactName = (root: ParentNode): string | null =>
  cleanText(root.querySelector(SELECTORS.contactName)?.textContent) || null

export const readBlipTicketId = (root: ParentNode): string | null =>
  root.querySelector(SELECTORS.activeTicket)?.id.replace(/-chat-list-item$/, "") || null

export const blipAdapter: ChatAdapter = {
  id: "blip",
  hosts: ["novaunidas.desk.blip.ai"],
  features: { pitaco: false, dayTracking: false, coaching: false },

  getComposer: () => document.querySelector<HTMLElement>(SELECTORS.composer),

  getComposerFrame: () => document.querySelector<HTMLElement>(SELECTORS.composerFrame),

  // Grupo da esquerda (ab | anexo | emoji): o botão "Revisar" fica no espaço livre à direita dele.
  getButtonAnchor: () => document.querySelector<HTMLElement>(SELECTORS.buttonAnchor),

  readDraft() {
    const composer = this.getComposer()
    return composer ? readComposerText(composer) : ""
  },

  async writeDraft(text) {
    const composer = this.getComposer()
    return composer ? setComposerText(composer, text) : false
  },

  readConversation: (limit) => readBlipConversation(document, limit),

  getConversationKey: () => readBlipTicketId(document),

  getContactName: () => readBlipContactName(document)
}
