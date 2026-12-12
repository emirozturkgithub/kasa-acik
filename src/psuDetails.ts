import * as T from 'three'

const switchBody = new T.BoxGeometry(0.018, 0.076, 0.115)
const numeralStem = new T.BoxGeometry(0.001, 0.027, 0.004)
const numeralFoot = new T.BoxGeometry(0.001, 0.004, 0.014)
const numeralHook = new T.BoxGeometry(0.001, 0.011, 0.004)
const numeralZero = new T.RingGeometry(0.009, 0.013, 20)
const print = new T.MeshBasicMaterial({ color: '#eceee8' })
const rockerOff = new T.MeshStandardMaterial({ color: '#272d31', roughness: 0.62 })
const rockerOn = new T.MeshStandardMaterial({ color: '#653034', roughness: 0.6 })

const sleeveShape = new T.CylinderGeometry(0.080, 0.080, 0.024, 20)
const leadShape = new T.TubeGeometry(new T.CatmullRomCurve3([
  new T.Vector3(0, 0, 0),
  new T.Vector3(0.063, 0.006, 0),
  new T.Vector3(0.143, 0.032, 0),
  new T.Vector3(0.211, 0.060, 0),
]), 12, 0.049, 10, false)
const sheath = new T.MeshStandardMaterial({ color: '#24282a', roughness: 0.88 })

for (const geometry of [switchBody, numeralStem, numeralFoot, numeralHook, numeralZero, sleeveShape, leadShape]) {
  geometry.userData.shared = true
}

export function buildPsuRocker(powered = false): T.Mesh {
  const rocker = new T.Mesh(switchBody, powered ? rockerOn : rockerOff)
  rocker.rotation.y = powered ? 0.20 : -0.17

  // The markings are children of the rocker, so they sit on its face as it tilts.
  const one = new T.Mesh(numeralStem, print)
  one.position.set(-0.010, 0, -0.030)
  const hook = new T.Mesh(numeralHook, print)
  hook.position.set(-0.010, 0.010, -0.033)
  hook.rotation.x = -0.65
  const foot = new T.Mesh(numeralFoot, print)
  foot.position.set(-0.010, -0.013, -0.030)
  const zero = new T.Mesh(numeralZero, print)
  zero.position.set(-0.010, 0, 0.031)
  zero.rotation.y = -Math.PI / 2
  zero.scale.set(0.7, 1.13, 1)
  rocker.add(one, hook, foot, zero)
  return rocker
}

export function buildFixedPsuHarness(): T.Group {
  const group = new T.Group()
  const grommet = new T.Mesh(sleeveShape, sheath)
  grommet.rotation.z = Math.PI / 2
  group.add(grommet, new T.Mesh(leadShape, sheath))
  return group
}
