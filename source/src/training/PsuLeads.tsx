import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent, type MutableRefObject } from 'react'
import { useFrame } from '@react-three/fiber'
import * as T from 'three'
import {
  CASE_CABLE_IDS, PSU_PLUGS, getCableDef, getHeaderDef, getPartDef, isCaseCable, isDragLead,
  type CableId, type DragLeadId, type HeaderId, type PsuCableId,
} from './trainingData'
import type { TrainingState } from './trainingEngine'
import { buildCaseConnector, buildPsuPlug, disposeTrainingGroup } from './trainingModels'
import { DRAG_PLUGS, aimLead, isSnapped, makeLooseSleeve, moveLead, plugSeat, type LeadDrag } from './psuCableMotion'

const psuIds = Object.keys(PSU_PLUGS) as PsuCableId[]
type HandleMap = Partial<Record<DragLeadId, HTMLButtonElement | null>>
const reversePlug = new T.Quaternion().setFromAxisAngle(new T.Vector3(0, 0, 1), Math.PI)

export interface LeadControls {
  ids: DragLeadId[]
  handles: MutableRefObject<HandleMap>
  drag: MutableRefObject<LeadDrag | null>
  dragging: boolean
  selected: DragLeadId | null
}

export function useCableLeads({
  state, enabled, caseDetail, selectedCableId, onSelect, hitTest, onDrop, onMiss, invalidate,
}: {
  state: TrainingState
  enabled: boolean
  caseDetail: boolean
  selectedCableId: CableId | null
  onSelect: (id: CableId | null) => void
  hitTest: (x: number, y: number, id: DragLeadId) => HeaderId | null
  onDrop: (id: CableId, header: HeaderId, reversed?: boolean) => void
  onMiss: (message: string) => void
  invalidate: () => void
}) {
  const handles = useRef<HandleMap>({})
  const drag = useRef<LeadDrag | null>(null)
  const [dragging, setDragging] = useState(false)
  const [hover, setHover] = useState<HeaderId | null>(null)
  const [reversed, setReversed] = useState(false)
  const ids = useMemo(() => state.sidePanelOpen
    ? [...CASE_CABLE_IDS, ...(state.partsInstalled.psu ? psuIds : [])].filter(id => !state.cables[id].connected) : [],
    [state.partsInstalled.psu, state.sidePanelOpen, state.cables])
  const selected = enabled && selectedCableId && isDragLead(selectedCableId) && ids.includes(selectedCableId)
    ? selectedCableId : null

  const endDrag = useCallback((clear: boolean) => {
    const current = drag.current
    if (!current) return
    drag.current = null
    const handle = handles.current[current.id]
    if (handle?.hasPointerCapture(current.pointerId)) handle.releasePointerCapture(current.pointerId)
    setDragging(false)
    setHover(null)
    setReversed(false)
    if (clear) onSelect(null)
  }, [onSelect])

  useEffect(() => {
    if (!dragging) return
    if (!enabled || drag.current?.id !== selected) {
      endDrag(true)
      return
    }
    const cancel = () => endDrag(true)
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') cancel()
      const current = drag.current
      if (current && isCaseCable(current.id) && event.code === 'KeyR' && !event.repeat) {
        event.preventDefault()
        current.reversed = !current.reversed
        setReversed(current.reversed)
        invalidate()
      }
    }
    window.addEventListener('blur', cancel)
    window.addEventListener('keydown', onKey)
    document.addEventListener('visibilitychange', cancel)
    return () => {
      window.removeEventListener('blur', cancel)
      window.removeEventListener('keydown', onKey)
      document.removeEventListener('visibilitychange', cancel)
    }
  }, [dragging, enabled, selected, endDrag, invalidate])

  function update(e: PointerEvent<HTMLButtonElement>) {
    const current = drag.current
    if (!current || current.pointerId !== e.pointerId) return
    const header = hitTest(e.clientX - (current.offsetX ?? 0), e.clientY - (current.offsetY ?? 0), current.id)
    moveLead(current, e.clientX, e.clientY, header)
    setHover(current.header)
    return current
  }

  const overlay = enabled && ids.filter(id => !caseDetail || isCaseCable(id) || id === selected).map(id => {
    const cable = getCableDef(id)
    const target = getHeaderDef(cable.targetHeaderId)
    const missing = target.requiresPart && !state.partsInstalled[target.requiresPart] ? getPartDef(target.requiresPart) : null
    const active = selected === id
    const caseLead = isCaseCable(id)
    const wrongWay = active && caseLead && reversed
    const snap = active && hover === target.id && !wrongWay
    const wrong = active && hover && hover !== target.id
    return (
      <button
        type="button"
        key={id}
        ref={node => { handles.current[id] = node }}
        data-testid={`${caseLead ? 'case' : 'psu'}-lead-${id}`}
        aria-label={`${cable.label} · ${target.label}`}
        aria-pressed={active}
        className={'psu-lead' + (caseLead ? ' case-lead' : '') + (active ? ' active' : '') + (snap ? ' snapped' : wrong || wrongWay ? ' wrong' : '')}
        style={{ color: cable.color }}
        onPointerDown={e => {
          if (e.button !== 0 || !e.isPrimary || drag.current) return
          e.preventDefault()
          e.currentTarget.setPointerCapture(e.pointerId)
          const rect = e.currentTarget.getBoundingClientRect()
          drag.current = {
            id, pointerId: e.pointerId, startX: e.clientX, startY: e.clientY,
            x: e.clientX, y: e.clientY, moved: false, header: null,
            offsetX: caseLead ? e.clientX - (rect.left + rect.width / 2) : 0,
            offsetY: caseLead ? e.clientY - (rect.top + rect.height / 2) : 0,
          }
          onSelect(id)
          setDragging(true)
        }}
        onPointerMove={update}
        onPointerUp={e => {
          const current = update(e)
          if (!current) return
          endDrag(current.moved)
          if (!current.moved) return
          if (current.header) onDrop(id, current.header, current.reversed)
          else onMiss(missing ? 'Önce ' + missing.name + ' parçasını tak.' : 'Uç serbest kaldı. ' + target.label + ' yuvasına sürükle.')
        }}
        onPointerCancel={e => { if (drag.current?.pointerId === e.pointerId) endDrag(true) }}
        onLostPointerCapture={e => { if (drag.current?.pointerId === e.pointerId) endDrag(true) }}
        onClick={e => { if (e.detail === 0) onSelect(active ? null : id) }}
      >
        <span>
          {cable.shortLabel}
          {active && (missing ? ' · Önce ' + missing.name : snap ? ' · Bırak' : wrong ? ' · Yanlış soket' : wrongWay ? ' · Ters yön (R)' : '')}
        </span>
      </button>
    )
  })
  return { overlay, hover, controls: { handles, ids, drag, dragging, selected } }
}

