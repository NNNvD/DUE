import { it, expect } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import crypto from "node:crypto";
import { createRequire } from "node:module";
const { lintFile } = createRequire(import.meta.url)("../lintMarkdown");

it("preserves only exact frozen findings and checks edited content without an exemption", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "due-lint-baseline-"));
  try {
    const file = path.join(root, "legacy.md"), text = "Existing text. \n";
    fs.writeFileSync(file, text);
    const baseline = [{ path: "legacy.md", sha256: crypto.createHash("sha256").update(text).digest("hex"), findings: [{ line: 1, rule: "trailing-whitespace" }] }];
    expect(lintFile(file, { root })).toHaveLength(1);
    expect(lintFile(file, { root, baseline })).toEqual([]);
    fs.writeFileSync(file, text.replaceAll("\n", "\r\n"));
    expect(lintFile(file, { root, baseline })).toEqual([]);
    fs.writeFileSync(file, text + "Another paragraph.\n");
    expect(lintFile(file, { root, baseline })).toHaveLength(1);
    fs.writeFileSync(file, "New text. \nA tab\there.\n");
    expect(lintFile(file, { root, baseline })).toHaveLength(2);
  } finally { fs.rmSync(root, { recursive: true, force: true }); }
});
