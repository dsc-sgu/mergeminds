import { createContext } from "react";

export const PrototypeActions = createContext<{
  add: () => void;
  rename: (id: bigint, name: string) => boolean;
  remove: (id: bigint) => void;
  promote?: (email: string) => void;
  block: (email: string) => void;
} | null>(null);
