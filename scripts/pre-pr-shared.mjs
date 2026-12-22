/** Shared by pre-pr.mjs and the guard hook, so both name a pass the same way. */
import { execFileSync } from 'node:child_process'
import { join, resolve } from 'node:path'

export const git = (...args) =>
  execFileSync('git', args, {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
  }).trim()

/** The tree CI would test: `head` merged into the base. Throws on a conflict. */
export const mergedTree = (base, head = 'HEAD') =>
  git('merge-tree', '--write-tree', `origin/${base}`, head).split('\n')[0]

/** A pass for this tree. It stops matching when the branch or the base moves. */
export const passMarker = (tree) =>
  join(resolve(git('rev-parse', '--git-common-dir')), 'pre-pr', tree)
