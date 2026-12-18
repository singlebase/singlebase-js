# Changelog

All three packages (`@singlebase/core`, `@singlebase/singlebase-sdk`,
`@singlebase/elements`) share one version.

## 0.14.0

### Added

- **Call metadata**: your own labels on any call, for automations.
  `SinglebaseClient({ metadata })` sends them with every call, the new `metadata`
  call option with one, and `llm.decision` / `llm.moderation` accept `metadata` in
  their input. A label on the call wins over the client's. Type: `CallMetadata`.
- `<singlebase-chat>`: the automatic title request carries the chat's `metadata`,
  so its AI credits are labelled too.

### Changed

- `<singlebase-chat>`: on the welcome screen the message box now sits in the middle, between
  the heading and the suggestions, and moves to the bottom when the first question is sent. A page
  with its own `welcome` slot, or `show-composer="false"`, keeps it at the bottom.
- `<singlebase-chat>`: `show-prompts="false"` turns the suggested questions off (`showPrompts` in
  `configure()`); with `prompts="auto"` it also stops asking the service for starters.
- `<singlebase-chat>`: the attach button, the text and the send button share one line, like Claude
  and Gemini. When the text needs a second line (or has a line break), the buttons drop below it,
  until the box is emptied.
- The service now keeps a chat's `metadata` for later turns and requires a flat
  object (up to 16 keys and 1 KB, no nested values). A nested `metadata` on
  `<singlebase-chat>` or `chat.send` fails with the error type `INVALID_METADATA`.

## 0.13.0

### Added

- `sbc.llm.decision()` and `sbc.llm.moderation()`: typed helpers for
  `llm.decision` (one answer from `options`, optional `allow_unsure`) and
  `llm.moderation` (fixed categories, optional `policy`, gateway-set `action`).
  Both return the verdict itself, not the `{ result }` wrapper. Types:
  `DecisionInput`, `DecisionResult`, `ModerationInput`, `ModerationResult`,
  `ModerationCategory`, `LlmNamespace`.

## 0.12.0

### Added

- **Sign-up by link.** `auth.confirmSignUp({ token, password })` calls
  `auth.confirm_signup` and signs in. `signUp()` can now return
  `{ next_action: "CONFIRM_EMAIL", next_operation: "auth.confirm_signup" }`
  (no account yet), and `resolveScreen()` routes it to `check_email`.
  `AuthSettings.auth_settings.signup_verification` says whether it's on.
- `<singlebase-authui>`: a `check-email` screen after a sign-up by link (it used
  to say "Account created"), and a `confirm-signup` screen for the confirm page,
  which reads `?token=` or `confirm-token` and asks for the sign-up password.
- Error hints and messages for sign-up protection: `SIGNUP_RATE_LIMITED`,
  `EMAIL_DOMAIN_BLOCKED`, `DISPOSABLE_EMAIL_NOT_ALLOWED`, `EMAIL_IN_USE`,
  `SIGNUP_LINK_INVALID`; configuration codes (`SIGNUP_EMAIL_UNAVAILABLE`,
  `INVALID_SIGNUP_VERIFICATION`, `CLIENT_IP_NOT_ALLOWED`, `INVALID_CLIENT_IP`)
  warn the developer in the console.

### Changed

- `SignUpResult` is now a union: `id` is only present when the account was
  created (`next_action` `SIGNIN` or `SIGNIN_WITH_CODE`).

### Fixed

- A widget test read `align-self` as `flex-start` only; newer Chrome reports
  it as `flow-start`.

## 0.10.0

### Added

- `sbc.chat` for conversations and chat management. The old `llm.*` chat
  operations remain deprecated gateway aliases.

### Changed

- `<singlebase-chat>` uses `chat.*`, with the old operation names as a fallback
  for clients without a `chat` namespace.
- Title requests use the new `llm.generate` payload (`content`, `input`,
  `output`) and skip generation for unauthenticated clients.
- A new answer in `<singlebase-chat>` now stays at its first line instead of
  scrolling to its end, so a long reply reads from the top. The view lets go as
  soon as the reader scrolls. A short reply still shows whole, with its
  follow-ups.
- The arrival glow on a new answer lasts about a second longer.
- **A question and its answer are now one exchange in `<singlebase-chat>`.**
  Delete removes both, with one Undo. There's one bookmark, on the answer. The
  question's toolbar has Edit and Copy; the answer's has Copy, Regenerate,
  Bookmark and Delete. A question with no answer, or a failed one, keeps its
  own delete. `singlebase-chat-message-delete` now also carries `messageIds`.
  New messages: `deleteExchange` and `exchangeDeleted`; `bookmarkMessage` now
  reads "Bookmark".

## 0.9.0

### Added

- **`<singlebase-chat chat-key="…">`**: open a conversation by a key of your
  own (unique per signed-in user). It opens the chat that has the key, or
  creates it on the first message. Needs `key` support in the service.
