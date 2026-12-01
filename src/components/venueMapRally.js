// 與導覽共用水彩材質及資源清理；以同一時間軸同步球路、移位與揮拍。
export function createVenueMapRally(T, court, mesh) {
  const group = new T.Group()
  group.visible = false
  court.add(group)
  const centerX = -1.32
  const centerZ = -2.585
  const flightDuration = 1.65
  const up = new T.Vector3(0, 1, 0)
  const direction = new T.Vector3()
  const nearContact = new T.Vector3()
  const farContact = new T.Vector3()

  function sphere(parent, color, x, y, z, sx, sy, sz) {
    const object = mesh(parent, new T.SphereGeometry(1, 12, 8), color, x, y, z)
    object.scale.set(sx, sy, sz)
    return object
  }

  function limb(parent, color, radius) {
    const object = mesh(parent, new T.CylinderGeometry(radius, radius * .85, 1, 8), color, 0, 0, 0)
    return (a, b) => {
      direction.subVectors(b, a)
      object.position.copy(a).add(b).multiplyScalar(.5)
      object.scale.y = direction.length()
      object.quaternion.setFromUnitVectors(up, direction.normalize())
    }
  }

  function player(z, facing, shirt) {
    const root = new T.Group()
    root.position.set(centerX, .115, z)
    root.rotation.y = facing
    group.add(root)
    const body = new T.Group()
    root.add(body)
    sphere(body, shirt, 0, .41, 0, .12, .145, .075)
    sphere(body, '#3d514d', 0, .285, 0, .105, .065, .07)
    sphere(body, '#c89672', 0, .61, .012, .07, .085, .067)
    sphere(body, '#39453e', 0, .655, -.005, .073, .045, .068)
    const cap = sphere(body, shirt, 0, .672, .012, .079, .026, .075)
    cap.rotation.x = -.1
    sphere(body, shirt, 0, .66, .07, .075, .009, .055)

    const legs = [-1, 1].map(side => ({
      side,
      thigh: limb(root, '#3d514d', .037),
      shin: limb(root, '#c89672', .025),
      shoe: sphere(root, '#efe8d7', side * .08, .025, .035, .044, .027, .085),
    }))
    const upperArm = limb(body, shirt, .032)
    const forearm = limb(body, '#c89672', .024)
    const leftArm = limb(body, '#c89672', .024)
    // 以握把為旋轉中心，手掌、手指及球拍共用同一組變換，揮拍時不會脫手。
    const grip = new T.Group()
    body.add(grip)
    mesh(grip, new T.CylinderGeometry(.012, .013, .08, 10), '#46544f', 0, 0, 0)
    mesh(grip, new T.CylinderGeometry(.016, .016, .009, 10), '#344f4a', 0, -.042, 0)
    sphere(grip, '#344f4a', 0, .095, 0, .065, .083, .014)
    sphere(grip, '#d4c29c', 0, .095, .015, .054, .071, .003)
    sphere(grip, '#c89672', -.007, 0, -.015, .024, .032, .017)
    // 四指環抱握把，拇指斜壓在另一側，保留簡潔的水彩人物輪廓。
    for (const y of [-.023, -.008, .007, .022]) {
      const finger = mesh(grip, new T.TorusGeometry(.017, .0065, 6, 12, Math.PI * 1.65), '#c89672', 0, y, 0)
      finger.rotation.set(Math.PI / 2, 0, -.25)
    }
    const thumb = sphere(grip, '#d2a17e', .019, .009, .014, .009, .026, .011)
    thumb.rotation.z = -.6
    const shoulder = new T.Vector3(.105, .47, 0)
    const elbow = new T.Vector3()
    const wrist = new T.Vector3()
    const hip = new T.Vector3(), knee = new T.Vector3(), ankle = new T.Vector3()
    const leftShoulder = new T.Vector3(-.105, .47, 0)
    const leftHand = new T.Vector3(-.15, .34, .09)

    function pose(time, lateral, stroke) {
      root.position.x = centerX + lateral
      body.position.y = Math.sin(time * Math.PI * 2 / flightDuration) ** 2 * .012
      // 球拍在回擊瞬間回到固定接觸點，前後延伸形成準備及隨揮。
      elbow.set(.16, .37, .045 + stroke * .025)
      wrist.set(.19, .32 + stroke * .055, .15 + stroke * .12)
      upperArm(shoulder, elbow)
      forearm(elbow, wrist)
      grip.position.set(wrist.x, wrist.y, wrist.z + .015)
      grip.rotation.x = stroke * -.3
      leftArm(leftShoulder, leftHand)
      for (const leg of legs) {
        const step = Math.sin(time * Math.PI * 2 / flightDuration) * .025 * leg.side
        hip.set(leg.side * .065, .29, 0)
        knee.set(leg.side * .085, .15, .045 + step)
        ankle.set(leg.side * .105, .04, step)
        leg.thigh(hip, knee)
        leg.shin(knee, ankle)
        leg.shoe.position.set(ankle.x, .025, step + .035)
      }
    }

    return { root, pose }
  }

  const far = player(centerZ - .84, 0, '#b6bea1')
  const near = player(centerZ + .84, Math.PI, '#567f74')
  const ball = sphere(group, '#e3bc43', 0, 0, 0, .033, .033, .033)
  // 深色圓點讓小球可辨識為有孔的匹克球。
  for (const [x, y, z] of [[0, 0, 1], [0, 1, 0], [1, 0, 0], [-1, 0, 0], [0, 0, -1]]) {
    sphere(ball, '#8c7838', x * .97, y * .97, z * .97, .13, .13, .13)
  }
  const shadow = mesh(group, new T.CircleGeometry(.04, 16), '#748b7e', 0, .116, 0)
  shadow.rotation.x = -Math.PI / 2

  function update(time) {
    const beat = time / flightDuration
    const progress = beat % 1
    const farToNear = Math.floor(beat) % 2 === 0
    // 緩慢的橫向移動保持在界內，接球點與人物使用相同座標。
    const lateral = Math.sin(beat * Math.PI / 2) * .22
    const stroke = offset => {
      const phase = ((beat + offset + .15) % 2) - .15
      if (phase < -.12 || phase > .3) return 0
      return Math.sin(phase / (phase < 0 ? .12 : .3) * Math.PI) * .8
    }
    far.pose(time, lateral, stroke(0))
    near.pose(time, -lateral, stroke(1))
    farContact.set(centerX + lateral + .19, .53, centerZ - .675)
    nearContact.set(centerX - lateral - .19, .53, centerZ + .675)
    const from = farToNear ? farContact : nearContact
    const to = farToNear ? nearContact : farContact
    ball.position.lerpVectors(from, to, progress)
    // 每次過網後在接球者前方彈地，再升到球拍高度。
    const bounceAt = .76, floor = .148
    if (progress < bounceAt) {
      const t = progress / bounceAt
      ball.position.y = T.MathUtils.lerp(from.y, floor, t) + 4 * .44 * t * (1 - t)
    } else {
      const t = (progress - bounceAt) / (1 - bounceAt)
      ball.position.y = T.MathUtils.lerp(floor, to.y, t) + 4 * .08 * t * (1 - t)
    }
    ball.rotation.set(time * 2, time * 3, 0)
    shadow.position.set(ball.position.x, .116, ball.position.z)
    shadow.scale.setScalar(1 + (ball.position.y - floor) * .4)
  }

  update(0)
  return { update, setVisible: visible => { group.visible = visible } }
}
