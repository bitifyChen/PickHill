import { createVenueMapCar } from './venueMapCar'

// 車位與駛入動線僅作導覽示意，與前方道路使用相同的車輛比例。
export function createVenueMapParking(T, paving, mesh) {
  const group = new T.Group()
  group.visible = false
  paving.add(group)
  function line(x, z, width, depth) {
    mesh(group, new T.BoxGeometry(width, .006, depth), '#e6e2cc', x, .064, z)
  }
  for (const x of [.5, 1.55, 2.6]) {
    line(x - .40, 1.72, .019, 1.16)
    line(x + .40, 1.72, .019, 1.16)
    line(x, 1.14, .82, .019)
    mesh(group, new T.BoxGeometry(.33, .045, .055), '#8e9488', x, .08, 1.21)
  }
  const left = createVenueMapCar(T, group, mesh, '#d5d3bf')
  const right = createVenueMapCar(T, group, mesh, '#67847e')
  for (const [car, x] of [[left, .5], [right, 2.6]]) {
    car.root.position.set(x, .014, 1.65)
    car.root.rotation.y = Math.PI / 2
  }
  const arriving = createVenueMapCar(T, group, mesh, '#b29379')
  const roadLength = 3.95
  const turnLength = Math.PI / 2
  const parkingLength = 1.925
  const routeLength = roadLength + turnLength + parkingLength

  function update(time) {
    const phase = time % 15
    // 緩起步、停妥後停留三秒；淡出後重播，不讓車子瞬間跳回道路。
    const progress = Math.min(phase / 10, 1)
    const travel = routeLength * (progress * progress * (3 - 2 * progress))
    const position = arriving.root.position
    let heading = 0, steering = 0
    if (travel < roadLength) {
      position.set(-3.4 + travel, 0, 4.575)
    } else if (travel < roadLength + turnLength) {
      const angle = travel - roadLength
      position.set(.55 + Math.sin(angle), .014 * (angle / turnLength), 3.575 + Math.cos(angle))
      heading = angle
      steering = Math.sin(angle / turnLength * Math.PI) * .4
    } else {
      position.set(1.55, .014, 3.575 - (travel - roadLength - turnLength))
      heading = Math.PI / 2
    }
    arriving.root.rotation.y = heading
    arriving.setWheelTravel(travel, steering)
    const fadeIn = Math.min(phase / .7, 1)
    const fadeOut = T.MathUtils.clamp(14 - phase, 0, 1)
    arriving.setOpacity(Math.min(fadeIn, fadeOut))
  }
  update(0)
  return {
    update,
    setVisible: visible => { group.visible = visible },
    dispose: () => [left, right, arriving].forEach(car => car.dispose()),
  }
}
