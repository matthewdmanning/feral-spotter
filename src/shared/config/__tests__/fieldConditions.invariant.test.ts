/**
 * NATIVE_FIELD_CONDITIONS is the only JS copy of the Kotlin field condition
 * names (`FieldCondition.telemetryName`). A name added on one side only is
 * silently dropped by the other, so this reads the real Kotlin source and
 * compares both lists.
 */
import { readFileSync } from 'fs'
import { join } from 'path'

import { NATIVE_FIELD_CONDITIONS } from '@/modules/native-identification-camera/src/types'

const KOTLIN_SOURCE = join(
  process.cwd(),
  'modules/native-identification-camera/android/core/src/main/java/feralspotter/camera/core/FieldCaptureConfig.kt',
)

describe('NATIVE_FIELD_CONDITIONS', () => {
  it('lists exactly the Kotlin FieldCondition telemetry names', () => {
    const source = readFileSync(KOTLIN_SOURCE, 'utf8')
    // Only the enum entries: `NAME(` then `telemetryName = "..."` on the next
    // line, so another use of the parameter name in the file cannot match.
    const kotlinNames = [
      ...source.matchAll(/^ {2}[A-Z_]+\(\r?\n\s+telemetryName = "([a-z_]+)"/gm),
    ].map((match) => match[1])

    expect(kotlinNames).toHaveLength(NATIVE_FIELD_CONDITIONS.length)
    expect([...NATIVE_FIELD_CONDITIONS].sort()).toEqual([...kotlinNames].sort())
  })
})
