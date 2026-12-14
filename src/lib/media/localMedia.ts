export function parseRange(value:string|null,size:number):{start:number;end:number}|null|undefined {
  if(!value) return undefined;
  const match=/^bytes=(\d*)-(\d*)$/.exec(value);
  if(!match || (!match[1] && !match[2]) || size<=0) return null;
  const suffix=!match[1];
  const start=suffix?Math.max(0,size-Number(match[2])):Number(match[1]);
  const end=suffix||!match[2]?size-1:Math.min(Number(match[2]),size-1);
  if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||start>end||start>=size) return null;
  return {start,end};
}
