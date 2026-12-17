// @vitest-environment happy-dom
import { beforeEach, describe, expect, it } from "vitest"

import { getAdapter } from "~adapters"
import { blipAdapter, readBlipConversation, readBlipContactName, readBlipTicketId } from "~adapters/blip"

// Estrutura do Blip Desk mapeada em 14/12/2026 (só o que o adapter usa; `bds-*` sem shadow DOM aqui).
const message = (side: "left" | "right", id: string, kind: string, bubble: string, time = "7 de Dez de 2026 16:34") => `
  <div class="blip-message-group">
    <div class="blip-card-group ${side}">
      <div id="${id}" class="blip-relative undefined"><div class="${side}"><div class="blip-card-container">
        <div class="blip-container ${kind}">
          <bds-grid>${bubble}<bds-tooltip><bds-button-icon class="blip-card-reply-button"></bds-button-icon></bds-tooltip></bds-grid>
          <div class="flex notification ${side}">${time}</div>
        </div>
      </div></div></div>
      <div class="flex group-notification ${side}">${time}</div>
    </div>
  </div>`

const fixture = `
  <main><article id="T-123-chat-list-item" class="chat-list-item active"></article>
        <article id="T-999-chat-list-item" class="chat-list-item"></article></main>
  <div><span id="customer-name"><bds-typo>Érica Porto</bds-typo></span></div>
  <div class="message-list__segments"><div class="blip-container card-group-container">
    ${message(
      "right",
      "activecampaign:47fa",
      "blip-card",
      `<div class="bubble right template-width"><bds-grid>
         <bds-typo class="title-template">Modelo de mensagem: sing and drive ativo</bds-typo>
         <bds-typo>Olá Érica! Aqui é Cláudia.</bds-typo></bds-grid></div>`
    )}
    ${message("left", "wamid.AAA", "plain-text", `<div class="bubble left"><!----><div>Oi Cláudia</div></div>`)}
    ${message("right", "1c46ea82-6f3d", "plain-text", `<div class="bubble right"><div>Não entendi sua resposta.</div></div>`)}
    <div class="blip-message-group"><div class="blip-card-group left"><div id="T-123" class="blip-relative"><div class="left">
      <div class="blip-container ticket blip-card"><h3>Chatbot encaminhou a conversa para atendimento</h3><span>Ticket #35186</span></div>
    </div></div></div></div>
    ${message("right", "fwd:fwd:4314", "plain-text", `<div class="bubble right"><div>Podemos seguir?\nTe mando a proposta</div></div>`, "8 de Dez de 2026 16:47")}
    ${message(
      "left",
      "wamid.BBB",
      "reply-card blip-card",
      `<div class="bubble left"><div class="reply-container"><bds-typo>Resposta</bds-typo>
         <div class="in-reply-to-message-container"><span class="in-reply-to-message-bar"></span><bds-grid>Podemos seguir?</bds-grid></div>
         <div><div class="replied-text">Sim</div></div></div></div>`
    )}
    ${message("left", "wamid.CCC", "blip-card media-link audio", `<div>audio.ogg</div>`)}
  </div></div>
  <div class="pane-chat-message-input"><bds-paper class="pane-chat-message-input__container">
    <textarea id="text-input">rascunho</textarea>
    <div class="action-buttons flex"><div class="flex"><button></button></div><div></div></div>
  </bds-paper></div>`

beforeEach(() => {
  document.body.innerHTML = fixture
})

describe("blipAdapter", () => {
  it("lê autor, texto, horário, template, citação, evento do ticket e mídia", () => {
    expect(readBlipConversation(document, 50)).toEqual([
      {
        id: 1,
        author: "vendedor",
        text: "Olá Érica! Aqui é Cláudia.",
        time: "7 de Dez de 2026 16:34",
        messageKey: "activecampaign:47fa",
        template: true
      },
      { id: 2, author: "cliente", text: "Oi Cláudia", time: "7 de Dez de 2026 16:34", messageKey: "wamid.AAA" },
      {
        id: 3,
        author: "bot",
        text: "Não entendi sua resposta.",
        time: "7 de Dez de 2026 16:34",
        messageKey: "1c46ea82-6f3d"
      },
      { id: 4, author: "sistema", text: "Chatbot encaminhou a conversa para atendimento Ticket #35186" },
      {
        id: 5,
        author: "vendedor",
        text: "Podemos seguir?\nTe mando a proposta",
        time: "8 de Dez de 2026 16:47",
        messageKey: "fwd:fwd:4314"
      },
      {
        id: 6,
        author: "cliente",
        text: '(em resposta a: "Podemos seguir?") Sim',
        time: "7 de Dez de 2026 16:34",
        messageKey: "wamid.BBB"
      },
      {
        id: 7,
        author: "cliente",
        text: "[áudio]",
        time: "7 de Dez de 2026 16:34",
        messageKey: "wamid.CCC",
        audio: true
      }
    ])
  })

  it("respeita o limite, renumerando a partir de 1", () => {
    expect(readBlipConversation(document, 1).map((m) => [m.id, m.messageKey])).toEqual([[1, "wamid.CCC"]])
  })

  it("usa o ticket ativo da lista como chave e lê o nome do contato", () => {
    expect(readBlipTicketId(document)).toBe("T-123")
    expect(readBlipContactName(document)).toBe("Érica Porto")
    document.querySelector(".active")!.classList.remove("active")
    expect(readBlipTicketId(document)).toBeNull()
  })

  it("lê e escreve no textarea e acha a âncora do botão", async () => {
    expect(getAdapter("novaunidas.desk.blip.ai")).toBe(blipAdapter)
    expect(getAdapter("outrocliente.desk.blip.ai")).toBe(blipAdapter)
    expect(getAdapter("falsodesk.blip.ai")).toBeNull()
    expect(blipAdapter.readDraft()).toBe("rascunho")
    expect(await blipAdapter.writeDraft("novo texto")).toBe(true)
    expect(blipAdapter.readDraft()).toBe("novo texto")
    expect(blipAdapter.getButtonAnchor!()).toBe(document.querySelector(".action-buttons > div"))
  })
})
