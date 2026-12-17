export type ChatAuthor = "cliente" | "vendedor" | "bot" | "sistema"

/**
 * Natureza da última mensagem de um chat na inbox: só `message` diz quem está esperando quem.
 * `closing` é o cliente encerrando ("obrigado", 👍): não exige resposta, então não muda o estado.
 */
export type InboxMessageKind = "message" | "note" | "system" | "closing"

/** Um chat da lista da inbox (o que a plataforma mostra sem abrir a conversa). */
export interface InboxChat {
  /** Mesmo valor de `getConversationKey()` quando esse chat está aberto. */
  key: string
  /** Nome do contato. */
  name: string
  /** Horário real da última mensagem (epoch ms). */
  lastMessageAt: number
  /** `true` quando a última mensagem foi enviada pela nossa conta (vendedor, modelo ou bot). */
  lastFromAccount: boolean
  lastKind: InboxMessageKind
  /** Prévia da última mensagem, como a lista a mostra. */
  preview: string
}

/** Anexo de uma mensagem, quando a API da plataforma informa de onde baixá-lo. */
export interface InboxMedia {
  /** URL do arquivo (S3 ou assinada). Ausente quando a plataforma só entrega por download autenticado. */
  url?: string
  mimeType?: string
  byteSize?: number
  duration?: number
  /** Id da mídia na plataforma. */
  mediaId?: string
}

/** Uma mensagem de um chat, como a API da plataforma a devolve (sem abrir a conversa). */
export interface InboxMessage {
  /** `true` quando foi enviada pela nossa conta (vendedor, modelo ou bot). */
  fromAccount: boolean
  /** Texto; mídia sem texto vira um marcador como "[documento]". */
  text: string
  /** Horário real (epoch ms). */
  at: number
  kind: InboxMessageKind
  /** Id estável da mensagem; casa com o `[data-message-id]` do DOM. */
  key?: string
  /** Anexo da mensagem (áudio, imagem, documento), quando a API informa. */
  media?: InboxMedia
}

/**
 * Resultado de listar os chats do vendedor na inbox. `complete` indica que a varredura chegou ao
 * início do dia (ou ao fim da lista): só então a ausência de um chat significa que ele saiu da
 * carteira. Falhas viram um motivo, nunca uma exceção — o tracking segue pelo DOM.
 */
export type InboxResult =
  | { ok: true; chats: InboxChat[]; complete: boolean }
  | { ok: false; reason: "unavailable" | "auth" | "network" | "unexpected" }

export interface ChatMessage {
  /** Posição na conversa (1..n), usada pela IA para citar mensagens no coaching. */
  id: number
  author: ChatAuthor
  text: string
  /** Horário como exibido na tela (ex.: "10:32"), quando disponível. */
  time?: string
  /** Mensagem de modelo/template (geralmente disparada por automação ou campanha). */
  template?: boolean
  /**
   * Identificador estável da mensagem na plataforma (ex.: `data-message-id`), diferente do `id`
   * ordinal. Serve para guardar transcrições e outros dados por mensagem sem depender do recorte
   * de `readConversation(limit)`. Ausente em eventos de sistema e mensagens sem id na tela.
   */
  messageKey?: string
  /**
   * Transcrição do áudio, quando já existe no cache local. O `text` continua com o marcador
   * `[áudio]`; quem monta o prompt anexa a transcrição como contexto.
   */
  transcript?: string
  /** `true` quando a mensagem é um áudio (o `text` traz o marcador `[áudio]`). */
  audio?: boolean
}

/** Áudio de uma mensagem, pronto para o pipeline de transcrição. */
export interface ChatAudio {
  blob: Blob
  /** Mime do áudio (ex.: "audio/ogg"); usado para escolher o formato no OpenRouter. */
  mimeType: string
}

/**
 * Cabeçalho fixo da plataforma onde a barra do dia se encaixa: o espaço livre fica entre `start`
 * (título da página) e `end` (ícones da conta). Sem um deles, a barra vai até a borda do `bar`.
 */
