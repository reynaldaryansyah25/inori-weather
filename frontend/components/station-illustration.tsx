export function StationIllustration() {
  return (
    <svg
      viewBox="0 0 620 342"
      className="station-diagram"
      role="img"
      aria-labelledby="station-diagram-title"
    >
      <title id="station-diagram-title">
        Ecowitt WS69 sensor array with rain gauge, wind cups, wind vane, solar panel and
        temperature and humidity shield, paired with a GW1100 Wi-Fi gateway.
      </title>
      <g className="station-contours" fill="none" stroke="currentColor">
        <path d="M1 101C70 43 130 35 196 60S339 117 410 99 533 49 619 84" />
        <path d="M1 127C72 66 137 58 203 81S340 135 416 119 536 74 619 111" />
        <path d="M1 153C76 89 147 83 211 102S341 155 422 141 540 100 619 139" />
        <path d="M1 180C77 114 152 108 218 126S347 174 423 163 543 127 619 166" />
        <path d="M1 207C85 141 159 133 227 151S365 194 429 185 547 156 619 192" />
        <path d="M1 236C92 171 166 159 236 177S371 216 435 208 550 184 619 221" />
        <path d="M1 264C94 201 173 185 245 203S378 242 445 233 554 212 619 249" />
        <path d="M1 292C100 229 180 216 254 232S387 268 454 257 558 242 619 278" />
        <path d="M35 309C124 253 192 250 259 263S390 296 464 281 566 270 597 295" />
      </g>
      <g
        fill="none"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {/* WS69 collector and thermo-hygrometer shield */}
        <ellipse cx="172" cy="107" rx="39" ry="9" />
        <path d="M133 107v29q0 9 39 9t39-9v-29m-69 2c17 5 42 5 60 0m-40 36v15m20-15v15" />
        <path d="M141 183h60l-8 12h-44Zm6 20h48l-4 8h-40Zm0 12h48l-4 8h-40Zm0 12h48l-4 8h-40Zm0 12h48l-4 8h-40Zm5 12h38l-4 7h-30Z" />
        {/* Horizontal body, solar cells and mounting pole */}
        <path className="station-surface" d="M123 160h289l19 8v9l-19 6H127q-11 0-11-11t7-12Z" />
        <path d="M198 175h188m-114 9v120m13-120v120m-43 0h76" />
        <rect x="265" y="212" width="28" height="18" rx="2" className="station-surface" />
        <path className="station-surface" d="M222 159l19-29h71l-16 29Z" />
        <path d="M234 141h71m-78 10h72m-41-21-17 29m34-29-17 29m34-29-17 29m35-40h12v8h-12z" />
        {/* Anemometer and coaxial wind vane assembly */}
        <path d="M391 160v-53m0 7-36-19m36 19 35-20m-35 20V79" />
        <path className="station-surface" d="M340 88q8-7 18 0q0 12-10 12t-8-12Zm79-1q9-7 18 0q1 12-9 12t-9-12Zm-38-16q10-7 20 0q0 11-10 11t-10-11Z" />
        <path d="M392 183v28m-31-7h70m-40-5v10m-22-5-13-5v10z" />
        <path className="station-surface" d="M412 204l27-15v30Z" />
        {/* GW1100 USB housing and wired ambient probe */}
        <path className="station-surface" d="M486 227h49q5 0 5 5v17q0 5-5 5h-49q-5 0-5-5v-17q0-5 5-5Z" />
        <path d="M481 234h-12v14h12m-8-10h3m-3 6h3m48-11v15m4-15v15m4-15v15" />
        <circle cx="492" cy="241" r="1.5" fill="currentColor" />
        <path d="M540 240h16q10 0 10 10v11" />
        <rect x="562" y="261" width="8" height="18" rx="3" className="station-surface" />
        <path className="station-signal" d="M490 219q11-10 22 0m-25-6q14-13 28 0m-31-6q17-16 34 0" />
      </g>
      <g className="station-leaders" fill="none" stroke="currentColor" strokeWidth="1">
        <path d="M14 99h101l20 8m-121 130h103l28-8M200 100h29l30 28m150-58 37-28h155m-161 162 24-39h137" />
      </g>
      <g className="station-labels" fill="currentColor" fontSize="13">
        <text x="14" y="90">Rain gauge</text>
        <text x="14" y="213">
          <tspan x="14">Temperature</tspan>
          <tspan x="14" dy="15">&amp; humidity</tspan>
        </text>
        <text x="199" y="91">Solar panel</text>
        <text x="601" y="34" textAnchor="end">Wind cups</text>
        <text x="601" y="157" textAnchor="end">Wind vane</text>
      </g>
      <g className="station-models" fill="currentColor" fontSize="13">
        <text x="278" y="330" textAnchor="middle">WS69 SENSOR ARRAY</text>
        <text x="519" y="306" textAnchor="middle">GW1100</text>
        <text x="519" y="323" textAnchor="middle">WI-FI GATEWAY</text>
      </g>
    </svg>
  );
}