export function LooseCableLead({ id, controls }: { id: DragLeadId; controls: LeadControls }) {
  const { plug, sleeve, home, hanging, seat, goal, point, rotation } = useMemo(() => {
    const isCase = isCaseCable(id)
    const plug = isCase ? buildCaseConnector(id) : buildPsuPlug(id)
    const home = new T.Vector3(...DRAG_PLUGS[id].home)
    const hanging = new T.Quaternion().setFromEuler(new T.Euler(isCase ? -0.68 : -2.32, 0, id === 'atx_24' ? Math.PI / 2 : 0))
    const sleeve = makeLooseSleeve(id)
    plug.position.copy(home)
    plug.quaternion.copy(hanging)
    sleeve.bend(home, hanging)
    return { plug, sleeve, home, hanging, seat: plugSeat(id), goal: home.clone(), point: new T.Vector3(), rotation: hanging.clone() }
  }, [id])
  useEffect(() => () => {
    sleeve.geometry.dispose()
    disposeTrainingGroup(plug)
  }, [plug, sleeve])

  useFrame(({ camera, size, gl, invalidate }, dt) => {
    const handle = controls.handles.current[id]
    const drag = controls.drag.current
    const moving = drag?.id === id && drag.moved
    const snapped = moving && isSnapped(drag)
    rotation.copy(snapped ? seat.quaternion : hanging)
    if (drag?.id === id && drag.reversed) rotation.multiply(reversePlug)
    if (moving) {
      aimLead(drag, camera, gl.domElement.getBoundingClientRect(), goal, seat)
    } else {
      goal.copy(home)
    }
    if (!plug.position.equals(goal) || !plug.quaternion.equals(rotation)) {
      if (moving || plug.position.distanceToSquared(goal) < 0.00002) {
        plug.position.copy(goal)
        plug.quaternion.copy(rotation)
      } else {
        const alpha = 1 - Math.exp(-22 * Math.min(dt, 0.05))
        plug.position.lerp(goal, alpha)
        plug.quaternion.slerp(rotation, alpha)
        invalidate()
      }
      sleeve.bend(plug.position, plug.quaternion)
    }
    if (!handle) return
    point.copy(plug.position).project(camera)
    const visible = Math.abs(point.z) <= 1 && (moving ||
      (camera.position.z > 0.60 && Math.abs(point.x) <= 1 && Math.abs(point.y) <= 1))
    handle.style.visibility = visible ? 'visible' : 'hidden'
    if (!visible) return
    const x = (1 + point.x) * size.width / 2
    const y = (1 - point.y) * size.height / 2
    handle.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`
    handle.classList.toggle('label-above', y > size.height - 78 && !snapped)
  })

  return (
    <>
      <mesh geometry={sleeve.geometry} frustumCulled={false}>
        <meshStandardMaterial color={controls.selected === id ? '#577487' : '#292f39'} roughness={0.72} />
      </mesh>
      <primitive object={plug} />
    </>
  )
}
