import { useEffect, useMemo } from 'react'
import { BOARD_HOLD_Z, BOARD_IO, BOARD_MOUNT, BOARD_SCREWS, motherboardAlignment, type MotherboardPose } from './boardMount'
import { applyWorkshopFinish, buildPartMesh, disposeTrainingGroup } from './trainingModels'

const OUTLINE = new Float32Array([
  -1.02, -0.96, 0.04, 1.02, -0.96, 0.04, 1.02, 0.96, 0.04, -1.02, 0.96, 0.04,
])

export function MotherboardPreview({ pose, workshop }: { pose: MotherboardPose; workshop: boolean }) {
  const model = useMemo(() => {
    const board = buildPartMesh('board', {
      poweredOn: false, cpuRotation: 0, ramNotchAligned: true, psuFanDown: false, onTable: false,
    })
    if (workshop) applyWorkshopFinish(board, 'component')
    return board
  }, [workshop])
  useEffect(() => () => disposeTrainingGroup(model), [model])

  const { holes, rearIo, ready } = motherboardAlignment(pose)
  return (
    <>
      <group position={ready ? BOARD_MOUNT : [pose.x, pose.y, BOARD_HOLD_Z]} rotation={[0, 0, ready ? 0 : pose.angle]}>
        <primitive object={model} />
      </group>
      <group position={BOARD_MOUNT}>
        <mesh>
          <boxGeometry args={[2.04, 1.92, 0.075]} />
          <meshBasicMaterial color={ready ? '#8af1cb' : '#b9c6cb'} transparent opacity={ready ? 0.26 : 0.1} depthWrite={false} />
        </mesh>
        {ready && (
          <lineLoop renderOrder={9}>
            <bufferGeometry>
              <bufferAttribute attach="attributes-position" args={[OUTLINE, 3]} />
            </bufferGeometry>
            <lineBasicMaterial color="#90f6cf" transparent opacity={0.84} depthTest={false} depthWrite={false} />
          </lineLoop>
        )}
      </group>
      {BOARD_SCREWS.map(screw => (
        <mesh key={screw.id} position={screw.pos} renderOrder={10}>
          <ringGeometry args={[0.046, 0.082, 20]} />
          <meshBasicMaterial color={holes ? '#90f6cf' : '#ffd180'} transparent opacity={holes ? 0.88 : 0.68} depthTest={false} depthWrite={false} />
        </mesh>
      ))}
      <mesh position={[BOARD_IO.x + 0.06, BOARD_IO.y, BOARD_IO.z]} rotation={[0, Math.PI / 2, 0]} renderOrder={9}>
        <planeGeometry args={[BOARD_IO.depth, BOARD_IO.height]} />
        <meshBasicMaterial color={rearIo ? '#90f6cf' : '#ffd180'} transparent opacity={rearIo ? 0.46 : 0.25} depthTest={false} depthWrite={false} />
      </mesh>
    </>
  )
}
