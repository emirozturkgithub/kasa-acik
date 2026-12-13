import * as T from 'three'

// Nine swept, pitched blades in one indexed mesh shared by every spinning rotor.
function rotorGeometry() {
  const positions: number[] = [], indices: number[] = []
  for (let k = 0; k < 9; k++) {
    for (let i = 0; i <= 8; i++) {
      const u = i / 8
      for (let j = 0; j <= 4; j++) {
        const v = j / 4 - 0.5
        const theta = k * Math.PI * 2 / 9 + u * u * .52 + v * (.46 + .13 * Math.sin(Math.PI * u))
        const r = .22 + u * (.68 - .14 * v * v)
        const n = positions.length / 3
        positions.push(r * Math.cos(theta), r * Math.sin(theta), .16 * v * (1 - u * .5) + .03 * Math.sin(j * Math.PI / 4))
        if (i && j) indices.push(n-6, n-1, n, n-6, n, n-5)
      }
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setIndex(indices)
  geo.computeVertexNormals()
  geo.userData.shared = true
  return geo
}
export const blades = rotorGeometry()
export const bladeFinish = new T.MeshStandardMaterial({ color: '#485361', metalness: .38, roughness: .44, side: T.DoubleSide })
