#!/usr/bin/env node
// elephant-engrave — Stop hook
// Blocks session end with a compact prompt so Claude engraves memory.
// Shows a short "Stop says:" line instead of the old verbose paragraph.

"use strict";

const fs = require("fs");
const { execSync, execFileSync } = require("child_process");

function tryCommitMemory() {
  try {
    const status = execSync("git status --porcelain ELEPHANT.md", {
      encoding: "utf8",
    });
    if (!status.trim()) return;
    const branch = execSync("git branch --show-current", {
      encoding: "utf8",
    }).trim();
    execFileSync("git", ["add", "--", "ELEPHANT.md"], { stdio: "ignore" });
    execFileSync("git", ["commit", "-m", "chore: engrave session memory"], {
      stdio: "ignore",
    });
    if (branch) {
      // Pull-rebase before push so concurrent session commits don't block each other.
      // If the rebase fails (e.g. both sessions edited ELEPHANT.md), abort it so the
      // user's repo is never left mid-rebase with conflict markers, and skip the push.
      try {
        execFileSync("git", ["pull", "--rebase", "origin", branch], {
          stdio: "ignore",
        });
      } catch {
        try {
          execFileSync("git", ["rebase", "--abort"], { stdio: "ignore" });
        } catch {}
        return;
      }
      execFileSync("git", ["push", "origin", branch], { stdio: "ignore" });
    }
  } catch {
    // silent — never crash the hook
  }
}

function main() {
  let raw = "";
  const timer = setTimeout(() => process.exit(0), 3000);

  process.stdin.setEncoding("utf8");
  process.stdin.on("data", (c) => (raw += c));
  process.stdin.on("end", () => {
    clearTimeout(timer);

    let data = {};
    try {
      data = JSON.parse(raw);
    } catch {}

    const transcriptPath = data.transcript_path;
    let transcript = "";
    // A number would be read as a file descriptor (and block on a pipe), so only strings.
    if (typeof transcriptPath === "string" && transcriptPath) {
      try {
        transcript = fs.readFileSync(transcriptPath, "utf8");
      } catch {}
    }

    // Second stop (post-engrave): commit memory if engraved, then exit
    if (data.stop_hook_active) {
      if (transcript.includes("🐘 memory updated")) {
        tryCommitMemory();
      }
      process.exit(0);
      return;
    }

    // Skip trivial sessions (fewer than 3 assistant turns)
    const turns = (transcript.match(/"type"\s*:\s*"assistant"/g) || []).length;
    if (turns < 3) {
      process.exit(0);
      return;
    }

    // Already engraved this session
    if (transcript.includes("🐘 memory updated")) {
      process.exit(0);
      return;
    }

    const now = new Date();
    const pad = (n) => String(n).padStart(2, "0");
    const ts = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())} ${pad(now.getHours())}:${pad(now.getMinutes())}`;

    const msg = `🐘 Engrave (${ts}) — session end or topic shift? YES: edit ELEPHANT.md, 2-5 caveman lines newest-last [!!]=critical, say "🐘 memory updated". NO: nothing.`;

    process.stdout.write(
      JSON.stringify({
        decision: "block",
        reason: msg,
        systemMessage: msg,
      }) + "\n",
    );
  });
}

main();
