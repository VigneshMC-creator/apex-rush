/** A small QR code maker for pairing links: byte mode, error correction level L,
 * versions 4 and 5. Both keep all data in one block, so nothing is interleaved. */
const exp=new Uint8Array(512),log=new Uint8Array(256);
for(let i=0,x=1;i<255;i++){exp[i]=exp[i+255]=x;log[x]=i;x<<=1;if(x&256)x^=0x11d}
const times=(a:number,b:number)=>a&&b?exp[log[a]+log[b]]:0;
/** Reed-Solomon check bytes for one block. */
export function checkBytes(data:readonly number[],count:number){
  let generator=[1];
  for(let i=0;i<count;i++){const next=Array<number>(generator.length+1).fill(0);generator.forEach((g,k)=>{next[k]^=g;next[k+1]^=times(g,exp[i])});generator=next}
  const rest=[...data,...Array<number>(count).fill(0)];
  for(let i=0;i<data.length;i++){const lead=rest[i];if(lead)for(let k=0;k<generator.length;k++)rest[i+k]^=times(generator[k],lead)}
  return rest.slice(data.length);
}
const kinds=[{version:4,data:80,check:20,mark:26},{version:5,data:108,check:26,mark:30}] as const;
const masks:((r:number,c:number)=>boolean)[]=[
  (r,c)=>(r+c)%2===0,r=>r%2===0,(_,c)=>c%3===0,(r,c)=>(r+c)%3===0,(r,c)=>((r>>1)+Math.floor(c/3))%2===0,
  (r,c)=>r*c%2+r*c%3===0,(r,c)=>(r*c%2+r*c%3)%2===0,(r,c)=>((r+c)%2+r*c%3)%2===0,
];
export function qrMatrix(text:string):boolean[][]{
  const bytes=[...new TextEncoder().encode(text)],kind=kinds.find(k=>bytes.length<=k.data-2);
  if(!kind)throw new Error("Link is too long for a pairing code");
  const bits:number[]=[],push=(value:number,size:number)=>{for(let i=size-1;i>=0;i--)bits.push(value>>i&1)};
  push(4,4);push(bytes.length,8);for(const b of bytes)push(b,8);
  push(0,Math.min(4,kind.data*8-bits.length));while(bits.length%8)bits.push(0);
  const data:number[]=[];for(let i=0;i<bits.length;i+=8)data.push(parseInt(bits.slice(i,i+8).join(""),2));
  for(let i=0;data.length<kind.data;i++)data.push(i%2?17:236);
  const stream=[...data,...checkBytes(data,kind.check)].flatMap(b=>Array.from({length:8},(_,i)=>b>>(7-i)&1));
  const size=17+4*kind.version,cell=Array.from({length:size},()=>Array<number>(size).fill(-1)),fixed=Array.from({length:size},()=>Array<boolean>(size).fill(false));
  const set=(r:number,c:number,on:boolean)=>{if(r<0||c<0||r>=size||c>=size)return;cell[r][c]=Number(on);fixed[r][c]=true};
  for(const [r,c] of [[0,0],[0,size-7],[size-7,0]])for(let i=-1;i<=7;i++)for(let j=-1;j<=7;j++){
    const ring=Math.max(Math.abs(i-3),Math.abs(j-3));set(r+i,c+j,ring!==2&&ring!==4);
  }
  for(let i=8;i<size-8;i++){set(6,i,i%2===0);set(i,6,i%2===0)}
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++)set(kind.mark+i,kind.mark+j,Math.max(Math.abs(i),Math.abs(j))!==1);
  const format=(mask:number)=>{
    let value=1<<3|mask,rest=value<<10;for(let i=14;i>=10;i--)if(rest>>i&1)rest^=0x537<<(i-10);
    value=(value<<10|rest)^0x5412;const bit=(i:number)=>!!(value>>i&1);
    // Bit 14 comes first beside the top left finder; the copy runs along the others.
    for(let i=0;i<=5;i++)set(8,i,bit(14-i));set(8,7,bit(8));set(8,8,bit(7));set(7,8,bit(6));for(let i=0;i<=5;i++)set(5-i,8,bit(5-i));
    for(let i=0;i<7;i++)set(size-1-i,8,bit(14-i));for(let i=0;i<8;i++)set(8,size-8+i,bit(7-i));
    set(size-8,8,true);
  };
  format(0);
  const spots:[number,number][]=[];let up=true;
  for(let right=size-1;right>0;right-=2){
    if(right===6)right--;
    for(let k=0;k<size;k++){const r=up?size-1-k:k;for(const c of [right,right-1])if(!fixed[r][c])spots.push([r,c])}
    up=!up;
  }
  const draw=(mask:number)=>{format(mask);spots.forEach(([r,c],i)=>{cell[r][c]=(stream[i]??0)^Number(masks[mask](r,c))});return cell.map(row=>row.map(Boolean))};
  const cost=(m:boolean[][])=>{
    let total=0,dark=0;const line=(at:(i:number)=>boolean)=>{
      let run=1,word=0;for(let i=0;i<size;i++){word=(word<<1|Number(at(i)))&2047;if(i>=10&&(word===0b10111010000||word===0b00001011101))total+=40;
        if(i&&at(i)===at(i-1)){run++;if(run===5)total+=3;else if(run>5)total++}else run=1}
    };
    for(let i=0;i<size;i++){line(k=>m[i][k]);line(k=>m[k][i]);for(let k=0;k<size;k++){if(m[i][k])dark++;if(i&&k&&m[i][k]===m[i-1][k]&&m[i][k]===m[i][k-1]&&m[i][k]===m[i-1][k-1])total+=3}}
    return total+10*Math.floor(Math.abs(dark/size/size-.5)*20);
  };
  return masks.map((_,i)=>draw(i)).reduce((best,m)=>cost(m)<cost(best)?m:best);
}
