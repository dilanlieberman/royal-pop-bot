import fs from 'node:fs';
import path from 'node:path';
import { config } from './config.js';

fs.mkdirSync(config.LOG_DIR, { recursive: true });
const logFile = path.join(config.LOG_DIR, 'royal-pop.log');
const stream = fs.createWriteStream(logFile, { flags: 'a' });

function ts() {
  return new Date().toISOString();
}

export const log = {
  info(...args) {
    const line = `[${ts()}] INFO  ${args.map(fmt).join(' ')}`;
    console.log(line);
    stream.write(line + '\n');
  },
  warn(...args) {
    const line = `[${ts()}] WARN  ${args.map(fmt).join(' ')}`;
    console.warn(line);
    stream.write(line + '\n');
  },
  error(...args) {
    const line = `[${ts()}] ERROR ${args.map(fmt).join(' ')}`;
    console.error(line);
    stream.write(line + '\n');
  },
};

function fmt(v) {
  if (v instanceof Error) return `${v.message}\n${v.stack}`;
  if (typeof v === 'object') {
    try { return JSON.stringify(v); } catch { return String(v); }
  }
  return String(v);
}
