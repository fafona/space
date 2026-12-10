// Builtin-only, read-only process identity subset. The original CLI keeps its
// exact historical bytes; regression checks these four helpers and capture.
import {createHash} from 'node:crypto';
import {readFileSync,realpathSync,statSync} from 'node:fs';
import {join} from 'node:path';
const MAX_CAPTURE_BYTES = 1024 * 1024;

function statIdentity(path) {
  const value = statSync(path, { bigint: true });
  return ["dev", "ino", "size", "mtimeNs", "ctimeNs", "nlink", "uid", "mode"]
    .map((field) => value[field].toString(10))
    .join(":");
}

function parseProcStat(raw) {
  const close = raw.lastIndexOf(")");
  const fields = close >= 0 ? raw.slice(close + 2).trim().split(/\s+/) : [];
  const state = fields[0];
  const parentPid = fields[1];
  const startTicks = fields[19];
  if (
    state === "Z" ||
    !/^[0-9]+$/.test(parentPid ?? "") ||
    !/^[1-9][0-9]*$/.test(startTicks ?? "")
  ) {
    throw new Error("invalid_proc_stat");
  }
  return { parentPid: Number(parentPid), startTicks };
}

function readBoundedProcFile(path, maximumBytes = MAX_CAPTURE_BYTES) {
  const bytes = readFileSync(path);
  if (bytes.length < 1 || bytes.length > maximumBytes) throw new Error("proc_file_size_invalid");
  return bytes;
}

function decodeCommandLine(bytes) {
  const source = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  if (!source.endsWith("\0") || source.includes("\r") || source.includes("\n")) {
    throw new Error("proc_records_invalid");
  }
  const records = source.slice(0, -1).split("\0");
  while (records.at(-1) === "") records.pop();
  if (records.length === 0 || records.some((record) => record === "")) {
    throw new Error("proc_records_invalid");
  }
  return records;
}

export function captureProcessFact(pid) {
  if (!Number.isSafeInteger(pid) || pid <= 0) throw new Error("invalid_pid");
  const procPath = `/proc/${pid}`;
  const firstRawStat = readFileSync(join(procPath, "stat"), "utf8");
  const first = parseProcStat(firstRawStat);
  const firstProcessIdentity = statIdentity(procPath);
  const firstProcessStat = statSync(procPath, { bigint: true });
  const cwd = realpathSync(join(procPath, "cwd"));
  const firstCwdIdentity = statIdentity(join(procPath, "cwd"));
  const executable = realpathSync(join(procPath, "exe"));
  const firstExecutableIdentity = statIdentity(join(procPath, "exe"));
  const commandLineBytes = readBoundedProcFile(join(procPath, "cmdline"), 64 * 1024);
  const commandLine = decodeCommandLine(commandLineBytes);
  const commandLineDigest = createHash("sha256").update(commandLineBytes).digest("hex");
  const secondRawStat = readFileSync(join(procPath, "stat"), "utf8");
  const second = parseProcStat(secondRawStat);
  const secondProcessIdentity = statIdentity(procPath);
  const secondProcessStat = statSync(procPath, { bigint: true });
  const secondCwd = realpathSync(join(procPath, "cwd"));
  const secondCwdIdentity = statIdentity(join(procPath, "cwd"));
  const secondExecutable = realpathSync(join(procPath, "exe"));
  const secondExecutableIdentity = statIdentity(join(procPath, "exe"));
  const secondCommandLineBytes = readBoundedProcFile(join(procPath, "cmdline"), 64 * 1024);
  if (
    first.parentPid !== second.parentPid ||
    first.startTicks !== second.startTicks ||
    firstProcessIdentity !== secondProcessIdentity ||
    firstProcessStat.uid !== secondProcessStat.uid ||
    cwd !== secondCwd ||
    firstCwdIdentity !== secondCwdIdentity ||
    executable !== secondExecutable ||
    firstExecutableIdentity !== secondExecutableIdentity ||
    !commandLineBytes.equals(secondCommandLineBytes)
  ) {
    throw new Error("process_identity_drift");
  }
  return {
    pid,
    parentPid: second.parentPid,
    startTicks: second.startTicks,
    processIdentity: secondProcessIdentity,
    uid: Number(secondProcessStat.uid),
    cwd: secondCwd,
    cwdIdentity: secondCwdIdentity,
    executable: secondExecutable,
    executableIdentity: secondExecutableIdentity,
    commandLine,
    commandLineDigest,
  };
}

