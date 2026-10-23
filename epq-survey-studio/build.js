import { cp, mkdir, readdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
const root = fileURLToPath(new URL('.', import.meta.url));
const output = join(root, 'dist');
await mkdir(join(output, 'src'), { recursive: true });
await cp(join(root, 'index.html'), join(output, 'index.html'));
await cp(join(root, 'assets'), join(output, 'assets'), { recursive: true });
for (const name of await readdir(join(root, 'src'))) {
  if ((name.endsWith('.js') && !name.endsWith('.test.js')) || name.endsWith('.css')) {
    await cp(join(root, 'src', name), join(output, 'src', name));
  }
}
console.log('Static site built in epq-survey-studio/dist');
