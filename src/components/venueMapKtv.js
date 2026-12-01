// 依現場照片的家具與配色製作剖面示意；不改動原本的建築外觀。
export function createVenueMapKtv(T, ktv, mesh) {
  const group = new T.Group()
  group.position.set(-1.325, 0, .71)
  group.visible = false
  ktv.add(group)
  const up = new T.Vector3(0, 1, 0), direction = new T.Vector3()
  const animatedMaterials = new Set()
  function ownMaterial(object) {
    object.material = object.material.clone()
    animatedMaterials.add(object.material)
    return object.material
  }
  function box(parent, x, y, z, w, h, d, color) {
    return mesh(parent, new T.BoxGeometry(w, h, d), color, x, y, z)
  }
  function oval(parent, color, x, y, z, sx, sy, sz) {
    const object = mesh(parent, new T.SphereGeometry(1, 14, 10), color, x, y, z)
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

  box(group, 0, .065, 0, 1.9, .06, 1.6, '#d7ccba')
  for (let i = 0; i < 12; i++) {
    box(group, -.87 + i * .158, .099, 0, .004, .002, 1.53, '#c3b7a5')
  }
  box(group, 0, .57, -.78, 1.9, .95, .055, '#e4dbca')
  box(group, -.925, .57, 0, .055, .95, 1.6, '#e4dbca')
  // 朝鏡頭的兩面牆保留矮牆，讓室內配置與人物不被遮住。
  box(group, .925, .145, 0, .055, .1, 1.6, '#e4dbca')
  box(group, 0, .145, .78, 1.9, .1, .055, '#e4dbca')
  for (const z of [-.4, .3]) {
    box(group, -.89, .61, z, .015, .68, .39, '#b2c5c0')
    for (let i = 0; i < 7; i++) {
      box(group, -.865 + (i % 2) * .008, .61, z - .18 + i * .06, .018, .7, .037, i % 2 ? '#e9dfca' : '#d5cbb6')
    }
  }

  // 棕色沙發、米色抱枕及芥末黃單椅。
  box(group, -.16, .21, .53, 1.18, .15, .36, '#ab7f67')
  box(group, -.16, .38, .685, 1.18, .29, .10, '#ac8068')
  for (const x of [-.72, .40]) box(group, x, .30, .53, .10, .27, .38, '#a77b63')
  for (const x of [-.50, -.16, .18]) {
    box(group, x, .30, .50, .30, .065, .27, '#bb9076')
  }
  const cushion = box(group, -.55, .405, .61, .20, .18, .06, '#e6dcc6')
  cushion.rotation.z = .14
  const armchair = new T.Group()
  armchair.position.set(-.66, 0, .10)
  armchair.rotation.y = Math.PI / 2
  group.add(armchair)
  box(armchair, 0, .23, 0, .32, .22, .32, '#bf9544')
  box(armchair, 0, .39, -.14, .34, .30, .09, '#c99d46')
  for (const x of [-.15, .15]) box(armchair, x, .32, 0, .055, .15, .33, '#b78a3c')
  // 單椅原位置是靠近影音牆的出口，保留通往門口的動線。
  box(group, -.65, .47, -.742, .30, .75, .035, '#676d60')
  box(group, -.65, .46, -.718, .26, .71, .015, '#434e45')
  for (let i = 0; i < 6; i++) box(group, -.65, .51 + i * .036, -.707, .19, .008, .008, '#566053')
  box(group, -.55, .43, -.69, .014, .065, .024, '#c1bda9')

  mesh(group, new T.CylinderGeometry(.28, .28, .035, 32), '#aa8864', -.10, .285, .04)
  for (const x of [-.28, .08]) box(group, x, .19, .04, .025, .18, .025, '#b0ada0')
  box(group, -.19, .31, .07, .15, .018, .11, '#e3dbc7')
  oval(group, '#e8dfcc', -.20, .345, .07, .035, .035, .035)
  mesh(group, new T.CylinderGeometry(.044, .032, .07, 10), '#ab956b', -.02, .34, -.02)
  for (let i = 0; i < 6; i++) {
    const leaf = oval(group, '#668261', -.02 + Math.cos(i) * .04, .41 + (i % 2) * .035, -.02 + Math.sin(i) * .035, .019, .065, .012)
    leaf.rotation.z = Math.sin(i) * .65
  }

  // 電視以柔和亮度變化與頻譜呈現播放狀態，避免整片畫面明暗跳切。
  box(group, .10, .68, -.738, .67, .39, .035, '#35423d')
  const screen = box(group, .10, .68, -.716, .61, .33, .012, '#718c86')
  const screenMaterial = ownMaterial(screen)
  screenMaterial.emissive.set('#719c94')
  const equalizer = []
  for (let i = 0; i < 4; i++) {
    equalizer.push(box(group, -.08 + i * .105, .65, -.706, .052, .12, .006, '#b9c7aa'))
  }
  box(group, .10, .56, -.702, .42, .009, .008, '#ece4ce')
  box(group, .10, .28, -.65, .48, .035, .22, '#c9c5b7')
  box(group, .10, .34, -.65, .29, .08, .18, '#8b9188')
  const speakerCones = []
  for (const x of [-.34, .55]) {
    box(group, x, .34, -.65, .16, .48, .18, '#765c47')
    box(group, x, .34, -.55, .135, .44, .015, '#36403a')
    for (const y of [.25, .43]) {
      const cone = mesh(group, new T.CircleGeometry(.042, 16), '#536058', x, y, -.539)
      cone.rotation.z = Math.PI / 4
      speakerCones.push(cone)
      const center = oval(group, '#66736a', x, y, -.532, .022, .022, .008)
      speakerCones.push(center)
    }
  }

  // 音符由簡單幾何組成；各自持有透明材質，不改動其他場館共用的顏色。
  const notes = []
  for (let i = 0; i < 4; i++) {
    const note = new T.Group()
    group.add(note)
    const color = i % 2 ? '#809779' : '#547c6c'
    const head = oval(note, color, -.05, 0, 0, .038, .025, .009)
    head.rotation.z = .28
    const material = ownMaterial(head)
    material.transparent = true
    material.depthWrite = false
    box(note, -.022, .085, 0, .013, .17, .012, color)
    if (i % 2 === 0) {
      const secondHead = oval(note, color, .06, .025, 0, .038, .025, .009)
      secondHead.rotation.z = .28
      box(note, .088, .11, 0, .013, .17, .012, color)
      const beam = box(note, .033, .181, 0, .125, .023, .014, color)
      beam.rotation.z = .22
    } else {
      const flag = box(note, .01, .145, 0, .065, .021, .014, color)
      flag.rotation.z = -.5
    }
    note.traverse(object => { if (object.isMesh) object.material = material })
    note.rotation.y = 1.25
    notes.push({ note, material, x: i % 2 ? .55 : -.30, z: i < 2 ? -.48 : -.02 })
  }

  function person(x, z, shirt, seated = false) {
    const root = new T.Group()
    root.position.set(x, .10, z)
    root.rotation.y = seated ? Math.PI : .48
    root.scale.setScalar(.78)
    group.add(root)
    const hipY = seated ? .31 : .29
    oval(root, '#535e59', 0, hipY, 0, .10, .05, .07)
    for (const side of [-1, 1]) {
      const hip = new T.Vector3(side * .065, hipY, 0)
      const knee = new T.Vector3(side * .075, seated ? .27 : .16, seated ? .16 : .015)
      const ankle = new T.Vector3(side * .08, .035, seated ? .18 : .025)
      limb(root, '#535e59', .033)(hip, knee)
      limb(root, '#535e59', .025)(knee, ankle)
      oval(root, '#e8e1cd', ankle.x, .025, ankle.z + .025, .04, .025, .065)
    }
    const torso = new T.Group()
    torso.position.y = hipY + .035
    root.add(torso)
    oval(torso, shirt, 0, .095, 0, .11, .13, .07)
    const head = new T.Group()
    head.position.set(0, .285, .01)
    torso.add(head)
    oval(head, '#c99c7e', 0, 0, 0, .067, .08, .065)
    oval(head, '#414c43', 0, .045, -.01, .07, .047, .065)
    oval(head, '#c99c7e', 0, -.003, .066, .014, .019, .014)
    const shoulder = new T.Vector3(.10, .17, 0)
    const elbow = new T.Vector3(), wrist = new T.Vector3()
    const upper = limb(torso, shirt, .029)
    const lower = limb(torso, '#c99c7e', .022)
    const hand = oval(torso, '#c99c7e', 0, 0, 0, .026, .03, .025)
    const freeShoulder = new T.Vector3(-.10, .17, 0)
    const freeElbow = new T.Vector3(), freeWrist = new T.Vector3()
    const freeUpper = limb(torso, shirt, .029)
    const freeLower = limb(torso, '#c99c7e', .022)
    const freeHand = oval(torso, '#c99c7e', 0, 0, 0, .025, .025, .027)
    const microphone = new T.Group()
    if (!seated) {
      torso.add(microphone)
      mesh(microphone, new T.CylinderGeometry(.013, .016, .105, 8), '#3c4943', 0, .015, 0)
      oval(microphone, '#879187', 0, .078, 0, .027, .032, .027)
      microphone.rotation.x = -.35
    }
    return time => {
      const sway = Math.sin(time * 1.7)
      torso.rotation.z = sway * (seated ? .018 : .035)
      head.rotation.x = Math.sin(time * 2) * .035
      elbow.set(.15, .10, .075)
      wrist.set(.035, seated ? .05 : .22, seated ? .16 : .13)
      upper(shoulder, elbow)
      lower(elbow, wrist)
      hand.position.copy(wrist)
      microphone.position.copy(wrist)
      freeElbow.set(-.15, .07, .07)
      freeWrist.set(-.12 - sway * .015, .035 + (seated ? 0 : (sway + 1) * .02), .16)
      freeUpper(freeShoulder, freeElbow)
      freeLower(freeElbow, freeWrist)
      freeHand.position.copy(freeWrist)
    }
  }
  const singer = person(.41, -.04, '#6e8e7d')
  const listener = person(-.18, .49, '#b8a27b', true)
  function update(time) {
    singer(time)
    listener(time + 1.2)
    screenMaterial.emissiveIntensity = .12 + Math.sin(time * 2.2) * .07
    equalizer.forEach((bar, index) => {
      bar.scale.y = .35 + (Math.sin(time * 3.2 + index * 1.4) + 1) * .38
      bar.position.y = .595 + .06 * bar.scale.y
    })
    speakerCones.forEach((cone, index) => {
      const pulse = Math.sin(time * 9 + Math.floor(index / 4) * .3)
      const base = cone.geometry.type === 'CircleGeometry' ? -.539 : -.532
      cone.position.z = base + pulse * .005
    })
    notes.forEach(({ note, material, x, z }, index) => {
      const progress = (time / 4 + index / notes.length) % 1
      note.position.set(x + Math.sin(progress * Math.PI * 2 + index) * .055, .52 + progress * .66, z)
      note.rotation.z = Math.sin(time * 1.2 + index) * .12
      material.opacity = Math.sin(progress * Math.PI) * .68
    })
  }
  update(0)
  return {
    update,
    setVisible: visible => { group.visible = visible },
    dispose: () => animatedMaterials.forEach(material => material.dispose()),
  }
}
