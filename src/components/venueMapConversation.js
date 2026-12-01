// 坐姿配合現有野餐桌的椅面與桌面高度，聊天時只帶動上半身。
export function createVenueMapConversation(T, seats, mesh) {
  const group = new T.Group()
  group.visible = false
  seats.add(group)
  const up = new T.Vector3(0, 1, 0)
  const direction = new T.Vector3()
  const skin = '#c99c7e'

  function oval(parent, color, x, y, z, sx, sy, sz) {
    const object = mesh(parent, new T.SphereGeometry(1, 12, 10), color, x, y, z)
    object.scale.set(sx, sy, sz)
    return object
  }

  function limb(parent, color, radius) {
    const object = mesh(parent, new T.CylinderGeometry(radius, radius * .88, 1, 8), color, 0, 0, 0)
    return (a, b) => {
      direction.subVectors(b, a)
      object.position.copy(a).add(b).multiplyScalar(.5)
      object.scale.y = direction.length()
      object.quaternion.setFromUnitVectors(up, direction.normalize())
    }
  }

  function person(x, z, facing, shirt, longHair = false) {
    const root = new T.Group()
    root.position.set(x, 0, z)
    root.rotation.y = facing
    group.add(root)
    // 臀部落在椅面，雙膝向桌下彎曲，鞋底貼近地面。
    oval(root, '#56615b', 0, .267, 0, .102, .04, .075)
    for (const side of [-1, 1]) {
      const hip = new T.Vector3(side * .06, .265, .018)
      const knee = new T.Vector3(side * .075, .225, .155)
      const ankle = new T.Vector3(side * .075, .086, .18)
      limb(root, '#56615b', .035)(hip, knee)
      limb(root, '#56615b', .026)(knee, ankle)
      oval(root, '#e6dfce', ankle.x, .065, .207, .039, .025, .066)
    }

    const torso = new T.Group()
    torso.position.y = .30
    root.add(torso)
    oval(torso, shirt, 0, .095, 0, .113, .13, .073)
    mesh(torso, new T.CylinderGeometry(.028, .033, .05, 8), skin, 0, .23, 0)
    const head = new T.Group()
    head.position.set(0, .31, .012)
    torso.add(head)
    oval(head, skin, 0, 0, 0, .067, .081, .065)
    oval(head, '#414b42', 0, .046, -.012, .07, .045, .064)
    if (longHair) {
      oval(head, '#414b42', 0, -.006, -.053, .071, .077, .034)
      oval(head, '#414b42', 0, -.04, -.09, .035, .063, .037)
    }
    oval(head, skin, 0, -.006, .065, .014, .019, .016)
    for (const side of [-1, 1]) {
      oval(head, '#414b42', side * .025, .016, .059, .008, .007, .006)
      oval(head, skin, side * .066, 0, 0, .014, .022, .013)
    }

    const arms = [-1, 1].map(side => ({
      side,
      shoulder: new T.Vector3(side * .10, .16, 0),
      elbow: new T.Vector3(),
      wrist: new T.Vector3(),
      upper: limb(torso, shirt, .029),
      lower: limb(torso, skin, .022),
      hand: oval(torso, skin, 0, 0, 0, .026, .015, .036),
    }))

    return (time, phase) => {
      // 兩側輪流說話；手勢之間保留停頓，聆聽者輕輕點頭。
      const turn = (time * .55 + phase) % (Math.PI * 2)
      const speaking = Math.max(0, Math.sin(turn)) ** 2
      const gesture = speaking * (.55 + .45 * Math.sin(time * 2 + phase))
      torso.rotation.x = .025 + speaking * .025
      head.rotation.y = Math.sin(time * .65 + phase) * .09
      head.rotation.x = .035 + (1 - speaking) * Math.sin(time * 2.1 + phase) * .045
      for (const arm of arms) {
        const lift = arm.side === 1 ? gesture : 0
        arm.elbow.set(arm.side * (.14 + lift * .025), .075 + lift * .025, .09)
        arm.wrist.set(arm.side * (.105 + lift * .06), .10 + lift * .09, .21 - lift * .035)
        arm.upper(arm.shoulder, arm.elbow)
        arm.lower(arm.elbow, arm.wrist)
        arm.hand.position.copy(arm.wrist)
        arm.hand.rotation.z = arm.side * lift * .45
      }
    }
  }

  const people = [
    person(-1.97, -1.12, 0, '#6d8c80'),
    person(-1.97, -.48, Math.PI, '#c3af8c', true),
    person(-.87, -1.12, 0, '#adb99a', true),
    person(-.87, -.48, Math.PI, '#728995'),
  ]
  for (const x of [-1.97, -.87]) {
    for (const side of [-1, 1]) {
      mesh(group, new T.CylinderGeometry(.026, .021, .072, 12), '#eee9da', x + side * .21, .391, -.8 + side * .065)
      const drink = mesh(group, new T.CircleGeometry(.021, 12), '#887659', x + side * .21, .428, -.8 + side * .065)
      drink.rotation.x = -Math.PI / 2
    }
  }

  function update(time) {
    people.forEach((pose, index) => pose(time, (index % 2) * Math.PI + Math.floor(index / 2) * 1.3))
  }
  update(0)
  return { update, setVisible: visible => { group.visible = visible } }
}
