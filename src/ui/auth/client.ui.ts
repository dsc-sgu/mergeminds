import { createRpcClient } from "@/modules/rpc-client/public.ui.ts";
import type { authContract } from "@/api/auth/contract.shared.ts";

export const authRpc = createRpcClient<typeof authContract>("auth");
