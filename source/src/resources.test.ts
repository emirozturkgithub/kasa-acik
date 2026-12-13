import * as T from 'three'
import { disposeModel, model } from './models'
import { CABLES, type CableId } from './training/trainingData'
import { buildConnectedCablesGroup, buildPartMesh, disposeTrainingGroup } from './training/trainingModels'
import { eq, ok } from './testAssert'

function spyDispose<Obj extends { dispose: () => void }>(target: Obj): { count: () => number; restore: () => void } {
  let calls = 0
  const orig = target.dispose.bind(target)
  target.dispose = () => {
    calls += 1
    orig()
  }
  return {
    count: () => calls,
    restore: () => {
      target.dispose = orig
    },
  }
}

export function runResourceTests() {
  for (const [id, count] of [['h212',1],['ak620',2],['aio240',2]] as const) {
    const cooler = model('cooler',id,true)
    const fans: T.Object3D[] = []
    cooler.traverse(o => { if(o.userData.isFan) fans.push(o) })
    eq(fans.length, count)
    const blade = fans[0].children[0] as T.Mesh
    ok(blade.geometry.userData.shared)
    if(count===2) eq((fans[1].children[0] as T.Mesh).geometry,blade.geometry)
    disposeModel(cooler)
  }

  // 1. disposeModel: respects userData.shared on geometries and userData.disposable on materials
  {
    const root = new T.Group()

    const sharedGeo = new T.BoxGeometry(1, 1, 1)
    sharedGeo.userData.shared = true
    const ownedGeo = new T.BoxGeometry(2, 2, 2)

    const sharedMat = new T.MeshStandardMaterial({ color: '#ffffff' })
    const ownedMat = new T.MeshStandardMaterial({ color: '#00ff00' })
    ownedMat.userData.disposable = true

    const sGeoSpy = spyDispose(sharedGeo)
    const oGeoSpy = spyDispose(ownedGeo)
    const sMatSpy = spyDispose(sharedMat)
    const oMatSpy = spyDispose(ownedMat)

    root.add(new T.Mesh(sharedGeo, sharedMat))
    root.add(new T.Mesh(ownedGeo, ownedMat))

    disposeModel(root)

    eq(sGeoSpy.count(), 0, 'disposeModel must NOT dispose userData.shared geometry')
    eq(oGeoSpy.count(), 1, 'disposeModel MUST dispose exclusively owned geometry')
    eq(sMatSpy.count(), 0, 'disposeModel must NOT dispose shared material')
    eq(oMatSpy.count(), 1, 'disposeModel MUST dispose userData.disposable material')

    sGeoSpy.restore()
    oGeoSpy.restore()
    sMatSpy.restore()
    oMatSpy.restore()
    sharedGeo.dispose()
    sharedMat.dispose()
  }

  // 2. disposeModel on real production model('gpu', 'rtx4070ti') preserves shared pool geometries
  {
    const g1 = model('gpu', 'rtx4070ti', true)
    const sharedGeos = new Set<T.BufferGeometry>()
    const disposableMats = new Set<T.Material>()
    const sharedMats = new Set<T.Material>()
    g1.traverse((o) => {
      if (o instanceof T.Mesh) {
        if (o.geometry?.userData?.shared) sharedGeos.add(o.geometry)
        if (o.material instanceof T.Material) {
          if (o.material.userData?.disposable) disposableMats.add(o.material)
          else sharedMats.add(o.material)
        }
      }
    })
    ok(sharedGeos.size > 0, 'Production GPU model should reuse shared geometries')
    ok(sharedMats.size > 0, 'Production GPU model should reuse shared materials')

    const geoSpies = Array.from(sharedGeos).map((g) => spyDispose(g))
    const sharedMatSpies = Array.from(sharedMats).map((m) => spyDispose(m))
    const dispMatSpies = Array.from(disposableMats).map((m) => spyDispose(m))

    disposeModel(g1)

    for (const s of geoSpies) {
      eq(s.count(), 0, 'Production shared geometry must not be disposed by disposeModel')
      s.restore()
    }
    for (const s of sharedMatSpies) {
      eq(s.count(), 0, 'Production shared material must not be disposed by disposeModel')
      s.restore()
    }
    for (const s of dispMatSpies) {
      eq(s.count(), 1, 'Production disposable material must be disposed once by disposeModel')
      s.restore()
    }
  }

  // 3. disposeTrainingGroup: respects userData.shared geometries and never disposes shared materials
  {
    const root = new T.Group()

    const sharedGeo = new T.CylinderGeometry(0.1, 0.1, 0.5, 8)
    sharedGeo.userData.shared = true
    const ownedGeo = new T.CylinderGeometry(0.2, 0.2, 0.4, 8)
    const sharedMat = new T.MeshStandardMaterial({ color: '#4fd1c5' })

    const sGeoSpy = spyDispose(sharedGeo)
    const oGeoSpy = spyDispose(ownedGeo)
    const sMatSpy = spyDispose(sharedMat)

    root.add(new T.Mesh(sharedGeo, sharedMat))
    root.add(new T.Mesh(ownedGeo, sharedMat))

    disposeTrainingGroup(root)

    eq(sGeoSpy.count(), 0, 'disposeTrainingGroup must NOT dispose shared geometry')
    eq(oGeoSpy.count(), 1, 'disposeTrainingGroup MUST dispose exclusively owned geometry')
    eq(sMatSpy.count(), 0, 'disposeTrainingGroup must NOT dispose shared material')

    sGeoSpy.restore()
    oGeoSpy.restore()
    sMatSpy.restore()
    sharedGeo.dispose()
    sharedMat.dispose()
  }

  // 4. disposeTrainingGroup on real production training part + connected cables preserves shared pool
  {
    const partObj = buildPartMesh('gpu', {
      poweredOn: false,
      cpuLeverOpen: false,
      cpuRotation: 0,
      ramNotchAligned: true,
      psuFanDown: true,
      onTable: false,
    })
    const cableMap = Object.fromEntries(CABLES.map((c) => [c.id, { connected: true }])) as Record<
      CableId,
      { connected: boolean }
    >
    const cablesObj = buildConnectedCablesGroup(cableMap)

    const sharedGeos = new Set<T.BufferGeometry>()
    const sharedMats = new Set<T.Material>()
    for (const grp of [partObj, cablesObj]) {
      grp.traverse((o) => {
        if (o instanceof T.Mesh) {
          if (o.geometry?.userData?.shared) sharedGeos.add(o.geometry)
          if (o.material instanceof T.Material) sharedMats.add(o.material)
        }
      })
    }
    ok(sharedGeos.size > 0, 'Training models should use shared geometry pool')
    ok(sharedMats.size > 0, 'Training models should use shared material pool')

    const geoSpies = Array.from(sharedGeos).map((g) => spyDispose(g))
    const matSpies = Array.from(sharedMats).map((m) => spyDispose(m))

    disposeTrainingGroup(partObj)
    disposeTrainingGroup(cablesObj)

    for (const s of geoSpies) {
      eq(s.count(), 0, 'Training shared geometry must not be disposed')
      s.restore()
    }
    for (const s of matSpies) {
      eq(s.count(), 0, 'Training shared material must not be disposed')
      s.restore()
    }
  }
}
