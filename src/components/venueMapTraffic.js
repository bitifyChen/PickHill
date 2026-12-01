import { createVenueMapCar } from './venueMapCar'

// 雙向車流維持在各自車道，車輪轉速依移動距離計算。
export function createVenueMapTraffic(T, road, mesh) {
  const group = new T.Group()
  group.visible = false
  road.add(group)
  const cars = [
    { color: '#d5d3bf', lane: 4.575, facing: 1, speed: .82, offset: 2.4 },
    { color: '#67847e', lane: 4.175, facing: -1, speed: .72, offset: 3.3 },
  ].map(config => {
    const car = createVenueMapCar(T, group, mesh, config.color)
    car.root.position.z = config.lane
    car.root.rotation.y = config.facing === 1 ? 0 : Math.PI
    return { ...config, car }
  })
  function update(time) {
    cars.forEach(({ car, speed, offset, facing }) => {
      const x = (((time * speed + offset) % 9.2) - 4.6) * facing
      car.root.position.x = x
      car.setOpacity(T.MathUtils.clamp((4.2 - Math.abs(x)) / .45, 0, 1))
      car.setWheelTravel(time * speed)
    })
  }
  update(0)
  return {
    update,
    setVisible: visible => { group.visible = visible },
    dispose: () => cars.forEach(({ car }) => car.dispose()),
  }
}
