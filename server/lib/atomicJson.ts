import fs from 'node:fs/promises';
import path from 'node:path';
import { randomUUID } from 'node:crypto';

const pending = new Map<string, Promise<void>>();
export async function atomicJson(file: string, value: unknown): Promise<void> {
  const key = path.resolve(file);
  const content = JSON.stringify(value, null, 2);
  const write = (pending.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(async () => {
      await fs.mkdir(path.dirname(key), { recursive: true });
      const temporary = `${key}.${randomUUID()}.tmp`;
      try {
        await fs.writeFile(temporary, content, 'utf8');
        await fs.rename(temporary, key);
      } finally {
        await fs.unlink(temporary).catch(() => undefined);
      }
    });
  pending.set(key, write);
  try {
    await write;
  } finally {
    if (pending.get(key) === write) pending.delete(key);
  }
}
