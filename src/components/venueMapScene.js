import { createVenueMapRally } from './venueMapRally'
import { createVenueMapDog } from './venueMapDog'
import { createVenueMapConversation } from './venueMapConversation'
import { createVenueMapKtv } from './venueMapKtv'
import { createVenueMapTraffic } from './venueMapTraffic'
import { createVenueMapParking } from './venueMapParking'

// 場館使用獨立立體幾何，鏡頭靠近時可看見屋頂、立面、樹冠與球網。
export function createVenueMapScene(T, host, areas, onContextLost) {
  const scene = new T.Scene()
  const camera = new T.PerspectiveCamera(32, 1, 0.05, 120)
  const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2))
  renderer.setClearColor(0x000000, 0)
  renderer.domElement.setAttribute('aria-hidden', 'true')
  renderer.domElement.addEventListener('webglcontextlost', onContextLost)
  host.appendChild(renderer.domElement)
  scene.add(new T.HemisphereLight(0xfffbef, 0xb1bca8, 2.8))
  const sunlight = new T.DirectionalLight(0xfff3dd, .65)
  sunlight.position.set(-4, 10, 7)
  scene.add(sunlight)
  const materials = new Map()
  const geometries = new Set()
  const groups = new Map()
  const point = new T.Vector3()
  const raycaster = new T.Raycaster()
  const pointer = new T.Vector2()
  let viewport = { width: 1, height: 1 }

  function paint(color, feathered = false) {
    const key = `${color}-${feathered}`
    if (materials.has(key)) return materials.get(key)
    const material = new T.MeshLambertMaterial({ color, transparent: feathered, alphaTest: feathered ? .025 : 0 })
    material.onBeforeCompile = shader => {
      shader.vertexShader = 'varying vec3 paintPosition;\nvarying vec2 paintUv;\n' + shader.vertexShader
      shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\npaintPosition = (modelMatrix * vec4(position, 1.0)).xyz;\npaintUv = uv;')
      shader.fragmentShader = `varying vec3 paintPosition; varying vec2 paintUv;
        float pigmentHash(vec3 p) { return fract(sin(dot(p, vec3(127.1,311.7,74.7))) * 43758.5453); }
        float pigmentNoise(vec3 p) {
          vec3 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
          return mix(mix(mix(pigmentHash(i),pigmentHash(i+vec3(1,0,0)),f.x),mix(pigmentHash(i+vec3(0,1,0)),pigmentHash(i+vec3(1,1,0)),f.x),f.y),mix(mix(pigmentHash(i+vec3(0,0,1)),pigmentHash(i+vec3(1,0,1)),f.x),mix(pigmentHash(i+vec3(0,1,1)),pigmentHash(i+vec3(1,1,1)),f.x),f.y),f.z);
        }
      ` + shader.fragmentShader
      shader.fragmentShader = shader.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
        float wash = pigmentNoise(paintPosition*3.8)*0.65 + pigmentNoise(paintPosition*18.0)*0.25 + pigmentNoise(paintPosition*95.0)*0.1;
        diffuseColor.rgb *= mix(0.82,1.16,wash);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.78,0.79,0.68), smoothstep(0.52,0.76,wash)*0.18);
        ${feathered ? `vec2 edge = min(paintUv,1.0-paintUv);
        float bleed = pigmentNoise(paintPosition*16.0)*0.025;
        diffuseColor.a *= smoothstep(0.0,0.035,min(edge.x,edge.y)-bleed);` : ''}
      `)
    }
    material.customProgramCacheKey = () => `watercolor-${feathered}`
    materials.set(key, material)
    return material
  }
  function mesh(group, geometry, color, x, y, z) {
    geometries.add(geometry)
    const object = new T.Mesh(geometry, paint(color))
    object.position.set(x, y, z)
    group.add(object)
    return object
  }
  function box(group, x, y, z, w, h, d, color) {
    return mesh(group, new T.BoxGeometry(w, h, d), color, x, y, z)
  }
  function slab(group, bounds, color, y = 0) {
    const [l, t, r, b] = bounds
    // 地面以薄透的色塊收邊，避免堆疊模型底座的厚重感。
    const geometry = new T.PlaneGeometry((r-l)*10, (b-t)*10)
    geometries.add(geometry)
    const surface = new T.Mesh(geometry, paint(color, true))
    surface.rotation.x = -Math.PI/2
    surface.position.set(((l+r)/2-.5)*10, y+.04, ((t+b)/2-.5)*10)
    group.add(surface)
  }
  for (const area of areas) {
    const group = new T.Group()
    group.userData.areaId = area.id
    groups.set(area.id, group)
    scene.add(group)
  }
  const court = groups.get('court')
  slab(court, [.245,.105,.49,.375], '#7b9b8a')
  slab(court, [.278,.133,.458,.35], '#668e98', .055)
  const left = -2.22, right = -.42, top = -3.67, bottom = -1.5, middle = (top+bottom)/2
  for (const x of [left,right]) box(court,x,.11,middle,.025,.008,bottom-top,'#eee9d8')
  for (const z of [top,bottom,middle-.32,middle+.32]) box(court,(left+right)/2,.11,z,right-left,.008,.025,'#eee9d8')
  for (const z of [(top+middle-.32)/2,(bottom+middle+.32)/2]) box(court,(left+right)/2,.11,z,.025,.008,(bottom-top)/2-.32,'#eee9d8')
  for (const x of [left-.09,right+.09]) box(court,x,.29,middle,.04,.48,.04,'#50645f')
  for (let i=0;i<22;i++) box(court,left+i*(right-left)/21,.31,middle,.009,.32,.009,'#717e79')
  for (let i=0;i<5;i++) box(court,(left+right)/2,.16+i*.075,middle,right-left,.009,.009,'#c8ccc0')
  const rally = createVenueMapRally(T, court, mesh)
  const seats = groups.get('courtside')
  slab(seats,[.245,.375,.49,.465],'#d5cfb9')
  function bench(group,x,z) {
    box(group,x,.32,z,.65,.07,.35,'#9d9274')
    for(const dx of [-.23,.23]) box(group,x+dx,.17,z,.045,.29,.28,'#757c6d')
    for(const dz of [-.32,.32]) {
      box(group,x,.2,z+dz,.65,.055,.13,'#a79b7e')
      for(const dx of [-.23,.23]) box(group,x+dx,.1,z+dz,.04,.18,.1,'#757c6d')
    }
  }
  bench(seats,-1.97,-.8); bench(seats,-.87,-.8)
  const conversation = createVenueMapConversation(T, seats, mesh)
  slab(groups.get('lawn'),[.49,.105,.865,.585],'#9eaf8c')
  slab(groups.get('paving'),[.49,.585,.865,.895],'#c1bdac')
  const paving = groups.get('paving')
  const parking = createVenueMapParking(T, paving, mesh)
  for(let row=0;row<7;row++) for(let col=0;col<7;col++) {
    const x=.1+col*.51+(row%2)*.12
    if(x<3.5) slab(paving,[(x-.23)/10+.5,(.86+row*.43)/10+.5,(x+.23)/10+.5,(1.24+row*.43)/10+.5],(row+col)%3 ? '#c4c3b3':'#b9beaf',.012)
  }
  function house(group,x,z,w,d,wall,roof) {
    box(group,x,.5,z,w,.95,d,wall)
    const shape = new T.Shape()
    shape.moveTo(-w/2-.12,0); shape.lineTo(0,.58); shape.lineTo(w/2+.12,0); shape.closePath()
    const roofGeo = new T.ExtrudeGeometry(shape,{depth:d+.2,bevelEnabled:false})
    mesh(group,roofGeo,roof,x,.98,z-d/2-.1)
    const front = z+d/2+.015
    box(group,x,.34,front,.3,.65,.03,'#6f8075')
    for(const dx of [-w*.31,w*.31]) {
      box(group,x+dx,.58,front,.33,.34,.035,'#647f83')
      box(group,x+dx,.58,front+.022,.025,.35,.025,'#d4d3ba')
    }
    for(const dz of [-d*.25,d*.25]) {
      box(group,x+w/2+.015,.58,z+dz,.035,.34,.3,'#647f83')
      box(group,x+w/2+.04,.58,z+dz,.025,.35,.025,'#d4d3ba')
    }
    box(group,x,.09,front+.15,.55,.12,.35,'#b6b9a6')
    for(const dx of [-w/2+.04,w/2-.04]) box(group,x+dx,.5,front,.045,.94,.05,'#7e8d7a')
    box(group,x+w*.3,1.3,z-d*.2,.17,.65,.17,'#9b9c8a')
  }
  const ktv=groups.get('ktv'), privateArea=groups.get('private')
  slab(ktv,[.245,.465,.49,.68],'#bcc5ab')
  const ktvExterior = new T.Group()
  ktv.add(ktvExterior)
  house(ktvExterior,-1.325,.71,1.9,1.6,'#c0c4b0','#738d80')
  const karaoke = createVenueMapKtv(T, ktv, mesh)
  slab(privateArea,[.105,.68,.49,.895],'#a2b198')
  house(privateArea,-1.95,2.8,2.35,1.35,'#b5beb0','#657e7b')
  const road=groups.get('road')
  slab(road,[.04,.895,.96,.98],'#a2aaa1')
  for(let x=-4.25;x<4.5;x+=.65) box(road,x,.06,4.375,.32,.01,.035,'#e7e3cf')
  const traffic = createVenueMapTraffic(T, road, mesh)
  let seed=31
  function random() { seed=(seed*16807)%2147483647; return (seed-1)/2147483646 }
  function tree(group,x,z,scale=1) {
    mesh(group,new T.CylinderGeometry(.035,.065,1.1,6),'#9a8e75',x,.55*scale,z).scale.setScalar(scale)
    for(let layer=0;layer<4;layer++) {
      const geometry=new T.SphereGeometry(1,20,14)
      const positions=geometry.attributes.position
      for(let i=0;i<positions.count;i++) {
        const px=positions.getX(i), py=positions.getY(i), pz=positions.getZ(i)
        // 連續起伏讓樹冠呈現不規則筆觸輪廓，保留柔和法線。
        const ripple=1+Math.sin(px*13+py*9+pz*5)*.065+Math.cos(pz*17-py*7)*.045
        positions.setXYZ(i,px*ripple,py*ripple,pz*ripple)
      }
      geometry.computeVertexNormals()
      const canopy=mesh(group,geometry,['#819579','#8e9f7f','#9dab89','#a6b393'][layer],x+Math.sin(layer*2.4)*.14*scale,(.95+layer*.24)*scale,z+Math.cos(layer*2.4)*.1*scale)
      canopy.scale.set((.52-layer*.065)*scale,.42*scale,(.5-layer*.06)*scale)
    }
  }
  const lawn=groups.get('lawn')
  const dogChase = createVenueMapDog(T, lawn, mesh)
  const activities = new Map([['court', rally], ['lawn', dogChase], ['courtside', conversation], ['ktv', karaoke], ['road', traffic], ['paving', parking]])
  let activeActivity = null
  for(const [x,z,s] of [[.2,-3.6,.8],[1.3,-3.65,1],[2.8,-3.5,.95],[3.5,-2.3,.85],[3.45,-.9,.95],[3.45,.45,.8]]) tree(lawn,x,z,s)
  for(const [x,z] of [[-2.6,-3.7],[-2.65,-2.4]]) tree(court,x,z,.75)
  for(const [x,z] of [[-3.65,2.25],[-3.65,3.5],[-.3,3.65]]) tree(privateArea,x,z,.8)
  for(const [x,z] of [[3.4,1.5],[3.5,3.55]]) tree(paving,x,z,.85)
  // 小面積筆觸散布在草地表面，避免規則的塑膠質感。
  for(let i=0;i<140;i++) {
    const x=random()*3.4, z=-3.65+random()*4.3
    const fleck=mesh(lawn,new T.CircleGeometry(.025+random()*.035,5),i%3?'#adba96':'#c6c6a2',x,.047,z)
    fleck.rotation.x=-Math.PI/2
  }

  function resize(size) { viewport=size; renderer.setSize(size.width,size.height,false) }
  function render(pose) {
    const {width,height,mapSize,centerX}=viewport
    if(!mapSize) return
    camera.aspect=width/height
    camera.setViewOffset(width,height,width/2-centerX,0,width,height)
    const distance=10*height/mapSize/(2*Math.tan(T.MathUtils.degToRad(16)))/pose.zoom
    const target=new T.Vector3((pose.x-.5)*10,pose.lift,(pose.y-.5)*10)
    const horizontal=distance*Math.cos(pose.elevation)
    camera.position.set(target.x+horizontal*Math.sin(pose.azimuth),target.y+distance*Math.sin(pose.elevation),target.z+horizontal*Math.cos(pose.azimuth))
    camera.lookAt(target)
    camera.updateProjectionMatrix()
    renderer.render(scene,camera)
  }
  function project(area) {
    const height=area.id==='private'||(area.id==='ktv'&&ktvExterior.visible)?1.55:.12
    point.set((area.point[0]-.5)*10,height,(area.point[1]-.5)*10).project(camera)
    return { x:(point.x+1)*viewport.width/2,y:(1-point.y)*viewport.height/2 }
  }
  function pick(x,y) {
    pointer.set(x/viewport.width*2-1,1-y/viewport.height*2)
    raycaster.setFromCamera(pointer,camera)
    const hit=raycaster.intersectObjects(scene.children,true)[0]
    let object=hit?.object
    while(object && !object.userData.areaId) object=object.parent
    return object?.userData.areaId
  }
  function dispose() {
    renderer.domElement.removeEventListener('webglcontextlost',onContextLost)
    activities.forEach(activity => activity.dispose?.())
    geometries.forEach(geometry=>geometry.dispose())
    materials.forEach(material=>material.dispose())
    renderer.dispose(); renderer.domElement.remove()
  }
  function setActiveArea(id) {
    ktvExterior.visible = id !== 'ktv'
    activeActivity = activities.get(id)
    activities.forEach((activity, areaId) => activity.setVisible(areaId === id))
  }
  function updateActivity(time) { activeActivity?.update(time) }
  return {resize,render,project,pick,dispose,updateActivity,setActiveArea}
}
