import * as THREE from 'three';
import { DecalGeometry } from 'three/addons/geometries/DecalGeometry.js';
import type { ShipPatch } from './starfuryAppearance';

type Point = readonly [number, number];
type PaintedPatch = Exclude<ShipPatch, 'none'>;

const star = (x: number,y: number,r: number): Point[] =>
  Array.from({length:10},(_,i) => {
    const a=i*Math.PI/5-Math.PI/2, d=i%2?r*.43:r;
    return [x+Math.cos(a)*d,y+Math.sin(a)*d];
  });

/** Original little vector illustrations inspired by the pilots' markings.
 * They read clearly at game size, not reproductions of the TV graphics.
 * Draw with the emblem's head towards +X (the mesh's nose). */
export function paintPatch(ctx: CanvasRenderingContext2D, patch: PaintedPatch): void {
  ctx.clearRect(0,0,256,256);
  ctx.save();
  ctx.translate(128,128);
  ctx.rotate(Math.PI/2);
  ctx.translate(-128,-128);
  ctx.lineJoin='round';
  ctx.lineCap='round';
  const poly=(points: Point[],fill: string,stroke?: string,width=6):void=>{
    ctx.beginPath();
    points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));
    ctx.closePath();ctx.fillStyle=fill;ctx.fill();
    if(stroke){ctx.lineWidth=width;ctx.strokeStyle=stroke;ctx.stroke();}
  };
  if(patch==='ivanova'){
    // A black double-headed eagle, red star and angular scarlet field.
    poly([[128,8],[246,74],[197,216],[128,246],[59,216],[10,74]],'#bc3028','#efd5a2',8);
    poly([[128,26],[231,80],[184,204],[128,227],[72,204],[25,80]],'#291e22','#70252a',5);
    for(const mirror of [false,true] as const){
      const shape=(points:Point[],fill:string,stroke?:string,width=6)=>poly(points.map(([x,y])=>[mirror?256-x:x,y]),fill,stroke,width);
      shape([[118,102],[93,85],[81,58],[67,51],[63,66],[48,70],[61,82],[78,80],[90,115],
        [25,75],[42,138],[62,131],[54,158],[80,148],[73,177],[105,161],[118,145]],'#f0bb58','#170e13',6);
      shape([[70,83],[83,109],[111,130],[89,125],[55,101]],'#9c452c');
      shape([[118,143],[100,196],[128,181],[128,147]],'#e5a450','#170e13',4);
    }
    poly([[128,98],[147,130],[143,175],[128,207],[113,175],[109,130]],'#f0bc58','#170e13',6);
    poly(star(128,137,28),'#e24236','#2b1d21',4);
  }else if(patch==='garibaldi'){
    // Bold swept bird on a blue lozenge, a distinct fan-art interpretation.
    poly([[128,10],[243,83],[219,187],[128,246],[37,187],[13,83]],'#203e5d','#d5dce3',8);
    for(const mirror of [false,true] as const){
      poly([[126,112],[18,57],[42,128],[63,122],[61,151],[83,145],[86,174],[121,157]].map(([x,y])=>[mirror?256-x:x,y]),
        '#7bd6e2','#142b37',5);
    }
    poly([[128,42],[159,72],[147,92],[137,100],[150,147],[128,216],[106,147],[119,100],[109,92],[97,72]],
      '#e2e7dc','#142b37',7);
    poly([[128,55],[161,76],[127,85]],'#f0bb58','#142b37',5);
    poly([[128,135],[150,163],[128,196],[106,163]],'#2f8eb0');
  }else{
    // Flying Tiger: a high-contrast warm tiger motif and dark wing chevrons.
    poly([[128,9],[239,68],[218,205],[128,246],[38,205],[17,68]],'#40211a','#efbb59',8);
    poly([[61,59],[36,25],[31,104],[50,116],[31,163],[74,217],[128,237],[182,217],[225,163],[206,116],[225,104],[220,25],[195,59]],
      '#eaa43b','#1c1919',7);
    poly([[56,155],[86,135],[128,152],[170,135],[200,155],[180,200],[128,224],[76,200]],'#f5dfb3','#3d2517',4);
    for(const mirror of [false,true] as const){
      const flip=(points:Point[]):Point[]=>points.map(([x,y])=>[mirror?256-x:x,y]);
      poly(flip([[47,74],[92,93],[116,121],[78,110]]),'#282020');
      poly(flip([[43,109],[68,129],[48,143],[89,162],[62,169],[34,155]]),'#282020');
      poly(flip([[85,60],[123,68],[111,101]]),'#282020');
      poly(flip([[71,113],[105,122],[90,140],[63,132]]),'#f9e9c2','#31201a',5);
    }
    poly([[99,154],[157,154],[128,180]],'#322322');
    poly([[128,179],[157,194],[128,205],[99,194]],'#4e2725');
  }
  ctx.restore();
}

/** GLB has no UVs: project onto the actual upper deck's hull mesh faces.
 * Positions below are in the exported asset coordinate frame (+X nose, +Z
 * dorsal). Narrow projection depth keeps it off underside and canopy. */
export class StarfuryPatch {
  private readonly texture: THREE.CanvasTexture;
  private readonly canvas: HTMLCanvasElement;
  private readonly material: THREE.MeshStandardMaterial;
  private readonly group = new THREE.Group();
  private selected: ShipPatch | null = null;

  constructor(model: THREE.Object3D) {
    this.canvas=document.createElement('canvas');
    this.canvas.width=this.canvas.height=256;
    this.texture=new THREE.CanvasTexture(this.canvas);
    this.texture.colorSpace=THREE.SRGBColorSpace;
    this.material=new THREE.MeshStandardMaterial({
      map:this.texture, alphaTest:.35, roughness:.8, metalness:0,
      polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2,
    });
    model.updateMatrixWorld(true);
    model.traverse(o=>{
      if(!(o instanceof THREE.Mesh) || Array.isArray(o.material) ||
         !/^web_(Grey_Paint|DarkMetal\.003|Aluminium|Fury_Dark_Trim)/.test(o.material.name))return;
      const geometry=new DecalGeometry(o,new THREE.Vector3(.40,0,.32),new THREE.Euler(),new THREE.Vector3(.62,.72,.25));
      if(!geometry.getAttribute('position').count){geometry.dispose();return;}
      this.group.add(new THREE.Mesh(geometry,this.material));
    });
    model.add(this.group);
    this.group.visible=false;
  }

  set(patch: ShipPatch): void {
    if(this.selected===patch)return;
    this.selected=patch;
    this.group.visible=patch!=='none';
    if(patch==='none')return;
    const ctx=this.canvas.getContext('2d');
    if(!ctx)return;
    paintPatch(ctx,patch);
    this.texture.needsUpdate=true;
  }

  /** Mesh geometry & material are owned by the model's normal disposal walk. */
  dispose(): void { this.texture.dispose(); }
}
