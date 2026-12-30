const hills = new URL('../assets/hills.svg', import.meta.url).href;

// A small printed cover shared by the three empty states. No remote artwork or fonts.
export function Stationery({ section }: { section: 'notes' | 'diary' | 'writer' }) {
  const diary = section === 'diary';
  const writer = section === 'writer';
  return (
    <svg className="stationery" viewBox="0 0 280 196" aria-hidden="true" fill="none">
      <ellipse cx="140" cy="176" rx="100" ry="7" fill="currentColor" opacity=".09" />
      <g stroke="#869d83" strokeWidth="2" strokeLinecap="round">
        <path d="M92 165Q54 135 44 79m16 50-30-16m36 30 4-36" />
        <path fill="#98ae8d" d="M47 97Q23 84 33 58q19 14 14 39Zm4 26Q31 128 15 102q22-3 36 21Zm16 11q-5-29 9-44 8 24-9 44Z"/>
        <path fill="#5e8973" d="M74 151q-23 7-42-13 24-9 42 13ZM52 110q-6-28 10-39 4 21-10 39Z"/>
      </g>
      <g fill="#dca657">
        <path d="M76 27q1 10 10 11-9 1-10 11-1-10-10-11 9-1 10-11Zm157 54q1 8 8 9-7 1-8 9-1-8-8-9 7-1 8-9Z"/>
        <circle cx="53" cy="44" r="2.6"/><circle cx="202" cy="21" r="3"/><circle cx="243" cy="132" r="2.6"/>
      </g>
      {writer && <g transform="rotate(10 147 106)">
        <rect x="111" y="25" width="94" height="135" rx="7" fill="#b57844"/>
        <rect x="114" y="26" width="89" height="128" rx="6" fill="#e1ac6c"/>
        <path d="M190 26v128" stroke="#9b6135" strokeWidth="4"/>
      </g>}
      <g transform="rotate(-9 135 100)">
        <rect x="82" y="25" width="108" height="145" rx="9" fill="#213f39"/>
        <rect x="86" y="30" width="102" height="136" rx="6" fill="#f2e6ce"/>
        <path d="M96 162h89" stroke="#cdb892" />
        <path d="M111 159v23l7-6 7 6v-23" fill="#d79845"/>
        <rect x="81" y="20" width="110" height="139" rx="8" fill={diary ? '#b06044' : writer ? '#38556a' : '#326b5d'}/>
        <path stroke="white" opacity=".2" strokeWidth="2" d="M91 21v137"/>
        <path stroke="#122e29" strokeOpacity=".2" strokeWidth="4" d="M88 21v137"/>
        <rect x="101" y="42" width="66" height="82" rx="2" fill="#fbf2db"/>
        <image href={hills} x="101" y="70" width="66" height="54" preserveAspectRatio="none"/>
        {diary ? <>
          <circle cx="134" cy="63" r="11" fill="#e5a357"/>
          <path d="M113 36v-21m20 21v-21m21 21v-21" stroke="#684330" strokeWidth="5" strokeLinecap="round"/>
        </> : <>
          <path stroke="#9f8051" strokeWidth="2" strokeLinecap="round" d="M117 58h34m-27 8h20"/>
          <path d="M178 20v139" stroke="#ebbd73" strokeWidth="5"/>
        </>}
        <path d="M123 142h24" stroke="#eac589" strokeWidth="2" strokeLinecap="round"/>
      </g>
      <g transform="rotate(26 202 119)">
        <path fill="#e4b361" stroke="#98734a" strokeWidth="1.4" d="m202 184-7-15 4-9h6l4 9Z"/>
        <path d="M202 182v-12" stroke="#70552c" strokeWidth="1.6"/>
        <circle cx="202" cy="169" r="1.8" fill="#70552c"/>
        <rect x="195" y="57" width="14" height="107" rx="6" fill="#173f3b"/>
        <rect x="193" y="53" width="18" height="49" rx="6" fill="#2a544e"/>
        <path d="M196 61h9v30m-11 7h16m-15 59h14" stroke="#f1c77a" strokeWidth="3" strokeLinecap="round"/>
        <path d="M199 107v43" stroke="#568677" strokeWidth="2"/>
      </g>
    </svg>
  );
}
