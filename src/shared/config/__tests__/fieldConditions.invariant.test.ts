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
    const kotlinNames = [
      ...source.matchAll(/telemetryName = "([a-z_]+)"/g),
    ].map((match) => match[1])

    expect(kotlinNames.length).toBeGreaterThan(0)
    expect([...NATIVE_FIELD_CONDITIONS].sort()).toEqual([...kotlinNames].sort())
  })
})
