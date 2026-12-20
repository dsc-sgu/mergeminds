import { createRpcClient } from "../../modules/rpc-client/public.ui.ts";
import type { authContract } from "./contract.shared.ts";

export const authRpc = createRpcClient<typeof authContract>("auth");
