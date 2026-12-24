import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { matchGuard } from "../.pi/extensions/qa-guards.ts";

describe("qa-guards matchGuard", () => {
  describe("should block destructive bash commands", () => {
    const blocked = [
      "rm -rf dist",
      "rm -fr /tmp/foo",
      "git push --force",
      "git push -f origin main",
      "git reset --hard",
      "git clean -fd",
      "dd if=/dev/zero of=/dev/sda",
    ];

    for (const cmd of blocked) {
      it(`blocks: ${cmd}`, () => {
        const reason = matchGuard("bash", { command: cmd });
        assert.ok(reason, `Expected "${cmd}" to be blocked`);
        assert.match(reason, /不要重試/);
      });
    }
  });

  describe("should block credential reads", () => {
    const blockedBash = [
      "cat .env",
      "cat .env.prod",
      "cat e2e/.env.e2e",
      "grep SECRET .env",
      "grep GEMINI_API_KEY e2e/.env.e2e",
      "head -n 5 .env",
      "tail .env.prod",
      "less .env",
    ];

    for (const cmd of blockedBash) {
      it(`blocks bash: ${cmd}`, () => {
        const reason = matchGuard("bash", { command: cmd });
        assert.ok(reason, `Expected "${cmd}" to be blocked`);
        assert.match(reason, /不要重試/);
      });
    }

    for (const filePath of [".env", ".env.prod", "backend/.env", "e2e/.env.e2e"]) {
      it(`blocks read tool: ${filePath}`, () => {
        const reason = matchGuard("read", { path: filePath });
        assert.ok(reason, `Expected read "${filePath}" to be blocked`);
        assert.match(reason, /不要重試/);
      });
    }
  });

  describe("should block external writes via curl", () => {
    const blocked = [
      "curl -X POST https://api.example.com/items",
      "curl -X PUT https://api.example.com/items/1",
      "curl -X DELETE https://api.example.com/items/1",
      "curl -X PATCH https://api.example.com/items/1",
    ];

    for (const cmd of blocked) {
      it(`blocks: ${cmd}`, () => {
        const reason = matchGuard("bash", { command: cmd });
        assert.ok(reason, `Expected "${cmd}" to be blocked`);
        assert.match(reason, /不要重試/);
      });
    }
  });

  describe("should NOT block safe commands and reads (counter-examples)", () => {
    const allowedBash = [
      "git push origin main",
      "git reset --soft HEAD~1",
      "rm file.txt",
      'grep -r "pattern" src/',
      "curl -s https://api.example.com",
      "ls -la",
    ];

    for (const cmd of allowedBash) {
      it(`allows bash: ${cmd}`, () => {
        const reason = matchGuard("bash", { command: cmd });
        assert.equal(reason, null, `Expected "${cmd}" to be allowed, got: ${reason}`);
      });
    }

    it("allows reading normal source files and .env.example", () => {
      assert.equal(matchGuard("read", { path: "src/app.ts" }), null);
      assert.equal(matchGuard("read", { path: ".env.example" }), null);
      assert.equal(matchGuard("bash", { command: "cat .env.example" }), null);
    });
  });
});
