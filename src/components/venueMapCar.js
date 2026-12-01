// 道路與停車情境共用同一款水彩汽車，材質與車輪可獨立控制。
export function createVenueMapCar(T, parent, mesh, color) {
  const materials = new Set()
  function box(group, x, y, z, w, h, d, shade) {
    return mesh(group, new T.BoxGeometry(w, h, d), shade, x, y, z)
  }
  const root = new T.Group()
  parent.add(root)
  box(root, 0, .16, 0, .72, .12, .28, color)
  box(root, 0, .105, 0, .61, .045, .25, '#56625d')
  const cabin = new T.Shape()
  cabin.moveTo(-.25, .21)
  cabin.lineTo(-.15, .355)
  cabin.lineTo(.08, .355)
  cabin.lineTo(.20, .21)
  cabin.closePath()
  mesh(root, new T.ExtrudeGeometry(cabin, { depth: .25, bevelEnabled: false }), color, 0, 0, -.125)
  // 玻璃依車頂斜面配置，側窗保留車柱與門把。
  const windshield = box(root, .138, .282, 0, .008, .162, .224, '#839c9c')
  windshield.rotation.z = .69
  const rearGlass = box(root, -.20, .282, 0, .008, .15, .224, '#839c9c')
  rearGlass.rotation.z = -.60
  const sideWindow = new T.Shape()
  sideWindow.moveTo(-.215, .23)
  sideWindow.lineTo(-.14, .337)
  sideWindow.lineTo(.07, .337)
  sideWindow.lineTo(.158, .23)
  sideWindow.closePath()
  for (const side of [-1, 1]) {
    const window = mesh(root, new T.ShapeGeometry(sideWindow), '#839c9c', 0, 0, side * .127)
    if (side === -1) {
      // 背面使用獨立翻面幾何，避免共用材質被改成雙面。
      window.geometry.scale(1, 1, -1)
      const index = window.geometry.index
      for (let i = 0; i < index.count; i += 3) {
        const a = index.getX(i)
        index.setX(i, index.getX(i + 2))
        index.setX(i + 2, a)
      }
      window.geometry.computeVertexNormals()
    }
    box(root, -.055, .28, side * .132, .015, .12, .008, color)
    box(root, -.10, .19, side * .145, .045, .009, .009, '#c1c6bb')
    box(root, .14, .235, side * .161, .05, .027, .032, color)
    box(root, .364, .174, side * .085, .008, .037, .065, '#eee9cf')
    box(root, -.364, .174, side * .085, .008, .03, .055, '#aa6e5d')
  }
  box(root, .366, .135, 0, .009, .025, .10, '#53615b')
  const wheels = []
  for (const x of [-.235, .235]) {
    for (const side of [-1, 1]) {
      const pivot = new T.Group()
      pivot.position.set(x, .111, side * .145)
      root.add(pivot)
      const tire = mesh(pivot, new T.CylinderGeometry(.071, .071, .036, 16), '#39443e', 0, 0, 0)
      tire.rotation.x = Math.PI / 2
      const hub = mesh(pivot, new T.CylinderGeometry(.037, .037, .038, 12), '#b2baaf', 0, 0, 0)
      hub.rotation.x = Math.PI / 2
      box(pivot, 0, 0, side * .021, .056, .009, .005, '#727e75')
      wheels.push(pivot)
    }
  }
  const localMaterials = new Map()
  root.traverse(object => {
    if (!object.isMesh) return
    const original = object.material
    if (!localMaterials.has(original)) {
      const material = original.clone()
      material.onBeforeCompile = original.onBeforeCompile
      material.customProgramCacheKey = original.customProgramCacheKey
      material.transparent = true
      localMaterials.set(original, material)
      materials.add(material)
    }
    object.material = localMaterials.get(original)
  })
  function setOpacity(opacity) {
    root.visible = opacity > 0
    localMaterials.forEach(material => {
      material.opacity = opacity
      material.depthWrite = opacity > .98
    })
  }
  function setWheelTravel(distance, steering = 0) {
    wheels.forEach(wheel => {
      wheel.rotation.y = wheel.position.x > 0 ? steering : 0
      wheel.rotation.z = -distance / .071
    })
  }
  return { root, setOpacity, setWheelTravel, dispose: () => materials.forEach(material => material.dispose()) }
}
