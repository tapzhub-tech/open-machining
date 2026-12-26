// Single entry point for all /tenders operations (v1 + v2). Import runOp/ops
// from here so v2 operations and event notifications are always registered.

import { ops, runOp, HttpError, type Ctx } from './service';
import { createApiKey, installEventNotifications, opsV2, sha256Hex } from './service-v2';
import { opsOrders } from './service-orders';

let installed = false;
function install() {
  if (installed) return;
  installed = true;
  Object.assign(ops, opsV2, opsOrders);
  ops.createApiKey = (ctx: Ctx, { name }: { name: string }) => createApiKey(ctx, name, sha256Hex);
  installEventNotifications();
}
install();

export { ops, runOp, HttpError };
export type { Ctx };
