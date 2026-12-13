export const SAVE_CONFLICT = 'Kayıt başka bir sekmede değişti. Bu sekmedeki yeni ilerleme geçici. Güncel kaydı açmak için sayfayı yenile.'

export class SaveConflictError extends Error {
  constructor() {
    super(SAVE_CONFLICT)
  }
}

type SaveStorage = Pick<Storage, 'getItem' | 'setItem'>

export function createSaveSession(storage?: SaveStorage) {
  const readValues = new Map<string, string | null>()
  const getStorage = () => storage ?? localStorage

  return {
    reader: {
      getItem(key: string) {
        const value = getStorage().getItem(key)
        readValues.set(key, value)
        return value
      },
    },
    async write<T>(operation: (store: SaveStorage) => T): Promise<T> {
      const write = () => {
        const store = getStorage()
        let conflict = false
        const result = operation({
          getItem: key => store.getItem(key),
          setItem(key, value) {
            const current = store.getItem(key)
            if (!readValues.has(key) || current !== readValues.get(key)) {
              conflict = true
              throw new SaveConflictError()
            }
            store.setItem(key, value)
            readValues.set(key, value)
          },
        })
        if (conflict) throw new SaveConflictError()
        return result
      }
      const locks = typeof window === 'undefined' ? undefined : window.navigator.locks
      return locks ? locks.request('kasa-acik-save', write) : write()
    },
  }
}

export type SaveSession = ReturnType<typeof createSaveSession>