export interface HeaderSlot {
  bar: HTMLElement
  start: HTMLElement | null
  end: HTMLElement | null
}

/**
 * Tudo o que a extensão precisa saber sobre uma plataforma de chat. Cada plataforma (Botconversa,
 * futuramente outras) implementa esta interface e o resto do código não conhece seletores de DOM.
 */
export interface ChatAdapter {
  id: string
  /** Hostnames atendidos, com os subdomínios deles (o `matches` do content script precisa listar os mesmos domínios). */
  hosts: string[]
  /**
   * Recursos além do Revisar (que toda plataforma tem): o Pitaco, a barra do dia (com o tracking
   * das conversas) e o coaching do painel lateral.
   */
  features: { pitaco: boolean; dayTracking: boolean; coaching: boolean }
  /** Campo onde o vendedor digita (textarea ou contenteditable). */
  getComposer(): HTMLElement | null
  /** Caixa visual em volta do campo (o card de sugestão abre acima dela). Padrão: o próprio campo. */
  getComposerFrame?(): HTMLElement | null
  /**
   * Elemento da barra do campo logo à DIREITA do qual o botão "Revisar" fica (ex.: o grupo de
   * ícones da esquerda, cujo lado direito costuma estar livre). Sem ele, o botão fica acima do campo.
   */
  getButtonAnchor?(): HTMLElement | null
  /** `"before"`: o botão fica à ESQUERDA da âncora (o adapter reserva o espaço em `install`). */
  buttonSide?: "after" | "before"
  /** Ajustes na página feitos uma vez, quando o content script carrega (ex.: CSS). */
  install?(): void
  readDraft(): string
  /**
   * Substitui o rascunho de forma que o editor/framework da página perceba a mudança.
   * Retorna se o texto realmente ficou no campo.
   */
  writeDraft(text: string): Promise<boolean>
  /** Últimas `limit` mensagens da conversa aberta, em ordem cronológica. */
  readConversation(limit: number): ChatMessage[]
  /**
   * Áudio de uma mensagem, para o speech-to-text. Opcional: plataformas sem áudio ou sem acesso
   * ao arquivo simplesmente não implementam. `null` quando a fonte não está acessível.
   */
  readAudio?(messageKey: string): Promise<ChatAudio | null>
  /** Identifica a conversa aberta, para descartar sugestões ao trocar de conversa. */
  getConversationKey(): string | null
  /**
   * Nome do contato com quem o vendedor está falando, como o cabeçalho do chat o mostra; `null`
   * quando não há cabeçalho/nome na tela. Atenção: ao trocar de conversa a plataforma pode demorar
   * a atualizar o cabeçalho, então quem consome não deve confiar numa única leitura logo após a
   * troca (ver `confirmContactName`).
   */
  getContactName?(): string | null
  /**
   * Chats do vendedor logado com atividade desde `since` (epoch ms), direto da API da plataforma —
   * sem abrir conversa nenhuma. Opcional: sem ele o tracking só enxerga o chat aberto.
   */
  listMyChats?(since: number): Promise<InboxResult>
  /**
   * Últimas `limit` mensagens de um chat, da mais nova para a mais antiga, direto da API da
   * plataforma; `null` quando não dá para ler. Dá o contexto (a mensagem anterior do vendedor) de
   * conversas que o vendedor não abriu.
   */
  listRecentMessages?(key: string, limit: number): Promise<InboxMessage[] | null>
  /** Cabeçalho da página onde a barra do dia fica; `null` quando não há (a barra flutua). */
  getHeaderSlot?(): HeaderSlot | null
  /**
   * Abre a conversa de `key` (o mesmo valor de `getConversationKey()`) sem recarregar a página.
   * Retorna `false` quando a chave não leva a uma conversa (ex.: caiu no `pathname`).
   */
  openConversation?(key: string): boolean
  /**
   * Reserva `px` na borda direita da página, que reflui o layout para o espaço que sobra (o drawer
   * do Pitaco abre ali sem cobrir nada). `0` devolve o espaço. Sem isso, o drawer sobrepõe a página.
   */
  setRightInset?(px: number): void
}
