import { getRandomBytes } from "expo-crypto";

import { uuidV7 } from "@/shared/uuid-v7";

export function newId(): string {
  return uuidV7(Date.now(), getRandomBytes(10));
}
