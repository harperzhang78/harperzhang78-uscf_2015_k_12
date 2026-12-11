// Never persist raw scraper output: cookie values may appear in browser errors.
import { readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';

const secrets = new Set();
const remember = value => { if (value) secrets.add(value); };
try {
  const sources = [process.env.USCHESS_COOKIE ?? ''];
  try {
    sources.push(readFileSync(new URL('./cookies.txt', import.meta.url), 'utf8'));
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }
  for (const source of sources) {
    for (const raw of source.split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || (line.startsWith('#') && !line.startsWith('#HttpOnly_'))) continue;
      remember(line);
      if (line.includes('\t')) remember(line.split('\t').at(-1));
      else for (const part of line.split(';')) {
        const separator = part.indexOf('=');
        if (separator >= 0) remember(part.slice(separator + 1).trim());
      }
    }
  }
} catch {
  console.error('Cannot load cookie redactions; scraper output suppressed.');
  process.stdin.resume();
  process.exitCode = 1;
}
if (!process.exitCode) {
  const values = [...secrets].sort((a, b) => b.length - a.length);
  for await (const line of createInterface({ input: process.stdin, crlfDelay: Infinity })) {
    let safe = line;
    for (const value of values) safe = safe.split(value).join('[REDACTED]');
    safe = safe.replace(/((?:set-cookie|cookie|authorization)\s*:).*/ig, '$1 [REDACTED]');
    console.log(safe);
  }
}
