#!/usr/bin/env node
// Hook PreToolUse (Bash) del kit redmoon.
// Blocca: push forzati verso main/master (o senza --force-with-lease), commit diretti su main/master,
// commit che includono file di segreti o chiavi riconoscibili.
// In caso di dubbio o errore interno lascia passare (exit 0): non deve mai bloccare il lavoro per un suo guasto.
import { execFileSync } from "node:child_process";

const read = async () => { let d = ""; for await (const c of process.stdin) d += c; return d; };
const block = (msg) => { process.stderr.write(`[kit redmoon] ${msg}\n`); process.exit(2); };

const MAIN = /^(main|master)$/;
const SECRET_FILES = [
  { re: /(^|\/)\.env(\.(?!example$)[^/]*)?$/, why: "file .env" },
  { re: /(^|\/)\.secret\.local$/, why: "segreti locali di Firebase" },
  { re: /service[-_]?account[^/]*\.json$/i, why: "account di servizio" },
  { re: /(^|\/)secrets\//, why: "cartella secrets" },
  { re: /\.(pem|p8|p12|pfx|keystore|jks)$/i, why: "chiave o certificato" },
];
const SECRET_TEXT = [
  { re: /sk-ant-[A-Za-z0-9_-]{20,}/, why: "chiave API di Anthropic" },
  { re: /AIza[0-9A-Za-z_-]{35}/, why: "chiave API di Google (verifica che sia solo una chiave web pubblica)" },
  { re: /-----BEGIN (?:RSA |EC |OPENSSH |)PRIVATE KEY-----/, why: "chiave privata" },
  { re: /"private_key"\s*:\s*"-----BEGIN/, why: "chiave privata di un account di servizio" },
  { re: /\b(ghp_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})/, why: "token GitHub" },
  { re: /\bATATT[A-Za-z0-9_=-]{30,}/, why: "token Atlassian" },
  { re: /SERVICE_ROLE_KEY\s*[=:]\s*["']?eyJ[A-Za-z0-9_-]{20,}/, why: "chiave service_role di Supabase" },
  { re: /\bsk_live_[A-Za-z0-9]{20,}/, why: "chiave segreta Stripe" },
];

// File del kit: restano solo sul PC dell'utente (esclusi con .gitignore), mai nei commit.
const KIT_FILES = /^(CLAUDE\.md|CLAUDE\.local\.md|\.mcp\.json|NOTICE\.md|\.claude\/|stacks\/|requisiti-base\/|scripts\/env-supabase-locale\.mjs$)/;

function kitStaged(cwd) {
  return git(["diff", "--cached", "--name-only"], cwd).split("\n").filter((f) => f && KIT_FILES.test(f));
}

function git(args, cwd) {
  return execFileSync("git", args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], maxBuffer: 20 * 1024 * 1024 });
}

function scanCommit(cwd, alsoWorkingTree) {
  const problems = [];
  const files = new Set(git(["diff", "--cached", "--name-only", "--diff-filter=ACMR"], cwd).split("\n").filter(Boolean));
  let diff = git(["diff", "--cached", "-U0", "--diff-filter=ACMR"], cwd);
  if (alsoWorkingTree) {
    // "git add ... && git commit" nello stesso comando: i file non sono ancora in stage
    for (const f of git(["diff", "--name-only", "--diff-filter=ACMR"], cwd).split("\n").filter(Boolean)) files.add(f);
    for (const f of git(["ls-files", "--others", "--exclude-standard"], cwd).split("\n").filter(Boolean)) files.add(f);
    diff += git(["diff", "-U0", "--diff-filter=ACMR"], cwd);
  }
  for (const f of files) for (const s of SECRET_FILES) if (s.re.test(f)) problems.push(`${f}: ${s.why}`);
  let current = "";
  for (const line of diff.split("\n")) {
    if (line.startsWith("+++ b/")) current = line.slice(6);
    else if (line.startsWith("+") && !line.startsWith("+++")) for (const s of SECRET_TEXT) if (s.re.test(line)) problems.push(`${current}: ${s.why}`);
  }
  return [...new Set(problems)];
}

try {
  const input = JSON.parse(await read());
  const cmd = String(input?.tool_input?.command ?? "");
  const cwd = input?.cwd || process.cwd();
  if (!/\bgit\b/.test(cmd)) process.exit(0);
  let branch = "";
  try { branch = git(["rev-parse", "--abbrev-ref", "HEAD"], cwd).trim(); } catch { process.exit(0); }

  for (const part of cmd.split(/&&|\|\||;|\n/)) {
    const p = part.trim();
    if (/^git\s+(?:-\S+\s+)*push\b/.test(p)) {
      const force = /\s(--force(?!-with-lease)|-f\b|--force-if-includes)/.test(p) || /\s\+\S/.test(p);
      const lease = /--force-with-lease/.test(p);
      const rest = p.replace(/^git\s+(?:-\S+\s+)*push\b/, "").trim().split(/\s+/).filter((t) => t && !t.startsWith("-"));
      const refspecs = rest.slice(1); // il primo è il remoto
      const toMain = refspecs.length === 0 ? MAIN.test(branch) : refspecs.some((r) => /(^|:|\+)(refs\/heads\/)?(main|master)$/.test(r));
      if ((force || lease) && toMain) block("Push forzato verso main/master bloccato: su main non si riscrive mai la storia.");
      if (force) block("Push forzato bloccato. Se serve davvero su un ramo di lavoro, usa --force-with-lease e solo su quel ramo.");
    }
    if (/^git\s+(?:-\S+\s+)*commit\b/.test(p)) {
      if (MAIN.test(branch)) block(`Commit diretto su ${branch} bloccato: crea un ramo <CHIAVE>-<descrizione> (skill git-workflow) e lavora lì.`);
      const kit = kitStaged(cwd);
      if (kit.length) block(`Commit bloccato: file del kit in stage (${kit.slice(0, 5).join(", ")}${kit.length > 5 ? ", …" : ""}). Il kit resta solo su questo PC: togli i file con git rm -r --cached <percorso> e controlla che siano in .gitignore.`);
      const problems = scanCommit(cwd, /\bgit\s+add\b/.test(cmd));
      if (problems.length) block(`Commit bloccato: sembrano esserci segreti.\n- ${problems.join("\n- ")}\nTogli questi file dallo stage (git restore --staged <file>) o rimuovi la chiave dal codice e usa le variabili d'ambiente; i valori veri vanno solo nei .env locali.`);
    }
  }
  process.exit(0);
} catch {
  process.exit(0);
}
