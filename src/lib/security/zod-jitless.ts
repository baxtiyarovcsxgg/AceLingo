import { z } from "zod";

/**
 * Zod compiles fast validators with `new Function` when eval is allowed, and probes for it
 * on first use. The CSP forbids eval (task 1.23), so the probe would be reported as a
 * violation; jitless mode skips both. Imported first by instrumentation-client.ts (the earliest browser code) and by the
 * root client provider.
 */
z.config({ jitless: true });
