# Chat specs: operations, payloads and flow

The contract between `<singlebase-chat>`, the SDK and the gateway for every
`chat.*` operation the chat uses, plus `llm.generate` for titles. It
describes what each layer must accept and return, so the layers can be checked
against one another.

- **Source of truth for the element:** `packages/singlebase-elements/src/elements/chat.ts`
- **Gateway:** chat:sbc 


Conventions used throughout:

- Every call is one envelope: `{ "operation": "chat.<name>", "payload": {…}, "options"?: {…} }`.
  The SDK sends it as `client.chat.call("<name>", payload)` and resolves to the
  response's `data`.
- Chat ids are `_id`. The gateway also accepts `chat_id` as an alias.
- A caller-chosen `key` identifies a chat per signed-in user (pattern
  `^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$`).
- Scope (`tenant_id`, `domain`, `workspace_id`, `user_id`, `dbname`) is filled
  in by the gateway from the project and the token. Clients never send it.
- Errors come back as `{ error: { message, status, type, details, trace_id } }`,
  where `message` is the machine code (for example `NOT_FOUND`).

---

## 0. Naming

- **Canonical names** are `chat.<name>`, with the short names in this document:
  `send`, `ask`, `prepare`, `list`, `get`, `update`, `bookmark`, `delete`,
  `bookmark_message`, `delete_message`, `remove_attachment`.
