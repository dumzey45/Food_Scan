const tf=require('@tensorflow/tfjs'); const wasm=require('@tensorflow/tfjs-backend-wasm');
const fs=require('fs'), path=require('path');
(async()=>{
 wasm.setWasmPaths(path.dirname(require.resolve('@tensorflow/tfjs-backend-wasm/package.json'))+'/dist/'); await tf.setBackend('wasm'); await tf.ready();
 const dir='/home/claude/Food_Scan/model/tfjs_model/'; const mj=JSON.parse(fs.readFileSync(dir+'model.json')); const man=mj.weightsManifest[0];
 const buf=Buffer.concat(man.paths.map(p=>fs.readFileSync(dir+p))); const ab=buf.buffer.slice(buf.byteOffset,buf.byteOffset+buf.length);
 const m=await tf.loadGraphModel(tf.io.fromMemory({modelTopology:mj.modelTopology,weightSpecs:man.weights,weightData:ab,format:mj.format,generatedBy:mj.generatedBy,convertedBy:mj.convertedBy}));
 const gap=mj.modelTopology.node.filter(n=>n.op==='Mean').map(n=>n.name).pop(); const IMG=224*224*3;
 let k=0;
 while(true){
  const f=`shards/s${String(k).padStart(4,'0')}.raw`, out=`feats/s${String(k).padStart(4,'0')}.f32`;
  if(fs.existsSync(out)){k++;continue;}
  const next=`shards/s${String(k+1).padStart(4,'0')}.raw`;
  if(!fs.existsSync(f) || (!fs.existsSync(next) && !fs.existsSync('shards/DONE'))){ if(fs.existsSync('shards/DONE')&&!fs.existsSync(f)) break; await new Promise(r=>setTimeout(r,2000)); continue; }
  const raw=fs.readFileSync(f); const n=raw.length/IMG; const feats=new Float32Array(n*1280);
  for(let i=0;i<n;i+=8){ const b=Math.min(8,n-i);
    const x=tf.tidy(()=>tf.tensor4d(new Uint8Array(raw.buffer,raw.byteOffset+i*IMG,b*IMG),[b,224,224,3]).toFloat().div(255));  // v1 contract: [0,1]
    const r=m.execute(x,gap); feats.set(await r.data(),i*1280); tf.dispose([x,r]); }
  fs.writeFileSync(out,Buffer.from(feats.buffer)); fs.unlinkSync(f); console.log('feat shard',k,n,new Date().toISOString().slice(11,19)); k++;
 }
 console.log('ALL DONE'); fs.writeFileSync('feats/DONE','1');
})();
