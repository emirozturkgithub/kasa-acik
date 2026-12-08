export function ok(cond: unknown, msg = 'Assertion failed'): asserts cond {
  if (!cond) throw new Error(msg)
}

export function eq<T>(actual: T, expected: T, msg?: string) {
  if (!Object.is(actual, expected)) {
    throw new Error(msg ?? `Expected ${String(expected)}, got ${String(actual)}`)
  }
}

export function match(str: string, regex: RegExp, msg?: string) {
  if (!regex.test(str)) {
    throw new Error(msg ?? `Expected "${str}" to match ${regex}`)
  }
}

export function throws(fn: () => unknown, pattern?: RegExp) {
  let threw = false
  let errMsg = ''
  try {
    fn()
  } catch (e) {
    threw = true
    errMsg = (e as Error)?.message ?? String(e)
  }
  if (!threw) {
    throw new Error(`Expected function to throw${pattern ? ` matching ${pattern}` : ''}`)
  }
  if (pattern && !pattern.test(errMsg)) {
    throw new Error(`Expected error "${errMsg}" to match ${pattern}`)
  }
}
