---
inclusion: fileMatch
fileMatchPattern: 'src/lib/ai/**'
---

# AI Assistant — Development Guidance

## Module map

| File | Role |
|---|---|
| `ai/client.ts` | `streamChat`: request builders, SSE parsing and stream reducers for OpenAI-compatible and Anthropic providers; `AiError` |
| `ai/doc.ts` | Document as numbered lines (`blockTexts`, `serializeDoc`); model HTML as a slice (`htmlToSlice`) |
| `ai/tools.ts` | Tool schemas, `runTool`, `runTurn`, prompts, abort registry |
| `ai/commands.ts` | Slash commands (`parseCommand`, `commandRequest`) and reply-placement helpers |
| `components/AiPane.svelte` | Docked chat pane; history persisted per-document in `storage/aiChat.ts` |

## Kill switch — gate every surface

`storage/ai.svelte.ts` holds the app-wide `edentext-ai` key. `aiEnabled()` must gate:

- the AI ribbon button (`aiPane`) and its command-search entry
- the context menu AI submenu (body editor only)
- `Alt+I` and the pane

An embedding host's `ai: false` overrides the user's choice, unstored, and hides the Settings ▸ AI row and the context menu submenu.

`App.svelte` aborts every in-flight request when the switch goes off. `ai/client.ts` is the **only `fetch`** in the AI subsystem; it requires a valid `AiConfig` from `aiConfig()`, which only returns while the switch is on and an endpoint and model are set.

## Trust model

The model reads text the user did not write (opened documents, attachments, comments). To limit prompt-injection risk:

- Text edits land as **tracked changes** under the assistant's name; Keep/Undo settles them.
- `review` settles others' changes only after the user confirms.
- Direct-acting tools (comments, page setup, zones, language, columns, table structure) are undoable and do not reach the network or file system.
- Links the model writes are normal links with `noopener`; the HTML goes through the schema (drops scripts, handlers, remote images) and the build's CSP blocks scripts.

## Provider quirks

| Provider | Note |
|---|---|
| Anthropic | Needs `anthropic-dangerous-direct-browser-access: true` |
| Ollama (native) | Use `/api/chat` JSON-lines; send `num_ctx` from the context size setting |
| Ollama `/v1` | Ignores context size; use native endpoint for correct behavior |
| Gemini 3 | Returns a `extra_content` thought signature on tool calls; pass it back unchanged |
| No tool support | Retry once without tools on a 400 that mentions tools (unless tools already ran) |

## Document budget

Half the user's configured context size (at ~4 chars/token) goes to the document. Past that, `docBudget` keeps the head and paragraphs around the selection; `read_paragraphs` returns the rest. See `docs/architecture/ai.md` for full serialization details.

## Full architecture reference

`docs/architecture/ai.md` and `docs/architecture/ai-tools.md`
