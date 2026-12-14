import "server-only";
import { parseServerEnv } from "./schema";

/** Validated server environment. Importing this from a client component is a build error. */
export const serverEnv = parseServerEnv(process.env);
