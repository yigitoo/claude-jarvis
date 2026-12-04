import { randomBytes } from "node:crypto";

export type IdGenerator = (prefix: string) => string;

const ID_RANDOM_BYTES = 9;

/** Random id like `t_k3j9x0q2m1ab`: URL safe, matches the protocol IdSchema. */
export const newId: IdGenerator = (prefix) => `${prefix}_${randomBytes(ID_RANDOM_BYTES).toString("base64url")}`;
