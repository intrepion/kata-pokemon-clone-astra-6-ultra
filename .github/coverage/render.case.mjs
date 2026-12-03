import test from 'node:test';
import a from 'node:assert/strict';
import {drawWorld,isTallGrass,WORLD_WIDTH,WORLD_HEIGHT} from '../../src/world.ts';
function trace(player,time){
 const calls=[];let depth=0;
 const ctx={
  fillStyle:'',save(){depth++;calls.push(['save']);},
  restore(){depth--;a.ok(depth>=0);calls.push(['restore']);},
  clearRect(...v){calls.push(['clear',...v]);},
  fillRect(...v){a.ok(v.every(Number.isFinite));calls.push(['rect',this.fillStyle,...v]);},
  beginPath(){},moveTo(){},lineTo(){},closePath(){},fill(){},translate(){},scale(){}
 };
 drawWorld(ctx,player,time);
 a.equal(depth,0);
 return calls;
}
test('the grass in front of a player is drawn after the sprite',()=>{
 let pos;
 for(let y=0;y<WORLD_HEIGHT&&!pos;y++)for(let x=0;x<WORLD_WIDTH&&!pos;x++)if(isTallGrass(x,y))pos={x,y,facing:'up'};
 a.ok(pos);
 const c=trace(pos,0);
 a.deepEqual(c[1],['clear',0,0,WORLD_WIDTH*32,WORLD_HEIGHT*32]);
 a.ok(c.some(x=>x[0]==='rect'&&x[1]==='#705c45'&&x[2]===pos.x*32+11&&x[3]===pos.y*32+9));
 const i=c.findIndex(x=>x[1]==='#705c45'&&x[2]===pos.x*32+11&&x[3]===pos.y*32+9);
 a.ok(c.slice(i+1).some(x=>x[1]==='#4f9051'&&x[2]===pos.x*32+3&&x[3]===pos.y*32+21));
});
test('side-facing sprite position and walking stride correspond to movement phase',()=>{
 for(let facing of ['left','right','down']){
  const p={x:15.5,y:13,facing};
  const by=(time,color,offsetY)=>trace(p,time).filter(c=>c[1]===color&&c[3]===p.y*32+offsetY);
  const x=p.x*32;
  a.ok(by(0,'#344b56',21).some(c=>c[2]===x+9&&c[5]===8));
  a.ok(by(130,'#344b56',21).some(c=>c[2]===x+9&&c[5]===12));
  const offset=facing==='left'?11:facing==='right'?24:13;
  a.ok(by(0,'#374f4b',1).some(c=>c[2]===x+offset));
 }
});
