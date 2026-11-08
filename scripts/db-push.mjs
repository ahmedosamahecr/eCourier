#!/usr/bin/env node
/**
 * Pushes migrations only to the eCourier Supabase project.
 *
 * The linked project ref is local CLI state under supabase/.temp/ and is intentionally not
 * committed. This guard prevents an old or unrelated Supabase link from receiving migrations.
 */
import { existsSync, readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';

const EXPECTED_PROJECT_REF = 'rxfsihfddvjyzzmbjupg';
const refFile = path.join(process.cwd(), 'supabase', '.temp', 'project-ref');

if (!existsSync(refFile)) {
  console.error(`Supabase is not linked. Run: supabase link --project-ref ${EXPECTED_PROJECT_REF}`);
  process.exit(1);
}

const linkedRef = readFileSync(refFile, 'utf8').trim();
if (linkedRef !== EXPECTED_PROJECT_REF) {
  console.error(`Refusing to push: this checkout is linked to ${linkedRef || '<empty>'}, not the eCourier project.`);
  process.exit(1);
}

const allowedFlags = new Set(['--dry-run', '--include-all', '--include-roles', '--include-seed', '--skip-vault']);
const extraArgs = process.argv.slice(2);
const unsupported = extraArgs.find((arg) => !allowedFlags.has(arg));
if (unsupported) {
  console.error(`Unsupported db:push argument: ${unsupported}`);
  process.exit(2);
}

const supabaseArgs = ['db', 'push', '--linked', '--yes', ...extraArgs];
const isWindows = process.platform === 'win32';
const command = isWindows ? process.env.ComSpec || 'cmd.exe' : 'supabase';
const args = isWindows ? ['/d', '/s', '/c', ['supabase', ...supabaseArgs].join(' ')] : supabaseArgs;
const result = spawnSync(command, args, { stdio: 'inherit', windowsHide: true });

if (result.error) {
  console.error(`Could not run the Supabase CLI: ${result.error.message}`);
  process.exit(1);
}
process.exit(result.status ?? 1);
