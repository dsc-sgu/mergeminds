import { registerHooks } from "node:module";

// Node выполняет .ts напрямую и не читает compilerOptions.paths.
registerHooks({
  resolve(specifier, context, nextResolve) {
    const target = specifier.startsWith("@/")
      ? new URL("../src/" + specifier.slice(2), import.meta.url).href
      : specifier;

    return nextResolve(target, context);
  },
});
