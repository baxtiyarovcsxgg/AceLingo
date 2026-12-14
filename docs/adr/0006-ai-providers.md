# 0006. Provider-independent AI layer

- Status: Accepted
- Date: 2026-12-14

## Decision

An AI adapter interface in `src/adapters/ai/types.ts` (`complete`, `stream`, `transcribe`,
`embed`). Every call runs on the server, is tagged with user, feature and model, is checked
against rate and plan limits before it runs, and is recorded in one usage and cost ledger.
Business code depends on the interface only, so Anthropic, OpenAI or another provider can be
swapped per feature through model configuration.

AI assessments are labelled as practice feedback, never as official scores or certifications.

Built in Phase 3.
