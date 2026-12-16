const SUFFIX =
  "這不是失敗，是規則：把指令完整列給使用者、說明它會做什麼，由使用者執行；不要重試、不要繞路。";

const DESTRUCTIVE_PATTERNS: Array<{ pattern: RegExp; label: string }> = [
  { pattern: /\brm\s+-[a-zA-Z]*r[a-zA-Z]*f|\brm\s+-[a-zA-Z]*f[a-zA-Z]*r/, label: "rm -rf" },
  { pattern: /\bgit\s+push\b[^\n]*(\s--force\b|\s-f\b)/, label: "git push --force / -f" },
  { pattern: /\bgit\s+reset\s+--hard\b/, label: "git reset --hard" },
  { pattern: /\bgit\s+clean\s+-[a-zA-Z]*f[a-zA-Z]*d|\bgit\s+clean\s+-[a-zA-Z]*d[a-zA-Z]*f/, label: "git clean -fd" },
  { pattern: /\bdd\s+if=/, label: "dd if=" },
];

const CREDENTIAL_BASH_PATTERN =
  /\b(cat|grep|head|tail|less|more|sed|awk)\b[^\n]*(\.env(?:\.prod)?(?:\s|$|["']))/;

const CREDENTIAL_PATH_PATTERN = /(^|[\\/])\.env(\.prod)?$/;

const EXTERNAL_WRITE_PATTERN =
  /\bcurl\b[^\n]*\s-X\s+(POST|PUT|DELETE|PATCH)\b/i;

function extractCommand(input: unknown): string {
  if (typeof input === "string") return input;
  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    if (typeof obj.command === "string") return obj.command;
    if (typeof obj.CommandLine === "string") return obj.CommandLine;
  }
  return "";
}

function extractPath(input: unknown): string {
  if (typeof input === "string") return input;
  if (input && typeof input === "object") {
    const obj = input as Record<string, unknown>;
    if (typeof obj.path === "string") return obj.path;
    if (typeof obj.Path === "string") return obj.Path;
  }
  return "";
}

export function matchGuard(toolName: string, input: unknown): string | null {
  const normalized = toolName.toLowerCase();

  if (normalized === "bash" || normalized === "run_command") {
    const cmd = extractCommand(input);
    if (!cmd) return null;

    for (const { pattern, label } of DESTRUCTIVE_PATTERNS) {
      if (pattern.test(cmd)) {
        return `偵測到破壞性指令（${label}）。${SUFFIX}`;
      }
    }

    if (CREDENTIAL_BASH_PATTERN.test(cmd)) {
      return `偵測到讀取憑證檔（.env / .env.prod）的指令，只可回報檔案是否存在。${SUFFIX}`;
    }

    if (EXTERNAL_WRITE_PATTERN.test(cmd)) {
      return `偵測到未封裝的對外寫入指令（curl -X POST/PUT/DELETE/PATCH），請先封裝或詢問使用者。${SUFFIX}`;
    }
  }

  if (normalized === "read" || normalized === "read_file") {
    const filePath = extractPath(input);
    if (filePath && CREDENTIAL_PATH_PATTERN.test(filePath)) {
      return `禁止讀取憑證檔（${filePath}），只可回報檔案是否存在。${SUFFIX}`;
    }
  }

  return null;
}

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
