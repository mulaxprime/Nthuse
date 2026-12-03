<article>
  <h1 id="legal-title" tabindex="-1">AI &amp; Data Notice</h1>
  <p class="effective-date">Effective 1 December 2026</p>

  <h2>AI is optional</h2>
  <p>Nthuse AI features are available in Word. They do not send a request unless AI is enabled and you configure both a model and an endpoint, then send a message or invoke an AI command. Leaving the endpoint or model unset, or switching AI off in Settings, prevents requests. The rest of Nthuse can be used without AI.</p>

  <h2>Which providers can receive a request</h2>
  <p>Presets are available for OpenAI, Anthropic, Mistral, OpenRouter, Google Gemini, Ollama and LM Studio. You can also configure a compatible custom endpoint. The OpenAI-compatible and provider-specific presets use the endpoints configured in Nthuse Settings. Ollama and LM Studio point to local servers by default, while a custom endpoint may point to a local service or a remote provider. Nthuse does not control or verify the provider you select.</p>

  <h2>What is sent</h2>
  <p>A request includes your question or command, the conversation history needed for the turn, and a bounded text description of the current Word document. Depending on the document and the context limit, that description may include document text, the selected text, paragraph and table structure, formatting descriptions, page layout and language, headers and footers, comments and tracked changes. Text beyond the initial context limit may be requested through follow-up tool calls, so more of a long document can be sent during a turn.</p>
  <p>If you attach a supported .docx, .dotx, .odt, .ott, .txt, .md, .csv or HTML file, the browser extracts text and sends that text with the next request. The original attachment bytes are not sent by this feature; PDF attachments are not supported. The document's images are not sent as image files, although image alternative text may be included. Attached-file names may be retained in saved Word chat history, but extracted attachment text is not retained in that saved history.</p>
  <p>Requests also carry the model instructions, tool definitions and results, and prior conversation needed for the current turn. When an AI response uses a document-reading tool, the returned text can be sent in a later request. The AI provider receives the network connection information associated with your request. The API key, if required, is sent in an HTTP request header.</p>

  <h2>Keys, local history and backups</h2>
  <p>Your endpoint, model, options and API key are stored in this browser's localStorage without encryption. Anyone who can use the same browser profile on a shared computer may be able to access the saved key; remove it from Settings when you finish and avoid saving it on a shared device. Nthuse sends the key in an authorization header, not as a URL parameter. A non-local plain-HTTP endpoint can expose the key and prompt in transit; do not use one. The key is excluded from Unified Backup &amp; Restore.</p>
  <p>Word saves conversation prompts and replies with the document so they can be shown after reopening. Attached-file names may be retained, but extracted attachment text is not stored in the saved chat. Unified Backup &amp; Restore includes saved per-document AI conversation history, but not the API key or provider settings. Its ZIP archive is not encrypted.</p>
  <p>Normal .docx exports are built from the Word document content and do not include the separate saved AI chat history. Unified Backup &amp; Restore is different: it includes that history as described above.</p>

  <h2>Provider processing and AI output</h2>
  <p>Each provider may process requests under its own current terms, privacy policy, account settings and applicable law. Nthuse has not verified a single retention period, training policy, deletion process or processing location that applies to all listed providers and custom endpoints. Do not assume a provider does not retain or use prompts for training. Check that provider's official, current documentation before sending information, and contact the provider about provider-side access or deletion requests.</p>
  <p>AI responses may be incorrect, incomplete, biased or unsafe. Review generated content and tracked edits before using them. Do not rely on AI for legal, medical, financial, safeguarding or other high-impact decisions. Do not send passwords, API keys, confidential records or sensitive student information.</p>

  <h2>How to avoid AI processing</h2>
  <p>Do not configure an endpoint or model, or switch AI off in Word Settings. Do not send a message, run an AI command or ask AI to answer a comment. You can remove the saved API key in Settings. Deleting AI chat history from the document or clearing Nthuse site data removes the local copy, but it does not delete information already sent to a provider.</p>
</article>
