// Ilustrasi vektor playful diTuju (dipindah dari desain HTML)
const INK = '#1E1E1E'
const face = (x:number,y:number) => `<g stroke="${INK}" stroke-width="2.5" fill="none" stroke-linecap="round"><path d="M${x-16} ${y}q6 7 12 0M${x+4} ${y}q6 7 12 0M${x-4} ${y+11}q4 4 8 0"/></g><circle cx="${x-21}" cy="${y+8}" r="4" fill="#C41A2F" opacity=".4"/><circle cx="${x+21}" cy="${y+8}" r="4" fill="#C41A2F" opacity=".4"/>`
const star = (cx:number,cy:number,R:number,r:number,n=5) => {
  const p:string[] = []
  for (let i=0;i<2*n;i++){ const a=Math.PI*i/n-Math.PI/2, d=i%2?r:R; p.push((cx+d*Math.cos(a)).toFixed(1)+','+(cy+d*Math.sin(a)).toFixed(1)) }
  return p.join(' ')
}
const spark = (x:number,y:number,k=1,f='#fff') => `<path transform="translate(${x} ${y}) scale(${k})" d="M0-12l3 9 9 3-9 3-3 9-3-9-9-3 9-3z" fill="${f}" stroke="none" stroke-linejoin="round"/>`
export function shape(t:number,f:string) {
  const st = `fill="${f}" stroke="none" stroke-linejoin="round"`
  if (t===0) return `<polygon points="${star(50,52,44,27)}" ${st}/>${face(50,52)}`
  if (t===1) return `<g ${st}><circle cx="30" cy="60" r="20"/><circle cx="52" cy="44" r="26"/><circle cx="74" cy="60" r="19"/><rect x="30" y="58" width="44" height="22" rx="11"/></g>${face(52,58)}` // awan
  if (t===2) return `<path d="M32 44C22 6 30 4 40 40M60 40C70 4 78 6 68 44" ${st}/><ellipse cx="50" cy="62" rx="32" ry="28" ${st}/>${face(50,60)}`
  return `<g ${st}>${[0,1,2,3,4].map(i=>{const a=i*1.2566;return `<circle cx="${50+27*Math.sin(a)}" cy="${50-27*Math.cos(a)}" r="18"/>`}).join('')}</g><circle cx="50" cy="50" r="23" fill="${f}"/>${face(50,50)}`
}
const sf = ['#F3D250','#FFFDF0','#F3D250','#F3D250','#A4C5F7','#E9D5FF']
export const productArt = (i:number) => `<svg viewBox="0 0 100 100" aria-hidden="true">${shape(i%4,sf[i%6])}</svg>`
export const CARD_BG = ['#F3D250','#A4C5F7','#E9D5FF','#C41A2F','#FAF6F0','#A4C5F7']

let sc = ''
for (let i=0;i<26;i++){ const a=i/26*Math.PI*2; sc+=`<circle cx="${200+170*Math.cos(a)}" cy="${180+148*Math.sin(a)}" r="19" fill="#FFFDF0" stroke="none"/>` }
export const HERO_SVG = sc
  + `<ellipse cx="200" cy="180" rx="171" ry="149" fill="#FFFDF0"/><ellipse cx="200" cy="180" rx="150" ry="128" fill="#A4C5F7" stroke="none"/>`
  + `<g transform="translate(50 64) scale(1.3)">${shape(0,'#F3D250')}</g><g transform="translate(172 30) scale(1.65)">${shape(2,'#E9D5FF')}</g>`
  + `<g transform="translate(113 189) scale(1)">${shape(1,'#FFC9DA')}</g><g transform="translate(213 179) scale(.9)">${shape(3,'#FFFDF0')}</g>`
  + spark(165,108,1.1)+spark(328,175,.9)+spark(72,225,.8)+spark(312,262,1.1,'#F3D250')
  + `<g transform="rotate(-12 335 305)"><polygon points="${star(335,305,56,42,12)}" fill="#F3D250" stroke="none" stroke-linejoin="round"/><text x="335" y="311" text-anchor="middle" font-family="'Bagel Fat One'" font-size="17" fill="${INK}">EXPLORE!</text></g>`