- **Accepted aliases:** the gateway also accepts the long forms (`chat.chat`,
  `chat.get_chat`, `chat.prepare_chat`, …) and the deprecated `llm.*` names
  (`llm.chat`, `llm.get_chat`, …). All of them share one handler, payload and
  response. The [migration table](./sdk.md#sbcchat--chat) lists them.
- **`llm.generate` is not renamed.** Titles still use `llm.generate`.
- **Element fallback:** the element uses `client.chat` when the client has it.
  Otherwise it calls `client.llm` with the matching `llm.*` names, so older
  clients keep working.

## 1. Operations

### 1.1 `chat.send`: one conversation turn (persisted)

**Used by:** `send()` in the element, for every message.

**Request** (`ConversationPayload`)

| Field | Type | Required | Notes |
| --- | --- | --- | --- |
| `message` | string | yes | Non-blank. The user's text |
| `_id` | string | no | Continue this chat. Omit on the first turn |
| `key` | string | no | Create or continue the signed-in user's chat with this key. Ignored when `_id` is set |
| `title` | string | no | Title for a new chat, or for a prepared chat's first turn |
| `system_message` | string | no | Sent on the first turn (`system-message` attribute plus the element's own instructions) |
| `model` | string | no | |
| `params` | object | no | Model parameters |
| `format` | `text` \| `json` \| `markdown` | no | The element sends `markdown` |
| `mode` | `chat` \| `rag` \| `kb` | no | Sent every turn. `kb` with no knowledge source → 422 `KB_SOURCE_REQUIRED` |
| `retrieval` | array | no | Sources for this turn. Entries use `source` (`docset`, `docs`, `json`, `csv`, `data`, `attachments`, and for server keys `kdb`, `vector`, `s3`, `generate`). Legacy `type` is accepted |
| `attachments` | array | no | At most 5. `{ type: "content", content, name?, mime?, size?, save_attachment? }` or `{ type: "file_id", file_id, name?, save_attachment? }`. Kept on the chat when `save_attachment` is true |
| `followups` | `true` \| 1–5 | no | The element does not send this; it asks for `FOLLOWUPS:` in its instructions |
| `include_messages` | bool | no | |
| `metadata` | object | no | Flat labels (up to 16 keys, 1 KB), merged into the chat's and stored on both messages; `null` removes one. Never sent to the model. `attachments` is reserved: a list of up to 20 file names, kept on the user message only |

Web keys may only use the public retrieval sources; a `docset` entry is resolved
by the gateway from the console-managed definitions, and clients can't send
definitions.

**Response** (`data`)

```json
{
  "_id": "chat_8f2k1",
  "title": "Rate limits",
  "bookmarked": false,
  "mode": "rag",
  "key": "order-4411",
  "starters": [],
  "draft": false,
  "message": {
    "_id": "msg_a91",
    "role": "assistant",
    "content": "Codes expire after 10 minutes [1].",
    "model": "…",
    "exec_time": 1.2,
    "llm_usage": {},
    "sources": [{ "n": 1, "type": "kdb", "title": "…", "content": "…", "section": "…",
                  "collection": "…", "id": "…", "path": "…", "updated": "…", "score": 0.86 }],
    "followups": ["What after 5 wrong codes?"]
  },
  "attachments": [{ "_id": "att_1", "name": "notes.md", "type": "content", "saved": true, "status": "ready" }],
  "json": null
}
```

- `attachments` appears only when the request sent attachments.
- `message.sources` is always present (possibly empty), and each `n` matches a
  `[n]` marker in `content`.
- Passages from one document share the document's `id` (for attachments, the
  attachment id). The element groups by it.
- `message.followups` is `[]` unless the request asked for follow-ups.

**Errors:** `NOT_FOUND` (404, the `_id` is gone; the element drops it),
`KB_SOURCE_REQUIRED` (422), `RETRIEVAL_SOURCE_MISMATCH` (422), `ATTACHMENT_LIMIT` (422),
`RETRIEVAL_ACCESS_DENIED` (403, web key asked for a server-only source),
`INVALID_LLM_CHAT_PAYLOAD` (422), `CHAT_KEY_REQUIRES_USER` (422), `CHAT_KEY_TAKEN` (409).

### 1.2 `chat.ask`: one turn, not saved

**Used by:** nothing in the element. It's the SDK's one-off answer.

**Request:** the same as `chat.send`, except `_id`, `key` and `title` are refused
(`INVALID_PAYLOAD`), since nothing is stored.

**Response:** `{ "message": { … } }`, with the same message shape as §1.1 and
no chat fields.

### 1.3 `chat.prepare`: set a chat's context before its first message

**Used by:** the element when `prompts="auto"`, on load and when the key or the
context changes.

**Request** (`PrepareChatPayload`)

| Field | Type | Notes |
| --- | --- | --- |
| `_id` / `key` | | Find the chat by id, or get-or-create by key. Neither → creates a new draft |
| `title` | string | Stored on the chat |
| `system_message`, `mode`, `model`, `params`, `metadata` | | As in §1.1 |
| `retrieval`, `attachments` | | As in §1.1. Context is stored and reused on later turns |
| `starters` | `true` \| 1–6 | How many questions to produce (`true` means 4). Omit to skip |
| `refresh` | bool | Produce questions again even when stored ones match |

**Behaviour:** the chat becomes a *draft* until its first message. Starter
questions are produced once per context (a fingerprint of the retrieval and
attachment ids), stored on the chat as `starters` and `starters_context`, and
reused until the context changes or `refresh` is set. Only content sources
(`docs`, `json`, `csv`, `data`, `s3`, saved attachments) produce starters;
search-only sources produce none.

**Response:** the chat shape of §1.1 without a `message`, plus `messages` (empty
for a new draft) and `attachments`.

```json
{ "_id": "p1", "key": "order-4411", "title": null, "draft": true, "starters": ["When will it arrive?"],
  "bookmarked": false, "mode": "rag", "messages": [], "attachments": [] }
```

**Errors:** `NOT_FOUND` (an unknown `_id`), `CHAT_KEY_REQUIRES_USER`, `CHAT_KEY_TAKEN`.

### 1.4 `chat.list`: the chat list

**Used by:** `loadChats()`, when the sidebar opens.

**Request** (`ChatListPayload`): `bookmarked?` (bool), `limit?` (int),
`offset?` (int). Draft chats are never listed.

**Response:**

```json
{ "items": [
  { "_id": "c1", "key": null, "title": "Rate limits", "bookmarked": false,
    "message_count": 4, "mode": "rag", "_created_at": "…", "_modified_at": "…" }
] }
```

The element keeps list order stable: a chat it touches is updated in place, not
moved, until the next load.

### 1.5 `chat.get`: one chat with its messages

**Used by:** `openChat(id)` (by `_id`), and `syncKeyedChat()` (by `key`) when the
element opens a chat that has a key and isn't prepared.

**Request** (`ChatLookupPayload`): exactly one of `_id` or `key`. Neither or
both → 422 `INVALID_PAYLOAD`.

**Response:** the chat fields of §1.4 plus `title`, `starters`, `draft`,
`messages` and `attachments`.

```json
{ "_id": "c1", "key": "order-4411", "title": "Order 4411", "bookmarked": false,
  "starters": [], "draft": false,
  "messages": [ { "_id": "u1", "role": "user", "content": "Where is it?", "_created_at": "…" },
                { "_id": "a1", "role": "assistant", "content": "On its way.", "sources": [], "followups": [] } ],
  "attachments": [ { "_id": "att_1", "name": "notes.md", "saved": true, "status": "ready" } ] }
```

- `messages` holds the active messages only, in creation order. System messages
  are stored but not returned to the element.
- Both `user` and `assistant` messages can be returned. `assistant` messages
  always carry `sources` and `followups` (possibly empty).

**Errors:** `NOT_FOUND` (404). The element clears a chat that returns it.

### 1.6 `chat.update`: rename, bookmark or set the key

**Used by:** renaming (`renameChat`), auto-titling (`retitle`), and a chat's key
being set.

**Request** (`UpdateChatRequest`): `_id` plus at least one of `title` (non-blank),
`bookmarked` (bool), `key` (string to set, `null` to clear).

**Response:** `{ "_id": "c1", "title": "…", "bookmarked": false, "key": "…" }`
with only the fields changed.

**Errors:** `CHAT_KEY_TAKEN` (409), `NOT_FOUND`, `INVALID_LLM_CHAT_PAYLOAD` (422).

### 1.7 `chat.bookmark` and `chat.bookmark_message`

**Used by:** the bookmark buttons on chats and messages.

**Request:** `_id` plus `bookmarked` (bool). For messages, also `message_id`.

**Response:** `{ "_id": "c1", "bookmarked": true }`, or for a message
`{ "_id": "msg", "chat_id": "c1", "bookmarked": true }`.

### 1.8 `chat.delete` and `chat.delete_message`

**Used by:** the delete buttons, after the 5-second Undo window closes.

**Request:** `_id` (chat), or `_id` plus `message_id` (message).

**Response:** `{ "_id": "c1", "deleted": true }`, or for a message
`{ "_id": "msg", "chat_id": "c1", "deleted": true }`.

Deletes archive the record rather than erasing it.

### 1.9 `chat.remove_attachment`

**Used by:** the × on a saved file.

**Request:** `_id` plus `attachment_id`.

**Response:** `{ "_id": "att_1", "chat_id": "c1", "deleted": true }`. Its cached
passages are removed too.

### 1.10 `llm.generate`: short text for titles

**Used by:** `retitle()`: a 3–6 word title for a new chat, after the first reply.

**Request** (`GeneratePayload`): `content` is the conversation text (`user: …\nassistant: …`, with the answer capped at 1500 characters); `input` asks for a concise 3–6 word title in sentence case, with no quotes or trailing punctuation; `output` is `"text"`.

Generation requires a signed-in user or an admin caller; chat does not. The
element skips title generation when `client.isAuthenticated?.()` returns false.
A failed request keeps the provisional title. `llm.generate` remains in the
`llm` service (`apis/llm.py`).

**Response:** `{ "result": "…" }`, a string of text.

---

## 2. Other operations the chat depends on

These aren't `chat` operations, but the chat relies on them.

| Operation | Where | Purpose |
| --- | --- | --- |
| `files.*` | Uploader, and the chat only if it adds document upload | Stores a file and returns a `file_id` for `attachments` |
| `console.*_docset` | Console (not the chat) | Creates the docsets the chat refers to by slug or id |

Today the chat's paperclip sends text files inline as `content` attachments, and
it doesn't call `files.*`.

---

## 3. Response envelope and error handling

- **Success:** `{ "data": {…}, "meta": {…}, "exec_time": 0.001 }`. The SDK returns `data`.
- **Failure:** `{ "error": { "message": "NOT_FOUND", "status": 404, "type": "…", "details": {…}, "trace_id": "…" } }`.
  The SDK throws `SinglebaseError` with `code`, `status`, `details` and `traceId`.
- **Abort:** `stop()` aborts the request with an `AbortSignal`. The element then
  ignores the late reply.
- **Not found:** `NOT_FOUND` on a chat the element is using means the chat was
  deleted elsewhere. The element drops the id; **Retry** sends the message as a new chat.

---

## 4. Flow

### 4.1 Sending a message

```
<singlebase-chat>.send(text)
  └─ payloadFor(message)                 builds the chat.send payload
       ├─ beforeSend(payload)            optional hook, may change or cancel
       └─ client.chat.call("send", p)    SDK
            └─ dispatcher (core)         POST {baseUrl}/api/{urlAccessKey}
                                         { operation: "chat.send", payload, options? }
                 └─ gateway: apis/chat.py send()
                      ├─ _require_retrieval_access   web key checks
                      ├─ _resolve_docsets            docset slug/id → definitions
                      ├─ _resolve_attachments        file_id → storage locations
                      ├─ _scope(...)                 trusted tenant/user/db
                      └─ chat engine (deprecated, out of scope)
                           returns { _id, message, … }
  ← element: stores _id, shows sources, follow-ups, emits singlebase-chat-response
  ← first turn only: retitle() → llm.generate → chat.update(title)
```

### 4.2 Opening a chat

```
chat-id="…"                       openChat(id) → chat.get({ _id })
chat-key="…"                      syncKeyedChat()
  ├─ prompts="auto"?  yes → chat.prepare({ key, retrieval, starters: 4 })
  │                       → shows stored starters; draft until first message
  └─ no prepare        → chat.get({ key })
                         not found → stays on a new chat; first message creates it
```

### 4.3 Sidebar and history

```
sidebar opens → loadChats() → chat.list({ limit })
row click     → openChat(id) → chat.get({ _id })
bookmark      → chat.bookmark({ _id, bookmarked })
rename        → chat.update({ _id, title })
delete        → (Undo window, 5 s) → chat.delete({ _id })
exchange delete   → (Undo window, 5 s) → chat.delete_message for the question, then the answer
exchange bookmark → chat.bookmark_message({ _id, message_id: <answer id>, bookmarked })
```

### 4.4 Attachments

```
paperclip (text files, ≤5, ≤512 KB each)
  → read in the browser
  → attachments-mode="payload" (default): sent once as attachments[] with the next turn;
      the service keeps them on the chat (save_attachment)
  → attachments-mode="retrieval": sent as this turn's retrieval only
  → × on a saved file → chat.remove_attachment({ _id, attachment_id })
```

### 4.5 Starter questions

```
prompts="auto" → chat.prepare (once per context)
  ├─ context unchanged and starters stored → returned, no model call
  └─ otherwise → model call → starters stored with starters_context fingerprint
```

---

## 5. Gaps and things to decide

1. **Document upload.** The paperclip accepts text files only. PDF, Word and
   images need the `files.*` flow and a `file_id` attachment, plus an
   extraction-ready wait state in the element.
2. **Draft cleanup.** Prepared chats with no first message stay in storage. The
   list hides them, but nothing removes them yet.
3. **Starters from search-only sources.** A docset chat gets none. Admin-written
   starters on the docset would fill that gap.
4. **Shared keys.** A key is per user. Sharing one conversation between users
   needs its own access rules.
5. **Gateway pass-through.** Gateway responses pass the engine's data through; the
   gateway's `_OMITTED_RESULT_FIELDS` decides which fields it removes. Confirm it
   doesn't drop `starters`, `draft`, `key` or `sources` before relying on them in
   the element.
6. **Follow-ups.** The element asks for them in its instructions. The gateway's
   `followups` field is accepted, but the element doesn't use it, so the
   `message.followups` shape is only exercised by clients that send it.
7. **Versions.** A service without `prepare` or `key` still works: the element
   falls back to the default prompts, and opens a keyed chat with `get` alone.
8. **Chat engine.** The AppEngine chat engine is deprecated and out of scope. Its
   behaviour (draft cleanup, retrieval, starters) is described here only as the
   gateway's responses show it.
