// 草地上的追球情境：狗狗與地圖共用水彩材質，資源由場景統一釋放。
export function createVenueMapDog(T, lawn, mesh) {
  const group = new T.Group()
  group.visible = false
  lawn.add(group)
  const dog = new T.Group()
  group.add(dog)
  const coat = '#414b47', white = '#eee9dc'

  function oval(parent, color, x, y, z, sx, sy, sz) {
    const object = mesh(parent, new T.SphereGeometry(1, 14, 10), color, x, y, z)
    object.scale.set(sx, sy, sz)
    return object
  }

  const body = new T.Group()
  dog.add(body)
  oval(body, coat, 0, .3, 0, .12, .14, .26)
  oval(body, white, 0, .3, .18, .115, .14, .12)
  const head = new T.Group()
  head.position.set(0, .41, .24)
  body.add(head)
  oval(head, coat, 0, 0, 0, .105, .115, .12)
  oval(head, white, 0, .018, .091, .029, .096, .035)
  oval(head, white, 0, -.045, .12, .065, .049, .095)
  oval(head, '#283530', 0, -.026, .204, .031, .024, .024)
  for (const side of [-1, 1]) {
    const ear = mesh(head, new T.ConeGeometry(.048, .13, 4), coat, side * .072, .12, -.025)
    ear.rotation.z = side * -.24
    oval(head, '#27372f', side * .07, .02, .084, .015, .018, .012)
  }
  const tongue = oval(head, '#b9877c', 0, -.078, .16, .018, .008, .036)
  tongue.rotation.x = .25

  const legs = []
  for (const front of [true, false]) {
    for (const side of [-1, 1]) {
      const leg = new T.Group()
      leg.position.set(side * .082, .28, front ? .16 : -.17)
      dog.add(leg)
      const upper = mesh(leg, new T.CylinderGeometry(.034, .025, .12, 8), coat, 0, -.05, 0)
      upper.rotation.x = front ? -.12 : .3
      const lower = new T.Group()
      lower.position.set(0, -.11, front ? .006 : -.018)
      leg.add(lower)
      mesh(lower, new T.CylinderGeometry(.023, .019, .12, 8), front ? white : coat, 0, -.055, 0)
      oval(lower, white, 0, -.111, .02, .032, .024, .055)
      legs.push({ leg, lower, side, front })
    }
  }
  const tail = new T.Group()
  tail.position.set(0, .34, -.23)
  body.add(tail)
  const tailBase = oval(tail, coat, 0, .025, -.11, .058, .055, .16)
  tailBase.rotation.x = .25
  oval(tail, white, 0, .064, -.25, .042, .043, .073)

  const ball = oval(group, '#c76d42', 0, 0, 0, .066, .066, .066)
  const seam = mesh(ball, new T.TorusGeometry(.99, .025, 6, 24), white, 0, 0, 0)
  seam.rotation.x = Math.PI / 2
  const dogShadow = mesh(group, new T.CircleGeometry(1, 20), '#8d9e7d', 0, .05, 0)
  dogShadow.rotation.x = -Math.PI / 2
  dogShadow.scale.set(.16, .34, 1)
  const ballShadow = mesh(group, new T.CircleGeometry(.047, 16), '#8d9e7d', 0, .051, 0)
  ballShadow.rotation.x = -Math.PI / 2

  function update(time) {
    // 路線留在中央草地內，避開周圍的樹木、球場與石板區。
    const angle = time * .64
    const stride = time * 10
    const ballAngle = angle + .8
    dog.position.set(1.65 + Math.cos(angle) * .92, .005 + Math.sin(stride) ** 2 * .024, -1.4 + Math.sin(angle) * 1.15)
    dog.rotation.y = Math.atan2(-.92 * Math.sin(angle), 1.15 * Math.cos(angle))
    body.rotation.x = Math.sin(stride) * .035
    head.rotation.x = -.06 + Math.sin(stride) * .025
    head.rotation.y = -.18
    tail.rotation.y = Math.sin(time * 7) * .25
    for (const { leg, lower, side, front } of legs) {
      const phase = stride + (side === 1 ? Math.PI : 0) + (front ? 0 : Math.PI)
      leg.rotation.x = Math.sin(phase) * .55
      lower.rotation.x = Math.max(0, Math.cos(phase)) * .55
    }
    ball.position.set(1.65 + Math.cos(ballAngle) * .92, .116 + Math.sin(time * 4) ** 2 * .09, -1.4 + Math.sin(ballAngle) * 1.15)
    ball.rotation.set(time * 3, 0, time * 2)
    dogShadow.position.set(dog.position.x, .05, dog.position.z)
    dogShadow.rotation.z = -dog.rotation.y
    ballShadow.position.set(ball.position.x, .051, ball.position.z)
  }

  update(0)
  return { update, setVisible: visible => { group.visible = visible } }
}
