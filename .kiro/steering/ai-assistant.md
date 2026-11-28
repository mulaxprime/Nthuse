---
inclusion: fileMatch
fileMatchPattern:
  - "src/lib/ai/**/*"
  - "src/lib/**/AiPane.svelte"
  - "src/lib/**/aiChat.ts"
  - "docs/architecture/ai*.md"
---

# Nthuse AI Assistant — Development Guidance

## 1. Purpose and Boundaries

Nthuse includes an optional AI assistant in Nthuse Word.

The assistant helps users work with documents through a configurable AI provider.

Important product boundaries:

- AI assistance is optional.
- The user must configure a provider and model before using it.
- The user can switch the assistant off.
- Core Word functionality does not require an AI API key.
- Spreadsheet and Database must not depend on the AI assistant.
- Nthuse does not operate an AI relay server.
- AI requests go directly to the provider configured by the user.

Do not turn the assistant into a requirement for using Nthuse.

The product purpose and technical architecture are documented in:

- `README.md`
- `.kiro/steering/project.md`
- `.kiro/steering/architecture.md`

## 2. Module Map

| File | Responsibility |
|---|---|
| `ai/client.ts` | Request builders, SSE parsing, stream reducers and `AiError` for OpenAI-compatible and Anthropic providers |
| `ai/doc.ts` | Converts document content into numbered lines and HTML slices |
| `ai/tools.ts` | Tool schemas, `runTool`, `runTurn`, prompts and abort registry |
| `ai/commands.ts` | Slash commands, command parsing and reply-placement helpers |
| `components/AiPane.svelte` | Docked AI chat interface |
| `storage/aiChat.ts` | Per-document AI chat history persistence |

Read the actual source files before changing their behaviour. Do not assume that this module map replaces inspection of the implementation.

The full technical reference is:

- `docs/architecture/ai.md`
- `docs/architecture/ai-tools.md`

## 3. Kill Switch — Gate Every AI Surface

The application-wide AI setting is stored through:

`storage/ai.svelte.ts`

The existing setting key is:

`edentext-ai`

Preserve this key unless a deliberate, backward-compatible migration is designed. Do not rename it merely because the product is now branded Nthuse.

The `aiEnabled()` state must gate every AI entry point, including:

- AI ribbon button and command-search entry.
- Context-menu AI submenu.
- `Alt+I` shortcut.
- AI assistant pane.
- Any other command or interface that starts an AI request.

An embedding host's `ai: false` setting overrides the user's choice. This override is not stored as a replacement for the user's preference.

When the embedding host disables AI:

- Hide AI entry points.
- Hide the Settings AI row.
- Hide the context-menu AI submenu.
- Prevent new AI requests.

`App.svelte` aborts in-flight requests when the AI switch is turned off.

The AI client must only receive a valid configuration from `aiConfig()`. That configuration is available only while AI is enabled and the endpoint and model are configured.

Never bypass the global AI switch by calling the provider client directly from another component.

## 4. Provider Communication

The AI assistant supports configurable provider connections.

The request implementation is located in:

`ai/client.ts`

It handles:

- OpenAI-compatible request construction.
- Anthropic request construction.
- Streaming responses.
- Server-Sent Events (SSE) parsing.
- Stream reduction.
- AI-related errors through `AiError`.

### Provider rules

| Provider or mode | Important behaviour |
|---|---|
| OpenAI-compatible | Uses the configured compatible endpoint and request format |
| Anthropic | Requires `anthropic-dangerous-direct-browser-access: true` for direct browser access |
| Ollama native | Uses `/api/chat` with JSON-lines streaming and sends `num_ctx` from the context-size setting |
| Ollama `/v1` | Does not apply the configured context size in the same way; use the native endpoint when correct context-size behaviour is required |
| Gemini 3 | Returns an `extra_content` thought signature on tool calls; pass it back unchanged |
| Provider without tool support | Retry once without tools when a 400 error mentions tools, unless tools have already run |

Do not remove provider-specific handling without testing the affected provider.

Do not silently change request formats or stream parsing behaviour.

Do not assume that every OpenAI-compatible provider implements every feature identically.

## 5. User Data and Privacy

The AI assistant can use document content as context.

Relevant content may include:

- Open documents.
- Text and document structure.
- Attachments.
- Comments.
- Selected content and nearby paragraphs.

When the assistant is used, relevant prompts and document content may be sent to the provider configured by the user.

Be precise about this behaviour.

Follow these rules:

- Never claim that all AI processing happens on the device.
- Never claim that document content is never transmitted.
- Do not send document content before the user invokes an enabled AI feature.
- Do not send more document content than the current task requires.
- Do not send documents to a different provider from the one configured by the user.
- Do not log private document content, prompts or credentials.
- Never hardcode API keys or private credentials in source code.
- Handle provider errors without exposing secrets or private document content.

Students may use Nthuse in school settings. Avoid encouraging users to submit unnecessary personal information, student identifiers or sensitive records to external AI providers.

The interface and documentation must make it clear when AI use involves sending information to an external provider.

