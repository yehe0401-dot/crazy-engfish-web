// Fixed baked terrain asset runtime. No world generation, seed, or old terrain-field import.
// Pass the project's THREE namespace to createTerrainPrefab. All units are meters.
export function decodeTerrainAsset(asset) {
  const abc = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const bytes = new Uint8Array(asset.grid * asset.grid * 2);
  let acc = 0, bits = 0, cursor = 0;
  for (const c of asset.heightCm) {
    if (c === "=") break;
    const v = abc.indexOf(c);
    if (v < 0) throw new Error("INVALID_TERRAIN_ENCODING");
    acc = (acc << 6) | v; bits += 6;
    if (bits >= 8) {
      bits -= 8;
      if (cursor >= bytes.length) throw new Error("TERRAIN_LENGTH");
      bytes[cursor++] = (acc >> bits) & 255;
    }
  }
  if (cursor !== bytes.length) throw new Error("TERRAIN_LENGTH");
  const view = new DataView(bytes.buffer);
  const heights = new Float32Array(asset.grid * asset.grid);
  for (let i=0;i<heights.length;i++) heights[i] = view.getInt16(i*2,true)/100;
  return heights;
}
export function localGroundHeight(asset, heights, x, z) {
  const extent=asset.extent*asset.span,n=asset.grid;
  const u=(x+extent)/(2*extent)*(n-1),v=(z+extent)/(2*extent)*(n-1);
  if(u<0||v<0||u>n-1||v>n-1)return null;
  const i=Math.min(n-2,Math.floor(u)),j=Math.min(n-2,Math.floor(v));
  const a=u-i,b=v-j,k=j*n+i;
  const h00=heights[k],h10=heights[k+1],h01=heights[k+n],h11=heights[k+n+1];
  // Identical diagonal to the index buffer below; not approximate noise/collision.
  return a+b<=1 ? h00+(h10-h00)*a+(h01-h00)*b : h11+(h01-h11)*(1-a)+(h10-h11)*(1-b);
}
export function createTerrainPrefab(THREE, asset) {
  const heights=decodeTerrainAsset(asset),n=asset.grid,e=asset.extent*asset.span,step=2*e/(n-1);
  const group=new THREE.Group();
  group.name=asset.id;
  const pos=new Float32Array(n*n*3),colors=new Float32Array(n*n*3),indices=[];
  const sand=new THREE.Color(0xe9d3a1),grass=new THREE.Color(asset.style==="abyss"?0x617987:0x72ad57),rock=new THREE.Color(asset.style==="volcano"?0x635b59:0x8d9183),deep=new THREE.Color(0x167b9c),shoal=new THREE.Color(0x62d3c6),col=new THREE.Color();
  for(let j=0;j<n;j++)for(let i=0;i<n;i++){
    const k=j*n+i,h=heights[k],x=-e+i*step,z=-e+j*step;
    pos.set([x,h,z],k*3);
    const slope=Math.hypot((heights[j*n+Math.min(n-1,i+1)]-heights[j*n+Math.max(0,i-1)])/(2*step),(heights[Math.min(n-1,j+1)*n+i]-heights[Math.max(0,j-1)*n+i])/(2*step));
    if(h<=0)col.copy(deep).lerp(shoal,Math.max(0,1+h/18));
    else if(h<2.4)col.copy(sand);
    else {col.copy(sand).lerp(grass,Math.min(1,(h-2.4)/2.6));col.lerp(rock,Math.min(.94,Math.max(0,(slope-.35)*1.35)+(asset.style==="volcano"?.33:0)));}
    col.multiplyScalar(.98+.035*Math.sin(i*1.73+j*.88));
    colors.set([col.r,col.g,col.b],k*3);
    if(i<n-1&&j<n-1)indices.push(k,k+n,k+1,k+1,k+n,k+n+1);
  }
  const geom=new THREE.BufferGeometry();geom.setAttribute("position",new THREE.BufferAttribute(pos,3));geom.setAttribute("color",new THREE.BufferAttribute(colors,3));geom.setIndex(indices);geom.computeVertexNormals();geom.computeBoundingSphere();
  const terrain=new THREE.Mesh(geom,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1,flatShading:false}));terrain.name="terrain_surface";group.add(terrain);
  if(asset.trees.length){
    const trunkGeo=new THREE.CylinderGeometry(.38,.58,3,5),crownGeo=new THREE.IcosahedronGeometry(2.2,1);
    const trunks=new THREE.InstancedMesh(trunkGeo,new THREE.MeshStandardMaterial({color:0x856443}),asset.trees.length);
    const crowns=new THREE.InstancedMesh(crownGeo,new THREE.MeshStandardMaterial({color:0x398049,flatShading:true}),asset.trees.length);
    const dummy=new THREE.Object3D();
    asset.trees.forEach(([i,j],k)=>{const x=-e+i*step,z=-e+j*step,y=heights[j*n+i],s=1+((i+j)%5)*.23;dummy.scale.set(s,s,s);dummy.position.set(x,y+1.5*s,z);dummy.rotation.set(0,k*.89,0);dummy.updateMatrix();trunks.setMatrixAt(k,dummy.matrix);dummy.position.y=y+4.1*s;dummy.scale.set(s,1.1*s,s);dummy.updateMatrix();crowns.setMatrixAt(k,dummy.matrix);});
    group.add(trunks,crowns);
  }
  if(asset.extras?.type==="arch"){
    const {radius,tube}=asset.extras;
    const arch=new THREE.Mesh(new THREE.TorusGeometry(radius,tube,8,24,Math.PI),new THREE.MeshStandardMaterial({color:0x918d76,flatShading:true}));arch.name="rock_arch";group.add(arch);
  }
  if(asset.extras?.type==="waterfall"){
    const vertices=[],idx=[],x=asset.extras.x,width=asset.span*.012;
    for(let i=0;i<=40;i++){const z=asset.extras.z+i*asset.span*.0105;for(const xx of [x-width,x+width]){const y=localGroundHeight(asset,heights,xx,z);vertices.push(xx,Math.max(.2,(y??0)+.45),z);}if(i<40){const k=i*2;idx.push(k,k+2,k+1,k+1,k+2,k+3);}}
    const g=new THREE.BufferGeometry();g.setAttribute("position",new THREE.Float32BufferAttribute(vertices,3));g.setIndex(idx);g.computeVertexNormals();const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0x9deaff,roughness:.38,side:THREE.DoubleSide}));m.name="watercourse_preview";group.add(m);
  }
  group.userData.assetId=asset.id;group.userData.landing={...asset.landing};
  return {asset,heights,group,terrain};
}
export function placeTerrainPrefab(THREE, scene, asset, transform={}) {
  const prefab=createTerrainPrefab(THREE,asset);
  const scale=Number(transform.scale??1),x=Number(transform.x??0),z=Number(transform.z??0),yaw=Number(transform.yaw??0);
  if(![scale,x,z,yaw].every(Number.isFinite)||scale<=0)throw new Error("INVALID_TERRAIN_TRANSFORM");
  prefab.group.position.set(x,0,z);prefab.group.rotation.y=yaw;prefab.group.scale.setScalar(scale);
  scene.add(prefab.group);return prefab;
}
export function worldGroundHeight(prefab,x,z){
  const g=prefab.group,c=Math.cos(g.rotation.y),s=Math.sin(g.rotation.y),scale=g.scale.x,dx=x-g.position.x,dz=z-g.position.z;
  const h=localGroundHeight(prefab.asset,prefab.heights,(c*dx-s*dz)/scale,(s*dx+c*dz)/scale);
  return h===null?null:h*scale+g.position.y;
}
export function disposeTerrainPrefab(prefab){
  prefab.group.removeFromParent();prefab.group.traverse(o=>{if(o.geometry)o.geometry.dispose();if(o.material){for(const m of Array.isArray(o.material)?o.material:[o.material])m.dispose();}});
}
