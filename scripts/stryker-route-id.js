import { declareClassPlugin, PluginKind } from "@stryker-mutator/api/plugin";

class RouteIdIgnorer {
  shouldIgnore(path) {
    if (
      (path.isStringLiteral() || path.isTemplateLiteral()) &&
      path.parentPath.isCallExpression() &&
      path.parentPath.get("callee").isIdentifier({ name: "createFileRoute" })
    ) {
      return "TanStack Router требует литерал в createFileRoute";
    }
  }
}

export const strykerPlugins = [declareClassPlugin(PluginKind.Ignore, "route-id", RouteIdIgnorer)];
