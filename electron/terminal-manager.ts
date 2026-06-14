import { BrowserWindow } from 'electron';
import * as pty from '@lydell/node-pty';
import path from 'node:path';
import os from 'node:os';
import fs from 'node:fs';
import {
  IPC,
  type TerminalOutputEvent,
  type TerminalStartPayload,
  type TerminalResizePayload,
} from '../shared/ipc-types';

type TerminalSession = {
  windowId: string;
  pty: pty.IPty;
  cwd: string;
  shell: TerminalStartPayload['shell'];
  disposers: pty.IDisposable[];
};

const DEFAULT_COLS = 80;
const DEFAULT_ROWS = 24;

export class TerminalManager {
  private sessions = new Map<string, TerminalSession>();

  constructor() {}

  restart(payload: TerminalStartPayload): void {
    this.stop(payload.tabId);
    this.start(payload);
  }

  start(payload: TerminalStartPayload): void {
    if (this.sessions.has(payload.tabId)) return;

    const cwd = this.resolveCwd(payload.cwd);
    const command = this.getShellCommand(payload.shell);
    const cols = clampDim(payload.cols ?? DEFAULT_COLS);
    const rows = clampDim(payload.rows ?? DEFAULT_ROWS);
    const windowId = (payload as any).windowId || ''; // Should be passed in payload

    let session: pty.IPty;
    try {
      session = pty.spawn(command.file, command.args, {
        cwd,
        env: this.buildEnv(),
        cols,
        rows,
        encoding: 'utf8',
        name: 'xterm-256color',
      });
    } catch (error) {
      this.send({
        tabId: payload.tabId,
        stream: 'system',
        data: `\x1b[31mFailed to start ${command.label}: ${(error as Error).message}\x1b[0m\r\n`,
      }, windowId);
      return;
    }

    const disposers: pty.IDisposable[] = [];
    const record: TerminalSession = { windowId, pty: session, cwd, shell: payload.shell, disposers };
    this.sessions.set(payload.tabId, record);

    this.send({
      tabId: payload.tabId,
      stream: 'system',
      data: `\x1b[2m[${command.label} · ${cwd}]\x1b[0m\r\n`,
    }, windowId);

    disposers.push(
      session.onData((data) => {
        this.send({ tabId: payload.tabId, stream: 'pty', data }, windowId);
      }),
    );

    disposers.push(
      session.onExit(({ exitCode, signal }) => {
        if (this.sessions.get(payload.tabId)?.pty !== session) return;
        this.send({
          tabId: payload.tabId,
          stream: 'system',
          data: `\r\n\x1b[2m[exit ${exitCode}${signal ? ` · signal ${signal}` : ''}]\x1b[0m\r\n`,
          exitCode: exitCode ?? null,
        }, windowId);
        this.sessions.delete(payload.tabId);
      }),
    );
  }

  input(tabId: string, data: string): void {
    const session = this.sessions.get(tabId);
    if (!session) return;
    try {
      session.pty.write(data);
    } catch (err) {
      console.warn(`[terminal:${tabId}] write failed:`, (err as Error).message);
    }
  }

  resize(payload: TerminalResizePayload): void {
    const session = this.sessions.get(payload.tabId);
    if (!session) return;
    const cols = clampDim(payload.cols);
    const rows = clampDim(payload.rows);
    try {
      session.pty.resize(cols, rows);
    } catch (err) {
      console.warn(`[terminal:${payload.tabId}] resize failed:`, (err as Error).message);
    }
  }

  stop(tabId: string): void {
    const session = this.sessions.get(tabId);
    if (!session) return;
    const windowId = session.windowId;
    this.sessions.delete(tabId);
    for (const d of session.disposers) {
      try {
        d.dispose();
      } catch { /* ignore */ }
    }
    try {
      session.pty.kill();
    } catch { /* already dead */ }
    this.send({
      tabId,
      stream: 'system',
      data: '\r\n\x1b[2m[terminal stopped]\x1b[0m\r\n',
    }, windowId);
  }

  stopAll(): void {
    for (const tabId of Array.from(this.sessions.keys())) this.stop(tabId);
  }

  private resolveCwd(input: string | undefined): string {
    const home = os.homedir();
    if (!input) return home;
    try {
      const resolved = path.resolve(input);
      const stat = fs.statSync(resolved);
      if (!stat.isDirectory()) return home;
      // Restrict to user's home directory to prevent filesystem probing
      const normalizedHome = path.resolve(home);
      if (!resolved.startsWith(normalizedHome + path.sep) && resolved !== normalizedHome) {
        return home;
      }
      return resolved;
    } catch { return home; }
  }

  private buildEnv(): Record<string, string> {
    const env: Record<string, string> = {};
    for (const [k, v] of Object.entries(process.env)) {
      if (v === undefined) continue;
      if (k.startsWith('ELECTRON_')) continue;
      env[k] = v;
    }
    env.TERM = 'xterm-256color';
    env.COLORTERM = 'truecolor';
    return env;
  }

  private getShellCommand(
    shell: TerminalStartPayload['shell'],
  ): { file: string; args: string[]; label: string } {
    if (process.platform === 'win32') {
      if (shell === 'powershell') {
        return { file: 'powershell.exe', args: ['-NoLogo'], label: 'PowerShell' };
      }
      if (shell === 'bash') {
        return { file: 'bash.exe', args: ['-i'], label: 'Bash' };
      }
      return { file: 'cmd.exe', args: [], label: 'Command Prompt' };
    }
    if (shell === 'bash') return { file: 'bash', args: ['-l'], label: 'Bash' };
    if (shell === 'powershell') return { file: 'pwsh', args: ['-NoLogo'], label: 'PowerShell' };
    const sh = process.env.SHELL || '/bin/sh';
    return { file: sh, args: ['-l'], label: sh.split('/').pop() || 'Terminal' };
  }

  private send(event: TerminalOutputEvent, windowId: string): void {
    const win = BrowserWindow.getAllWindows().find(w => (w as any).windowId === windowId);
    if (!win || win.isDestroyed()) return;
    try {
      win.webContents.send(IPC.TerminalOutput, event);
    } catch { /* ignore */ }
  }
}

function clampDim(n: number): number {
  if (!Number.isFinite(n)) return DEFAULT_COLS;
  return Math.max(1, Math.min(1000, Math.round(n)));
}
