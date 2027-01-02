<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.
<!-- LOVABLE:END -->
- Public `/api/public/pi/*` payment routes must verify the caller's session via `src/lib/request-auth.server.ts` and bind payments to the verified account's Pi uid — public routes bypass sign-in, so request-body identities are never trusted.
- Pi top-ups use a lazy isolated Mainnet client with a project-scoped Auth storage key and a server-supplied public publishable key; keep the managed Cloud client unchanged and reject foreign bearers before network requests to avoid cross-project session leakage.
- Pi wallet session adoption must reject foreign issuers before setSession, revalidate Auth via getUser, and check the RLS-visible profile Pi UID; Pi SDK identity alone is not a wallet credential.
- Pi Auth and MCP must use the explicit external Mainnet issuer and publishable key, never hosting environment fallbacks; the managed Cloud binding is left untouched because it is platform-owned.
