// Pi coding agent 轉接頭：規則統一由 scripts/qa-guard.mjs 維護。
import { matchGuard } from "../../scripts/qa-guard.mjs";

export { matchGuard };

interface PiExtensionAPI {
  on(
    event: "tool_call",
    handler: (event: { toolName: string; input: unknown }) => { block: true; reason: string } | void,
  ): void;
}

export default function qaGuards(pi: PiExtensionAPI): void {
  pi.on("tool_call", (event) => {
    const reason = matchGuard(event.toolName, event.input);
    if (reason) {
      return { block: true, reason };
    }
  });
}