- **`prompts="auto"`**: starter questions drawn from the chat's context, stored
  on the chat and reused on reload (`llm.prepare_chat`). Falls back to the
  default prompts on a service without it. Adds `chat.starters` and the
  `singlebase-chat-starters` event.
- **`allow-view-options`**: a header menu where the reader can hide suggested
  questions and sources. Off by default; fires `singlebase-chat-view`.

### Changed

- **`<singlebase-chat>` groups sources by document.** A file that matched in
  several passages used to show as several look-alike cards. Now there's one
  card per document with its passage numbers; the "Searched n sources" row
  counts documents; and the source panel lists a document's cited passages
  together. The `[n]` chips in the text are unchanged.
- Fixed: the chat could report a browser "ResizeObserver loop" error when its
  width changed; it now applies the new width just after the resize callback.
- The examples have a list page: `examples/index.html`. The auth example is now
  `auth.html` and the single-page-app one `auth-spa.html`.

## 0.8.0

Aligns the auth SDK and UI with the updated auth API, and turns on the chat's
service-side features.

### Breaking

- **Passwords follow the project's `password_policy`.** Sign-up, password
  reset, invites and the account view check the policy's length and character
  rules instead of fixed minimums (8 or 10). Sign-in no longer checks length.
  The `passwordMinError` message is replaced by `passwordTooShortError`,
  `passwordTooLongError`, `passwordNeedsLowercaseError`,
  `passwordNeedsUppercaseError`, `passwordNeedsNumberError` and
  `passwordNeedsSymbolError`.
- **`<singlebase-chat>` keeps attached files on the chat by default.**
  `attachments-mode` now defaults to `payload`. Set
  `attachments-mode="retrieval"` for the old one-message behaviour. Retrieval
  entries the chat builds use `source` instead of `type`.
- **OAuth shows only when the project has a return URL**
  (`oauth_settings.redirect_url`), and **Forgot password only when recovery is
  by email code** (`password_recovery_verification: "email_otp"`).
- **Only first name is required.** Sign-up no longer sends a placeholder last
  name, and invites and the account view accept an empty last name and phone.
  The account view sends only the fields that changed.
- **The OAuth return is detected only by `?access_code=` or
  `?error=oauth_denied`.** Other `?error=` values are left for your page.
- **The account view no longer asks for the current password.** The API never
  received it; the session authorizes the change, and people who signed up
  with OAuth have no current password. `currentPasswordLabel` is removed from
  `messages`.
- **Sign-in OAuth buttons use the `signup` intent when the project allows OAuth
  sign-up**, so first-time visitors get an account instead of an error.
- **Removed messages:** `oauthPrimaryLabel` (unused).
- **Removed `authui` config keys:** `brandingText` and `brandingUrl`, which have
  done nothing since 0.7.0.

### Added
- `auth.startOAuth()` returns the `nonce` it used, so `completeOAuth()` can
  always finish the flow.
- SDK types: `OAuthProviderName`, `StartOAuthResult`,
  `auth_settings.password_recovery_verification` and
  `oauth_settings.redirect_url`. `SignUpInput.last_name` is optional.
- Error hints for `OAUTH_SIGNIN_DISABLED`, `MISSING_OAUTH_CREDENTIALS`,
  `OAUTH_VERIFICATION_FAILED` and `VERIFIED_PROVIDER_EMAIL_REQUIRED`, with
  matching UI messages.
- Provider labels come from each provider's `provider_name`.
- Every visible string in the auth elements can be changed through `messages`.
- Fields that create a password have a "Password requirements" hint, closed by
  default, listing the project's policy (`::part(password-rules)`).
- The widget reads `?oauth_error=<CODE>` on the OAuth return and explains it
  (`SIGN_IN_TO_LINK_PROVIDER`, `PROVIDER_ALREADY_LINKED`,
  `VERIFIED_PROVIDER_EMAIL_REQUIRED`, …). Text from the URL is never shown.
- Connecting a provider while signed in now reports the result on the account
  view ("GitHub is now connected", or the error). `SIGN_IN_TO_LINK_PROVIDER`
  explains that the person should sign in first and then connect the provider.

### Changed

- Fixed: the stepped sign-up (`stepped`) couldn't get past its first step,
  because it checked the email while only the name was showing.
- Sign-up checks the name before the password, in the order the fields appear.

- A wrong password no longer shows "Too many attempts" after three tries. Only
  the server's `AUTH_RATE_LIMITED` does.
- `rateLimitedMessage` and `oauthMethodMeta` have new default text.
- New-password placeholders show the policy's minimum: `newPasswordPlaceholder`
  is now `"At least {min} characters"`, and `newPasswordPlaceholderPlain` is
  used before the settings load. Sign-up's password field uses it too.

## 0.7.0

### Breaking

- The "… by Singlebase" credit is fixed: `branding-text`, `branding-url` and
  `messages.brandingLabel` are removed. `branding="false"` still hides it.
- The guides moved from `SBC-*.md` to `docs/`.
