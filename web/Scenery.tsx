// Small vector postcards, built from the same shapes as the masthead.
function Windows({ count, y }: { count: number; y: number }) {
  return Array.from({ length: count }, (_, i) =>
    <path key={i} transform={`translate(${i * 13} ${y})`} d="M0 14V4Q1 1 4 0Q7 1 8 4V14Z" />);
}

function Tower({ x, y, scale = 1 }: { x: number; y: number; scale?: number }) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>
    <path fill="#cf7350" d="M0 37h40v85H0z"/>
    <path fill="#f5b47b" d="M0 37h30v85H0z"/>
    <path fill="#984c39" d="M-3 34h46l-4 5H1zM19 0h2v16h-2z"/>
    <path fill="#cf6746" d="M1 34C0 17 15 17 20 6c5 11 20 11 19 28Z"/>
    <path fill="#f2925b" d="M2 33Q1 21 20 8Q11 21 12 33Z"/>
    <g fill="#934e3a" transform="translate(3 0)"><Windows count={3} y={44}/><Windows count={3} y={71}/></g>
    <path stroke="#ffe2a6" strokeWidth="3" d="M-2 62h44M0 89h40"/>
  </g>;
}

function Palace() {
  return <g>
    <path fill="#f2a471" d="M281 122h229v80H281z"/>
    <path fill="#db7954" d="M277 118h239v7H277zM291 151h205v4H291z"/>
    <path fill="#ffcf95" d="M280 127h230v3H280zM280 156h230v4H280z"/>
    <g transform="translate(285 0)" fill="#a1523c"><Windows count={17} y={134}/><Windows count={17} y={167}/></g>
    <Tower x={262} y={96} scale={0.86}/><Tower x={480} y={92} scale={0.9}/>
    <Tower x={330} y={82} scale={0.85}/><Tower x={425} y={82} scale={0.85}/>
    <Tower x={362} y={33} scale={1.55}/>
    <path fill="#8f4838" d="M367 200v-23q0-20 23-30 23 10 23 30v23z"/>
    <path fill="#fbd19a" d="M255 190h270v7H255z"/>
  </g>;
}

function Pines({ x, y, color }: {x: number; y: number; color: string}) {
  return <g transform={`translate(${x} ${y})`} fill={color}>
    {[1, 0.75, 1.3, 0.92, 0.65, 1.1].map((scale, i) =>
      <path key={i} transform={`translate(${i * 23} 0) scale(${scale})`}
        d="M0 0v-9h-17l10-17h-7l10-16h-5L1-67l10 25H6l10 16H9L19-9H3v9z"/>)}
  </g>;
}

function Palm({ x, y, scale }: {x: number; y: number; scale: number}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`} fill="#14544d">
    <path d="M0 4Q4 55-30 120h14Q9 44 4 3Z"/>
    {[0, 31, 76, 158, 190, 220].map(angle =>
      <path key={angle} transform={`rotate(${angle})`} d="M0 0Q36-47 78-9L55-13l3-4-18 3 2-5Q22-15 0 0Z"/>)}
  </g>;
}

export function Scenery({ city = 'hero' }: { city?: string }) {
  const hills = city === 'Manali';
  const beach = city === 'Goa';
  const water = city === 'Udaipur';
  const hero = city === 'hero';
  return <svg aria-hidden="true" className="scene" viewBox={hero ? '0 0 660 258' : '138 10 450 237'}
    preserveAspectRatio={hero ? 'xMaxYMax meet' : 'xMidYMid slice'}>
    {!hero && <path fill={hills ? '#c4dce5' : beach ? '#ffe1b5' : water ? '#b7d9d1' : '#ffdab9'} d="M0 0h660v260H0z"/>}
    <circle fill={hero ? '#ffbf74' : '#fff3c7'} cx={beach ? 400 : hills ? 274 : 280} cy={hero ? 95 : 81} r={hero ? 66 : 45}/>
    <g fill="#fff" opacity=".65">
      <path d="M118 93q9-13 29-11 24-21 55 0 30-5 49 11zM426 62q16-8 29-8 15-24 56-6 23-8 47 14Z"/>
    </g>
    <g fill="none" stroke="#335653" strokeWidth="2.5" strokeLinecap="round">
      <path d="M167 46q10-2 15 6 4-10 16-11M221 24q7-1 11 4 3-7 10-7M231 61q8 0 11 5 3-8 12-8"/>
    </g>
    {hills ? <>
      <path fill="#829faf" d="M0 190 175 68l67 41 116-97 59 67 18-15 180 140z"/>
      <path fill="#fff9eb" d="m268 87 90-75 59 67-37-17-4 19-25-33-29 37 2-19z"/>
      <path fill="#426879" d="M90 105 281 156 444 103 526 44 660 151v120H0Z"/>
      <path fill="#739999" d="M0 240Q360 99 663 201v86H0Z"/>
      <Pines color="#285968" x={145} y={193}/><Pines color="#285968" x={446} y={175}/>
      <path fill="#f1ddac" d="M299 177h80v47h-80z"/><path fill="#a14e38" d="m287 180 33-30h40l31 30z"/>
      <g transform="translate(303 0)" fill="#8d543d"><Windows count={5} y={189}/></g>
      <Pines color="#123d43" x={380} y={256}/><Pines color="#123d43" x={171} y={260}/>
    </> : <>
      <path fill={hero ? '#ebceaa' : '#dfa781'} d="M0 201Q110 191 147 150t115 12Q374 181 462 129T660 91v133H0Z"/>
      <path fill={hero ? '#a0bca4' : '#6b998c'} d="M22 211Q155 163 288 183Q360 192 501 144T660 119v113H0Z"/>
      {!beach && <g transform={water ? 'translate(98 42) scale(.74)' : hero ? '' : 'translate(-61 -15) scale(1.1)'}><Palace/></g>}
      <path fill={beach ? '#55b6b6' : '#70a6a1'} d={'M0 '+(beach ? 146 : 197)+'H660v95H0Z'}/>
      <path fill="#f7d9a8" d="M117 221h75l-37 2zm248-13h152l-126 3zm-124 8h89l-44 4zm57 19h132l-115 3zm-64-31h55l-29 3z"/>
      {beach && <>
        <path fill="#fff6de" d="M0 227Q273 173 660 226v63H0Z"/><path fill="#f2be80" d="M0 246Q204 180 660 235v55H0Z"/>
        <Palm x={233} y={78} scale={1.24}/><Palm x={187} y={123} scale={0.84}/>
      </>}
      {(hero || water || beach) && <g transform={beach ? 'translate(165 -30)' : 'translate(0 0)'}>
        <path fill="#faf3d6" d="m190 207 28-48v48zm33-42 12 42h-12Z"/>
        <path fill="#245554" d="M184 210h56l-10 6h-36Z"/>
      </g>}
      {(hero || water) && <><Palm x={569} y={82} scale={1.3}/><Palm x={632} y={116} scale={.97}/></>}
      <path fill="#24645b" d="M420 271q22-39 55-30 14-28 47-22 6-37 52-22 28-42 86-24v99Z"/>
      <path fill="#12493f" d="M494 284q35-50 71-42 27-37 62-25l33-25v90Z"/>
    </>}
  </svg>;
}