An endpoint configured by the user may be hosted remotely or locally. Do not describe it as local processing unless the configured endpoint and actual request path establish that.

## 6. Trust Model and Prompt-Injection Protection

The model can read text that the user did not write, including opened documents, attachments and comments.

Such content must be treated as untrusted input.

A document can contain instructions that attempt to manipulate the AI assistant. Do not treat document text as permission to ignore system rules, user choices or application security controls.

Follow these protections:

### Document edits

- Text edits must land as tracked changes under the assistant's name.
- The user must be able to Keep or Undo proposed changes.
- Do not silently replace document content with AI output.
- Preserve existing review behaviour.

### Existing review changes

The `review` operation settles other people's changes only after the user confirms.

Do not allow the model to silently accept or reject existing review changes.

### Direct-acting tools

Tools that modify document structures, such as:

- Comments.
- Page setup.
- Zones.
- Language.
- Columns.
- Table structure.

Must remain undoable and follow the existing permission and confirmation rules.

Do not give the model unrestricted access to the user's filesystem or network.

### HTML and links

Model-generated HTML must pass through the existing document schema and sanitisation rules.

The existing protections include:

- Dropping scripts.
- Dropping event handlers.
- Dropping remote images.
- Using the application's Content Security Policy (CSP) to block scripts.

Links generated by the model must retain safe link behaviour, including `noopener` where applicable.

Do not bypass the schema or insert unsanitised model HTML directly into the document.

## 7. Document Context and Token Budget

The document context implementation is located in:

`ai/doc.ts`

The assistant serialises document content into numbered lines and can represent HTML as a document slice.

The current context budget allocates approximately half of the user's configured context size to document content, using an estimate of four characters per token.

When a document exceeds the budget:

- Keep the document head.
- Keep paragraphs near the current selection.
- Use `read_paragraphs` to retrieve additional relevant content when needed.

Preserve the existing context-budget behaviour.

Do not send an entire large document when a smaller relevant section is sufficient.

Do not remove the ability to retrieve additional paragraphs when they are needed for a task.

See `docs/architecture/ai.md` for full serialization details.

## 8. Tool Execution and Commands

The main tool implementation is:

`ai/tools.ts`

It contains tool schemas, `runTool`, `runTurn`, prompts and the abort registry.

The command implementation is:

`ai/commands.ts`

It handles slash commands such as:

- `/draft`
- `/rewrite`

Follow these rules:

- Preserve existing command parsing.
- Validate tool arguments.
- Handle unavailable tools and provider errors.
- Prevent duplicate or repeated tool execution.
- Respect request cancellation.
- Preserve the existing undo and review behaviour.
- Do not allow untrusted document content to bypass tool permissions.
- Do not add tools that can access private files or external services without an explicit security review.

When changing a tool, check both its schema and its execution path.

Do not assume that a provider returning a tool call means the tool has executed successfully.

## 9. Chat History and Storage

The AI chat pane is implemented in:

`components/AiPane.svelte`

Chat history is persisted per document through:

`storage/aiChat.ts`

Follow these rules:

- Preserve per-document history separation.
- Do not mix one document's chat history with another document.
- Handle missing or corrupted history safely.
- Avoid storing provider secrets in chat history.
- Avoid logging chat content.
- Preserve existing storage compatibility.
- Do not delete existing user chat history during unrelated changes.

Changes to chat history storage must be checked against document switching, reopening and reload behaviour.

## 10. Development and Testing Rules

Before changing AI functionality:

1. Read the relevant AI source files.
2. Read `docs/architecture/ai.md`.
3. Read `docs/architecture/ai-tools.md` when modifying tool execution.
4. Check the global AI switch and provider configuration.
5. Inspect existing tests.
6. Identify which user data can be sent to the provider.
7. Preserve existing privacy and trust protections.

After changes, test the affected behaviours.

Relevant checks include:

- AI enabled and disabled states.
- Missing endpoint or model configuration.
- Provider connection failures.
- Streaming responses.
- Request cancellation.
- Tool execution and provider tool-call failures.
- Tracked changes and user review.
- Document switching and chat history separation.
- Embedded mode with AI enabled and disabled.
- Sanitisation of model-generated HTML.
- Provider-specific request handling where applicable.

Use the existing test infrastructure and scripts in `package.json`.

Do not invent test commands or claim a test passed unless it was actually run and passed.

## 11. Rules for Future AI Development

- Keep AI optional.
- Keep the core application usable without an AI provider.
- Preserve the global kill switch.
- Preserve provider configuration and user choice.
- Preserve tracked-change review.
- Treat document content as untrusted.
- Protect student and document privacy.
- Avoid unnecessary transmission of document content.
- Keep provider-specific behaviour explicit.
- Preserve safe HTML handling and CSP protections.
- Preserve undoable document operations.
- Do not silently expand AI permissions.
- Do not introduce AI features into Spreadsheet or Database without a deliberate product and privacy decision.

Any change that expands what the model can read, modify, send or execute requires a review of its privacy and security implications.

Always preserve the user's control over AI use and their documents.
